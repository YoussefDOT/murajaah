// Measures the natural width of every printed line in the KFGQPC font, once, in Chrome.
// build-data.mjs uses the widths to fill each line the way the printed page does,
// so phones never have to measure or justify anything.
import { readFile, writeFile } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'
const root = new URL('../', import.meta.url)
const font = (await readFile(new URL('data/raw/fonts/UthmanicHafs1Ver18.woff2', root))).toString('base64')
const lines = JSON.parse(await readFile(new URL('data/raw/lines.json', root), 'utf8'))
const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await browser.newPage()
await page.setContent(`<style>@font-face{font-family:H;src:url(data:font/woff2;base64,${font})}</style><p style="font-family:H">ب</p>`)
await page.evaluate(() => document.fonts.ready)
const widths = await page.evaluate((all) => {
  const c = document.createElement('canvas').getContext('2d')
  c.font = '100px H'; c.direction = 'rtl'
  return all.map((p) => p.map((t) => (t ? Math.round(c.measureText(t).width) / 100 : 0)))
}, lines)
await browser.close()
await writeFile(new URL('data/widths.json', root), JSON.stringify(widths))
console.log('measured', widths.flat().filter(Boolean).length)
