import { AYAH_COUNTS, BASMALA, MEDINAN, PAGE_DELTAS, RECITER_ROWS, RUB_DELTAS, SURAH_NAMES, SURAH_TITLES, TIMED } from '../data/meta.gen'

// An ayah is a single number from 0 to 6235 everywhere in the app.
export const AYAH_TOTAL = 6236
export const PAGE_TOTAL = 604
export { BASMALA }

const running = (deltas: number[]) => { let n = 0; return deltas.map((d) => (n += d)) }
export const PAGE_START = running(PAGE_DELTAS) // [page - 1] -> first ayah
export const RUB_START = running(RUB_DELTAS) // 240 quarters
export const SURAHS = (() => {
  let start = 0
  const titles = SURAH_TITLES.split('،')
  const medinan = new Set(MEDINAN)
  return SURAH_NAMES.split('،').map((name, i) => {
    const s = { n: i + 1, name, title: titles[i], count: AYAH_COUNTS[i], start, medinan: medinan.has(i + 1), page: 0 }
    start += s.count
    return s
  })
})()

/** Index of the last entry that is <= value. */
const lastAtOrBefore = (list: number[], value: number) => {
  let lo = 0, hi = list.length - 1
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid] <= value) lo = mid; else hi = mid - 1 }
  return lo
}
const SURAH_START = SURAHS.map((s) => s.start)
export const surahOf = (ayah: number) => SURAHS[lastAtOrBefore(SURAH_START, ayah)]
export const ayahInSurah = (ayah: number) => ayah - surahOf(ayah).start + 1
export const pageOf = (ayah: number) => lastAtOrBefore(PAGE_START, ayah) + 1
export const rubOf = (ayah: number) => lastAtOrBefore(RUB_START, ayah) // 0-based
export const juzOf = (ayah: number) => Math.floor(rubOf(ayah) / 8) + 1
SURAHS.forEach((s) => (s.page = pageOf(s.start)))

export type Scope = 'page' | 'rub' | 'hizb' | 'juz' | 'surah' | 'custom'
export interface Range { from: number; to: number }

/** The first and last ayah of the page, quarter, hizb, juz or surah that holds this ayah. */
export function rangeOf(scope: Exclude<Scope, 'custom'>, ayah: number): Range {
  if (scope === 'page') { const p = pageOf(ayah); return { from: PAGE_START[p - 1], to: (PAGE_START[p] ?? AYAH_TOTAL) - 1 } }
  if (scope === 'surah') { const s = surahOf(ayah); return { from: s.start, to: s.start + s.count - 1 } }
  const size = scope === 'rub' ? 1 : scope === 'hizb' ? 4 : 8
  const first = Math.floor(rubOf(ayah) / size) * size
  return { from: RUB_START[first], to: (RUB_START[first + size] ?? AYAH_TOTAL) - 1 }
}

export interface Reciter { id: string; dir: string; kbps: number; name: string; style: string }
export const RECITERS: Reciter[] = RECITER_ROWS.map(([id, dir, kbps, name, style]) => ({ id, dir, kbps, name, style }))
export const reciterById = (id: string) => RECITERS.find((r) => r.id === id) ?? RECITERS[0]

export const fileOf = (ayah: number) => {
  const s = surahOf(ayah)
  return String(s.n).padStart(3, '0') + String(ayah - s.start + 1).padStart(3, '0') + '.mp3'
}

/** Asks again when a weak network drops the connection. */
async function get(path: string) {
  for (let tries = 0; ; tries++) {
    try { const r = await fetch(import.meta.env.BASE_URL + path); if (!r.ok) throw new Error(path); return r }
    catch (e) { if (tries === 3 || !navigator.onLine) throw e; await new Promise((r) => setTimeout(r, 250 * 2 ** tries)) }
  }
}

// A line is ['s', surah] | ['b'] | [gap, scale, spacing, ayah, text, glyphs, ayah, text, glyphs, ...]
// gap is the word space in the page's own handwriting, scale and spacing fit the spare font. All
// three are 0 in a line that stands in the middle. In text and glyphs a space comes between words.
export type Line = (string | number)[]
/** w is the page width in em of its own handwriting. */
export interface Page { w: number; l: Line[] }
/** Inside a word, \u00a0 is a space of the text, and '|' joins it to the word after it. */
export const plainText = (s: string) => s.replace(/\u00a0/g, ' ').replace(/\| ?/g, '')
/** Ayah numbers, and the one sign of prostration that stands alone at the start of a line. */
export const isSign = (word: string) => /^[٠-٩۩]+$/.test(word)

/** The words of a page in reading order, without the signs: the ayah and the line of each. */
export interface Cells { ayah: number[]; line: number[] }
const cells = new WeakMap<Page, Cells>()
export function cellsOf(page: Page) {
  let c = cells.get(page)
  if (!c) {
    c = { ayah: [], line: [] }
    for (const [n, l] of page.l.entries()) if (typeof l[0] === 'number') for (let i = 3; i < l.length; i += 3) for (const w of String(l[i + 1]).split(' ')) if (!isSign(w)) { c.ayah.push(l[i] as number); c.line.push(n) }
    cells.set(page, c)
  }
  return c
}

const chunks = new Map<number, Promise<Page[]>>()
const ready = new Map<number, Page[]>()
export function loadChunk(c: number) {
  let p = chunks.get(c)
  if (!p) {
    p = get(`q/${c}.json`).then((r) => r.json())
    p.then((d) => ready.set(c, d), () => chunks.delete(c))
    chunks.set(c, p)
  }
  return p
}
export const loadPage = async (page: number) => (await loadChunk(Math.floor((page - 1) / 20)))[(page - 1) % 20]

/** The page if it is already in memory, so it can be drawn in the same frame. */
export const peekPage = (page: number) => ready.get(Math.floor((page - 1) / 20))?.[(page - 1) % 20]
/** The exact text of one ayah. An ayah never leaves its page in this print. */
export async function ayahText(ayah: number) {
  const out: string[] = []
  for (const l of (await loadPage(pageOf(ayah))).l) if (typeof l[0] === 'number') for (let i = 3; i < l.length; i += 3) if (l[i] === ayah) out.push(String(l[i + 1]))
  return plainText(out.join(' '))
}

interface Words { exact: boolean; count: Uint8Array; first: Uint32Array; steps: Uint8Array }
const words = new Map<string, Promise<Words>>()
/** When each word is said. Half of the reciters are timed; the others get the average rhythm. */
function loadWords(id: string) {
  const exact = TIMED.includes(id), key = exact ? id : 'any'
  let p = words.get(key)
  if (!p) {
    p = get(`w/${key}.bin`).then((r) => r.arrayBuffer()).then((b) => {
      const all = new Uint8Array(b), count = all.subarray(0, AYAH_TOTAL), first = new Uint32Array(AYAH_TOTAL)
      for (let a = 0, n = AYAH_TOTAL; a < AYAH_TOTAL; n += count[a++]) first[a] = n
      return { exact, count, first, steps: all }
    })
    p.catch(() => words.delete(key))
    words.set(key, p)
  }
  return p
}
/** The moment every word of an ayah begins, in ms. ms is the length of the whole ayah. */
export async function wordStarts(reciter: string, ayah: number, ms: number) {
  const w = await loadWords(reciter), out: number[] = []
  let sum = 0
  // An estimate runs a moment late on purpose: a word must not appear before it is said.
  for (let i = 0; i < w.count[ayah]; i++) { sum += w.steps[w.first[ayah] + i]; out.push(w.exact ? sum * 100 : (sum / 255) * ms + 250) }
  return out
}

const times = new Map<string, Promise<Uint16Array>>()
/** Length of every ayah for a reciter, in tenths of a second. */
export function loadTimes(id: string) {
  let p = times.get(id)
  if (!p) {
    p = get(`d/${id}.bin`).then((r) => r.arrayBuffer()).then((b) => new Uint16Array(b))
    p.catch(() => times.delete(id))
    times.set(id, p)
  }
  return p
}
