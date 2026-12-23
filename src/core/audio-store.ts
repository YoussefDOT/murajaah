import { createSignal } from 'solid-js'
import { AYAH_TOTAL, fileOf, loadTimes, type Reciter } from './quran'

// Both hosts carry the same files. The second is used when the first does not answer.
const HOSTS = ['https://everyayah.com/data/', 'https://mirrors.quranicaudio.com/everyayah/']
const CACHE = 'mj-audio-1'
const keyOf = (r: Reciter, ayah: number) => HOSTS[0] + r.dir + '/' + fileOf(ayah)

// Which ayahs are on the device: one bit per ayah and reciter, kept in localStorage.
const bitsets = new Map<string, Uint8Array>()
const [version, bump] = createSignal(0)
export const storeVersion = version
const bits = (id: string) => {
  let b = bitsets.get(id)
  if (!b) {
    b = new Uint8Array(Math.ceil(AYAH_TOTAL / 8))
    try { const s = localStorage.getItem('mj.have.' + id); if (s) b.set(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))) } catch { /* start empty */ }
    bitsets.set(id, b)
  }
  return b
}
let saveTimer = 0
const mark = (id: string, ayah: number, on: boolean) => {
  const b = bits(id)
  if (on) b[ayah >> 3] |= 1 << (ayah & 7)
  else b[ayah >> 3] &= ~(1 << (ayah & 7))
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    for (const [k, v] of bitsets) try { localStorage.setItem('mj.have.' + k, btoa(String.fromCharCode(...v))) } catch { /* full */ }
    bump((n) => n + 1)
  }, 250)
}
export const has = (id: string, ayah: number) => (bits(id)[ayah >> 3] & (1 << (ayah & 7))) !== 0
export const hasCount = (id: string, from: number, to: number) => { let n = 0; for (let a = from; a <= to; a++) if (has(id, a)) n++; return n }

const openCache = () => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CACHE).catch(() => null))

/** Asks the first host, and the second as well if the first is slow to answer or fails. */
async function download(r: Reciter, ayah: number, signal?: AbortSignal): Promise<Blob> {
  const controllers = HOSTS.map(() => new AbortController())
  const stopAll = () => controllers.forEach((c) => c.abort())
  signal?.addEventListener('abort', stopAll, { once: true })
  let failed!: () => void
  const firstFailed = new Promise<void>((r) => (failed = r))
  const ask = async (i: number) => {
    if (i) await Promise.race([firstFailed, new Promise((r) => setTimeout(r, 3500))])
    const ctl = controllers[i]
    ctl.signal.throwIfAborted()
    const limit = setTimeout(() => ctl.abort(), 60_000)
    try {
      const res = await fetch(HOSTS[i] + r.dir + '/' + fileOf(ayah), { signal: ctl.signal })
      if (!res.ok) throw new Error(String(res.status))
      const blob = await res.blob()
      if (blob.size < 1000) throw new Error('short file')
      controllers.forEach((c) => { if (c !== ctl) c.abort() })
      return blob
    } catch (e) { if (!i) failed(); throw e } finally { clearTimeout(limit) }
  }
  try { return await Promise.any(HOSTS.map((_, i) => ask(i))) } finally { signal?.removeEventListener('abort', stopAll) }
}

const pending = new Map<string, Promise<Blob>>()
/** The recording of one ayah: from the device when it is there, otherwise from the network, and kept. */
export function getBlob(r: Reciter, ayah: number, signal?: AbortSignal): Promise<Blob> {
  const key = keyOf(r, ayah)
  let p = pending.get(key)
  if (!p) {
    p = (async () => {
      const cache = await openCache()
      if (cache && has(r.id, ayah)) {
        const hit = await cache.match(key)
        if (hit) return hit.blob()
        mark(r.id, ayah, false)
      }
      const blob = await download(r, ayah, signal)
      if (cache) cache.put(key, new Response(blob, { headers: { 'content-type': 'audio/mpeg' } })).then(() => mark(r.id, ayah, true), () => {})
      return blob
    })()
    pending.set(key, p)
    p.finally(() => pending.delete(key)).catch(() => {})
  }
  return p
}

// Ready-to-play addresses for the ayahs around the current one.
const urls = new Map<string, string>()
export async function getUrl(r: Reciter, ayah: number): Promise<string> {
  const key = keyOf(r, ayah)
  const ready = urls.get(key)
  if (ready) { urls.delete(key); urls.set(key, ready); return ready }
  const blob = await getBlob(r, ayah)
  const again = urls.get(key)
  if (again) return again
  const url = URL.createObjectURL(blob.type === 'audio/mpeg' ? blob : blob.slice(0, blob.size, 'audio/mpeg'))
  urls.set(key, url)
  for (const [k, u] of urls) { if (urls.size <= 48) break; if (k !== key) { URL.revokeObjectURL(u); urls.delete(k) } }
  return url
}
export const isReady = (r: Reciter, ayah: number) => urls.get(keyOf(r, ayah))

export interface Job { key: string; reciter: string; from: number; to: number; done: number; total: number; failed: boolean }
export const [jobs, setJobs] = createSignal<Job[]>([])
const running = new Map<string, AbortController>()
export const jobKey = (id: string, from: number, to: number) => `${id}:${from}-${to}`

export async function saveRange(r: Reciter, from: number, to: number) {
  const key = jobKey(r.id, from, to)
  if (running.has(key)) return
  const ctl = new AbortController()
  running.set(key, ctl)
  navigator.storage?.persist?.().catch(() => {})
  const queue: number[] = []
  for (let a = from; a <= to; a++) if (!has(r.id, a)) queue.push(a)
  const total = to - from + 1
  let done = total - queue.length, failed = false, shown = 0
  const show = (force = false) => {
    if (!force && performance.now() - shown < 120) return
    shown = performance.now()
    setJobs([...jobs().filter((j) => j.key !== key), { key, reciter: r.id, from, to, done, total, failed }])
  }
  show(true)
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length && !ctl.signal.aborted && !failed) {
      const a = queue.shift()!
      try { await getBlob(r, a, ctl.signal); done++; show() }
      catch { if (!ctl.signal.aborted) { try { await getBlob(r, a, ctl.signal); done++; show() } catch { failed = true } } }
    }
  }))
  running.delete(key)
  if (failed) show(true)
  else setTimeout(() => setJobs(jobs().filter((j) => j.key !== key)), 400)
}
export const cancelSave = (key: string) => { running.get(key)?.abort(); running.delete(key); setJobs(jobs().filter((j) => j.key !== key)) }

export async function removeRange(r: Reciter, from: number, to: number) {
  const cache = await openCache()
  for (let a = from; a <= to; a++) if (has(r.id, a)) { await cache?.delete(keyOf(r, a)); mark(r.id, a, false) }
}

/** Download size of a passage, from the known lengths and the constant bitrate. */
export async function sizeOf(r: Reciter, from: number, to: number) {
  const t = await loadTimes(r.id)
  let n = 0
  for (let a = from; a <= to; a++) n += t[a]
  return (n / 10) * r.kbps * 125
}
