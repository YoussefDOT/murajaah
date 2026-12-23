import { createMemo, For, Show } from 'solid-js'
import { Fab, Icon, Rosette, toast } from './ui'
import { openReader, openSheet, setIndexMode, type IndexMode } from './nav'
import Index from './Index'
import { Strip } from './Repeat'
import { active, cursor, setPlan, start, startOrResume, timesTable, toggle, status, syncTimes } from '../core/player'
import { hasLink, measure, PRESETS, type PresetId } from '../core/plan'
import { pageOf, rangeOf, type Scope } from '../core/quran'
import { forget, plan, sessions, type Session } from '../core/store'
import { duration, times } from '../core/format'
import { place, planShort, PRESET_TEXT, rangeSpan, rangeTitle } from '../core/words'

const base = import.meta.env.BASE_URL
const SCOPE_TILES: [IndexMode, string, string][] = [['page', 'وجه', '٦٠٤'], ['rub', 'ربع', '٢٤٠'], ['hizb', 'حزب', '٦٠'], ['juz', 'جزء', '٣٠'], ['surah', 'سورة', '١١٤']]
/** The photo follows the light outside: morning, midday, afternoon, night. */
const photo = () => { const h = new Date().getHours(); return h >= 4 && h < 11 ? 'dawn' : h >= 11 && h < 16 ? 'court' : h >= 16 && h < 19 ? 'rays' : 'night' }

export default function Home() {
  let list!: HTMLElement
  syncTimes()
  const last = () => sessions()[0] as Session | undefined
  const lead = createMemo(() => last()?.plan ?? plan())
  const part = (s?: Session) => { if (!s) return 0; const m = measure(s.plan, timesTable(), 1, s.cursor); return isFinite(m.all) && m.all ? m.done / m.all : 0 }
  const left = (s: Session) => { const m = measure(s.plan, timesTable(), 1, s.cursor); return isFinite(m.all) ? `باقٍ ${duration(m.all - m.done)}` : 'حتى توقفها' }
  const isLive = () => active() && lead().range.from === plan().range.from && lead().range.to === plan().range.to
  const play = () => { if (isLive()) toggle(); else { openReader(pageOf(last()?.cursor.at ?? lead().range.from)); startOrResume(lead()) } }
  const pick = (ayah: number, scope: Scope) => {
    const s = scope as Exclude<Scope, 'custom'>
    if (!active()) setPlan({ ...plan(), scope: s, range: rangeOf(s, ayah) })
    openReader(pageOf(ayah), ayah)
  }
  const browse = (m: IndexMode) => { setIndexMode(m); list.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  return (
    <main class="screen">
      <div class="scroller home" classList={{ docked: active() }}>
        <div class="wrap">
          <h1>{last() ? 'أكمل مراجعتك' : 'ابدأ بوجه واحد'}</h1>
          <section class="lead">
            <img src={`${base}img/${photo()}.webp`} alt="" width="960" height="1040" decoding="async" fetchpriority="high" />
            <button type="button" class="cover" aria-label={`افتح ${rangeTitle(lead().scope, lead().range)}`} onClick={() => openReader(pageOf(last()?.cursor.at ?? lead().range.from), last()?.cursor.at)} />
            <div class="text">
              <h2>{rangeTitle(lead().scope, lead().range)}</h2>
              <Show when={lead().scope !== 'custom'}><p>{rangeSpan(lead().range)}</p></Show>
              <p>{planShort(lead())}</p>
              <Show when={last()}>{(s) => <p class="left">{left(s())}</p>}</Show>
            </div>
            <button type="button" class="big press" aria-label={isLive() && status() === 'playing' ? 'إيقاف مؤقت' : 'تشغيل'} onClick={play}>
              <Rosette n={12} done={Math.max(last() ? 1 : 0, Math.round(part(last()) * 12))} size={104} />
              <span><Icon name={isLive() && status() === 'playing' ? 'pause' : 'play'} size={26} solid /></span>
            </button>
          </section>

          <section class="tiles" aria-label="اختر ما تراجعه">
            <h2>ماذا تراجع؟</h2>
            <div><For each={SCOPE_TILES}>{([m, name, n]) => (
              <button type="button" class="tile press" onClick={() => browse(m)}><img src={`${base}img/s-${m}.webp`} alt="" width="320" height="400" loading="lazy" decoding="async" /><b>{name}</b><small>{n}</small></button>
            )}</For></div>
          </section>

          <Show when={sessions().length > 1}>
            <section class="recent">
              <h2>مراجعات أخرى</h2>
              <ul><For each={sessions().slice(1, 6)}>{(s) => (
                <li><button type="button" class="entry press" onClick={() => { start(s.plan, s.cursor); openReader(pageOf(s.cursor.at)) }}>
                  <Rosette n={8} done={Math.round(part(s) * 8)} size={44} />
                  <span class="grow"><b>{rangeTitle(s.plan.scope, s.plan.range)}</b><small>{left(s)}{s.finished ? `، أتممتها ${times(s.finished)}` : ''}</small></span>
                </button><button type="button" class="nudge press" aria-label={`حذف ${rangeTitle(s.plan.scope, s.plan.range)}`} onClick={() => { forget(s.id); toast('حُذفت من القائمة') }}><Icon name="close" size={18} /></button></li>
              )}</For></ul>
            </section>
          </Show>

          <section class="ways">
            <h2>طرق التكرار</h2>
            <div><For each={(Object.keys(PRESETS) as PresetId[]).filter((k) => k !== 'listen')}>{(id) => {
              const sample = { ...plan(), ...PRESETS[id], scope: 'surah' as Scope, range: rangeOf('surah', 6221) }
              return <button type="button" class="way press" classList={{ join: hasLink(sample) }} onClick={() => { setPlan({ ...plan(), ...PRESETS[id] }); openSheet('repeat') }}><b>{PRESET_TEXT[id][0]}</b><small>{PRESET_TEXT[id][1]}</small><Strip plan={sample} /></button>
            }}</For></div>
          </section>

          <section ref={list} class="all"><h2>الفهرس</h2><Index onPick={pick} /></section>
        </div>
      </div>
      <div class="fade-top" />
      <div class="corner start"><Fab icon="settings" label="الإعدادات" onClick={() => openSheet('settings')} /></div>
      <div class="corner end"><Fab icon="search" label="بحث" onClick={() => { setIndexMode('surah'); openSheet('index') }} /></div>
      <span class="sr" aria-live="polite">{active() && cursor() ? place(cursor()!.at) : ''}</span>
    </main>
  )
}
