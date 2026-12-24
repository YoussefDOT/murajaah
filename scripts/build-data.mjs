// Turns the raw downloads into the small files the app loads:
//   public/q/N.json   20 mushaf pages each, already split into the printed lines of the 1405H print
//   public/d/ID.bin   length of every ayah for one reciter, in tenths of a second
//   src/data/meta.gen.ts   surah names, page, rub and hizb starts, reciters
//   data/text.sha256  fingerprint of the full text, checked by the tests
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { RECITERS } from './reciters.mjs'

const root = new URL('../', import.meta.url)
const json = async (p) => JSON.parse(await readFile(new URL(`data/raw/${p}`, root), 'utf8'))
const must = (ok, msg) => { if (!ok) throw new Error(msg) }

const kf = await json('kfgqpc-hafs-v18.json')
const chapters = await json('chapters.json')
const verses = (await Promise.all(Array.from({ length: 604 }, (_, i) => json(`pages-v1/${i + 1}.json`)))).flat()
must(kf.length === 6236 && verses.length === 6236, 'ayah count')

// Quran.com puts these three glyphs at the end of a line, one line too early (on page 454 it is only
// the sign of prostration). In the print the full lines of a page have the same width, and only the
// next line gives that width. The page images that Quran.com publishes agree.
const NEXT_LINE = { 177: '\ufba3', 443: '\ufbf4', 454: '\ufbea' }

// lines[page][line] = [[ayah, 'text', 'glyphs'], ...]
// Words are separated by a space. Inside a word \u00a0 stands for a space of the text, and a word
// that the text writes together with the one after it ends in '|'.
const lines = Array.from({ length: 605 }, () => Array.from({ length: 16 }, () => []))
const pageStart = Array(605).fill(-1)
const rubStart = []
const fullText = []
const bare = (t) => t.replace(/[\u00a0\s]+/g, '')

verses.forEach((v, ayah) => {
  const text = kf[ayah].aya_text.replace(/[\u00a0\s]+/g, ' ').trim()
  fullText.push(text)
  let at = 0
  const pieces = v.words.flatMap(({ v1_page: page, line_v1: line, code_v1, text_qpc_hafs }) => {
    const glyph = bare(code_v1), letters = bare(text_qpc_hafs), moved = NEXT_LINE[page]
    if (!moved || !glyph.includes(moved)) return [{ page, line, glyph, letters }]
    if (glyph === moved) return [{ page, line: line + 1, glyph, letters }]
    must(glyph.endsWith(moved) && letters.endsWith('۩'), `glyph to move on page ${page}`)
    return [{ page, line, glyph: glyph.slice(0, -1), letters: letters.slice(0, -1) }, { page, line: line + 1, glyph: moved, letters: '۩' }]
  })
  for (const { page, line, glyph, letters } of pieces) {
    let out = ''
    for (const c of letters) {
      if (text[at] === ' ') { out += '\u00a0'; at++ }
      must(text[at] === c, `letter ${v.verse_key} "${out}"`)
      out += c; at++
    }
    if (text[at] === ' ') at++
    else if (at < text.length) out += '|'
    const segs = lines[page][line], last = segs.at(-1)
    if (last && last[0] === ayah) { last[1] += ' ' + out; last[2] += ' ' + glyph }
    else segs.push([ayah, out, glyph])
    if (pageStart[page] < 0) pageStart[page] = ayah
  }
  must(at === text.length, `unused text ${v.verse_key}`)
  if (v.rub_el_hizb_number > rubStart.length) rubStart.push(ayah)
})
must(rubStart.length === 240, `rub count ${rubStart.length}`)

// Free lines hold the surah title and the basmala. When a surah starts at the top of a
// page this print can set its title on the last line of the page before.
const surahStart = []
chapters.reduce((n, c) => (surahStart.push(n), n + c.verses_count), 0)
const special = new Map() // 'page:line' -> ['s', surah] | ['b']
surahStart.forEach((a, i) => {
  const s = i + 1
  const { v1_page: page, line_v1: line } = verses[a].words[0]
  const need = s === 1 || s === 9 ? [['s', s]] : [['s', s], ['b']]
  let p = page, l = line
  for (const item of need.reverse()) {
    l--
    if (l === 0) { p--; l = 15 }
    must(lines[p][l].length === 0 && !special.has(`${p}:${l}`), `no room for title of ${s}`)
    special.set(`${p}:${l}`, item)
  }
})

const pages = []
for (let p = 1; p <= 604; p++) {
  const out = []
  for (let l = 1; l <= 15; l++) {
    const segs = lines[p][l]
    if (segs.length) out.push(segs.flat())
    else if (special.has(`${p}:${l}`)) out.push(special.get(`${p}:${l}`))
    else must(p <= 2, `empty line ${p}:${l}`)
  }
  must(p <= 2 ? out.length === 8 : out.length === 15, `page ${p} has ${out.length} lines`)
  pages.push(out)
}

// The handwriting of a page fills its lines nearly by itself. A page has its own width in em, and
// the little that a line lacks goes between its words.
// The spare font does not: LINE_EM is the page width in that font. A line is first narrowed or
// widened a little (scaleX), then the rest goes between the words.
const LINE_EM = 16.9
const part = (l, k) => (typeof l[0] === 'string' ? [] : l.filter((_, i) => i % 3 === k))
const text = (l) => part(l, 1).join(' ').replace(/\u00a0/g, ' ').replace(/\| ?/g, '')
await writeFile(new URL('data/raw/lines.json', root), JSON.stringify(pages.map((p) => p.map((l) => [text(l), part(l, 2).join('').replace(/ /g, '')]))))
if (process.argv.includes('--lines-only')) process.exit(0)
const { spare, hand, space } = JSON.parse(await readFile(new URL('data/widths.json', root), 'utf8'))
const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1]
let centered = 0
const book = pages.map((p, pi) => {
  const w = pi < 2 ? 11.2 : middle(hand[pi].filter(Boolean))
  p.forEach((l, li) => {
    if (typeof l[0] === 'string') return
    // A short line stands in the middle of the page, like the last lines of the short surahs.
    if (pi < 2 || hand[pi][li] < w * 0.94) { centered++; l.unshift(0, 0, 0); return }
    must(Math.abs(hand[pi][li] - w) < 0.5, `width of ${pi + 1}:${li + 1} is ${hand[pi][li]}, the page has ${w}`)
    const n = spare[pi][li], k = Math.min(1.13, Math.max(0.84, LINE_EM / n))
    const gaps = part(l, 2).join(' ').split(' ').length - 1
    l.unshift(Math.round(((w - hand[pi][li]) / gaps - space[pi]) * 1000), Math.round(k * 1000), Math.round(((LINE_EM / k - n) / Math.max(1, text(l).split(' ').length - 1)) * 1000))
  })
  return { w, l: p }
})
console.log('centered lines', centered)

await mkdir(new URL('public/q/', root), { recursive: true })
await mkdir(new URL('public/d/', root), { recursive: true })
for (let c = 0; c * 20 < 604; c++) await writeFile(new URL(`public/q/${c}.json`, root), JSON.stringify(book.slice(c * 20, c * 20 + 20)))
await writeFile(new URL('data/text.sha256', root), createHash('sha256').update(fullText.join('\n')).digest('hex') + '\n')

const totals = {}
await Promise.all(RECITERS.map(async ([id, dir, kbps]) => {
  const html = await readFile(new URL(`data/raw/audio/${dir}.html`, root), 'utf8')
  const size = new Map([...html.matchAll(/href="[^"]*?(\d{6})\.mp3"[\s\S]*?(?:data-order|data-size)="(\d+)"/g)].map((m) => [m[1], +m[2]]))
  const out = new Uint16Array(6236)
  let i = 0
  chapters.forEach((c) => {
    for (let a = 1; a <= c.verses_count; a++) {
      const bytes = size.get(String(c.id).padStart(3, '0') + String(a).padStart(3, '0'))
      must(bytes > 2000, `${id} ${c.id}:${a} missing`)
      out[i++] = Math.max(5, Math.round((bytes * 8) / kbps / 100))
    }
  })
  totals[id] = out.reduce((n, x) => n + x, 0) / 36000
  await writeFile(new URL(`public/d/${id}.bin`, root), Buffer.from(out.buffer))
}))

const delta = (a) => a.map((x, i) => (i ? x - a[i - 1] : x))
// Names for lists: the KFGQPC names without marks. Only 42 differs, in the usual spelling of its last letter.
const nameOf = (n) => { const t = kf.find((k) => k.sora === n).sora_name_ar.replace(/[\u064b-\u065f\u0670\u0640]/g, '').trim(); return n === 42 ? t.replace(/ي$/, 'ى') : t }
const meta = `// Generated by scripts/build-data.mjs. Do not edit.
export const SURAH_NAMES = ${JSON.stringify(chapters.map((c) => nameOf(c.id)).join('،'))}
export const SURAH_TITLES = ${JSON.stringify(chapters.map((c) => kf.find((k) => k.sora === c.id).sora_name_ar.trim()).join('،'))}
export const AYAH_COUNTS = ${JSON.stringify(chapters.map((c) => c.verses_count))}
export const MEDINAN = ${JSON.stringify(chapters.filter((c) => c.revelation_place === 'madinah').map((c) => c.id))}
export const PAGE_DELTAS = ${JSON.stringify(delta(pageStart.slice(1)))}
export const RUB_DELTAS = ${JSON.stringify(delta(rubStart))}
export const BASMALA = ${JSON.stringify(kf[0].aya_text.replace(/[\\u00a0\\s]*١$/, ''))}
export const TIMED = ${JSON.stringify((await readdir(new URL('public/w/', root))).map((f) => f.replace('.bin', '')).filter((f) => f !== 'any'))}
export const RECITER_ROWS: [string, string, number, string, string][] = ${JSON.stringify(RECITERS)}
`
await writeFile(new URL('src/data/meta.gen.ts', root), meta)
// Opening words of the 240 quarters, the way they are known by heart.
await writeFile(new URL('public/rubs.json', root), JSON.stringify(rubStart.map((a) => fullText[a].split(/\s+/).filter((w) => !/^[٠-٩۞]+$/.test(w)).slice(0, 10).join(' '))))
// Everyday spelling of the text, used for searching only. It is never shown.
const plain = (t) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim()
await writeFile(new URL('public/search.txt', root), kf.map((k) => plain(k.aya_text_emlaey)).join('\n'))
console.log('pages', pages.length, 'hours', Object.entries(totals).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '))
