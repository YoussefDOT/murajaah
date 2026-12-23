import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import solid from 'vite-plugin-solid'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const SITE = process.env.SITE ?? 'https://youssefdot.github.io/murajaah/'
const manifest = {
  id: new URL(SITE).pathname, name: 'مراجعة', short_name: 'مراجعة', lang: 'ar', dir: 'rtl',
  description: 'المصحف كاملًا برواية حفص، مع تكرار لكل آية بالعدد والربط والسكتات التي تختارها',
  start_url: './', scope: './', display: 'standalone', orientation: 'any', categories: ['education', 'books'],
  background_color: '#f4f6f5', theme_color: '#f4f6f5',
  launch_handler: { client_mode: 'focus-existing' },
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  // Lets the install page ask the device whether the app is already there.
  related_applications: [{ platform: 'webapp', url: new URL('manifest.webmanifest', SITE).href, id: SITE }],
  prefer_related_applications: false,
}

/** Writes the manifest, then the service worker with the hash of every file in the build. */
function offline(): Plugin {
  let dir = 'dist'
  return {
    name: 'offline', apply: 'build',
    configResolved(c) { dir = c.build.outDir },
    async closeBundle() {
      await writeFile(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest))
      const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name))).filter((f) => f !== 'sw.js' && !/(^|\/)\./.test(f)).sort()
      const pairs = await Promise.all(files.map(async (f) => [f, createHash('sha256').update(await readFile(join(dir, f))).digest('hex').slice(0, 10)] as const))
      // Needed for the first screen and the first pages. Everything else follows in the background.
      const core = ([f]: readonly [string, string]) => /^(index\.html|manifest|assets\/|q\/(0|29|30)\.json|d\/husary\.bin|icons\/favicon|img\/(dome|court|dawn|mushaf|s-)[^/]*)/.test(f)
      const sw = (await readFile('src/sw.js', 'utf8')).replace('__CORE__', JSON.stringify(pairs.filter(core))).replace('__REST__', JSON.stringify(pairs.filter((p) => !core(p))))
      await writeFile(join(dir, 'sw.js'), sw)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [solid(), offline()],
  assetsInclude: ['**/*.pack'],
  build: { target: 'es2022', assetsInlineLimit: 0, cssMinify: true, modulePreload: { polyfill: false }, reportCompressedSize: true },
  server: { port: 5173 },
  test: { environment: 'node' },
})
