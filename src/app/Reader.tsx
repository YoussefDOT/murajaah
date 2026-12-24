import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { Mushaf } from './mushaf'
import { Fab, Icon, toast } from './ui'
import { goHome, openSheet, route, setIndexMode, sheet } from './nav'
import { juzOf, PAGE_START, pageOf, rangeOf, surahOf, SURAHS, type Range } from '../core/quran'
import { startAt, unitAt, type Plan } from '../core/plan'
import { active, cursor, goTo, setPlan, silence, status, toggle } from '../core/player'
import { edge, lastPage, plan, setLastPage, view } from '../core/store'
import { away, comeBack, following, live, planFor, play, playShown, recall, sees, setFollowing, setSeen, settle, setShownPage, shownPage } from './passage'
import { attach, nextAyah, peek, shownOf, veil, veiled, veilFrom } from './veil'
import { num } from '../core/format'
import { place, rangeSpan } from '../core/words'

/** Width of the ayah menu. The styles use the same number. */
const WIDE = () => Math.min(344, innerWidth - 32)

export default function Reader() {
  let scroller!: HTMLDivElement, stage!: HTMLDivElement
  let mushaf: Mushaf | undefined
  const [picked, setPicked] = createSignal<{ ayah: number; at: DOMRect } | null>(null)
  const target = createMemo(() => (live() ? plan() : planFor(shownPage())))

  const note = (p: number) => { setShownPage(p); setLastPage(p) }
  const first = route()
  onMount(() => {
    const page = first.name === 'reader' ? first.page : lastPage()
    note(page)
    // Another page than the one being recited: leave the reader there.
    setFollowing(!!cursor() && pageOf(cursor()!.at) === page)
    mushaf = new Mushaf(scroller, stage, view(), page, {
      onPage: note,
      onSee: (a, b, byItself) => {
        setSeen([a, b])
        const c = cursor()
        if (c) { if (sees(pageOf(c.at))) setFollowing(true); else if (!byItself) setFollowing(false) }
      },
      onMove: () => { if (picked()) setPicked(null) },
      onTap: (ayah, at, hidden) => { if (hidden) { setPicked(null); peek(ayah) } else setPicked(picked()?.ayah === ayah ? null : { ayah, at }) },
      shown: shownOf,
    })
    attach(mushaf)
    if (first.name === 'reader' && first.ayah !== undefined) mushaf.reveal(first.ayah, 'open')
    const key = (e: KeyboardEvent) => {
      if (sheet() || (e.target as HTMLElement).closest('input,select')) return
      if (e.key === 'ArrowLeft') mushaf?.turn(1)
      else if (e.key === 'ArrowRight') mushaf?.turn(-1)
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); live() ? toggle() : playShown(veiled() ? nextAyah() : undefined) }
      else if (e.key === 'Escape') setPicked(null)
    }
    // A mouse wheel turns pages when they are laid side by side.
    let wheel = 0
    const onWheel = (e: WheelEvent) => { if (view() !== 'pages' || mushaf?.tall || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; e.preventDefault(); if (performance.now() - wheel < 420 || Math.abs(e.deltaY) < 12) return; wheel = performance.now(); mushaf?.turn(e.deltaY > 0 ? 1 : -1) }
    // Pressing anywhere else puts the ayah menu away.
    const away = (e: PointerEvent) => { if (picked() && !(e.target as HTMLElement).closest('.bubble, .ay')) setPicked(null) }
    addEventListener('keydown', key)
    addEventListener('pointerdown', away, true)
    scroller.addEventListener('wheel', onWheel, { passive: false })
    onCleanup(() => { removeEventListener('keydown', key); removeEventListener('pointerdown', away, true); veil(false); attach(undefined); mushaf?.destroy() })
  })
  createEffect(on(route, (r) => { if (r.name === 'reader') { if (r.ayah !== undefined) mushaf?.reveal(r.ayah, 'open'); else mushaf?.jump(r.page); note(r.page) } }, { defer: true }))
  createEffect(on([sheet, active], () => setPicked(null), { defer: true }))
  createEffect(on(view, (v) => mushaf?.setMode(v), { defer: true }))
  createEffect(() => {
    const c = cursor(), p = active() ? plan() : target()
    let group: Range | null = null
    if (c) { const u = unitAt(p, c); if (u.last > u.first) group = { from: u.first, to: u.last } }
    const off = away(), one = picked()?.ayah ?? null
    mushaf?.mark({ active: c && !(off && one !== null) ? c.at : one, group, range: off ? null : active() || p.scope === 'custom' ? p.range : null })
  })
  createEffect(on(() => cursor()?.at, (at) => {
    if (at === undefined) return
    if (sees(pageOf(at))) setFollowing(true) // the recitation has come to this page
    if (following()) mushaf?.reveal(at, 'follow')
  }, { defer: true }))
  createEffect(on(recall, () => { const c = cursor(); if (c) mushaf?.reveal(c.at, 'back') }, { defer: true }))

  const playFrom = (a: number) => {
    setPicked(null)
    const p = plan()
    if (a < p.range.from || a > p.range.to) { const q: Plan = { ...p, scope: 'page', range: rangeOf('page', a) }; play(q, startAt(q, a)) }
    else if (active()) { goTo(a); comeBack() }
    else play(p, startAt(p, a))
  }
  const repeatOne = (a: number) => { setPicked(null); play({ ...plan(), scope: 'custom', range: { from: a, to: a } }) }
  const bound = (end: 'from' | 'to', a: number) => {
    setPicked(null)
    settle()
    const r = target().range
    const range = end === 'from' ? { from: a, to: a > r.to ? rangeOf('page', a).to : r.to } : { from: a < r.from ? rangeOf('page', a).from : r.from, to: a }
    setPlan({ ...plan(), scope: 'custom', range })
    toast(rangeSpan(range))
  }
  const hideFrom = (a: number) => { setPicked(null); veilFrom(a) }
  const heading = () => {
    const a = PAGE_START[shownPage() - 1], c = cursor()
    // While a surah of this page is being recited, name that one.
    const s = c && c.at >= a && c.at < (PAGE_START[shownPage()] ?? 6236) ? surahOf(c.at) : SURAHS.find((x) => x.page === shownPage()) ?? surahOf(a)
    return `${s.name}، الجزء ${num(juzOf(a))}`
  }

  return (
    <main class="screen reader" classList={{ hiding: veiled(), edged: edge() }}>
      <div ref={scroller} class="scroller mushaf" tabIndex={-1}><div ref={stage} class="stage" /></div>
      <div class="fade-top" />
      <div class="corner start"><Fab icon="right" label="الرئيسية" onClick={goHome} /></div>
      <button type="button" class="where press" onClick={() => { setIndexMode('surah'); openSheet('index') }}>{heading()}</button>
      <div class="corner end">
        <Fab icon="view" label="شكل المصحف وإخفاء النص" onClick={() => { setPicked(null); openSheet('view') }} />
        <Fab icon={veiled() ? 'eyeOff' : 'eye'} on={veiled()} label={veiled() ? 'إظهار النص' : 'إخفاء النص لاختبار الحفظ'} onClick={() => { setPicked(null); veil(!veiled()) }} />
      </div>
      <Show when={view() === 'pages'}>
        <button type="button" class="turn next glass press" aria-label="الوجه التالي" onClick={() => mushaf?.turn(1)}><Icon name="left" /></button>
        <button type="button" class="turn prev glass press" aria-label="الوجه السابق" onClick={() => mushaf?.turn(-1)}><Icon name="right" /></button>
      </Show>
      <Show when={picked()} keyed>{(p) => {
        const above = p.at.top > 250
        const x = Math.min(innerWidth - 16 - WIDE(), Math.max(16, p.at.left + p.at.width / 2 - WIDE() / 2))
        return (
          <div class="bubble glass" role="menu" aria-label={place(p.ayah)} style={{ left: `${x}px`, top: above ? `${p.at.top - 12}px` : `${p.at.bottom + 12}px`, '--ty': above ? '-100%' : '0%', 'transform-origin': `${p.at.left + p.at.width / 2 - x}px ${above ? '100%' : '0%'}` }}>
            <p>{place(p.ayah)}</p>
            <div>
              <button type="button" role="menuitem" class="press" onClick={() => hideFrom(p.ayah)}><Icon name="eyeOff" />أخفِ منها</button>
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
