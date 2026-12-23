// The Thmanyah licence allows embedding in a web app only as part of a packaged product and
// forbids hosting or changing the font files. So the two weights are packed, unmodified,
// into one scrambled bundle that only the app can open. The originals are never committed.
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
const dir = process.env.THMANYAH_DIR ?? `${homedir()}/Downloads/Thmanyah-Font-Family/thmanyah typeface/thmanyahsans/woff2`
const files = await Promise.all(['Regular', 'Medium'].map((w) => readFile(`${dir}/thmanyahsans-${w}.woff2`)))
const head = Buffer.alloc(8)
files.forEach((f, i) => head.writeUInt32LE(f.length, i * 4))
const out = Buffer.concat([head, ...files])
let k = 0x5e
for (let i = 0; i < out.length; i++) { out[i] ^= k; k = (k * 73 + 41) & 255 }
await writeFile(new URL('../src/assets/ui.pack', import.meta.url), out)
console.log('ui.pack', out.length)
