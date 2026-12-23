// Turns the raw downloads into the small files the app loads:
//   public/q/N.json   20 mushaf pages each, already split into the printed lines
//   public/d/ID.bin   length of every ayah for one reciter, in tenths of a second
//   src/data/meta.gen.ts   surah names, page, rub and hizb starts, reciters
//   data/text.sha256  fingerprint of the full text, checked by the tests
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { RECITERS } from './reciters.mjs'

const root = new URL('../', import.meta.url)
const json = async (p) => JSON.parse(await readFile(new URL(`data/raw/${p}`, root), 'utf8'))
const must = (ok, msg) => { if (!ok) throw new Error(msg) }

const kf = await json('kfgqpc-hafs-v18.json')
const chapters = await json('chapters.json')
const verses = (await Promise.all(Array.from({ length: 604 }, (_, i) => json(`pages/${i + 1}.json`)))).flat()
must(kf.length === 6236 && verses.length === 6236, 'ayah count')

// lines[page][line] = [[ayah, 'text'], ...]
const lines = Array.from({ length: 605 }, () => Array.from({ length: 16 }, () => []))
const pageStart = Array(605).fill(-1)
const rubStart = []
const fullText = []

verses.forEach((v, ayah) => {
  const tokens = kf[ayah].aya_text.replace(/[\u00a0\s]+/g, ' ').trim().split(' ')
  fullText.push(tokens.join(' '))
  let w = 0
  let rest = ''
  for (const token of tokens) {
    // A KFGQPC token can cover more than one Quran.com word. They must share a line.
    if (!rest) rest = v.words[w].text_qpc_hafs.replace(/[\u00a0\s]+/g, '')
    const { v2_page: page, line_v2: line } = v.words[w]
    let left = token
    while (left) {
      must(rest.startsWith(left) || left.startsWith(rest), `word split ${v.verse_key} "${left}" "${rest}"`)
      must(v.words[w].v2_page === page && v.words[w].line_v2 === line, `token across lines ${v.verse_key}`)
      const n = Math.min(rest.length, left.length)
      left = left.slice(n); rest = rest.slice(n)
      if (!rest) { w++; if (left) rest = v.words[w].text_qpc_hafs.replace(/[\u00a0\s]+/g, '') }
    }
    const segs = lines[page][line]
    const last = segs.at(-1)
    if (last && last[0] === ayah) last[1] += ' ' + token
    else segs.push([ayah, token])
    if (pageStart[page] < 0) pageStart[page] = ayah
  }
  must(w === v.words.length && !rest, `unused words ${v.verse_key}`)
  if (v.rub_el_hizb_number > rubStart.length) rubStart.push(ayah)
})
must(rubStart.length === 240, `rub count ${rubStart.length}`)

// Free lines hold the surah title and the basmala. When a surah starts at the top of a
// page this print sets its title on the last line of the page before.
const surahStart = []
chapters.reduce((n, c) => (surahStart.push(n), n + c.verses_count), 0)
const special = new Map() // 'page:line' -> ['s', surah] | ['b']
surahStart.forEach((a, i) => {
  const s = i + 1
  const { v2_page: page, line_v2: line } = verses[a].words[0]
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

// Fit every line to the page width. LINE_EM is the page width in em. A line is first
// narrowed or widened a little (scaleX), then the rest goes between the words.
const LINE_EM = 16.9
const text = (l) => (typeof l[0] === 'string' ? '' : l.filter((_, i) => i % 2).join(' '))
await writeFile(new URL('data/raw/lines.json', root), JSON.stringify(pages.map((p) => p.map(text))))
if (process.argv.includes('--lines-only')) process.exit(0)
const widths = JSON.parse(await readFile(new URL('data/widths.json', root), 'utf8'))
let centered = 0
pages.forEach((p, pi) => p.forEach((l, li) => {
  if (typeof l[0] === 'string') return
  const n = widths[pi][li]
  const endsSurah = !p[li + 1] ? pi === 603 : p[li + 1][0] === 's'
  if (pi < 2 || n < 10.2 || (endsSurah && n < 12.2)) { centered++; l.unshift(0, 0); return }
  const k = Math.min(1.13, Math.max(0.84, LINE_EM / n))
  l.unshift(Math.round(k * 1000), Math.round(((LINE_EM / k - n) / Math.max(1, text(l).split(' ').length - 1)) * 1000))
}))
console.log('centered lines', centered)

await mkdir(new URL('public/q/', root), { recursive: true })
await mkdir(new URL('public/d/', root), { recursive: true })
for (let c = 0; c * 20 < 604; c++) await writeFile(new URL(`public/q/${c}.json`, root), JSON.stringify(pages.slice(c * 20, c * 20 + 20)))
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
export const RECITER_ROWS: [string, string, number, string, string][] = ${JSON.stringify(RECITERS)}
`
await writeFile(new URL('src/data/meta.gen.ts', root), meta)
// Opening words of the 240 quarters, the way they are known by heart.
await writeFile(new URL('public/rubs.json', root), JSON.stringify(rubStart.map((a) => fullText[a].split(/\s+/).filter((w) => !/^[٠-٩۞]+$/.test(w)).slice(0, 10).join(' '))))
// Everyday spelling of the text, used for searching only. It is never shown.
const plain = (t) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim()
await writeFile(new URL('public/search.txt', root), kf.map((k) => plain(k.aya_text_emlaey)).join('\n'))
console.log('pages', pages.length, 'hours', Object.entries(totals).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '))
