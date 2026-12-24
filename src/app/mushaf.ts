import { BASMALA, isSign, loadChunk, loadPage, PAGE_TOTAL, pageOf, peekPage, plainText, SURAHS, type Page, type Range } from '../core/quran'
import { familyOf, handReady, keepHands, loadHand } from '../core/hand'
import { num } from '../core/format'

const LINE_EM = 16.9 // page width in em of the spare font, the same number the data was fitted to
const BASMALA_GLYPHS = '\ufb51\ufb52\ufb53\ufb54' // the first ayah, in the handwriting of page 1
const SMALLEST = 12 // px. Under this a whole page on screen is too small to read
const PATIENCE = 1500 // ms a page waits for its handwriting before the spare font steps in

export interface Marks { active: number | null; group: Range | null; range: Range | null }
interface Hooks { onPage(page: number): void; onSee(first: number, last: number, byItself: boolean): void; onTap(ayah: number, at: DOMRect, hidden: boolean): void; onMove(): void; shown(page: number): Uint8Array | null }

/**
 * The mushaf itself. It is plain DOM with native scrolling, outside the UI framework:
 * only the pages next to the screen exist, every slot has a fixed size, and marking an
 * ayah changes a class on a few spans. Nothing is measured while scrolling.
 */
export class Mushaf {
  private slots = new Map<number, HTMLElement>()
  private segs = new Map<number, HTMLElement[]>()
  /** The words of each drawn page, in reading order. Signs are not among them. */
  private words = new Map<number, HTMLElement[]>()
  private index = 0
  private axis: 'x' | 'y' = 'y'
  private per = 1
  /** Side by side on a phone held sideways: a page is wider than it is high, so it moves up and down on its own. */
  tall = false
  private size = 1
  private lead = 0
  private bottom = 0
  private queued = false
  private touched = -1e9 // never
  private auto = false // moving along with the recitation
  private span = ''
  private marks: Marks = { active: null, group: null, range: null }
  private observer: ResizeObserver
  page = 1

  constructor(private scroller: HTMLElement, private stage: HTMLElement, private mode: 'scroll' | 'pages', start: number, private hooks: Hooks) {
    this.page = start
    scroller.addEventListener('scroll', this.onScroll, { passive: true })
    for (const e of ['pointerdown', 'wheel', 'touchmove']) scroller.addEventListener(e, this.onTouch, { passive: true })
    stage.addEventListener('scroll', this.onInner, { passive: true, capture: true })
    stage.addEventListener('click', this.onClick)
    this.observer = new ResizeObserver(() => this.layout())
    this.observer.observe(scroller)
    addEventListener('online', this.onOnline)
    this.layout()
  }
  destroy() {
    this.observer.disconnect()
    removeEventListener('online', this.onOnline)
    this.scroller.removeEventListener('scroll', this.onScroll)
    this.stage.replaceChildren()
  }
  setMode(mode: 'scroll' | 'pages') { if (mode !== this.mode) { this.mode = mode; this.layout(true) } }

  private last = ''
  layout(force = false) {
    const w = this.scroller.clientWidth, h = this.scroller.clientHeight
    if (!w || !h || (!force && this.last === `${w}x${h}`)) return
    this.last = `${w}x${h}`
    const css = getComputedStyle(document.documentElement)
    const probe = (v: string) => parseFloat(css.getPropertyValue(v)) || 0
    const top = probe('--top') + (w >= 900 ? 84 : 72)
    this.bottom = probe('--bottom') + 108
    this.axis = this.mode === 'pages' ? 'x' : 'y'
    this.per = this.axis === 'x' && w >= 900 && w > h * 1.1 ? 2 : 1
    const room = h - top - this.bottom - 32
    this.tall = this.axis === 'x' && room / 15 / 1.76 < SMALLEST
    if (this.tall) this.per = 1
    let fs: number, lh: number
    if (this.axis === 'y' || this.tall) {
      fs = Math.min(w - 36, 620) / LINE_EM
      lh = fs * 2.04
      this.lead = this.tall ? 0 : top
      this.size = this.tall ? w : Math.round(lh * 15 + 64)
    } else {
      fs = Math.min(room / 15 / 1.76, (w - 36 - (this.per - 1) * 88) / (LINE_EM * this.per), 34)
      lh = Math.min(room / 15, fs * 2.2)
      this.lead = 0
      this.size = w
    }
    const s = this.stage.style
    s.setProperty('--fs', `${fs}px`); s.setProperty('--lh', `${lh}px`); s.setProperty('--pw', `${fs * LINE_EM}px`); s.setProperty('--pt', `${this.axis === 'x' ? top : 0}px`)
    const count = PAGE_TOTAL / this.per
    s.width = this.axis === 'x' ? `${count * this.size}px` : '100%'
    s.height = this.axis === 'y' ? `${this.lead + count * this.size + this.bottom}px` : '100%'
    this.scroller.dataset.axis = this.axis
    this.stage.dataset.per = String(this.per)
    this.stage.toggleAttribute('data-tall', this.tall)
    s.setProperty('--pb', `${this.bottom}px`)
    this.stage.replaceChildren(); this.slots.clear(); this.segs.clear(); this.words.clear(); this.span = ''
    this.jump(this.page)
  }

  private slotOf = (page: number) => Math.floor((page - 1) / this.per)
  private get pos() { return this.axis === 'y' ? this.scroller.scrollTop : Math.abs(this.scroller.scrollLeft) }
  private scrollTo(at: number, smooth = false) {
    this.scroller.scrollTo({ [this.axis === 'y' ? 'top' : 'left']: this.axis === 'y' ? at : -at, behavior: smooth ? 'smooth' : 'instant' })
  }
  jump(page: number, smooth = false, auto = false) {
    this.auto = auto
    this.page = page
    this.index = this.slotOf(page)
    this.fill()
    this.scrollTo(this.index * this.size, smooth)
    if (!smooth) this.look()
  }
  /** Reports the pages in view when they change. */
  private look() {
    const y = this.axis === 'y', view = y ? this.scroller.clientHeight : this.scroller.clientWidth
    const at = this.pos - this.lead, last = PAGE_TOTAL / this.per - 1
    const slot = (v: number) => Math.min(last, Math.max(0, Math.floor(v / this.size)))
    const a = slot(at + (y ? 110 : view * 0.12)), b = slot(at + (y ? view - 140 : view * 0.88))
    if (this.span === `${a}-${b}`) return
    this.span = `${a}-${b}`
    this.hooks.onSee(a * this.per + 1, (b + 1) * this.per, this.auto)
  }
  /** Opens a page as the reader would. */
  go(page: number) { this.jump(page, Math.abs(this.slotOf(page) - this.index) < 3); this.hooks.onPage(this.page) }
  turn(by: number) { const i = Math.min(PAGE_TOTAL / this.per - 1, Math.max(0, this.index + by)); this.jump(i * this.per + 1, true); this.hooks.onPage(this.page) }

  /** What moves a page up and down: the whole mushaf, the page itself, or nothing when all of it is on screen. */
  private mover(page: number) { return this.axis === 'y' ? this.scroller : this.tall ? this.slots.get(this.slotOf(page)) : undefined }
  private onInner = () => { if (performance.now() - this.touched < 1500) this.hooks.onMove() }
  private onTouch = () => { this.touched = performance.now(); this.auto = false }
  private onScroll = () => {
    if (this.queued) return
    this.queued = true
    requestAnimationFrame(() => {
      this.queued = false
      const view = this.axis === 'y' ? this.scroller.clientHeight : this.scroller.clientWidth
      const i = Math.min(PAGE_TOTAL / this.per - 1, Math.max(0, Math.floor((this.pos - this.lead + view * (this.axis === 'y' ? 0.45 : 0.5)) / this.size)))
      if (i !== this.index) { this.index = i; this.page = i * this.per + 1; this.fill(); this.hooks.onPage(this.page) }
      this.look()
      if (performance.now() - this.touched < 1500) this.hooks.onMove()
    })
  }

  /** Makes sure the pages around the current one exist, and drops the far ones. */
  private fill() {
    const last = PAGE_TOTAL / this.per - 1
    const from = Math.max(0, this.index - 1), to = Math.min(last, this.index + (this.axis === 'y' ? 2 : 1))
    for (const [i, el] of this.slots) if (i < from - 1 || i > to + 1) { el.remove(); this.slots.delete(i); this.dropSegs(i) }
    for (let i = from; i <= to; i++) if (!this.slots.has(i)) this.addSlot(i)
    const chunk = (p: number) => Math.floor((Math.min(PAGE_TOTAL, Math.max(1, p)) - 1) / 20)
    const here = this.index * this.per + 1
    for (const p of [here + this.per, here - 1, here + this.per + 1]) if (p >= 1 && p <= PAGE_TOTAL) void loadHand(p)
    keepHands((p) => Math.abs(p - here) <= 6)
    void loadChunk(chunk(here + 6)).catch(() => {}); void loadChunk(chunk(here - 6)).catch(() => {})
  }
  private dropSegs(slot: number) { for (let p = slot * this.per + 1; p <= (slot + 1) * this.per; p++) this.forget(p) }
  private forget(page: number) { this.words.delete(page); for (const [a] of this.segs) if (pageOf(a) === page) this.segs.delete(a) }
  /** Back online: the pages in the spare font get their handwriting. */
  private onOnline = () => { for (const slot of this.slots.values()) for (const el of slot.querySelectorAll<HTMLElement>('.page:not(.hand)')) this.fillPage(el, +el.dataset.p!) }
  private addSlot(i: number) {
    const slot = document.createElement('div')
    slot.className = 'slot'
    if (this.axis === 'y') { slot.style.top = `${this.lead + i * this.size}px`; slot.style.height = `${this.size}px` }
    else { slot.style.right = `${i * this.size}px`; slot.style.width = `${this.size}px` }
    this.slots.set(i, slot)
    for (let p = i * this.per + 1; p <= (i + 1) * this.per; p++) {
      const el = document.createElement('section')
      el.className = `page ${p % 2 ? 'right' : 'left'}`
      el.dataset.p = String(p)
      el.setAttribute('aria-label', `الوجه ${num(p)}`)
      slot.append(el)
      this.fillPage(el, p)
    }
    this.stage.append(slot)
  }
  /** Draws a page at once if everything is here. Otherwise the text comes first and the handwriting when it arrives. */
  private fillPage(el: HTMLElement, p: number) {
    const now = peekPage(p)
    if (now && handReady(p) && handReady(1)) return this.draw(el, p, now, true)
    const hand = Promise.all([loadHand(p), loadHand(1)]).then((ok) => ok.every(Boolean))
    let drawn = false
    const put = (data: Page, own: boolean) => { if (!el.isConnected || (drawn && !own)) return; drawn = true; this.draw(el, p, data, own) }
    loadPage(p).then(async (data) => {
      const late = setTimeout(() => put(data, false), PATIENCE)
      const own = await hand
      clearTimeout(late)
      put(data, own)
    }, () => { if (el.isConnected) el.dataset.failed = '' })
  }
  private draw(el: HTMLElement, page: number, data: Page, own: boolean) {
    this.forget(page)
    delete el.dataset.failed
    el.classList.toggle('hand', own)
    el.style.setProperty('--w', String(data.w))
    el.style.fontFamily = own ? familyOf(page) : ''
    const words: HTMLElement[] = []
    const out = document.createDocumentFragment()
    const div = (cls: string, text?: string) => { const d = document.createElement('div'); d.className = cls; if (text) d.textContent = text; return d }
    for (const l of data.l) {
      if (l[0] === 's') { const d = div('line title'); d.append(div('band', `سُورَةُ ${SURAHS[(l[1] as number) - 1].title}`)); out.append(d); continue }
      if (l[0] === 'b') { const d = div('line mid basmala', own ? BASMALA_GLYPHS : BASMALA.trim()); if (own) { d.style.fontFamily = familyOf(1); d.setAttribute('aria-label', BASMALA.trim()) } out.append(d); continue }
      const line = div('line')
      const [gap, scale, spacing] = l as number[]
      if (!scale) line.className = 'line mid'
      else if (own) line.style.wordSpacing = `${gap / 1000}em`
      else { line.style.transform = `scaleX(${scale / 1000})`; if (spacing) line.style.wordSpacing = `${spacing / 1000}em` }
      for (let i = 3; i < l.length; i += 3) {
        const ayah = l[i] as number, text = (l[i + 1] as string).split(' '), glyphs = (l[i + 2] as string).split(' ')
        const seg = document.createElement('span')
        seg.className = 'ay'
        seg.dataset.a = String(ayah)
        if (own) { seg.setAttribute('role', 'img'); seg.setAttribute('aria-label', plainText(l[i + 1] as string)) }
        text.forEach((t, j) => {
          const sign = isSign(t), w = document.createElement(sign ? 'i' : 'span')
          if (!sign) { w.className = 'w'; words.push(w) }
          const space = j === text.length - 1 || (!own && t.endsWith('|')) ? '' : ' '
          w.textContent = (own ? glyphs[j] : t.replace('|', '')) + space
          seg.append(w)
        })
        if (i > 3) line.append(' ')
        line.append(seg)
        const list = this.segs.get(ayah)
        if (list) list.push(seg); else this.segs.set(ayah, [seg])
        this.paint(seg, ayah)
      }
      out.append(line)
    }
    out.append(div('folio', num(page)))
    if (page <= 2) el.dataset.short = ''
    el.replaceChildren(out)
    this.words.set(page, words)
    this.veil(page)
    if (this.wanted && pageOf(this.wanted[0]) === page) { const [a, why] = this.wanted; this.wanted = null; requestAnimationFrame(() => this.reveal(a, why)) }
  }

  private paint(seg: HTMLElement, ayah: number) {
    const m = this.marks
    const on = ayah === m.active
    seg.classList.toggle('on', on)
    seg.classList.toggle('joined', !on && !!m.group && ayah >= m.group.from && ayah <= m.group.to)
    seg.classList.toggle('out', !!m.range && (ayah < m.range.from || ayah > m.range.to))
  }
  mark(m: Marks) {
    const rangeMoved = m.range?.from !== this.marks.range?.from || m.range?.to !== this.marks.range?.to
    const old = this.marks
    this.marks = m
    if (rangeMoved) { for (const [a, list] of this.segs) for (const s of list) this.paint(s, a); return }
    const touch = (r: Range | null, one: number | null) => { if (one !== null) this.segs.get(one)?.forEach((s) => this.paint(s, one)); if (r) for (let a = r.from; a <= r.to; a++) this.segs.get(a)?.forEach((s) => this.paint(s, a)) }
    touch(old.group, old.active); touch(m.group, m.active)
  }

  private wanted: [ayah: number, why: 'follow' | 'back' | 'open'] | null = null
  /**
   * Brings an ayah into view. 'follow' goes along with the recitation and waits while the reader is
   * scrolling, 'back' comes to it at once, and 'open' is the reader opening a place, set higher on screen.
   */
  reveal(ayah: number, why: 'follow' | 'back' | 'open') {
    if (why === 'follow' && performance.now() - this.touched < 3500) return
    const page = pageOf(ayah), auto = why !== 'open'
    if (this.slotOf(page) !== this.index) { const far = Math.abs(this.slotOf(page) - this.index) > 2; this.jump(page, !far, auto); this.hooks.onPage(page) }
    this.auto = auto
    const mover = this.mover(page)
    if (!mover) return
    const seg = this.segs.get(ayah)?.[0]
    if (!seg) { this.wanted = [ayah, why]; return }
    const box = mover.getBoundingClientRect(), r = seg.getBoundingClientRect()
    const y = r.top - box.top, h = box.height
    if (why === 'open' || y < 84 || y > h * 0.62) mover.scrollTo({ top: Math.max(0, mover.scrollTop + y - h * 0.3), behavior: 'smooth' })
  }

  /** Shows or hides the words of a page, or of every drawn page, to match what the reader has uncovered. */
  veil(page?: number) {
    for (const [p, list] of this.words) {
      if (page !== undefined && p !== page) continue
      const shown = this.hooks.shown(p)
      list.forEach((w, i) => { w.classList.toggle('h', !!shown && !shown[i]); w.classList.remove('part'); w.style.transition = '' })
    }
  }
  /** Peels the cover off some words, one after the other the way they are read. Under a finger there is nothing to wait for. */
  uncover(page: number, from: number, to: number, atOnce = false) {
    const list = this.words.get(page)?.slice(from, to) ?? []
    const step = Math.min(40, 420 / list.length)
    list.forEach((w, i) => { w.style.transition = atOnce ? 'none' : ''; if (!atOnce && list.length > 1) w.style.transitionDelay = `${Math.round(i * step)}ms`; w.classList.remove('h', 'part') })
  }
  /** Shows part of one word, from its beginning. 0 covers it again. */
  part(page: number, word: number, share: number) {
    const w = this.words.get(page)?.[word]
    if (!w) return
    w.classList.toggle('part', share > 0)
    w.style.setProperty('--cut', `${share * 100}%`)
  }
  widths(page: number, from: number, to: number) { return (this.words.get(page) ?? []).slice(from, to).map((w) => w.getBoundingClientRect().width) }
  /** Keeps the word the reader is at in the comfortable part of the screen. */
  keep(page: number, word: number) {
    if (this.slotOf(page) !== this.index) this.go(page)
    const w = this.words.get(page)?.[word], mover = this.mover(page)
    if (!mover || !w) return
    const box = mover.getBoundingClientRect(), y = w.getBoundingClientRect().top - box.top
    if (y < 96 || y > box.height * 0.6) mover.scrollTo({ top: Math.max(0, mover.scrollTop + y - box.height * 0.3), behavior: 'smooth' })
  }

  private onClick = (e: MouseEvent) => {
    const seg = (e.target as HTMLElement).closest<HTMLElement>('.ay')
    if (!seg) return
    const rects = [...seg.getClientRects()]
    this.hooks.onTap(+seg.dataset.a!, rects.find((r) => e.clientY >= r.top && e.clientY <= r.bottom) ?? rects[0], !!(e.target as HTMLElement).closest('.w.h'))
  }
}
