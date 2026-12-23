import { createMemo, createSignal, onCleanup, Show } from 'solid-js'
import { Icon, Rosette, Sheet } from './ui'
import { closeSheet, goHome, openReader, openSheet } from './nav'
import { cursor, finished, reciter, setFinished, silence, skipBack, skipNext, status, stop, timesTable, toggle } from '../core/player'
import { measure, unitAt, type Plan } from '../core/plan'
import { ayahInSurah, AYAH_TOTAL, pageOf, rangeOf, type Scope } from '../core/quran'
import { comeBack, play, resume } from './passage'
import { plan, speed } from '../core/store'
import { count, duration, num, seconds } from '../core/format'
import { place, planPhrase, rangeTitle, THE } from '../core/words'

/** Runs down with the silence. Text once a second, so it costs nothing. */
export function Countdown(p: { ms: number }) {
  const [left, setLeft] = createSignal(Math.ceil(p.ms / 1000))
  const t = setInterval(() => { if (status() === 'playing') setLeft((n) => Math.max(1, n - 1)) }, 1000)
  onCleanup(() => clearInterval(t))
  return <>{seconds(left())}</>
}

export function PlayerSheet() {
  const unit = createMemo(() => { const c = cursor(); return c ? unitAt(plan(), c) : null })
  const total = createMemo(() => { const c = cursor(); return measure(plan(), timesTable(), speed(), c ?? undefined) })
  const roundPart = () => { const m = total(), r = m.round || 1; return Math.min(1, Math.max(0, (m.done - ((cursor()?.round ?? 1) - 1) * r) / r)) }
  const left = () => { const m = total(); return plan().rounds ? `باقٍ ${duration(m.all - m.done)}` : 'حتى توقفها' }
  const label = () => { const u = unit()!; return u.last > u.first ? `${num(ayahInSurah(u.first))} إلى ${num(ayahInSurah(u.last))}` : num(ayahInSurah(u.first)) }
  return (
    <Sheet title={rangeTitle(plan().scope, plan().range)} onClose={closeSheet} short>
      <Show when={cursor() && unit()} fallback={<p class="none">توقفت المراجعة</p>}>
        <div class="now">
          <Rosette n={unit()!.times} done={cursor()!.rep - (silence() ? 0 : 1)} size={208} join={unit()!.kind === 'link'}><Show when={label()} keyed>{(t) => <span class="pop" style={{ 'font-size': t.length > 4 ? '26px' : '52px' }}>{t}</span>}</Show></Rosette>
          <h3>{place(cursor()!.at)}</h3>
          <p>
            <Show when={silence()} keyed fallback={<>{unit()!.kind === 'link' ? 'معًا، ' : ''}المرة {num(cursor()!.rep)} من {num(unit()!.times)}</>}>{(s) => <>سكتة، <Countdown ms={s.ms} /></>}</Show>
          </p>
          <div class="transport" dir="ltr">
            <button type="button" class="press" aria-label="السابق" onClick={skipBack}><Icon name="back" size={26} solid /></button>
            <button type="button" class="main press" aria-label={status() === 'playing' ? 'إيقاف مؤقت' : 'تشغيل'} onClick={toggle}><Show when={status() === 'playing' || status() === 'loading'} fallback={<span class="pop"><Icon name={status() === 'offline' ? 'offline' : 'play'} size={32} solid={status() !== 'offline'} /></span>}><span class="pop"><Icon name="pause" size={32} solid /></span></Show></button>
            <button type="button" class="press" aria-label="التالي" onClick={skipNext}><Icon name="next" size={26} solid /></button>
          </div>
          <div class="meter"><i style={{ transform: `scaleX(${roundPart()})` }} /></div>
          <div class="meta"><span>{plan().rounds === 1 ? THE[plan().scope] + ' مرة واحدة' : `الدورة ${num(cursor()!.round)}${plan().rounds ? ` من ${num(plan().rounds)}` : ''}`}</span><span>{left()}</span></div>
        </div>
        <div class="group spaced">
          <button type="button" class="row" onClick={() => openSheet('repeat')}><Icon name="repeat" /><span class="grow"><span class="t">التكرار</span><span class="s">{planPhrase(plan())}</span></span><Icon name="left" size={18} /></button>
          <button type="button" class="row" onClick={() => openSheet('reciters')}><Icon name="voice" /><span class="grow"><span class="t">{reciter().name}</span><span class="s">{reciter().style}</span></span><Icon name="left" size={18} /></button>
          <button type="button" class="row" onClick={() => { const c = cursor(); if (c) { openReader(pageOf(c.at), c.at); comeBack() } }}><Icon name="book" /><span class="grow t">افتح المصحف عند الآية</span><Icon name="left" size={18} /></button>
          <button type="button" class="row" onClick={() => { stop(); closeSheet() }}><Icon name="stop" /><span class="grow"><span class="t">إنهاء المراجعة</span><span class="s">يُحفظ موضعك لتكمل منه</span></span></button>
        </div>
      </Show>
    </Sheet>
  )
}

/** Shown when a passage is done to the last repeat. */
export function Done() {
  const f = () => finished()!
  const after = (): Plan | null => {
    const p = f().plan, a = p.range.to + 1
    if (a >= AYAH_TOTAL) return null
    const scope = (p.scope === 'custom' ? 'page' : p.scope) as Exclude<Scope, 'custom'>
    return { ...p, scope, range: rangeOf(scope, a) }
  }
  const plays = () => { const p = f().plan; return measure(p, null, 1).plays * Math.max(1, p.rounds) }
  const [lit, setLit] = createSignal(0)
  const t = setInterval(() => { if (setLit(lit() + 1) >= 12) clearInterval(t) }, 70)
  onCleanup(() => clearInterval(t))
  return (
    <section class="done" role="dialog" aria-modal="true" aria-label="تمّت المراجعة">
      <img src={`${import.meta.env.BASE_URL}img/done.webp`} alt="" width="860" height="860" />
      <div class="over">
        <Rosette n={12} done={lit()} size={136}><Icon name="check" size={44} /></Rosette>
        <h2>أتممت {rangeTitle(f().plan.scope, f().plan.range)}</h2>
        <p>{count(plays(), ['تلاوة واحدة', 'تلاوتان', 'تلاوات', 'تلاوة'])}{f().ms > 60_000 ? ` في ${duration(f().ms)}` : ''}</p>
        <Show when={after()}>{(p) => <button type="button" class="btn press" onClick={() => { const q = p(); openReader(pageOf(q.range.from)); resume(q) }}>راجع {rangeTitle(p().scope, p().range)}</button>}</Show>
        <button type="button" class="btn quiet press" onClick={() => play(f().plan)}>أعد {THE[f().plan.scope]}</button>
        <button type="button" class="link press" onClick={() => { setFinished(null); goHome() }}>إلى الرئيسية</button>
      </div>
    </section>
  )
}
