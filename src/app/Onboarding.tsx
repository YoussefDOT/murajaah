import { createMemo, createResource, createSignal, For, Show } from 'solid-js'
import { Icon } from './ui'
import { ReciterList } from './Reciters'
import { Strip } from './Repeat'
import { syncTimes, setPlan } from '../core/player'
import { jobKey, jobs, saveRange, sizeOf } from '../core/audio-store'
import { rangeOf, reciterById, RECITERS, SURAHS, type Scope } from '../core/quran'
import { PRESETS, presetOf, type PresetId } from '../core/plan'
import { plan, reciterId, setOnboarded, setReciterId } from '../core/store'
import { megabytes, num } from '../core/format'
import { PRESET_TEXT } from '../core/words'

const STEPS = [
  { photo: 'dome', title: 'بصوت من تراجع؟', text: 'المس التشغيل لتسمع عينة. ويمكنك تغيير القارئ متى شئت' },
  { photo: 'court', title: 'كيف تكرر؟', text: 'هذه بداية فقط، فكل عدد وكل سكتة تضبطها كما تريد' },
  { photo: 'dawn', title: 'خذه معك دون إنترنت', text: 'المصحف يُحفظ على جهازك وحده، وبقيت التلاوة' },
]
const FIRST = ['husary', 'minshawi']
const amma = rangeOf('juz', 6235)

export default function Onboarding() {
  let pane!: HTMLDivElement
  const [step, setStep] = createSignal(0)
  // The steps share one scroll area, so each one has to start from its own top.
  const go = (n: number) => { setStep(n); pane.scrollTo(0, 0) }
  const [more, setMore] = createSignal(false)
  syncTimes()
  const list = createMemo(() => { const lead = RECITERS.filter((r) => FIRST.some((f) => r.id.startsWith(f))); return more() ? RECITERS : [...lead, ...RECITERS.filter((r) => !lead.includes(r))].slice(0, 6) })
  const [size] = createResource(() => (step() === 2 ? reciterId() : null), (id) => sizeOf(reciterById(id), amma.from, amma.to))
  const job = () => jobs().find((j) => j.key === jobKey(reciterId(), amma.from, amma.to))
  const sample = createMemo(() => ({ ...plan(), scope: 'surah' as Scope, range: rangeOf('surah', SURAHS[111].start) }))
  const next = () => { if (step() < 2) go(step() + 1); else setOnboarded(true) }
  return (
    <main class="screen onboard" data-step={step()}>
      <div class="shots" aria-hidden="true"><For each={STEPS}>{(s, i) => <img src={`${import.meta.env.BASE_URL}img/${s.photo}.webp`} classList={{ on: i() === step() }} alt="" decoding="async" />}</For></div>
      <div class="pane">
        <div ref={pane} class="scroller"><Show when={STEPS[step()]} keyed>{(s) => (
          <section class="step">
            <h1>{s.title}</h1>
            <p>{s.text}</p>
            <Show when={step() === 0}>
              <ReciterList list={list()} onPick={(r) => setReciterId(r.id)} />
              <Show when={!more()}><button type="button" class="btn quiet small press" onClick={() => setMore(true)}>كل القراء، وعددهم {num(RECITERS.length)}</button></Show>
            </Show>
            <Show when={step() === 1}>
              <ul class="voices">
                <For each={Object.keys(PRESETS) as PresetId[]}>{(id) => (
                  <li classList={{ on: presetOf(plan()) === id }}><button type="button" class="pick press" aria-pressed={presetOf(plan()) === id} onClick={() => setPlan({ ...plan(), ...PRESETS[id] })}>
                    <i class="tick"><Show when={presetOf(plan()) === id}><span class="pop"><Icon name="check" size={18} /></span></Show></i>
                    <span class="grow"><b>{PRESET_TEXT[id][0]}</b><small>{PRESET_TEXT[id][1]}</small></span>
                  </button></li>
                )}</For>
              </ul>
              <Strip plan={sample()} />
            </Show>
            <Show when={step() === 2}>
              <img class="book" src={`${import.meta.env.BASE_URL}img/mushaf.webp`} alt="" width="760" height="483" />
              <div class="offer"><span class="grow"><b>جزء عمّ</b><small>بصوت {reciterById(reciterId()).name}{size() ? `، ${megabytes(size()!)}` : ''}</small></span>
                <button type="button" class="btn small quiet press" disabled={!!job() && !job()!.failed} onClick={() => void saveRange(reciterById(reciterId()), amma.from, amma.to)}><Show when={job() && !job()!.failed} fallback={<><Icon name="download" />حمّل</>}>{num(job()!.done)} من {num(job()!.total)}</Show></button>
              </div>
              <p class="note">يكمل التحميل وأنت تتصفح. وما تسمعه يُحفظ وحده</p>
            </Show>
          </section>
        )}</Show></div>
        <div class="foot">
          <Show when={step()}><button type="button" class="fab glass press" aria-label="رجوع" onClick={() => go(step() - 1)}><Icon name="right" /></button></Show>
          <button type="button" class="btn press" onClick={next}>{step() === 2 ? 'افتح المصحف' : 'التالي'}</button>
          <span class="dots" role="img" aria-label={`الخطوة ${num(step() + 1)} من ٣`}><For each={STEPS}>{(_, i) => <i classList={{ on: i() === step() }} />}</For></span>
        </div>
      </div>
    </main>
  )
}
