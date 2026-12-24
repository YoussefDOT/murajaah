import { batch, createSignal } from 'solid-js'

export type SheetName = 'repeat' | 'player' | 'reciters' | 'settings' | 'downloads' | 'index' | 'about' | 'view' | 'remote'
export type IndexMode = 'surah' | 'page' | 'rub' | 'hizb' | 'juz'
type Route = { name: 'home' } | { name: 'reader'; page: number; ayah?: number }
const parse = (): Route => {
  const m = location.hash.match(/^#\/p\/(\d+)(?:\/(\d+))?/)
  return m ? { name: 'reader', page: Math.min(604, Math.max(1, +m[1])), ayah: m[2] ? +m[2] : undefined } : { name: 'home' }
}
history.scrollRestoration = 'manual'
export const [route, setRoute] = createSignal<Route>(parse())
export const [sheet, setSheet] = createSignal<SheetName | null>(null)
export const [indexMode, setIndexMode] = createSignal<IndexMode>('surah')

// Every sheet is a history entry, so the phone's back gesture closes it.
// A sheet opened from another one goes back to it.
const depthNow = () => (history.state?.sheet ? (history.state.depth ?? 1) : 0)
export const [depth, setDepth] = createSignal(depthNow())
export function openSheet(name: SheetName) { const n = depthNow() + 1; history.pushState({ sheet: name, depth: n }, '', location.href); batch(() => { setSheet(name); setDepth(n) }) }
export const closeSheet = () => { if (depthNow()) history.back(); else setSheet(null) }
export const closeAll = () => { const n = depthNow(); if (n) history.go(-n); else setSheet(null) }
/** Opens the mushaf at a page. From inside a sheet, the sheet's entry is reused. */
export function openReader(page: number, ayah?: number) {
  const url = `#/p/${page}${ayah === undefined ? '' : `/${ayah}`}`
  const inReader = route().name === 'reader'
  if (history.state?.sheet || inReader) history.replaceState(null, '', url)
  else history.pushState(null, '', url)
  batch(() => { setSheet(null); setDepth(0); setRoute({ name: 'reader', page, ayah }) })
}
export function goHome() { if (route().name === 'home') return; if (history.length > 1 && !history.state?.sheet && cameFromHome) history.back(); else { history.replaceState(null, '', '#/'); setRoute({ name: 'home' }) } }
let cameFromHome = route().name === 'home'
addEventListener('popstate', () => { batch(() => { setSheet(history.state?.sheet ?? null); setDepth(depthNow()); const r = parse(); if (r.name !== route().name) setRoute(r); if (r.name === 'home') cameFromHome = true }) })
