import { createEffect, createSignal, on, onCleanup } from 'solid-js'
import type { Mushaf } from './mushaf'
import { seen, shownPage } from './passage'
import { cellsOf, loadPage, PAGE_TOTAL, pageOf, peekPage, wordStarts } from '../core/quran'
import { newCover, nextHidden, reach, uncover, type Cover, type Unit } from '../core/veil'
import { cursor, heard, position, reciter, silence, status, timesTable } from '../core/player'

// Hidden text. Every page keeps its own record of what has been uncovered, so turning a page and
// coming back finds it as it was. The mushaf only paints what is written here.
export const [veiled, setVeiled] = createSignal(false)
const [beat, setBeat] = createSignal(0)
const touch = () => setBeat((n) => n + 1)
const covers = new Map<number, Cover>()
let steps: { page: number; was: Cover }[] = []
let last = 0 // the page something was last uncovered on
let book: Mushaf | undefined

export const attach = (m: Mushaf | undefined) => { book = m }
export const turnPage = (by: number) => book?.turn(by)
function coverOf(page: number) {
  const data = peekPage(page)
  if (!data) return null
  let c = covers.get(page)
  if (!c) covers.set(page, (c = newCover(cellsOf(data).ayah.length)))
  return c
}
export const shownOf = (page: number) => (veiled() ? coverOf(page)?.shown ?? null : null)

/** Hides everything from here on, or brings the whole text back. */
export function veil(hide: boolean) {
  covers.clear(); steps = []; last = 0
  setVeiled(hide)
  book?.veil()
  touch()
}
/** Hides the text from one ayah on. What comes before it stays in sight. */
export function veilFrom(ayah: number) {
  if (!veiled()) veil(true)
  const page = pageOf(ayah), data = peekPage(page), c = coverOf(page)
  if (!data || !c) return
  save(page, c)
  const i = cellsOf(data).ayah.indexOf(ayah)
  c.shown.fill(1, 0, i).fill(0, i); c.edge = i
  last = page
  book?.veil(page)
  touch()
}

/** The page the next step belongs to. from is -1 when all that is on screen has been uncovered. */
function target() {
  const [a, b] = seen()
  let page = last >= a && last <= b ? last : shownPage()
  for (; page <= Math.max(b, shownPage()); page++) { const c = coverOf(page); if (!c) return { page, from: 0 }; const from = nextHidden(c); if (from >= 0) return { page, from } }
  return { page: page - 1, from: -1 }
}
export const complete = () => { beat(); return veiled() && target().from < 0 }
export const canUndo = () => { beat(); return steps.length > 0 }
/** The ayah the next step belongs to, so the reciter can take over from there. */
export function nextAyah() {
  const { page, from } = target(), data = peekPage(page)
  return data && from >= 0 ? cellsOf(data).ayah[from] : undefined
}

const save = (page: number, c: Cover) => { steps.push({ page, was: { shown: c.shown.slice(), edge: c.edge } }); if (steps.length > 200) steps.shift() }
function show(page: number, c: Cover, from: number, to: number, atOnce = false) {
  uncover(c, from, to)
  last = page
  book?.uncover(page, from, to, atOnce)
  book?.keep(page, to - 1)
  touch()
}
/** Where the next step begins, on a new page if this one is done. */
async function place() {
  let { page, from } = target()
  if (from < 0) { if (page === PAGE_TOTAL) return null; page++; book?.go(page); last = page }
  const data = await loadPage(page).catch(() => null), c = data && coverOf(page)
  if (!data || !c) return null
  from = nextHidden(c)
  return from < 0 ? null : { page, from, c, cells: cellsOf(data) }
}
let busy = false
/** Brings back the next word, line or ayah. */
export async function step(unit: Unit) {
  if (busy) return
  busy = true
  const at = await place()
  busy = false
  if (!at) return
  save(at.page, at.c)
  show(at.page, at.c, at.from, reach(at.cells, at.from, unit))
}
export function undo() {
  const s = steps.pop()
  if (!s) return
  covers.set(s.page, s.was)
  last = s.page
  book?.veil(s.page)
  book?.keep(s.page, Math.max(0, Math.min(s.was.edge, s.was.shown.length - 1)))
  touch()
}
/** Covers the finished pages on screen, to try them once more. */
export function again() {
  const [a, b] = seen(), first = Math.min(shownPage(), last || shownPage())
  for (let p = Math.max(a, first); p <= b; p++) { const c = coverOf(p); if (c && nextHidden(c) < 0) { save(p, c); c.shown.fill(0); c.edge = 0; book?.veil(p) } }
  last = Math.max(a, first)
  book?.keep(last, 0)
  touch()
}
export const nextPage = () => { const p = target().page; if (p < PAGE_TOTAL) { last = 0; book?.go(p + 1) } }
/** A touch on hidden text brings back that ayah alone. */
export function peek(ayah: number) {
  const page = pageOf(ayah), data = peekPage(page), c = coverOf(page)
  if (!data || !c) return
  const from = cellsOf(data).ayah.indexOf(ayah)
  save(page, c)
  show(page, c, from, reach(cellsOf(data), from, 'ayah'))
}

export interface Pull { to(share: number): void; end(finish: boolean): void }
/** One pull of the bar is one line: the cover follows the finger along it. */
export function startPull(): Pull | null {
  const { page, from } = target(), data = peekPage(page), c = coverOf(page)
  if (!data || !c || from < 0 || !book) return null
  const end = reach(cellsOf(data), from, 'line'), widths = book.widths(page, from, end), total = widths.reduce((a, b) => a + b, 0)
  let done = from, share = 0, saved = false
  const open = (to: number) => { if (to <= done) return; if (!saved) { save(page, c); saved = true } show(page, c, done, to, true); done = to; share = 0 }
  return {
    to(part) {
      let left = Math.min(1, part) * total, i = from
      while (i < end && left >= widths[i - from] - 0.5) left -= widths[i++ - from]
      open(i)
      if (i < end && i === done) { share = left / widths[i - from]; book?.part(page, i, share) }
    },
    end(finish) {
      if (finish) open(end)
      else if (share > 0.4) open(done + 1)
      else if (share) book?.part(page, done, 0)
      share = 0
    },
  }
}

/** The first n words of an ayah have been recited. */
async function said(ayah: number, n: number) {
  const page = pageOf(ayah), data = peekPage(page) ?? (await loadPage(page).catch(() => null)), c = data && coverOf(page)
  if (!data || !c || !veiled()) return
  const cells = cellsOf(data), from = cells.ayah.indexOf(ayah), to = Math.min(from + n, reach(cells, from, 'ayah'))
  let first = from
  while (first < to && c.shown[first]) first++
  if (to > c.edge || c.edge > reach(cells, from, 'ayah')) c.edge = to
  if (first >= to) return
  uncover(c, first, to)
  last = page
  book?.uncover(page, first, to)
  touch()
}
/** While the reciter reads, hidden words come back as they are said. */
export function followReciter() {
  createEffect(on(heard, (h) => { if (h && veiled()) void said(h.at, 999) }, { defer: true }))
  createEffect(() => {
    const c = cursor(), who = reciter().id, times = timesTable()
    if (!veiled() || !c || silence() || status() !== 'playing') return
    let starts: number[] | null = null, shown = 0, over = false
    void wordStarts(who, c.at, (times?.[c.at] ?? 0) * 100).then((s) => { starts = s }, () => { starts = [0] }) // without times the ayah comes back whole
    const tick = setInterval(() => {
      const p = position()
      if (!starts || !p || over) return
      let n = starts.length === 1 && starts[0] === 0 ? 999 : 0
      while (n < starts.length && starts[n] <= p.at) n++
      if (n > shown) { shown = n; void said(c.at, n) }
    }, 60)
    onCleanup(() => { over = true; clearInterval(tick) })
  })
}
