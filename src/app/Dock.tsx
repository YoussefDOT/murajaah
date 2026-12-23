import { Show } from 'solid-js'
import { Icon, Rosette, toast } from './ui'
import { openReader, openSheet, route } from './nav'
import { planFor, playShown, shownPage } from './Reader'
import { active, cursor, setPlan, silence, status, toggle } from '../core/player'
import { unitAt } from '../core/plan'
import { plan } from '../core/store'
import { ayahInSurah, pageOf } from '../core/quran'
import { num, seconds } from '../core/format'
import { place, planShort, rangeTitle } from '../core/words'

/** Three pieces in a row, like the reference: a round button, a wide field, a round button. */
export default function Dock() {
  const idle = () => planFor(shownPage())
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
    if (active()) return toggle()
    if (!navigator.onLine) toast('بلا إنترنت، يعمل ما سبق حفظه فقط')
    playShown()
  }
  const openPill = () => { if (active()) openSheet('player'); else { setPlan(idle()); openSheet('repeat') } }
  return (
    <>
      <div class="fade-bottom" />
      <div class="dock">
        <button type="button" class="fab glass press" aria-label="إعدادات التكرار" onClick={() => { if (!active()) setPlan(idle()); openSheet('repeat') }}><Icon name="settings" /></button>
        <button type="button" class="pill glass press" onClick={openPill}>
          <Show when={active() && unit()} fallback={<span class="txt"><b>{rangeTitle(idle().scope, idle().range)}</b><small>{planShort(idle())}</small></span>}>
            <Rosette n={unit()!.times} done={cursor()!.rep - (silence() ? 0 : 1)} size={44} join={unit()!.kind === 'link'}>{num(ayahInSurah(cursor()!.at))}</Rosette>
            <span class="txt"><b>{place(cursor()!.at)}</b><small>{line2()}</small></span>
          </Show>
          <Show when={silence()} keyed>{(s) => <i class="hush" classList={{ held: status() === 'paused' }} style={{ 'animation-duration': `${s.ms}ms` }} />}</Show>
        </button>
        <button type="button" class="fab play press" classList={{ busy: status() === 'loading' }} aria-label={status() === 'playing' || status() === 'loading' ? 'إيقاف مؤقت' : 'تشغيل'} onClick={play}>
          <Show when={status() === 'playing' || status() === 'loading'} fallback={<span class="pop"><Icon name={status() === 'offline' ? 'offline' : 'play'} size={22} solid={status() !== 'offline'} /></span>}><span class="pop"><Icon name="pause" size={22} solid /></span></Show>
        </button>
        <Show when={active() && route().name === 'home'}><button type="button" class="sr" onClick={() => openReader(pageOf(cursor()!.at), cursor()!.at)}>افتح المصحف</button></Show>
      </div>
    </>
  )
}
