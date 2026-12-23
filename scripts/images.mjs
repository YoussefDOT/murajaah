// Crops the Unsplash originals into the sizes the app uses, and draws the icons.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const src = (f) => new URL(`../data/raw/img/${f}`, import.meta.url).pathname.replaceAll('%20', ' ').replaceAll('%27', "'")
const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname.replaceAll('%20', ' ').replaceAll('%27', "'")
await mkdir(out('img'), { recursive: true }); await mkdir(out('icons'), { recursive: true })

// name, file, width, height, position, quality
const jobs = [
  ['hero', 'photo-1586767003402-8ade266deb64.jpg', 860, 1500, { left: 0.36, width: 0.44 }, 66],
  ['hero-wide', 'photo-1586767003402-8ade266deb64.jpg', 1600, 1000, 'centre', 68],
  ['minbar', 'photo-1776236035171-65a00b623fb7.jpg', 860, 1100, 'south', 58],
  ['dome', 'photo-1792142033205-78332ae17f5f.jpg', 860, 1100, 'north', 60],
  ['dawn', 'photo-1706541972715-41ea84cf1d1e.jpg', 960, 1040, 'centre', 60],
  ['court', 'photo-1783321332136-62115bb5c64a.jpg', 960, 1040, 'centre', 54],
  ['rays', 'photo-1761639935588-2e35e79f613f.jpg', 960, 1040, 'centre', 56],
  ['night', 'photo-1600814832809-579119f47045.jpg', 960, 1040, 'south', 62],
  ['s-page', 'photo-1762380371789-aeee22ef0646.jpg', 320, 400, 'centre', 52],
  ['s-rub', 'photo-1772689277546-d4f956f6d030.jpg', 320, 400, 'centre', 52],
  ['s-hizb', 'photo-1794856204318-42ecc143c999.jpg', 320, 400, 'centre', 60],
  ['s-juz', 'photo-1590322178812-dae8820b146f.jpg', 320, 400, 'east', 60],
  ['s-surah', 'photo-1767938072494-1734bdfef52e.jpg', 320, 400, 'west', 62],
  ['done', 'photo-1761958150507-7bcc80840cf9.jpg', 860, 860, 'centre', 60],
  ['cat', 'photo-1782219797916-4f11f06b8c67.jpg', 640, 640, 'centre', 62],
]
await Promise.all(jobs.map(async ([name, file, w, h, pos, q]) => {
  let img = sharp(src(file))
  if (typeof pos === 'object') {
    const m = await sharp(src(file)).metadata()
    img = img.extract({ left: Math.round(m.width * pos.left), top: 0, width: Math.round(m.width * pos.width), height: m.height })
    pos = 'centre'
  }
  const r = await img.resize(w, h, { fit: 'cover', position: pos }).webp({ quality: q, effort: 6 }).toFile(out(`img/${name}.webp`))
  console.log(name.padEnd(10), (r.size / 1024).toFixed(0) + 'KB')
}))
await sharp(src('cut_photo-1609656036445-e3f158ca97d5.png')).resize(760).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toFile(out('img/mushaf.webp'))

const petal = (n, ro, ri) => {
  const h = ro - ri, w = Math.min(h * 0.62, Math.tan(Math.PI / n) * ((ro + ri) / 2) * 1.12)
  return `M0 ${-ri}C${w} ${-ri - h * 0.2} ${w} ${-ro + h * 0.34} 0 ${-ro}C${-w} ${-ro + h * 0.34} ${-w} ${-ri - h * 0.2} 0 ${-ri}Z`
}
const icon = (size, scale, radius) => {
  const n = 8, d = petal(n, 100, 40)
  const petals = Array.from({ length: n }, (_, i) => `<path d="${d}" transform="rotate(${(i * 360) / n})" fill="${i < 5 ? '#45CDBE' : '#1F4B47'}"/>`).join('')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-160 -160 320 320"><rect x="-160" y="-160" width="320" height="320" rx="${radius}" fill="#0C2624"/><g transform="scale(${scale})">${petals}<circle r="22" fill="#F2F5F3"/></g></svg>`)
}
const png = (buf, f) => sharp(buf, { density: 144 }).png({ compressionLevel: 9 }).toFile(out(`icons/${f}`))
await Promise.all([
  png(icon(192, 1.12, 72), 'icon-192.png'), png(icon(512, 1.12, 72), 'icon-512.png'),
  png(icon(512, 0.96, 0), 'maskable-512.png'), png(icon(180, 1.08, 0), 'apple-touch-icon.png'), png(icon(48, 1.3, 72), 'favicon.png'),
])
