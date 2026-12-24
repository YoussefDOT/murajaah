import { createSignal } from 'solid-js'
import type { Cursor, Plan } from './plan'
import type { Binding } from './press'
import { PRESETS } from './plan'
import { rangeOf, SURAHS } from './quran'

const PREFIX = 'mj.'
const read = <T>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(PREFIX + key); return v === null ? fallback : JSON.parse(v) } catch { return fallback }
}
const write = (key: string, value: unknown) => { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* storage full or blocked */ } }
function saved<T>(key: string, fallback: T) {
  const [get, set] = createSignal<T>(read(key, fallback))
  return [get, (v: T) => { set(() => v); write(key, v) }] as const
}

export const [reciterId, setReciterId] = saved('reciter', 'husary')
export const [theme, setTheme] = saved<'auto' | 'light' | 'dark'>('theme', 'auto')
export const [view, setView] = saved<'scroll' | 'pages'>('view', innerWidth >= 900 ? 'pages' : 'scroll')
/** The line along the outer edge of a page: right for a right-hand page, left for a left-hand one. */
export const [edge, setEdge] = saved('edge', true)
/** How hidden text is brought back. */
export const [control, setControl] = saved<'buttons' | 'bar'>('control', 'buttons')
/** What the buttons of a Bluetooth remote or a keyboard do, by the name the browser gives each. */
export const [bindings, setBindings] = saved<Record<string, Binding>>('keys', {})
/** Earphone buttons bring back hidden text while nothing is being recited. */
export const [earbuds, setEarbuds] = saved('earbuds', false)
export const [speed, setSpeed] = saved('speed', 1)
export const [awake, setAwake] = saved('awake', true)
export const [onboarded, setOnboarded] = saved('onboarded', false)
export const [lastPage, setLastPage] = saved('page', 582)
const first = SURAHS[77].start
export const [plan, setPlanRaw] = saved<Plan>('plan', { scope: 'page', range: rangeOf('page', first), ...PRESETS.prev })

/** A passage the user has started. One entry per passage, newest first. */
export interface Session { id: string; plan: Plan; cursor: Cursor; at: number; finished: number }
export const [sessions, setSessions] = saved<Session[]>('sessions', [])
const idOf = (p: Plan) => `${p.range.from}-${p.range.to}`
export function remember(p: Plan, cursor: Cursor, finished = false) {
  const id = idOf(p)
  const old = sessions().find((s) => s.id === id)
  setSessions([{ id, plan: p, cursor, at: Date.now(), finished: (old?.finished ?? 0) + (finished ? 1 : 0) }, ...sessions().filter((s) => s.id !== id)].slice(0, 12))
}
export const forget = (id: string) => setSessions(sessions().filter((s) => s.id !== id))
export const sessionFor = (p: Plan) => sessions().find((s) => s.id === idOf(p))

export function applyTheme() {
  const dark = theme() === 'dark' || (theme() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0e1211' : '#f4f6f5')
}
