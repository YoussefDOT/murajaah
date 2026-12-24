// When each word is said, so the hidden text can appear along with the reciter.
//   public/w/ID.bin   one reciter, steps of a tenth of a second
//   public/w/any.bin  the average rhythm of the plain recitations, steps of 1/255 of the ayah,
//                     for the reciters nobody has timed yet
// Both begin with the number of words in each of the 6236 ayahs (one byte each). Then comes one byte
// for every word: the time since the word before it, or since the start of the ayah.
// Source: github.com/cpfair/quran-align, CC BY 4.0.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const raw = new URL('data/raw/align/', root)
const FILES = {
  husary: 'Husary_64kbps', 'husary-muallim': 'Husary_Muallim_128kbps', minshawi: 'Minshawy_Murattal_128kbps', 'minshawi-mujawwad': 'Minshawy_Mujawwad_192kbps',
  abdulbasit: 'Abdul_Basit_Murattal_64kbps', 'abdulbasit-mujawwad': 'Abdul_Basit_Mujawwad_128kbps', tablawi: 'Mohammad_al_Tablaway_128kbps', alafasy: 'Alafasy_128kbps',
  sudais: 'Abdurrahmaan_As-Sudais_192kbps', shuraym: 'Saood_ash-Shuraym_128kbps', shatri: 'Abu_Bakr_Ash-Shaatree_128kbps', rifai: 'Hani_Rifai_192kbps',
}
const PLAIN = ['husary', 'minshawi', 'abdulbasit', 'tablawi', 'alafasy', 'sudais', 'shuraym', 'shatri', 'rifai']

await mkdir(raw, { recursive: true })
if (!(await access(new URL('Husary_64kbps.json', raw)).then(() => true, () => false))) {
  const zip = new URL('align.zip', raw)
  const r = await fetch('https://github.com/cpfair/quran-align/releases/download/release-2016-11-24/quran-align-data-2016-11-24.zip')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  await writeFile(zip, Buffer.from(await r.arrayBuffer()))
  execFileSync('unzip', ['-qo', fileURLToPath(zip), '-d', fileURLToPath(raw)])
}
const verses = (await Promise.all(Array.from({ length: 604 }, async (_, i) => JSON.parse(await readFile(new URL(`data/raw/pages-v1/${i + 1}.json`, root), 'utf8'))))).flat()
const at = new Map(verses.map((v, i) => [v.verse_key, i]))
const count = verses.map((v) => v.words.length - 1)
const total = count.reduce((a, b) => a + b, 0)

/** Start of every word in ms. A word that could not be timed appears with the one before it. */
async function read(id) {
  const text = await readFile(new URL(`${FILES[id]}.json`, raw), 'utf8')
  const out = count.map((n) => Array(n).fill(-1))
  // One file has the output of a crashed command in front of the data.
  for (const { surah, ayah, segments } of JSON.parse(text.slice(text.search(/\[\s*\{/)))) for (const [a, , start] of segments ?? []) {
    const list = out[at.get(`${surah}:${ayah}`)]
    if (a < list.length && list[a] < 0) list[a] = start
  }
  for (const list of out) list.reduce((last, t, i) => (list[i] = Math.max(last, t)), 0)
  return out
}
/** Rounds the running time, not the steps, so the error never adds up. */
function pack(list, unit) {
  const out = Buffer.alloc(6236 + total)
  let o = 6236
  list.forEach((words, a) => { out[a] = words.length; let sum = 0; for (const t of words) { const d = Math.min(255, Math.max(0, Math.round(t / unit(a)) - sum)); out[o++] = d; sum += d } })
  return out
}
await mkdir(new URL('public/w/', root), { recursive: true })
const parts = await Promise.all(Object.keys(FILES).map(async (id) => {
  const list = await read(id), b = await readFile(new URL(`public/d/${id}.bin`, root))
  await writeFile(new URL(`public/w/${id}.bin`, root), pack(list, () => 100))
  return [id, list, new Uint16Array(b.buffer, b.byteOffset, 6236)]
}))
const plain = parts.filter(([id]) => PLAIN.includes(id))
const mean = count.map((n, a) => Array.from({ length: n }, (_, i) => plain.reduce((s, [, l, t]) => s + l[a][i] / (t[a] * 100), 0) / plain.length))
await writeFile(new URL('public/w/any.bin', root), pack(mean, () => 1 / 255))
console.log('timed', parts.length, 'words', total)
