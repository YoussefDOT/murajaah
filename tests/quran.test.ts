import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AYAH_TOTAL, fileOf, juzOf, PAGE_START, pageOf, rangeOf, RECITERS, RUB_START, SURAHS, surahOf, type Line } from '../src/core/quran'

const pages: Line[][] = Array.from({ length: 31 }, (_, c) => JSON.parse(readFileSync(`public/q/${c}.json`, 'utf8'))).flat()

describe('shipped Quran text', () => {
  it('is the verified text, character for character', () => {
    const text = Array(AYAH_TOTAL).fill('')
    for (const l of pages.flat()) if (typeof l[0] === 'number') for (let i = 2; i < l.length; i += 2) text[l[i] as number] += (text[l[i] as number] ? ' ' : '') + l[i + 1]
    expect(createHash('sha256').update(text.join('\n')).digest('hex')).toBe(readFileSync('data/text.sha256', 'utf8').trim())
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
    for (const l of pages.flat()) if (typeof l[0] === 'number') for (let i = 2; i < l.length; i += 2) end.set(l[i] as number, String(l[i + 1]).split(' ').at(-1)!)
    for (let a = 0; a < AYAH_TOTAL; a++) expect(end.get(a)).toBe(ar(a - surahOf(a).start + 1))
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
