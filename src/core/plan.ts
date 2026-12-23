import { PAGE_START, pageOf, type Range, type Scope } from './quran'

/** A silence. sec is a fixed length, ayah is a multiple of what was just recited. */
export type Pause = { kind: 'none' } | { kind: 'sec'; value: number } | { kind: 'ayah'; value: number }
export const NO_PAUSE: Pause = { kind: 'none' }

export interface Plan {
  scope: Scope
  range: Range
  /** How many times the whole passage plays. 0 means until stopped. */
  rounds: number
  /** How many times each ayah plays on its own. */
  each: number
  /** After an ayah's own repeats, play it again joined to its neighbours. */
  link: { before: number | 'page'; after: number; times: number }
  pauses: {
    /** between two repeats of the same ayah or of the same group */
    repeat: Pause
    /** when an ayah's own repeats are done, before moving on */
    ayahDone: Pause
    /** before a joined group starts */
    beforeLink: Pause
    /** after a joined group is done */
    afterLink: Pause
    /** before the passage starts again */
    round: Pause
  }
}
export type PauseSlot = keyof Plan['pauses']

/** One step of the passage: some ayahs in a row, played a number of times. */
export interface Unit { kind: 'each' | 'link'; index: number; first: number; last: number; times: number }

/** Where playback stands. at is the ayah being recited inside the unit. */
export interface Cursor { round: number; ayah: number; kind: 'each' | 'link'; rep: number; at: number }

const groupOf = (p: Plan, ayah: number) => {
  const { before, after } = p.link
  const back = before === 'page' ? Math.max(p.range.from, PAGE_START[pageOf(ayah) - 1]) : Math.max(p.range.from, ayah - before)
  return { first: back, last: Math.min(p.range.to, ayah + after) }
}
export const hasLink = (p: Plan) => p.link.times > 0 && (p.link.before === 'page' || p.link.before > 0 || p.link.after > 0)

/** The one or two units that belong to an ayah. */
export function unitsOf(p: Plan, ayah: number): Unit[] {
  const out: Unit[] = []
  if (p.each > 0) out.push({ kind: 'each', index: ayah, first: ayah, last: ayah, times: p.each })
  if (hasLink(p)) {
    const g = groupOf(p, ayah)
    if (g.last > g.first) out.push({ kind: 'link', index: ayah, ...g, times: p.link.times })
  }
  // With no single repeats, an ayah that has no neighbour yet would be skipped. Play it once.
  if (!out.length) out.push({ kind: 'each', index: ayah, first: ayah, last: ayah, times: 1 })
  return out
}
export const unitAt = (p: Plan, c: Cursor) => { const u = unitsOf(p, c.ayah); return u.find((x) => x.kind === c.kind) ?? u[0] }

const enter = (u: Unit, round: number): Cursor => ({ round, ayah: u.index, kind: u.kind, rep: 1, at: u.first })
export const startAt = (p: Plan, ayah = p.range.from, round = 1): Cursor => {
  const a = Math.min(p.range.to, Math.max(p.range.from, ayah))
  return enter(unitsOf(p, a)[0], round)
}

const longer = (...list: Pause[]) => {
  // Two silences never stack. A fixed one beats one measured by the ayah.
  const sec = list.filter((x) => x.kind === 'sec').sort((a, b) => (b as { value: number }).value - (a as { value: number }).value)[0]
  const rel = list.filter((x) => x.kind === 'ayah').sort((a, b) => (b as { value: number }).value - (a as { value: number }).value)[0]
  return sec ?? rel ?? NO_PAUSE
}

/** What comes after this ayah finishes, and the silence before it. null at the very end. */
export function next(p: Plan, c: Cursor): { cursor: Cursor; pause: Pause } | null {
  const u = unitAt(p, c)
  if (c.at < u.last) return { cursor: { ...c, at: c.at + 1 }, pause: NO_PAUSE }
  if (c.rep < u.times) return { cursor: { ...c, rep: c.rep + 1, at: u.first }, pause: p.pauses.repeat }
  const leaving = u.kind === 'each' ? p.pauses.ayahDone : p.pauses.afterLink
  const n = nextUnit(p, c)
  if (!n) return null
  const wraps = n.round !== c.round
  return { cursor: n, pause: longer(leaving, n.kind === 'link' ? p.pauses.beforeLink : NO_PAUSE, wraps ? p.pauses.round : NO_PAUSE) }
}

/** Start of the following unit, crossing into the next round when the passage ends. */
export function nextUnit(p: Plan, c: Cursor): Cursor | null {
  const units = unitsOf(p, c.ayah)
  const i = units.findIndex((x) => x.kind === c.kind)
  if (units[i + 1]) return enter(units[i + 1], c.round)
  if (c.ayah < p.range.to) return enter(unitsOf(p, c.ayah + 1)[0], c.round)
  if (p.rounds === 0 || c.round < p.rounds) return startAt(p, p.range.from, c.round + 1)
  return null
}

/** Start of this unit, or of the one before when already at the start. */
export function prevUnit(p: Plan, c: Cursor): Cursor {
  const u = unitAt(p, c)
  if (c.rep > 1 || c.at > u.first) return enter(u, c.round)
  const units = unitsOf(p, c.ayah)
  const i = units.findIndex((x) => x.kind === c.kind)
  if (i > 0) return enter(units[i - 1], c.round)
  if (c.ayah > p.range.from) return enter(unitsOf(p, c.ayah - 1).at(-1)!, c.round)
  return c.round > 1 ? enter(unitsOf(p, p.range.to).at(-1)!, c.round - 1) : enter(u, 1)
}

/** Keeps the listener on the same ayah when the plan is changed while playing. */
export function carry(p: Plan, c: Cursor): Cursor {
  const ayah = c.at < p.range.from || c.at > p.range.to ? p.range.from : Math.min(p.range.to, Math.max(p.range.from, c.ayah))
  const round = p.rounds ? Math.min(c.round, p.rounds) : c.round
  const u = unitsOf(p, ayah).find((x) => x.kind === c.kind)
  if (!u) return startAt(p, ayah, round)
  return { round, ayah, kind: u.kind, rep: Math.min(c.rep, u.times), at: Math.min(u.last, Math.max(u.first, c.at)) }
}

export const pauseMs = (x: Pause, justPlayedMs: number) =>
  x.kind === 'none' ? 0 : x.kind === 'sec' ? x.value * 1000 : Math.round(justPlayedMs * x.value)

/** Time for one round, and how much of it is done at the cursor. In milliseconds. */
export function measure(p: Plan, times: Uint16Array | null, speed = 1, cursor?: Cursor) {
  // Prefix sums make this quick even for a whole juz joined from the top of each page.
  const { from, to } = p.range
  const sum = new Float64Array(to - from + 2)
  for (let a = from; a <= to; a++) sum[a - from + 1] = sum[a - from] + ((times ? times[a] : 80) * 100) / speed
  const span = (first: number, last: number) => sum[last - from + 1] - sum[first - from]
  let total = 0, done = 0, plays = 0
  let owed: Pause = NO_PAUSE, owedMs = 0
  for (let a = from; a <= to; a++) {
    for (const u of unitsOf(p, a)) {
      const len = span(u.first, u.last)
      if (a > from || u.kind === 'link') total += pauseMs(longer(owed, u.kind === 'link' ? p.pauses.beforeLink : NO_PAUSE), owedMs)
      const rep = pauseMs(p.pauses.repeat, len)
      if (cursor && cursor.ayah === a && cursor.kind === u.kind) done = total + (cursor.rep - 1) * (len + rep) + (cursor.at > u.first ? span(u.first, cursor.at - 1) : 0)
      total += len * u.times + rep * (u.times - 1)
      plays += u.times * (u.last - u.first + 1)
      owed = u.kind === 'each' ? p.pauses.ayahDone : p.pauses.afterLink
      owedMs = len
    }
  }
  const between = pauseMs(longer(owed, p.pauses.round), owedMs)
  const all = p.rounds ? total * p.rounds + between * (p.rounds - 1) : Infinity
  return { round: total, all, plays, done: cursor ? done + (cursor.round - 1) * (total + between) : 0 }
}

export type PresetId = 'each' | 'prev' | 'stack' | 'echo' | 'listen'
export const PRESETS: Record<PresetId, Pick<Plan, 'rounds' | 'each' | 'link' | 'pauses'>> = {
  each: { rounds: 5, each: 3, link: { before: 0, after: 0, times: 0 }, pauses: pauses() },
  prev: { rounds: 1, each: 3, link: { before: 1, after: 0, times: 3 }, pauses: pauses() },
  stack: { rounds: 1, each: 3, link: { before: 'page', after: 0, times: 3 }, pauses: pauses() },
  echo: { rounds: 1, each: 2, link: { before: 0, after: 0, times: 0 }, pauses: pauses({ repeat: { kind: 'ayah', value: 1 }, ayahDone: { kind: 'ayah', value: 1 } }) },
  listen: { rounds: 3, each: 1, link: { before: 0, after: 0, times: 0 }, pauses: pauses() },
}
export function pauses(x: Partial<Plan['pauses']> = {}): Plan['pauses'] {
  return { repeat: NO_PAUSE, ayahDone: NO_PAUSE, beforeLink: NO_PAUSE, afterLink: NO_PAUSE, round: NO_PAUSE, ...x }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export const presetOf = (p: Plan): PresetId | null =>
  (Object.keys(PRESETS) as PresetId[]).find((k) => { const q = PRESETS[k]; return q.each === p.each && q.rounds === p.rounds && same(q.link, p.link) && same(q.pauses, p.pauses) }) ?? null
