// The handwriting of the 1405H print: one font for each page, one glyph for each word. Quran
// Foundation serves the files to any site and asks browsers to keep them for a year. Its terms do not
// allow a copy in a public repository, so they are not part of the app. Until the font of a page is
// here, and offline where the browser has not kept it, the page shows the same lines in the KFGQPC
// Hafs font that comes with the app.
const SOURCE = 'https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p'
interface Hand { face?: FontFace; ready: boolean; wait: Promise<boolean> }
const hands = new Map<number, Hand>()

export const familyOf = (page: number) => `Hand${page}`
export const handReady = (page: number) => !!hands.get(page)?.ready
/** Resolves to true once the page can be drawn in its own handwriting. */
export function loadHand(page: number): Promise<boolean> {
  const old = hands.get(page)
  if (old) return old.wait
  const h: Hand = { ready: false, wait: Promise.resolve(false) }
  hands.set(page, h)
  h.wait = (async () => {
    for (let tries = 0; tries < 4 && hands.get(page) === h; tries++) {
      try {
        const face = await new FontFace(familyOf(page), `url(${SOURCE}${page}.woff2)`).load()
        if (hands.get(page) !== h) return false
        document.fonts.add(face)
        h.face = face; h.ready = true
        return true
      } catch { if (!navigator.onLine) break; await new Promise((r) => setTimeout(r, 400 * 2 ** tries)) }
    }
    if (hands.get(page) === h) hands.delete(page) // asked for again when the page comes back
    return false
  })()
  return h.wait
}
/** Frees the fonts of far pages. Each one takes about a quarter of a megabyte of memory. */
export function keepHands(near: (page: number) => boolean) {
  for (const [p, h] of hands) if (p !== 1 && !near(p)) { if (h.face) document.fonts.delete(h.face); hands.delete(p) }
}
