import { Show } from 'solid-js'
import { Icon, Rosette, toast } from './ui'
import { openReader, openSheet, route } from './nav'
import { away, comeBack, live, planFor, playShown, settle, shownPage } from './passage'
import { cursor, silence, status, toggle } from '../core/player'
import { unitAt } from '../core/plan'
import { plan } from '../core/store'
import { ayahInSurah, pageOf } from '../core/quran'
import { num, seconds } from '../core/format'
import { place, planShort, rangeTitle } from '../core/words'
import { nextAyah, veiled } from './veil'
import VeilControl, { UndoButton } from './VeilControl'

/** Three pieces in a row, like the reference: a round button, a wide field, a round button. */
export default function Dock() {
  const idle = () => planFor(shownPage())
  const sounding = () => status() === 'playing' || status() === 'loading'
  const unit = () => { const c = cursor(); return c ? unitAt(plan(), c) : null }
  const line2 = () => {
    if (status() === 'offline') return 'لا يوجد اتصال، يكمل عند عودته'
    const s = silence()
    if (s) return `سكتة ${seconds(Math.max(1, Math.round(s.ms / 1000)))}`
    const c = cursor(), u = unit()
    if (!c || !u) return ''
    const joined = u.kind === 'link' ? `معًا ${num(ayahInSurah(u.first))} إلى ${num(ayahInSurah(u.last))}، ` : ''
    return `${joined}المرة ${num(c.rep)} من ${num(u.times)}`
  }
  const play = () => {
    if (live()) return toggle()
    if (!navigator.onLine) toast('بلا إنترنت، يعمل ما سبق حفظه فقط')
    playShown(veiled() ? nextAyah() : undefined)
  }
  /** While the reciter reads, the text comes back by itself and the dock tells where he is. */
  const uncovering = () => veiled() && !sounding()
  const openPill = () => { if (live()) openSheet('player'); else { settle(); openSheet('repeat') } }
  const here = () => { const p = idle(); return p.range.from === plan().range.from && p.range.to === plan().range.to ? 'شغّل من هنا' : `شغّل ${rangeTitle(p.scope, p.range)}` }
  return (
    <>
      <div class="fade-bottom" />
      <Show when={away()}>
        <div class="apart">
          <Show when={live()}><button type="button" class="glass press" onClick={() => playShown()}><Icon name="play" size={16} solid /><span>{here()}</span></button></Show>
          <button type="button" class="glass press" onClick={comeBack}><Icon name="voice" size={18} /><span>ارجع إلى {place(cursor()!.at)}</span></button>
        </div>
      </Show>
      <div class="dock">
        <Show when={!uncovering()} fallback={<><UndoButton /><VeilControl /></>}>
        <button type="button" class="fab glass press" aria-label="إعدادات التكرار" onClick={() => { settle(); openSheet('repeat') }}><Icon name="settings" /></button>
        <button type="button" class="pill glass press" onClick={openPill}>
          <Show when={live() && unit()} fallback={<span class="txt"><b>{rangeTitle(idle().scope, idle().range)}</b><small>{planShort(idle())}</small></span>}>
            <Rosette n={unit()!.times} done={cursor()!.rep - (silence() ? 0 : 1)} size={44} join={unit()!.kind === 'link'}>{num(ayahInSurah(cursor()!.at))}</Rosette>
            <span class="txt"><b>{place(cursor()!.at)}</b><small>{line2()}</small></span>
          </Show>
          <Show when={live() && silence()} keyed>{(s) => <i class="hush" classList={{ held: status() === 'paused' }} style={{ 'animation-duration': `${s.ms}ms` }} />}</Show>
        </button>
        </Show>
        <button type="button" class="fab play press" classList={{ busy: status() === 'loading' }} aria-label={sounding() ? 'إيقاف مؤقت' : 'تشغيل'} onClick={play}>
          <Show when={sounding()} fallback={<span class="pop"><Icon name={live() && status() === 'offline' ? 'offline' : 'play'} size={22} solid={!(live() && status() === 'offline')} /></span>}><span class="pop"><Icon name="pause" size={22} solid /></span></Show>
        </button>
        <Show when={live() && route().name === 'home'}><button type="button" class="sr" onClick={() => openReader(pageOf(cursor()!.at), cursor()!.at)}>افتح المصحف</button></Show>
      </div>
    </>
  )
}
