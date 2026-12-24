// Checks the Quran text three ways. Any difference stops the build.
//  1. Quran.com word text == King Fahd Complex (KFGQPC) Hafs v18, character by character
//  2. Letters of the same text == the Tanzil Uthmani text, ayah by ayah
//  3. Structure: 114 surahs, 6236 ayahs, 604 pages, 15-line layout, no gaps or repeats
import { readFile } from 'node:fs/promises'
const read = async (p) => JSON.parse(await readFile(new URL(`../data/raw/${p}`, import.meta.url), 'utf8'))
const fail = []
const kf = await read('kfgqpc-hafs-v18.json')
const tz = (await read('tanzil-uthmani.json')).surahs.flatMap((s) => s.ayahs.map((a) => ({ s: s.number, a: a.numberInSurah, t: a.text })))
const pages = await Promise.all(Array.from({ length: 604 }, (_, i) => read(`pages-v1/${i + 1}.json`)))
const verses = pages.flat()
const code = (s) => [...s].map((c) => c.codePointAt(0).toString(16)).join(' ')

if (verses.length !== 6236) fail.push(`ayah count ${verses.length}`)
if (kf.length !== 6236 || tz.length !== 6236) fail.push(`reference counts ${kf.length} ${tz.length}`)
if (new Set(verses.map((v) => v.verse_key)).size !== 6236) fail.push('repeated ayah')

// The app shows the KFGQPC text itself. Quran.com only supplies where each word sits.
// Its word splitting adds a space in a few places, so spaces are ignored here.
let exact = 0
const bare = (s) => s.replace(/[\u00a0\s]+/g, '')
verses.forEach((v, i) => {
  const [s, a] = v.verse_key.split(':').map(Number)
  if (kf[i].sora !== s || kf[i].aya_no !== a) return fail.push(`order at ${v.verse_key}`)
  if (bare(v.words.map((w) => w.text_qpc_hafs).join('')) === bare(kf[i].aya_text)) exact++
  else fail.push(`KFGQPC ${v.verse_key}`)
})

// Letter skeleton: drop marks, unify the letter forms that the two encodings write differently.
const BASMALA = 4
const skel = (s) => s.normalize('NFD')
  .replace(/[\u0670\u0610-\u061a\u064b-\u065f\u06d6-\u06ed\u08d0-\u08ff\u0640\u200c-\u200f\ufeff]/g, '')
  .replace(/[\u0660-\u0669\u06dd\s\u00a0]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/[ىیي]/g, 'ي').replace(/ٮ/g, 'ي')
  .replace(/[ؤ]/g, 'و').replace(/[ئء]/g, '').replace(/ک/g, 'ك')
let letters = 0
verses.forEach((v, i) => {
  let t = tz[i].t
  // Tanzil prefixes the basmala to ayah 1 of most surahs. It is not part of that ayah.
  if (tz[i].a === 1 && tz[i].s !== 1 && tz[i].s !== 9) t = t.replace(/^\ufeff/, '').split(' ').slice(BASMALA).join(' ')
  const a = skel(v.words.map((w) => w.text_qpc_hafs).join('')), b = skel(t)
  if (a === b) letters++
  // Tanzil writes the word in 12:39 and 12:41 with its small alef on a yeh. KFGQPC and
  // Quran.com both print it as in the Madinah mushaf, so theirs is kept.
  else if ((v.verse_key === '12:39' || v.verse_key === '12:41') && a === b.replace('يصيحبي', 'يصحبي')) letters++
  else fail.push(`Tanzil ${v.verse_key}\n   ours ${a}\n   ref  ${b}`)
})

const lineSet = new Map()
let last = [0, 0]
for (const v of verses) for (const w of v.words) {
  if (w.v1_page < last[0] || (w.v1_page === last[0] && w.line_v1 < last[1])) fail.push(`line order ${v.verse_key}`)
  last = [w.v1_page, w.line_v1]
  if (w.line_v1 < 1 || w.line_v1 > 15) fail.push(`line number ${v.verse_key} ${w.line_v1}`)
  lineSet.set(w.v1_page, (lineSet.get(w.v1_page) ?? new Set()).add(w.line_v1))
}
if (lineSet.size !== 604) fail.push(`pages with words ${lineSet.size}`)

console.log(`KFGQPC every mark   ${exact}/6236`)
console.log(`Tanzil letters      ${letters}/6236`)
console.log(`pages               ${lineSet.size}/604`)
if (fail.length) { console.error(`${fail.length} problems\n` + fail.slice(0, 12).join('\n')); process.exit(1) }
console.log('Quran text verified')
