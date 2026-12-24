import { batch, createSignal } from 'solid-js'
import { ayahInSurah, loadTimes, reciterById, surahOf, type Reciter } from './quran'
import { carry, next, nextUnit, pauseMs, prevUnit, startAt, unitAt, type Cursor, type Plan } from './plan'
import { getBlob, getUrl, isReady } from './audio-store'
import { awake, plan, reciterId, remember, sessionFor, setPlanRaw, speed } from './store'
import { num } from './format'

export type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'offline'
export const [status, setStatus] = createSignal<Status>('idle')
export const [cursor, setCursor] = createSignal<Cursor | null>(null)
/** The silence being kept right now, if any. */
export const [silence, setSilence] = createSignal<{ ms: number; id: number } | null>(null)
export const [finished, setFinished] = createSignal<{ plan: Plan; ms: number } | null>(null)
export const [timesTable, setTimesTable] = createSignal<Uint16Array | null>(null)
export const active = () => status() !== 'idle'
export const reciter = (): Reciter => reciterById(reciterId())

// One audio element for everything. A phone keeps a page alive in the background only while
// its sound is playing, so a silence is played too, as a silent clip of the right length.
const audio = new Audio()
audio.preload = 'auto'
let ticket = 0
let pendingNext: Cursor | null = null
let playedMs = 0
let lastTick = 0
let silentUrl = ''
/** What the audio element holds right now. The unlocking clip must never move the review on. */
let holds: 'unlock' | 'ayah' | 'silence' | 'remote' = 'unlock'
/** The last ayah that was recited to its end. */
export const [heard, setHeard] = createSignal<{ at: number } | null>(null)
/** Where the reciter is in the ayah, and what is left of it, in ms. */
export const position = () => (holds === 'ayah' && audio.duration ? { at: audio.currentTime * 1000, left: (audio.duration - audio.currentTime) * 1000 } : null)
/** Paused, and what the element holds is no longer what should come next. */
let stale = false

function silentClip(ms: number) {
  const rate = 8000
  const n = Math.max(80, Math.round((ms / 1000) * rate))
  const buf = new Uint8Array(44 + n).fill(128)
  const v = new DataView(buf.buffer)
  const put = (o: number, s: string) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i) }
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true)
  if (silentUrl) URL.revokeObjectURL(silentUrl)
  return (silentUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })))
}

/** Must run inside the tap itself, so iPhones allow the sound that starts a moment later. */
function unlock() {
  audio.loop = false
  if (audio.src && !audio.paused && holds !== 'remote') return
  holds = 'unlock'
  audio.src = silentClip(60)
  audio.play().catch(() => {})
}

async function recite(c: Cursor) {
  const mine = ++ticket
  stale = false
  pendingNext = null
  batch(() => { setSilence(null); setCursor(c) })
  const r = reciter()
  let url = isReady(r, c.at)
  if (!url) {
    const slow = setTimeout(() => { if (mine === ticket) setStatus('loading') }, 180)
    try { url = await getUrl(r, c.at) } catch { url = undefined }
    clearTimeout(slow)
    if (mine !== ticket) return
    if (!url) { setStatus('offline'); return }
  }
  holds = 'ayah'
  audio.loop = false
  audio.src = url
  audio.playbackRate = speed()
  audio.play().then(() => { if (mine === ticket) setStatus('playing') }, (e) => { if (mine === ticket && e?.name !== 'AbortError') setStatus('paused') })
  announce(c)
  keepAwake()
  prepare(c, mine)
  remember(plan(), c)
}

/** Loads what comes next, so one ayah follows the other without a gap. */
async function prepare(c: Cursor, mine: number) {
  const r = reciter()
  const want = new Set<number>()
  let n: Cursor | null = c
  for (let i = 0; i < 40 && n && want.size < 4; i++) { n = next(plan(), n)?.cursor ?? null; if (n) want.add(n.at) }
  for (const a of want) { if (mine !== ticket) return; await getUrl(r, a).catch(() => {}) }
  // Then the rest of the passage, a little ahead, so a lost connection does not stop the review.
  const { from, to } = plan().range
  for (let a = Math.max(from, c.at); a <= Math.min(to, c.at + 12); a++) { if (mine !== ticket) return; await getBlob(r, a).catch(() => {}) }
}

function onEnded() {
  if (status() === 'idle' || holds === 'unlock') return
  if (holds === 'ayah' && cursor()) setHeard({ at: cursor()!.at })
  if (pendingNext) { const c = pendingNext; void recite(c); return }
  const c = cursor()
  if (!c) return
  const p = plan()
  const u = unitAt(p, c)
  const n = next(p, c)
  if (!n) return finish()
  let len = 0
  const t = timesTable()
  for (let a = u.first; a <= u.last; a++) len += t ? t[a] * 100 : audio.duration * 1000
  const ms = pauseMs(n.pause, len / speed())
  if (ms <= 0) { void recite(n.cursor); return }
  ticket++
  pendingNext = n.cursor
  setSilence({ ms, id: ticket })
  holds = 'silence'
  audio.src = silentClip(ms)
  audio.playbackRate = 1
  audio.play().catch(() => setStatus('paused'))
}

function finish() {
  const p = plan(), c = cursor()
  if (c) remember(p, startAt(p), true)
  const ms = playedMs
  stop()
  setFinished({ plan: p, ms })
}

audio.addEventListener('ended', onEnded)
audio.addEventListener('pause', () => { if (!audio.ended && holds !== 'unlock' && status() === 'playing') setStatus('paused') })
audio.addEventListener('playing', () => { lastTick = performance.now() })
audio.addEventListener('timeupdate', () => { const t = performance.now(); if (lastTick && t - lastTick < 1500) playedMs += t - lastTick; lastTick = t })
audio.addEventListener('error', () => { if (status() === 'playing') setStatus('offline') })
addEventListener('online', () => { const c = cursor(); if (status() === 'offline' && c) void recite(c) })

let timesFor = ''
export function syncTimes() {
  const id = reciterId()
  if (timesFor === id) return
  timesFor = id
  loadTimes(id).then((t) => { if (timesFor === id) setTimesTable(t) }, () => { timesFor = '' })
}

export function start(p: Plan, from?: Cursor) {
  unlock()
  syncTimes()
  playedMs = 0; lastTick = 0
  batch(() => { setPlanRaw(p); setFinished(null); setStatus('loading') })
  void recite(from ? carry(p, from) : startAt(p))
}
/** Starts the passage, or continues it where it was left. */
export const startOrResume = (p: Plan) => { const s = sessionFor(p); start(p, s?.cursor) }

export function toggle() {
  const s = status()
  if (s === 'idle') return startOrResume(plan())
  if (s === 'playing') { audio.pause(); setStatus('paused') }
  else if (s === 'offline') { unlock(); const c = cursor(); if (c) void recite(c) }
  else if (s === 'paused' && stale) { const c = cursor(); if (c) jump(c) }
  else if (s === 'paused') audio.play().then(() => { setStatus('playing'); keepAwake() }, () => { const c = cursor(); if (c) void recite(c) })
}
export function stop() {
  ticket++
  pendingNext = null
  audio.pause()
  audio.removeAttribute('src')
  lock?.release().catch(() => {}); lock = null
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none' }
  // Last, because the earphone buttons may take the audio element over from here.
  batch(() => { setSilence(null); setCursor(null); setStatus('idle') })
}

export type MediaButton = 'toggle' | 'next' | 'prev'
let onButton: ((b: MediaButton) => void) | null = null
/**
 * Phones send the buttons of earphones and media remotes to whatever is playing. So while nothing is
 * being recited a silent clip plays in a loop, and the buttons come here. Starts inside a tap.
 */
export function takeButtons(run: ((b: MediaButton) => void) | null) {
  onButton = run
  if (status() !== 'idle') return
  if (!run) { if (holds === 'remote') { audio.pause(); audio.loop = false; holds = 'unlock'; audio.removeAttribute('src'); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none' } } return }
  if (holds === 'remote' && !audio.paused) return
  holds = 'remote'
  audio.src = silentClip(10_000)
  audio.loop = true
  audio.playbackRate = 1
  audio.play().catch(() => {})
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({ title: 'مراجعة', artist: 'الأزرار تُظهر النص المخفي', artwork: [{ src: new URL('icons/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }] })
  navigator.mediaSession.playbackState = 'playing'
}
/** True when the press was for the hidden text. The clip goes on, or the next press would go elsewhere. */
function pressed(b: MediaButton) {
  if (status() !== 'idle' || holds !== 'remote' || !onButton) return false
  if (audio.paused) audio.play().catch(() => {})
  navigator.mediaSession.playbackState = 'playing'
  onButton(b)
  return true
}
const jump = (c: Cursor | null) => { if (c) { unlock(); setStatus('loading'); void recite(c) } }
export const skipNext = () => { const c = pendingNext ?? cursor(); if (!c) return; if (pendingNext) return jump(pendingNext); const n = nextUnit(plan(), c); if (n) jump(n); else finish() }
export const skipBack = () => { const c = cursor(); if (c) jump(silence() ? { ...c, rep: 1, at: unitAt(plan(), c).first } : prevUnit(plan(), c)) }
/** Goes to an ayah and carries on from there with the same plan. */
export const goTo = (ayah: number) => jump(startAt(plan(), ayah, cursor()?.round ?? 1))

/** Changes the plan. While playing, the listener stays on the same ayah. */
export function setPlan(p: Plan) {
  const c = cursor()
  setPlanRaw(p)
  if (!c || !active()) return
  const n = carry(p, pendingNext ?? c)
  if (status() === 'paused' && n.at !== c.at) { ticket++; pendingNext = null; stale = true; batch(() => { setSilence(null); setCursor(n) }); return }
  if (pendingNext) pendingNext = n
  else if (n.at === c.at) { setCursor(n); prepare(n, ticket) }
  else jump(n)
}
export function applySpeed() { if (!silence()) audio.playbackRate = speed() }
export function applyReciter() { syncTimes(); const c = cursor(); if (!c || !active()) return; if (status() === 'paused') stale = true; else jump(c) }

let lock: WakeLockSentinel | null = null
async function keepAwake() {
  if (!awake() || lock || document.hidden || !('wakeLock' in navigator)) return
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => (lock = null)) } catch { /* low battery or not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && status() === 'playing') keepAwake() })

function announce(c: Cursor) {
  if (!('mediaSession' in navigator)) return
  const m = navigator.mediaSession
  const u = unitAt(plan(), c)
  m.metadata = new MediaMetadata({
    title: `${surahOf(c.at).name} ${num(ayahInSurah(c.at))}`,
    artist: reciter().name,
    album: `المرة ${num(c.rep)} من ${num(u.times)}`,
    artwork: [{ src: new URL('icons/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }],
  })
  m.playbackState = 'playing'
}
if ('mediaSession' in navigator) {
  const on = (a: MediaSessionAction, f: () => void) => { try { navigator.mediaSession.setActionHandler(a, f) } catch { /* not supported */ } }
  on('play', () => { if (!pressed('toggle') && status() !== 'playing') toggle() })
  on('pause', () => { if (!pressed('toggle') && status() === 'playing') toggle() })
  on('nexttrack', () => { if (!pressed('next')) skipNext() })
  on('previoustrack', () => { if (!pressed('prev')) skipBack() })
  on('stop', stop)
}
