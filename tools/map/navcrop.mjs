// usage: node tools/map/navcrop.mjs name x0 z0 x1 z1 -> nav classes: road dark grey, pavement light, grass green, sand yellow, tarmac blue-grey, roofs red-brown, walls black
import sharp from 'sharp'
import fs from 'node:fs'
const [name, x0, z0, x1, z1] = process.argv.slice(2).map((v, i) => i ? +v : v)
const d = JSON.parse(fs.readFileSync('public/world/manifest.json')).nav
const { data } = await sharp('public/world/nav.png').raw().toBuffer({ resolveWithObject: true })
const COL = [[150, 140, 120], [70, 70, 75], [200, 200, 205], [70, 150, 60], [225, 210, 150], [150, 110, 70], [60, 120, 200], [95, 105, 125]]
const BL = 16, bw = Math.ceil(d.w / BL)
const lvl = new Map()
const level = (ix, iz) => { const k = Math.floor(iz / BL) * bw + Math.floor(ix / BL); if (lvl.has(k)) return lvl.get(k); const t = []; let low = 1e9
  for (let z = Math.floor(iz / BL) * BL; z < Math.floor(iz / BL) * BL + BL; z++) for (let x = Math.floor(ix / BL) * BL; x < Math.floor(ix / BL) * BL + BL; x++) { const i = (z * d.w + x) * 3; if (data[i] === 255) continue; const h = (data[i + 1] << 8) | data[i + 2]; low = Math.min(low, h); const s = data[i] & 0x3f; if ([1, 2, 7, 3, 4].includes(s)) t.push(h) }
  t.sort((a, b) => a - b); const v = t.length > 6 ? t[t.length >> 2] : low; lvl.set(k, v); return v }
const S = 4
const W = Math.round((x1 - x0) / d.res), H = Math.round((z1 - z0) / d.res)
const img = Buffer.alloc(W * H * 3)
for (let pz = 0; pz < H; pz++) for (let px = 0; px < W; px++) {
  const ix = Math.floor((x0 - d.x0) / d.res) + px, iz = Math.floor((z0 - d.z0) / d.res) + pz
  const i = (iz * d.w + ix) * 3, v = data[i]
  let c = [20, 50, 90]
  if (v !== 255) {
    const h = (data[i + 1] << 8) | data[i + 2]
    if (Math.abs(h - level(ix, iz)) > 3.2 * d.yScale) c = [120, 60, 50]
    else c = COL[v & 0x3f]
    if (v & 0x40) c = [0, 0, 0]
  }
  img.set(c, (pz * W + px) * 3)
}
const step = 50
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${H * S}">`
for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) { const p = (x - x0) / d.res * S; svg += `<line x1="${p}" y1="0" x2="${p}" y2="${H * S}" stroke="#fff" stroke-opacity=".4"/><text x="${p + 2}" y="12" fill="#ff0" font-size="13" font-family="monospace">${x}</text>` }
for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) { const p = (z - z0) / d.res * S; svg += `<line x1="0" y1="${p}" x2="${W * S}" y2="${p}" stroke="#fff" stroke-opacity=".4"/><text x="2" y="${p - 2}" fill="#0ff" font-size="13" font-family="monospace">${z}</text>` }
svg += '</svg>'
await sharp(img, { raw: { width: W, height: H, channels: 3 } }).resize(W * S, H * S, { kernel: 'nearest' }).composite([{ input: Buffer.from(svg) }]).png().toFile(`tools/preview/out/nav-${name}.png`)
console.log(name, W * S, H * S)
