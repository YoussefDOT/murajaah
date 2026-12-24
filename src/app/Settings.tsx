import { createEffect, createMemo, createResource, createSignal, For, on, Show } from 'solid-js'
import { Icon, Segmented, Sheet, Switch, toast } from './ui'
import { closeSheet, openSheet } from './nav'
import { reciter } from '../core/player'
import { applyTheme, awake, edge, plan, setAwake, setTheme, theme, view } from '../core/store'
import { AYAH_TOTAL, rangeOf, RUB_START, SURAHS, type Range } from '../core/quran'
import { cancelSave, hasCount, jobKey, jobs, removeRange, saveRange, sizeOf, storeVersion } from '../core/audio-store'
import { megabytes, num } from '../core/format'
import { rangeSpan, rangeTitle } from '../core/words'

export function SettingsSheet() {
  const count = () => { storeVersion(); return hasCount(reciter().id, 0, AYAH_TOTAL - 1) }
  createEffect(on(theme, applyTheme, { defer: true }))
  return (
    <Sheet title="الإعدادات" onClose={closeSheet}>
      <div class="group">
        <button type="button" class="row" onClick={() => openSheet('reciters')}><Icon name="voice" /><span class="grow"><span class="t">القارئ</span><span class="s">{reciter().name}، {reciter().style}</span></span><Icon name="left" size={18} /></button>
        <button type="button" class="row" onClick={() => openSheet('downloads')}><Icon name="download" /><span class="grow"><span class="t">التلاوات على جهازك</span><span class="s">{count() ? `${num(count())} آية بصوت ${reciter().name}` : 'لا شيء بعد'}</span></span><Icon name="left" size={18} /></button>
      </div>
      <h3 class="label">المصحف</h3>
      <div class="group">
        <button type="button" class="row" onClick={() => openSheet('view')}><Icon name="view" /><span class="grow"><span class="t">شكل المصحف وإخفاء النص</span><span class="s">{view() === 'pages' ? 'تقليب يمينًا ويسارًا' : 'تمرير لأسفل'}{edge() ? '، مع خط جهة الوجه' : ''}</span></span><Icon name="left" size={18} /></button>
        <div class="row stack"><span class="t">المظهر</span><Segmented label="المظهر" options={[['auto', 'مثل الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']]} value={theme()} onChange={setTheme} /></div>
        <div class="row"><span class="grow"><span class="t">إبقاء الشاشة مضاءة</span><span class="s">أثناء التلاوة فقط</span></span><Switch label="إبقاء الشاشة مضاءة" on={awake()} onChange={setAwake} /></div>
      </div>
      <h3 class="label">عن التطبيق</h3>
      <div class="group">
        <button type="button" class="row" onClick={() => openSheet('about')}><Icon name="book" /><span class="grow"><span class="t">مصدر النص والتلاوات</span><span class="s">مجمع الملك فهد، ومراجعة النص</span></span><Icon name="left" size={18} /></button>
      </div>
    </Sheet>
  )
}

function SaveRow(p: { title: string; sub: string; range: Range }) {
  const r = () => reciter()
  const total = () => p.range.to - p.range.from + 1
  const have = createMemo(() => { storeVersion(); return hasCount(r().id, p.range.from, p.range.to) })
  const job = () => jobs().find((j) => j.key === jobKey(r().id, p.range.from, p.range.to))
  const [size] = createResource(() => [r(), p.range.from, p.range.to] as const, ([a, b, c]) => sizeOf(a, b, c))
  const full = () => have() === total()
  const act = () => {
    const j = job()
    if (j && !j.failed) return cancelSave(j.key)
    if (full()) return void removeRange(r(), p.range.from, p.range.to).then(() => toast(`حُذف ${p.title}`))
    if (!navigator.onLine) return toast('لا يوجد اتصال')
    void saveRange(r(), p.range.from, p.range.to)
  }
  const part = () => { const j = job(); return j ? j.done / j.total : have() / total() }
  const running = () => job() && !job()!.failed
  return (
    <li class="save">
      <span class="grow"><b>{p.title}</b><small>
        <Show when={job()} fallback={full() ? `على جهازك، ${size() ? megabytes(size()!) : ''}` : `${p.sub}${size() ? `، ${megabytes(size()!)}` : ''}`}>{(j) => (j().failed ? 'انقطع الاتصال، المس للإكمال' : `${num(j().done)} من ${num(j().total)}`)}</Show>
      </small><Show when={part() > 0 && !full()}><span class="bar"><i style={{ transform: `scaleX(${part()})` }} /></span></Show></span>
      <button type="button" class="nudge press" classList={{ on: !!running() }} aria-label={`${running() ? 'أوقف تحميل' : full() ? 'احذف' : 'حمّل'} ${p.title}`} onClick={act}><Icon name={running() ? 'close' : full() ? 'trash' : 'download'} size={18} /></button>
    </li>
  )
}

const JUZ = Array.from({ length: 30 }, (_, i) => rangeOf('juz', RUB_START[i * 8]))
export function DownloadsSheet() {
  const [by, setBy] = createSignal<'juz' | 'surah'>('juz')
  const none = () => { storeVersion(); return !hasCount(reciter().id, 0, AYAH_TOTAL - 1) && !jobs().length }
  const [room] = createResource(async () => { const e = await navigator.storage?.estimate?.(); return e?.quota ? e.quota - (e.usage ?? 0) : 0 })
  return (
    <Sheet title="التلاوات على جهازك" onClose={closeSheet}>
      <button type="button" class="group row lone" onClick={() => openSheet('reciters')}><Icon name="voice" /><span class="grow"><span class="t">{reciter().name}</span><span class="s">{reciter().style}</span></span><Icon name="left" size={18} /></button>
      <Show when={none()}>
        <figure class="empty"><img src={`${import.meta.env.BASE_URL}img/cat.webp`} alt="قطة بيضاء في صحن مسجد" width="640" height="640" loading="lazy" /><figcaption>كل آية تسمعها تبقى على جهازك وحدها. وإن أردت الاستعداد لسفر أو لمكان بلا شبكة فحمّل جزءًا كاملًا</figcaption></figure>
      </Show>
      <h3 class="label">ما تراجعه الآن</h3>
      <ul class="group"><Show when={plan().range} keyed>{(r) => <SaveRow title={rangeTitle(plan().scope, r)} sub={rangeSpan(r)} range={r} />}</Show></ul>
      <div class="split"><h3 class="label">المصحف كله</h3><Segmented label="التقسيم" options={[['juz', 'أجزاء'], ['surah', 'سور']]} value={by()} onChange={setBy} /></div>
      <ul class="group">
        <Show when={by() === 'juz'} fallback={<For each={SURAHS}>{(s) => <SaveRow title={`سورة ${s.name}`} sub={`الوجه ${num(s.page)}`} range={{ from: s.start, to: s.start + s.count - 1 }} />}</For>}>
          <For each={JUZ}>{(r, i) => <SaveRow title={`الجزء ${num(i() + 1)}`} sub={rangeSpan({ from: r.from, to: r.from })} range={r} />}</For>
        </Show>
      </ul>
      <Show when={room()}><p class="note">المتاح للتطبيق على هذا الجهاز نحو {megabytes(room()!)}</p></Show>
    </Sheet>
  )
}

const PHOTOS: [string, string][] = [['Anis Coquelet', 'aniscoquelet'], ['İlayda Öztürk', 'ilayda777'], ['GR Stocks', 'grstocks'], ['Hasan Almasi', 'hasanalmasi'], ['Yousef Salhamoud', 'salhamoud'], ['Alim', 'apyfz'], ['Sinan Toy', 'cnone'], ['Bernd Dittrich', 'hdbernd'], ['ekrem osmanoglu', 'konevi'], ['Omar Elsharawy', 'esh3rwy'], ['Suzi Kim', 'kimsuzi08'], ['Ahmed Nishaath', 'nihthu'], ['Ilker Ozmen', 'iozmen']]
export function AboutSheet() {
  return (
    <Sheet title="المصدر والمراجعة" onClose={closeSheet}>
      <img class="book" src={`${import.meta.env.BASE_URL}img/mushaf.webp`} alt="مصحف مغلق بغلاف أزرق مذهّب" width="760" height="483" />
      <div class="prose">
        <h3>النص</h3>
        <p>النص والخط من مجمع الملك فهد لطباعة المصحف الشريف، برواية حفص عن عاصم. الأوجه والأسطر كما في الطبعة الأولى ١٤٠٥هـ بخط عثمان طه، وهي المنتشرة في مصر: خمسة عشر سطرًا في الوجه.</p>
        <p>خط كل وجه يأتي من خوادم <a href="https://quran.foundation" target="_blank" rel="noopener"><bdi>Quran Foundation</bdi></a> عند فتحه أول مرة. وإن لم يصل، ظهر الوجه بالأسطر نفسها بخط المجمع المرفق مع التطبيق.</p>
        <p>قورنت الآيات كلها، وعددها ٦٢٣٦، حرفًا وحركةً مع نسخة <bdi>Quran.com</bdi>، ثم حرفًا حرفًا مع نسخة <bdi>Tanzil</bdi>. ويُعاد الفحص كلما أُعيد بناء النص.</p>
        <h3>التلاوات</h3>
        <p>من مكتبة <a href="https://everyayah.com" target="_blank" rel="noopener"><bdi>EveryAyah</bdi></a>، ملف لكل آية. لم نُدرج إلا القراء الذين اكتملت تلاواتهم للمصحف كله.</p>
        <p>توقيت الكلمات، الذي يُظهر النص المخفي مع القارئ، من مشروع <a href="https://github.com/cpfair/quran-align" target="_blank" rel="noopener"><bdi>quran-align</bdi></a> برخصة <bdi>CC BY 4.0</bdi>، وهو لاثنتي عشرة تلاوة. أما بقية القراء فتوقيتهم تقديري.</p>
        <h3>الصور</h3>
        <p>من <bdi>Unsplash</bdi> بعدسات: <For each={PHOTOS}>{([name, at], i) => <>{i() ? '، ' : ''}<a href={`https://unsplash.com/@${at}`} target="_blank" rel="noopener"><bdi>{name}</bdi></a></>}</For></p>
        <h3>الخط</h3>
        <p>خط الواجهة ثمانية سانس من شركة ثمانية.</p>
      </div>
    </Sheet>
  )
}
