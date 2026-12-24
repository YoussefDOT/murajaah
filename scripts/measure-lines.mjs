// Measures the natural width of every printed line, once, in Chrome: in the handwriting of its own
// page, where all full lines must come out equal, and in the KFGQPC Hafs font that stands in for it.
// build-data.mjs uses the widths, so phones never have to measure or justify anything.
import { readFile, writeFile } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'
const root = new URL('../', import.meta.url)
const base64 = async (p) => (await readFile(new URL(`data/raw/${p}`, root))).toString('base64')
const lines = JSON.parse(await readFile(new URL('data/raw/lines.json', root), 'utf8'))
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const measure = async (tab, font, list) => tab.evaluate(async (data, texts) => {
  const face = new FontFace('M', `url(data:font/woff2;base64,${data})`)
  document.fonts.clear(); document.fonts.add(await face.load())
  const c = document.createElement('canvas').getContext('2d')
  c.font = '100px M'; c.direction = 'rtl'
  return texts.map((p) => p.map((t) => (t ? Math.round(c.measureText(t).width) / 100 : 0)))
}, font, list)
const spare = await measure(await browser.newPage(), await base64('fonts/UthmanicHafs1Ver18.woff2'), lines.map((p) => p.map((l) => l[0])))
const hand = Array(604), space = Array(604), queue = Array.from({ length: 604 }, (_, i) => i)
await Promise.all(Array.from({ length: 6 }, async () => {
  const tab = await browser.newPage()
  for (let p; (p = queue.shift()) !== undefined; ) {
    const [widths, [gap]] = await measure(tab, await base64(`fonts-v1/p${p + 1}.woff2`), [lines[p].map((l) => l[1]), [' ']])
    hand[p] = widths; space[p] = gap
  }
}))
await browser.close()
await writeFile(new URL('data/widths.json', root), JSON.stringify({ spare, hand, space }))
console.log('measured', spare.flat().filter(Boolean).length, hand.flat().filter(Boolean).length)
