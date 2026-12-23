import { ayahInSurah, juzOf, pageOf, rubOf, surahOf, type Range, type Scope } from './quran'
import { hasLink, type Pause, type PauseSlot, type Plan, type PresetId } from './plan'
import { ayahs, num, seconds, times } from './format'

export const SCOPES: [Scope, string][] = [['page', 'وجه'], ['rub', 'ربع'], ['hizb', 'حزب'], ['juz', 'جزء'], ['surah', 'سورة'], ['custom', 'مقطع']]
export const THE: Record<Scope, string> = { page: 'الوجه', rub: 'الربع', hizb: 'الحزب', juz: 'الجزء', surah: 'السورة', custom: 'المقطع' }

export const WHOLE = (s: Scope) => `${THE[s]} ${s === 'surah' ? 'كلها' : 'كله'}`

export const place = (ayah: number) => `${surahOf(ayah).name} ${num(ayahInSurah(ayah))}`
export function rangeSpan({ from, to }: Range) {
  if (from === to) return place(from)
  const a = surahOf(from), b = surahOf(to)
  return a === b ? `${a.name} ${num(ayahInSurah(from))} إلى ${num(ayahInSurah(to))}` : `${place(from)} إلى ${place(to)}`
}
export function rangeTitle(scope: Scope, r: Range) {
  switch (scope) {
    case 'page': return `الوجه ${num(pageOf(r.from))}`
    case 'rub': return `الربع ${num((rubOf(r.from) % 4) + 1)} من الحزب ${num(Math.floor(rubOf(r.from) / 4) + 1)}`
    case 'hizb': return `الحزب ${num(Math.floor(rubOf(r.from) / 4) + 1)}`
    case 'juz': return `الجزء ${num(juzOf(r.from))}`
    case 'surah': return `سورة ${surahOf(r.from).name}`
    default: return rangeSpan(r)
  }
}

export function linkPhrase(p: Plan) {
  const { before, after } = p.link
  if (before === 'page') return 'من أول الوجه إليها'
  const b = before === 1 ? 'التي قبلها' : before ? `${before === 2 ? 'آيتين' : ayahs(before)} قبلها` : ''
  const a = after === 1 ? 'التي بعدها' : after ? `${after === 2 ? 'آيتين' : ayahs(after)} بعدها` : ''
  return 'مع ' + [b, a].filter(Boolean).join(' و')
}
/** The plan as a person would say it. */
export function planPhrase(p: Plan) {
  if (p.each <= 1 && !hasLink(p)) return 'استماع متصل'
  const each = p.each ? `كل آية ${times(p.each)}` : ''
  const link = hasLink(p) ? `${each ? 'ثم ' : 'كل آية '}${linkPhrase(p)} ${times(p.link.times)}` : ''
  return [each, link].filter(Boolean).join('، ')
}
/** The same, short enough for the dock. */
export function planShort(p: Plan) {
  if (p.each <= 1 && !hasLink(p)) return 'استماع متصل'
  const { before, after } = p.link
  const link = !hasLink(p) ? '' : before === 'page' ? 'من أول الوجه' : before && !after ? 'مع ما قبلها' : after && !before ? 'مع ما بعدها' : 'مع ما حولها'
  return [p.each ? times(p.each) : '', link].filter(Boolean).join('، ثم ')
}

export const PRESET_TEXT: Record<PresetId, [string, string]> = {
  each: ['آية آية', 'كل آية ٣ مرات، والمقطع كله ٥ مرات'],
  prev: ['اربطها بالتي قبلها', 'الآية وحدها، ثم مع التي قبلها'],
  stack: ['من أول الوجه', 'الآية وحدها، ثم من أول الوجه إليها'],
  echo: ['ردّد وراءه', 'يسكت بعد كل آية بقدرها لتعيدها'],
  listen: ['استماع متصل', 'المقطع كاملًا دون تكرار الآيات'],
}
export const PAUSE_TEXT: Record<PauseSlot, [string, string]> = {
  repeat: ['بين كل مرة والتي تليها', 'قبل أن يعيد الآية نفسها'],
  ayahDone: ['بعد انتهاء تكرار الآية', 'قبل أن ينتقل إلى ما بعدها'],
  beforeLink: ['قبل الربط', 'قبل أن يقرأ الآيات معًا'],
  afterLink: ['بعد الربط', 'بعد أن يقرأ الآيات معًا'],
  round: ['قبل إعادة المقطع', 'بين كل دورة والتي تليها'],
}
export const pausePhrase = (x: Pause) => (x.kind === 'none' ? 'بلا سكتة' : x.kind === 'sec' ? seconds(x.value) : x.value === 1 ? 'بقدر التلاوة' : `${num(x.value)} من التلاوة`)
