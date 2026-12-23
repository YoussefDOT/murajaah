import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { Mushaf } from './mushaf'
import { Fab, Icon, toast } from './ui'
import { goHome, openSheet, route, setIndexMode, sheet } from './nav'
import { juzOf, PAGE_START, pageOf, rangeOf, surahOf, SURAHS, type Range } from '../core/quran'
import { startAt, unitAt, type Plan } from '../core/plan'
import { active, cursor, goTo, setPlan, silence, start, status, toggle } from '../core/player'
import { lastPage, plan, sessionFor, setLastPage, view } from '../core/store'
import { num } from '../core/format'
import { place, rangeSpan } from '../core/words'

/** The passage the play button would start: the user's plan, moved to the page on screen. */
export function planFor(page: number): Plan {
  const p = plan()
  const first = PAGE_START[page - 1], last = (PAGE_START[page] ?? 6236) - 1
  if (p.scope === 'custom') return p.range.from <= last && p.range.to >= first ? p : { ...p, scope: 'page', range: rangeOf('page', first) }
  if (p.range.from <= last && p.range.to >= first) return p
  const opening = p.scope === 'surah' && SURAHS.find((s) => s.start >= first && s.start <= last)
  return { ...p, range: rangeOf(p.scope, opening ? opening.start : first) }
}
/** Plays what is on screen: picks up a review that stands on this page, otherwise starts at its first ayah. */
export function playShown() {
  const page = shownPage(), p = planFor(page)
  const s = sessionFor(p)
  if (s && pageOf(s.cursor.at) === page) start(p, s.cursor)
  else start(p, startAt(p, PAGE_START[page - 1]))
}
export const [shownPage, setShownPage] = createSignal(lastPage())

export default function Reader() {
  let scroller!: HTMLDivElement, stage!: HTMLDivElement
  let mushaf: Mushaf | undefined
  const [hidden, setHidden] = createSignal(false)
  const [picked, setPicked] = createSignal<{ ayah: number; at: DOMRect } | null>(null)
  const target = createMemo(() => (active() ? plan() : planFor(shownPage())))

  const seen = (p: number) => { setShownPage(p); setLastPage(p) }
  const first = route()
  onMount(() => {
    const page = first.name === 'reader' ? first.page : lastPage()
    seen(page)
    mushaf = new Mushaf(scroller, stage, view(), page, {
      onPage: seen,
      onMove: () => { if (picked()) setPicked(null) },
      onTap: (ayah, at) => { if (hidden()) mushaf?.peek(ayah); else setPicked(picked()?.ayah === ayah ? null : { ayah, at }) },
    })
    if (first.name === 'reader' && first.ayah !== undefined) mushaf.reveal(first.ayah, true)
    const key = (e: KeyboardEvent) => {
      if (sheet() || (e.target as HTMLElement).closest('input,select')) return
      if (e.key === 'ArrowLeft') mushaf?.turn(1)
      else if (e.key === 'ArrowRight') mushaf?.turn(-1)
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); active() ? toggle() : playShown() }
      else if (e.key === 'Escape') setPicked(null)
    }
    // A mouse wheel turns pages when they are laid side by side.
    let wheel = 0
    const onWheel = (e: WheelEvent) => { if (view() !== 'pages' || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; e.preventDefault(); if (performance.now() - wheel < 420 || Math.abs(e.deltaY) < 12) return; wheel = performance.now(); mushaf?.turn(e.deltaY > 0 ? 1 : -1) }
    // Pressing anywhere else puts the ayah menu away.
    const away = (e: PointerEvent) => { if (picked() && !(e.target as HTMLElement).closest('.bubble, .ay')) setPicked(null) }
    addEventListener('keydown', key)
    addEventListener('pointerdown', away, true)
    scroller.addEventListener('wheel', onWheel, { passive: false })
    onCleanup(() => { removeEventListener('keydown', key); removeEventListener('pointerdown', away, true); mushaf?.destroy() })
  })
  createEffect(on(route, (r) => { if (r.name === 'reader') { if (r.ayah !== undefined) mushaf?.reveal(r.ayah, true); else mushaf?.jump(r.page); seen(r.page) } }, { defer: true }))
  createEffect(on([sheet, active], () => setPicked(null), { defer: true }))
  createEffect(on(view, (v) => mushaf?.setMode(v), { defer: true }))
  createEffect(() => {
    const c = cursor(), p = target()
    let group: Range | null = null
    if (c) { const u = unitAt(p, c); if (u.last > u.first) group = { from: u.first, to: u.last } }
    mushaf?.mark({ active: c ? c.at : (picked()?.ayah ?? null), group, range: active() || p.scope === 'custom' ? p.range : null })
  })
  createEffect(on(() => cursor()?.at, (at) => { if (at !== undefined) mushaf?.reveal(at) }))

  const playFrom = (a: number) => {
    setPicked(null)
    const p = plan()
    if (a < p.range.from || a > p.range.to) { const q: Plan = { ...p, scope: 'page', range: rangeOf('page', a) }; start(q, startAt(q, a)) }
    else if (active()) goTo(a)
    else start(p, startAt(p, a))
  }
  const repeatOne = (a: number) => { setPicked(null); start({ ...plan(), scope: 'custom', range: { from: a, to: a } }) }
  const bound = (end: 'from' | 'to', a: number) => {
    setPicked(null)
    const r = target().range
    const range = end === 'from' ? { from: a, to: a > r.to ? rangeOf('page', a).to : r.to } : { from: a < r.from ? rangeOf('page', a).from : r.from, to: a }
    setPlan({ ...plan(), scope: 'custom', range })
    toast(rangeSpan(range))
  }
  const heading = () => {
    const a = PAGE_START[shownPage() - 1], c = cursor()
    // While a surah of this page is being recited, name that one.
    const s = c && c.at >= a && c.at < (PAGE_START[shownPage()] ?? 6236) ? surahOf(c.at) : SURAHS.find((x) => x.page === shownPage()) ?? surahOf(a)
    return `${s.name}، الجزء ${num(juzOf(a))}`
  }

  return (
    <main class="screen reader" classList={{ hiding: hidden() }}>
      <div ref={scroller} class="scroller mushaf" tabIndex={-1}><div ref={stage} class="stage" /></div>
      <div class="fade-top" />
      <div class="corner start"><Fab icon="right" label="الرئيسية" onClick={goHome} /></div>
      <button type="button" class="where press" onClick={() => { setIndexMode('surah'); openSheet('index') }}>{heading()}</button>
      <div class="corner end"><Fab icon={hidden() ? 'eyeOff' : 'eye'} on={hidden()} label={hidden() ? 'إظهار النص' : 'إخفاء النص لاختبار الحفظ'} onClick={() => { setPicked(null); setHidden(!hidden()); toast(hidden() ? 'النص مخفي، المس آية لتراها' : 'ظهر النص') }} /></div>
      <Show when={view() === 'pages'}>
        <button type="button" class="turn next glass press" aria-label="الوجه التالي" onClick={() => mushaf?.turn(1)}><Icon name="left" /></button>
        <button type="button" class="turn prev glass press" aria-label="الوجه السابق" onClick={() => mushaf?.turn(-1)}><Icon name="right" /></button>
      </Show>
      <Show when={picked()} keyed>{(p) => {
        const above = p.at.top > 250
        const x = Math.min(innerWidth - 16 - 292, Math.max(16, p.at.left + p.at.width / 2 - 146))
        return (
          <div class="bubble glass" role="menu" aria-label={place(p.ayah)} style={{ left: `${x}px`, top: above ? `${p.at.top - 12}px` : `${p.at.bottom + 12}px`, '--ty': above ? '-100%' : '0%', 'transform-origin': `${p.at.left + p.at.width / 2 - x}px ${above ? '100%' : '0%'}` }}>
            <p>{place(p.ayah)}</p>
            <div>
              <button type="button" role="menuitem" class="press" onClick={() => playFrom(p.ayah)}><Icon name="play" solid />من هنا</button>
              <button type="button" role="menuitem" class="press" onClick={() => repeatOne(p.ayah)}><Icon name="repeat" />كرّرها</button>
              <button type="button" role="menuitem" class="press" onClick={() => bound('from', p.ayah)}><Icon name="to" />البداية</button>
              <button type="button" role="menuitem" class="press" onClick={() => bound('to', p.ayah)}><Icon name="from" />النهاية</button>
            </div>
          </div>
        )
      }}</Show>
      <span class="sr" aria-live="polite">{status() === 'playing' && !silence() && cursor() ? place(cursor()!.at) : ''}</span>
    </main>
  )
}
