import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AYAH_TOTAL, cellsOf, fileOf, isSign, juzOf, PAGE_START, pageOf, plainText, rangeOf, RECITERS, RUB_START, SURAHS, surahOf, type Page } from '../src/core/quran'
import { TIMED } from '../src/data/meta.gen'

const book: Page[] = Array.from({ length: 31 }, (_, c) => JSON.parse(readFileSync(`public/q/${c}.json`, 'utf8'))).flat()
const pages = book.map((p) => p.l)
/** Every piece of an ayah on a line, in order: [ayah, text, glyphs]. */
const pieces = pages.flat().flatMap((l) => (typeof l[0] === 'number' ? Array.from({ length: (l.length - 3) / 3 }, (_, i) => l.slice(3 + i * 3, 6 + i * 3) as [number, string, string]) : []))

describe('shipped Quran text', () => {
  it('is the verified text, character for character', () => {
    const text = Array(AYAH_TOTAL).fill('')
    for (const [a, t] of pieces) text[a] += (text[a] ? ' ' : '') + t
    expect(createHash('sha256').update(text.map(plainText).join('\n')).digest('hex')).toBe(readFileSync('data/text.sha256', 'utf8').trim())
  })
  it('has 604 pages of 15 lines, and 8 on the first two', () => {
    expect(pages).toHaveLength(604)
    pages.forEach((p, i) => expect(p).toHaveLength(i < 2 ? 8 : 15))
  })
  it('shows each surah title once and in order', () => {
    expect(pages.flat().filter((l) => l[0] === 's').map((l) => l[1])).toEqual(SURAHS.map((s) => s.n))
    expect(pages.flat().filter((l) => l[0] === 'b')).toHaveLength(112)
  })
  it('numbers each ayah with its own number', () => {
    const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
    const end = new Map<number, string>()
    for (const [a, t] of pieces) end.set(a, t.split(' ').at(-1)!)
    for (let a = 0; a < AYAH_TOTAL; a++) expect(end.get(a)).toBe(ar(a - surahOf(a).start + 1))
  })
})

describe('the 1405H handwriting', () => {
  it('has glyphs for every word, and no page uses one twice', () => {
    for (const [, t, g] of pieces) expect(g.split(' ')).toHaveLength(t.split(' ').length)
    pages.forEach((p) => { const all = p.flatMap((l) => (typeof l[0] === 'number' ? l.filter((_, i) => i >= 3 && i % 3 === 2).join('').replace(/ /g, '') : '')).join(''); expect(new Set(all).size).toBe(all.length) })
  })
  it('fills every full line to the width of its page', () => {
    const { hand } = JSON.parse(readFileSync('data/widths.json', 'utf8')) as { hand: number[][] }
    let full = 0
    pages.forEach((p, i) => p.forEach((l, j) => { if (typeof l[0] === 'number' && l[1]) { full++; expect(Math.abs(hand[i][j] - book[i].w), `page ${i + 1} line ${j + 1}`).toBeLessThan(0.5) } }))
    expect(full).toBe(8800)
  })
  it('starts the three lines that Quran.com has wrong with the right word', () => {
    const first = (page: number, line: number) => plainText(String(pages[page - 1][line - 1][4])).split(' ')[0]
    expect(first(177, 12)).toBe('وَهُمۡ')
    expect(first(443, 13)).toBe('وَصَدَقَ')
    expect(first(454, 12)).toBe('۩')
  })
  it('counts words the same way in the pages and in the timings', () => {
    const count = Array(AYAH_TOTAL).fill(0)
    for (const [a, t] of pieces) count[a] += t.split(' ').filter((w) => !isSign(w)).length
    expect(book.reduce((n, p) => n + cellsOf(p).ayah.length, 0)).toBe(77429)
    for (const id of [...TIMED, 'any']) { const b = readFileSync(`public/w/${id}.bin`); expect([...b.subarray(0, AYAH_TOTAL)]).toEqual(count); expect(b.length).toBe(AYAH_TOTAL + 77429) }
  })
})

describe('structure', () => {
  it('matches well known places', () => {
    expect(SURAHS).toHaveLength(114)
    expect(SURAHS[17].name).toBe('الكهف')
    expect(SURAHS[17].page).toBe(293)
    expect(SURAHS[66].page).toBe(562)
    expect(pageOf(SURAHS[1].start + 254)).toBe(42) // ayat al-kursi
    expect(juzOf(SURAHS[77].start)).toBe(30)
    expect(PAGE_START).toHaveLength(604)
    expect(RUB_START).toHaveLength(240)
  })
  it('ranges cover the text with no gaps', () => {
    for (const s of ['page', 'rub', 'hizb', 'juz', 'surah'] as const) {
      let a = 0, n = 0
      while (a < AYAH_TOTAL) { const r = rangeOf(s, a); expect(r.from).toBe(a); a = r.to + 1; n++ }
      expect(n).toBe({ page: 604, rub: 240, hizb: 60, juz: 30, surah: 114 }[s])
    }
  })
  it('names audio files', () => {
    expect(fileOf(0)).toBe('001001.mp3')
    expect(fileOf(AYAH_TOTAL - 1)).toBe('114006.mp3')
  })
  it('has lengths for every reciter', () => { for (const r of RECITERS) expect(statSync(`public/d/${r.id}.bin`).size).toBe(AYAH_TOTAL * 2) })
})

it('every surah name is the KFGQPC title without its marks', () => {
  const bare = (t: string) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/ى/g, 'ي').trim()
  for (const s of SURAHS) expect(s.name.replace(/ى/g, 'ي')).toBe(bare(s.title))
  expect([14, 42, 76, 82, 84].map((n) => SURAHS[n - 1].name)).toEqual(['إبراهيم', 'الشورى', 'الإنسان', 'الانفطار', 'الانشقاق'])
})
