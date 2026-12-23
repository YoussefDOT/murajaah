// Written by hand. The build replaces the two lists with [address, content hash] pairs.
const CORE = __CORE__
const REST = __REST__
const NAME = 'mj-files'
const REV = new Map([...CORE, ...REST])
const scope = self.registration.scope
const keyOf = (path) => `${scope}${path}?rev=${REV.get(path)}`

async function add(cache, path) {
  const key = keyOf(path)
  if (await cache.match(key)) return
  // Weak networks drop connections, so one failure is not the end of it.
  for (let tries = 0; ; tries++) {
    try {
      const res = await fetch(scope + path, { cache: 'no-cache', credentials: 'same-origin' })
      if (!res.ok) throw new Error(path)
      return await cache.put(key, res)
    } catch (e) {
      if (tries === 4) throw e
      await new Promise((r) => setTimeout(r, 300 * 2 ** tries))
    }
  }
}
async function addAll(list, width) {
  const cache = await caches.open(NAME)
  const queue = list.map(([p]) => p)
  await Promise.all(Array.from({ length: width }, async () => { for (let p; (p = queue.shift()); ) await add(cache, p) }))
}

// A new version waits until the app is closed, so nothing changes in the middle of a review.
self.addEventListener('install', (e) => e.waitUntil(addAll(CORE, 6)))
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const cache = await caches.open(NAME)
  const keep = new Set([...REV.keys()].map(keyOf))
  await Promise.all((await cache.keys()).filter((r) => !keep.has(r.url)).map((r) => cache.delete(r)))
  await self.clients.claim()
})()))

// The rest of the mushaf and the pictures come in quietly after the first screen.
let warming = null
self.addEventListener('message', (e) => {
  if (e.data !== 'warm') return
  warming ??= addAll(REST, 2).catch(() => {}).finally(() => { warming = null })
  e.waitUntil(warming)
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  let path = decodeURIComponent(url.href.slice(scope.length).split(/[?#]/)[0])
  if (request.mode === 'navigate') path = 'index.html'
  if (!REV.has(path)) return
  e.respondWith((async () => {
    const cache = await caches.open(NAME)
    const key = keyOf(path)
    const hit = await cache.match(key)
    if (hit) return hit
    const res = await fetch(request)
    if (res.ok && res.status === 200) e.waitUntil(cache.put(key, res.clone()))
    return res
  })())
})
