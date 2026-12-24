import type { Cells } from './quran'

/** How much comes back at once. */
export type Unit = 'word' | 'line' | 'ayah'
/** The hidden text of one page: which words can be seen, and where the reader has got to. */
export interface Cover { shown: Uint8Array; edge: number }

export const newCover = (words: number): Cover => ({ shown: new Uint8Array(words), edge: 0 })
/** The next hidden word from where the reader is, or -1 when the page has none left. */
export function nextHidden(c: Cover) {
  for (let i = c.edge; i < c.shown.length; i++) if (!c.shown[i]) return i
  return -1
}
/** The end of the word, line or ayah that begins at this word. */
export function reach(cells: Cells, from: number, unit: Unit) {
  if (unit === 'word') return from + 1
  const list = unit === 'line' ? cells.line : cells.ayah
  let to = from + 1
  while (to < list.length && list[to] === list[from]) to++
  return to
}
/** Words come back up to here, and the reader goes on from here. */
export function uncover(c: Cover, from: number, to: number) { c.shown.fill(1, from, to); c.edge = to }
