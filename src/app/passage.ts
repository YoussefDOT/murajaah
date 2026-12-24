import { batch, createSignal } from 'solid-js'
import { openReader, route } from './nav'
import { PAGE_START, pageOf, rangeOf, SURAHS, type Scope } from '../core/quran'
import { startAt, type Cursor, type Plan } from '../core/plan'
import { active, cursor, setPlan, start, status, stop } from '../core/player'
import { lastPage, plan, sessionFor } from '../core/store'

// What the reader looks at and what is being recited are two different things.
// The mushaf follows the recitation only while the reader stays with it.
export const [shownPage, setShownPage] = createSignal(lastPage())
/** The first and last page that can be seen right now. */
export const [seen, setSeen] = createSignal<[number, number]>([0, 0])
export const [following, setFollowing] = createSignal(true)
/** Goes up when the mushaf should come back to the ayah being recited. */
export const [recall, setRecall] = createSignal(0)
/** A passage picked while another one is still playing. */
const [draft, setDraft] = createSignal<Plan | null>(null)

export const sees = (page: number) => page >= seen()[0] && page <= seen()[1]
export const away = () => { const c = cursor(); return route().name === 'reader' && active() && !!c && !following() && !sees(pageOf(c.at)) }
const sounding = () => status() === 'playing' || status() === 'loading'
/** Whether the dock belongs to the recitation. A paused one gives way to the page on screen. */
export const live = () => active() && (sounding() || !away())

/** The passage the play button would start: the user's plan, moved to the page on screen. */
export function planFor(page: number): Plan {
  const p = draft() ?? plan()
  const first = PAGE_START[page - 1], last = (PAGE_START[page] ?? 6236) - 1
  if (p.range.from <= last && p.range.to >= first) return p
  if (p.scope === 'custom') return { ...p, scope: 'page', range: rangeOf('page', first) }
  const opening = p.scope === 'surah' && SURAHS.find((s) => s.start >= first && s.start <= last)
  return { ...p, range: rangeOf(p.scope, opening ? opening.start : first) }
}
export const comeBack = () => { batch(() => { setDraft(null); setFollowing(true) }); setRecall((n) => n + 1) }

/** Every start goes through here, so the mushaf always goes along with a new recitation. */
export function play(p: Plan, from?: Cursor) {
  batch(() => { setDraft(null); setFollowing(true) })
  start(p, from)
  setRecall((n) => n + 1)
}
export const resume = (p: Plan) => play(p, sessionFor(p)?.cursor)
/** Plays what is on screen: picks up a review that stands on this page, otherwise starts at its first ayah. */
export function playShown(from?: number) {
  const page = shownPage(), p = planFor(page), s = sessionFor(p)
  if (from !== undefined && from >= p.range.from && from <= p.range.to) return play(p, startAt(p, from))
  play(p, s && pageOf(s.cursor.at) === page ? s.cursor : startAt(p, PAGE_START[page - 1]))
}
/** Makes the page on screen the current passage, before its settings are opened. Its place in the old one is kept. */
export function settle() {
  if (live()) return
  const p = planFor(shownPage())
  if (active()) stop()
  setDraft(null)
  setPlan(p)
}
/** Opens a passage from the index. What is playing goes on until the user plays something else. */
export function pick(ayah: number, by: Scope) {
  const scope = by as Exclude<Scope, 'custom'>, range = rangeOf(scope, ayah), p: Plan = { ...plan(), scope, range }
  if (sounding()) setDraft(p)
  else if (!active() || plan().range.from !== range.from || plan().range.to !== range.to) { if (active()) stop(); setDraft(null); setPlan(p) }
  openReader(pageOf(ayah), ayah)
}
