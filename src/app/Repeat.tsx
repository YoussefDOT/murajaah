import { createMemo, createSignal, For, Show } from 'solid-js'
import { Icon, Rosette, Segmented, Sheet, Stepper } from './ui'
import { closeSheet, openReader, openSheet, route } from './nav'
import { active, cursor, applySpeed, reciter, setPlan, syncTimes, timesTable } from '../core/player'
import { hasLink, measure, presetOf, PRESETS, unitsOf, type Pause, type PauseSlot, type Plan, type PresetId } from '../core/plan'
import { ayahInSurah, pageOf, rangeOf, surahOf, SURAHS, type Scope } from '../core/quran'
import { resume } from './passage'
import { plan, setSpeed, speed } from '../core/store'
import { count, duration, num, seconds, times } from '../core/format'
import { PAUSE_TEXT, pausePhrase, PRESET_TEXT, rangeSpan, rangeTitle, SCOPES, THE, WHOLE } from '../core/words'

/** What will be heard, in order, drawn from the real plan. */
export function Strip(p: { plan: Plan; from?: number }) {
  const items = createMemo(() => {
    const q = p.plan, out: { kind: 'each' | 'link'; label: string; times: number; hush: string }[] = []
    const start = p.from ?? q.range.from
    for (let a = start; a <= q.range.to && out.length < 7; a++) {
      const us = unitsOf(q, a)
      us.forEach((u, i) => {
        const wait = u.kind === 'link' ? (q.pauses.beforeLink.kind !== 'none' ? q.pauses.beforeLink : q.pauses.ayahDone) : i === 0 && a > start ? (hasLink(q) && a > start + 1 ? q.pauses.afterLink : q.pauses.ayahDone) : null
        const f = num(ayahInSurah(u.first)), l = num(ayahInSurah(u.last))
        out.push({ kind: u.kind, label: u.first === u.last ? f : `${f}–${l}`, times: u.times, hush: wait && wait.kind !== 'none' ? (wait.kind === 'sec' ? num(wait.value) + ' ث' : 'بقدرها') : '' })
      })
    }
    return out
  })
  return (
    <div class="strip" role="img" aria-label="ترتيب ما ستسمعه">
      <For each={items()}>{(x) => (
        <>
          <Show when={x.hush}><span class="gap"><Icon name="timer" size={16} />{x.hush}</span></Show>
          <span class="unit"><Rosette n={x.times} done={x.times} size={64} join={x.kind === 'link'}><span style={{ 'font-size': x.label.length > 3 ? '13px' : '18px' }}>{x.label}</span></Rosette><small>{times(x.times)}</small></span>
        </>
      )}</For>
      <span class="unit rest"><small>وهكذا إلى آخر {THE[p.plan.scope]}</small></span>
    </div>
  )
}

const SECS = [3, 5, 10, 15, 30]
function PauseRow(p: { slot: PauseSlot }) {
  const [open, setOpen] = createSignal(false)
  const value = () => plan().pauses[p.slot]
  const set = (x: Pause) => setPlan({ ...plan(), pauses: { ...plan().pauses, [p.slot]: x } })
  const is = (k: string) => { const v = value(); return v.kind === 'none' ? k === 'none' : `${v.kind}${v.value}` === k }
  return (
    <div class="row-wrap">
      <button type="button" class="row" aria-expanded={open()} onClick={() => setOpen(!open())}>
        <span class="grow"><span class="t">{PAUSE_TEXT[p.slot][0]}</span><span class="s">{PAUSE_TEXT[p.slot][1]}</span></span>
        <span class="v" classList={{ set: value().kind !== 'none' }}>{pausePhrase(value())}</span>
      </button>
      <Show when={open()}>
        <div class="chips">
          <button type="button" class="chip press" aria-pressed={is('none')} onClick={() => set({ kind: 'none' })}>بلا سكتة</button>
          <button type="button" class="chip press" aria-pressed={is('ayah1')} onClick={() => set({ kind: 'ayah', value: 1 })}>بقدر التلاوة</button>
          <For each={SECS}>{(s) => <button type="button" class="chip press" aria-pressed={is('sec' + s)} onClick={() => set({ kind: 'sec', value: s })}>{seconds(s)}</button>}</For>
          <Stepper label="ثوانٍ" min={1} max={120} value={value().kind === 'sec' ? (value() as { value: number }).value : 10} format={seconds} onChange={(n) => set({ kind: 'sec', value: n })} />
        </div>
      </Show>
    </div>
  )
}

function Bound(p: { end: 'from' | 'to' }) {
  const ayah = () => plan().range[p.end]
  const set = (a: number) => {
    const r = { ...plan().range, [p.end]: a }
    if (r.from > r.to) { if (p.end === 'from') r.to = r.from; else r.from = r.to }
    setPlan({ ...plan(), scope: 'custom', range: r })
  }
  return (
    <div class="row">
      <span class="t">{p.end === 'from' ? 'من' : 'إلى'}</span>
      <label class="pick grow"><span class="sr">السورة</span>
        <select value={surahOf(ayah()).n} onChange={(e) => { const s = SURAHS[+e.currentTarget.value - 1]; set(p.end === 'from' ? s.start : s.start + s.count - 1) }}>
          <For each={SURAHS}>{(s) => <option value={s.n}>{num(s.n)} {s.name}</option>}</For>
        </select><Icon name="down" size={16} />
      </label>
      <Stepper label="الآية" min={1} max={surahOf(ayah()).count} value={ayahInSurah(ayah())} onChange={(n) => set(surahOf(ayah()).start + n - 1)} />
    </div>
  )
}

export default function RepeatSheet() {
  syncTimes()
  const [customLink, setCustomLink] = createSignal(plan().link.after > 0 || (typeof plan().link.before === 'number' && (plan().link.before as number) > 1))
  const edit = (x: Partial<Plan>) => setPlan({ ...plan(), ...x })
  const choose = (scope: Scope) => {
    const anchor = active() && cursor() ? cursor()!.at : plan().range.from
    edit({ scope, range: scope === 'custom' ? plan().range : rangeOf(scope, anchor) })
  }
  const move = (by: number) => {
    const p = plan(), scope = p.scope as Exclude<Scope, 'custom'>
    const a = by > 0 ? p.range.to + 1 : p.range.from - 1
    if (a >= 0 && a < 6236) edit({ range: rangeOf(scope, a) })
  }
  const linkMode = () => { const l = plan().link; return !hasLink(plan()) ? 'none' : customLink() ? 'custom' : l.before === 'page' ? 'page' : l.before === 1 && !l.after ? 'prev' : 'custom' }
  const setLink = (m: 'none' | 'prev' | 'page' | 'custom') => {
    const n = plan().link.times || 3
    setCustomLink(m === 'custom')
    edit({ link: m === 'none' ? { before: 0, after: 0, times: 0 } : m === 'prev' ? { before: 1, after: 0, times: n } : m === 'page' ? { before: 'page', after: 0, times: n } : { before: typeof plan().link.before === 'number' ? Math.max(1, plan().link.before as number) : 2, after: plan().link.after, times: n } })
  }
  const total = createMemo(() => measure(plan(), timesTable(), speed()))
  const go = () => {
    if (active()) return closeSheet()
    const p = plan()
    openReader(pageOf(p.range.from), undefined)
    resume(p)
  }
  return (
    <Sheet title="التكرار" onClose={closeSheet} foot={<>
      <p class="sum"><b>{duration(total().all)}</b><span>{plan().rounds ? count(total().plays * plan().rounds, ['تلاوة واحدة', 'تلاوتان', 'تلاوات', 'تلاوة']) : 'بلا نهاية'}</span></p>
      <button type="button" class="btn press" style={{ width: '100%' }} onClick={go}>{active() ? 'تم' : 'ابدأ المراجعة'}</button>
    </>}>
      <Segmented label="المقطع" options={SCOPES} value={plan().scope} onChange={choose} />
      <div class="group spaced">
        <Show when={plan().scope !== 'custom'} fallback={<><Bound end="from" /><Bound end="to" /></>}>
          <div class="row">
            <button type="button" class="nudge press" aria-label="السابق" onClick={() => move(-1)}><Icon name="right" /></button>
            <span class="grow center"><span class="t big">{rangeTitle(plan().scope, plan().range)}</span><span class="s">{rangeSpan(plan().range)}</span></span>
            <button type="button" class="nudge press" aria-label="التالي" onClick={() => move(1)}><Icon name="left" /></button>
          </div>
        </Show>
      </div>

      <h3 class="label">ما ستسمعه</h3>
      <Strip plan={plan()} />

      <h3 class="label">الطريقة</h3>
      <div class="presets">
        <For each={Object.keys(PRESETS) as PresetId[]}>{(id) => (
          <button type="button" class="preset press" aria-pressed={presetOf(plan()) === id} onClick={() => { setCustomLink(false); edit(PRESETS[id]) }}><b>{PRESET_TEXT[id][0]}</b><small>{PRESET_TEXT[id][1]}</small></button>
        )}</For>
      </div>

      <h3 class="label">العدد</h3>
      <div class="group">
        <div class="row"><span class="grow t">كل آية وحدها</span><Stepper label="كل آية وحدها" min={hasLink(plan()) ? 0 : 1} max={50} value={plan().each} format={(n) => (n ? times(n) : 'لا')} onChange={(each) => edit({ each })} /></div>
        <div class="row stack">
          <span class="t">ثم اربطها</span>
          <Segmented grid label="الربط" options={[['none', 'لا تربطها'], ['prev', 'بالتي قبلها'], ['page', 'من أول الوجه'], ['custom', 'بعدد أختاره']]} value={linkMode()} onChange={setLink} />
        </div>
        <Show when={linkMode() === 'custom'}>
          <div class="row"><span class="grow t">آيات قبلها</span><Stepper label="آيات قبلها" min={plan().link.after ? 0 : 1} max={20} value={typeof plan().link.before === 'number' ? (plan().link.before as number) : 1} onChange={(before) => edit({ link: { ...plan().link, before } })} /></div>
          <div class="row"><span class="grow t">آيات بعدها</span><Stepper label="آيات بعدها" min={plan().link.before ? 0 : 1} max={20} value={plan().link.after} onChange={(after) => edit({ link: { ...plan().link, after } })} /></div>
        </Show>
        <Show when={hasLink(plan())}>
          <div class="row"><span class="grow t">مرات الربط</span><Stepper label="مرات الربط" min={1} max={50} value={plan().link.times} format={times} onChange={(n) => edit({ link: { ...plan().link, times: n } })} /></div>
        </Show>
        <div class="row">
          <span class="grow t">{WHOLE(plan().scope)}</span>
          <button type="button" class="nudge press" classList={{ on: plan().rounds === 0 }} aria-pressed={plan().rounds === 0} aria-label="حتى أوقفه" title="حتى أوقفه" onClick={() => edit({ rounds: plan().rounds === 0 ? 5 : 0 })}><Icon name="infinity" /></button>
          <Show when={plan().rounds > 0} fallback={<span class="v set">حتى أوقفه</span>}><Stepper label={WHOLE(plan().scope)} min={1} max={99} value={plan().rounds} format={times} onChange={(rounds) => edit({ rounds })} /></Show>
        </div>
      </div>

      <h3 class="label">السكتات</h3>
      <div class="group">
        <PauseRow slot="repeat" />
        <PauseRow slot="ayahDone" />
        <Show when={hasLink(plan())}><PauseRow slot="beforeLink" /><PauseRow slot="afterLink" /></Show>
        <Show when={plan().rounds !== 1}><PauseRow slot="round" /></Show>
      </div>

      <h3 class="label">القارئ والسرعة</h3>
      <div class="group">
        <button type="button" class="row" onClick={() => openSheet('reciters')}><Icon name="voice" /><span class="grow"><span class="t">{reciter().name}</span><span class="s">{reciter().style}</span></span><Icon name="left" size={18} /></button>
        <div class="row"><span class="grow t">السرعة</span><Segmented label="السرعة" options={[[0.75, num('0.75')], [1, num(1)], [1.25, num('1.25')], [1.5, num('1.5')]]} value={speed()} onChange={(v) => { setSpeed(v); applySpeed() }} /></div>
      </div>
      <Show when={route().name === 'home'}><p class="note">الترتيب كما في مصحف المدينة، خمسة عشر سطرًا في الوجه.</p></Show>
    </Sheet>
  )
}
