import packUrl from '../assets/ui.pack?url'

/** Opens the packed interface font and hands both weights to the browser. */
export async function loadUiFont() {
  const bytes = new Uint8Array(await (await fetch(packUrl)).arrayBuffer())
  let k = 0x5e
  for (let i = 0; i < bytes.length; i++) { bytes[i] ^= k; k = (k * 73 + 41) & 255 }
  const view = new DataView(bytes.buffer)
  let at = 8
  await Promise.all(['400', '500'].map((weight, i) => {
    const size = view.getUint32(i * 4, true)
    const face = new FontFace('Thmanyah Sans', bytes.buffer.slice(at, at + size), { weight })
    at += size
    return face.load().then((f) => document.fonts.add(f))
  }))
}
