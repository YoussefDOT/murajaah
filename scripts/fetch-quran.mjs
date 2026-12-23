// Downloads the Hafs text with the Madinah mushaf page and line layout from the
// Quran.com API. The raw answers are kept untouched in data/raw so that the
// build and the verification both start from exactly what the source sent.
// Page and line come from line_v2/v2_page (the 1421H print). The plain line_number
// field mixes two print editions, so it must not be used.
import { mkdir, writeFile, access } from 'node:fs/promises'

const OUT = new URL('../data/raw/pages/', import.meta.url)
await mkdir(OUT, { recursive: true })

const url = (p) =>
  `https://api.quran.com/api/v4/verses/by_page/${p}?words=true&per_page=50` +
  `&word_fields=text_qpc_hafs,line_v2,v2_page`

async function getPage(p) {
  const file = new URL(`${p}.json`, OUT)
  if (await access(file).then(() => true, () => false)) return
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url(p), { signal: AbortSignal.timeout(10_000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const d = await r.json()
      if (!d.verses?.length || d.pagination?.next_page) throw new Error('incomplete page')
      await writeFile(file, JSON.stringify(d.verses))
      return
    } catch (e) {
      if (attempt === 8) throw new Error(`page ${p}: ${e.message}`)
      await new Promise((r) => setTimeout(r, 600 * attempt))
    }
  }
}

const queue = Array.from({ length: 604 }, (_, i) => i + 1)
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await getPage(queue.shift()) }))

// King Fahd Complex's own published text (Hafs, v18). This is the text the app shows.
const kf = await fetch('https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/main/hafs/data/hafsData_v18.json')
await writeFile(new URL('../data/raw/kfgqpc-hafs-v18.json', import.meta.url), await kf.text())
const chapters = await (await fetch('https://api.quran.com/api/v4/chapters?language=ar')).json()
await writeFile(new URL('../data/raw/chapters.json', import.meta.url), JSON.stringify(chapters.chapters))
// Independent copy of the text, used only to cross-check the one above.
const tanzil = await (await fetch('https://api.alquran.cloud/v1/quran/quran-uthmani')).json()
await writeFile(new URL('../data/raw/tanzil-uthmani.json', import.meta.url), JSON.stringify(tanzil.data))
console.log('done')
