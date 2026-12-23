import { createMemo, createResource, createSignal, For, Show } from 'solid-js'
import { Icon, Segmented, whenNear } from './ui'
import { ayahInSurah, AYAH_TOTAL, ayahText, juzOf, PAGE_START, PAGE_TOTAL, pageOf, RUB_START, SURAHS, surahOf, type Scope } from '../core/quran'
import { indexMode, setIndexMode, type IndexMode } from './nav'
import { ayahs, num } from '../core/format'
import { place, rangeTitle } from '../core/words'

const plain = (t: string) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s+/g, ' ').trim()
let texts: Promise<string[]> | undefined
const loadTexts = () => (texts ??= fetch(import.meta.env.BASE_URL + 'search.txt').then((r) => r.text()).then((t) => t.split('\n')).catch((e) => { texts = undefined; throw e }))
let rubs: Promise<string[]> | undefined
const loadRubs = () => (rubs ??= fetch(import.meta.env.BASE_URL + 'rubs.json').then((r) => r.json()))

const Verse = (p: { ayah: number }) => { const [t] = createResource(() => p.ayah, ayahText); return <span class="verse">{t()}</span> }

/** Every way into the mushaf: by surah, page, juz, hizb, quarter, or by searching the text. */
export default function Index(p: { onPick: (ayah: number, scope: Scope) => void; focus?: boolean }) {
  let box!: HTMLDivElement
  const [near, setNear] = createSignal(false)
  whenNear(() => box, () => setNear(true))
  const [q, setQ] = createSignal('')
  const key = createMemo(() => plain(q()))
  const surahs = createMemo(() => { const k = key().replace(/^سوره /, ''); return k && !/^\d/.test(k) ? SURAHS.filter((s) => plain(s.name).includes(k) || ('ال' + k).length > 4 && plain(s.name).includes(k.replace(/^ال/, ''))) : SURAHS })
  const [hits] = createResource(() => (key().length >= 3 && !/^\d/.test(key()) ? key() : null), async (k) => { const all = await loadTexts(); const out: number[] = []; for (let i = 0; i < AYAH_TOTAL && out.length < 40; i++) if (all[i].includes(k)) out.push(i); return out })
  const jump = createMemo(() => {
    const m = key().match(/^(\d+)(?:\s*[: ]\s*(\d+))?$/)
    if (!m) return null
    if (m[2]) { const s = SURAHS[+m[1] - 1]; return s && +m[2] >= 1 && +m[2] <= s.count ? { text: place(s.start + +m[2] - 1), ayah: s.start + +m[2] - 1 } : null }
    return +m[1] >= 1 && +m[1] <= PAGE_TOTAL ? { text: `الوجه ${num(m[1])}`, ayah: PAGE_START[+m[1] - 1] } : null
  })
  const [openings] = createResource(() => (near() && indexMode() !== 'surah' && indexMode() !== 'page' ? true : null), loadRubs)
  const parts = () => { const size = indexMode() === 'juz' ? 8 : indexMode() === 'hizb' ? 4 : 1; return RUB_START.filter((_, i) => i % size === 0).map((a, i) => ({ a, i, rub: i * size })) }
  const pages = Array.from({ length: 30 }, (_, j) => { const first = pageOf(RUB_START[j * 8]), last = j < 29 ? pageOf(RUB_START[(j + 1) * 8] - 1) : 604; return { j: j + 1, list: Array.from({ length: last - first + 1 }, (_, i) => first + i) } })
  return (
    <div ref={box} class="index">
      <label class="find"><Icon name="search" /><span class="sr">بحث</span><input type="search" enterkeyhint="search" autocomplete="off" placeholder="سورة أو آية أو رقم وجه" value={q()} onFocus={() => void loadTexts().catch(() => {})} onInput={(e) => setQ(e.currentTarget.value)} /><Show when={q()}><button type="button" class="clear press" aria-label="امسح البحث" onClick={() => setQ('')}><Icon name="close" size={18} /></button></Show></label>
      <Show when={!key()}><Segmented<IndexMode> label="الفهرس" options={[['surah', 'السور'], ['page', 'الأوجه'], ['rub', 'الأرباع'], ['hizb', 'الأحزاب'], ['juz', 'الأجزاء']]} value={indexMode()} onChange={setIndexMode} /></Show>
      <Show when={near()} fallback={<div style={{ height: '70vh' }} />}>
        <Show when={jump()}>{(j) => <button type="button" class="entry press" onClick={() => p.onPick(j().ayah, 'page')}><i class="no"><Icon name="book" size={18} /></i><span class="grow"><b>{j().text}</b></span><Icon name="left" size={18} /></button>}</Show>
        <Show when={indexMode() === 'surah' || key()}>
          <div class="entries">
            <For each={/^\d/.test(key()) ? [] : surahs()}>{(s) => (
              <button type="button" class="entry press" onClick={() => p.onPick(s.start, 'surah')}><i class="no">{num(s.n)}</i><span class="grow"><b>{s.name}</b><small>{ayahs(s.count)}، {s.medinan ? 'مدنية' : 'مكية'}</small></span><span class="pg">{num(s.page)}</span></button>
            )}</For>
          </div>
        </Show>
        <Show when={key() && hits()?.length}>
          <h3 class="label">في الآيات</h3>
          <div class="hits"><For each={hits()}>{(a) => <button type="button" class="hit press" onClick={() => p.onPick(a, 'page')}><Verse ayah={a} /><small>{place(a)}، الوجه {num(pageOf(a))}</small></button>}</For></div>
        </Show>
        <Show when={key() && !jump() && !surahs().length && hits.state === 'ready' && !hits()?.length}><p class="none">لا نتيجة لهذا البحث. جرّب كلمة واحدة من الآية</p></Show>
        <Show when={!key() && indexMode() === 'page'}>
          <For each={pages}>{(g) => <section class="pages"><h3 class="label">الجزء {num(g.j)}</h3><div><For each={g.list}>{(n) => <button type="button" class="press" onClick={() => p.onPick(PAGE_START[n - 1], 'page')}>{num(n)}</button>}</For></div></section>}</For>
        </Show>
        <Show when={!key() && ['rub', 'hizb', 'juz'].includes(indexMode())}>
          <div class="entries">
            <For each={parts()}>{(x) => (
              <button type="button" class="entry press" onClick={() => p.onPick(x.a, indexMode() as Scope)}><i class="no">{num(x.i + 1)}</i><span class="grow"><b class="opening">{openings()?.[x.rub] ?? ''}</b><small>{indexMode() === 'rub' ? rangeTitle('rub', { from: x.a, to: x.a }) : `${surahOf(x.a).name} ${num(ayahInSurah(x.a))}`}{indexMode() === 'hizb' ? `، الجزء ${num(juzOf(x.a))}` : ''}</small></span><span class="pg">{num(pageOf(x.a))}</span></button>
            )}</For>
          </div>
        </Show>
      </Show>
    </div>
  )
}
