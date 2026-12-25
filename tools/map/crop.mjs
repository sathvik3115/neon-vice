// usage: node tools/map/crop.mjs name x0 z0 x1 z1  -> tools/preview/out/crop-name.png with a labelled world grid
import sharp from 'sharp'
import fs from 'node:fs'
const [name, x0, z0, x1, z1] = process.argv.slice(2).map((v, i) => i ? +v : v)
const m = JSON.parse(fs.readFileSync('public/world/manifest.json')).map
const meta = await sharp('public/world/map.webp').metadata()
const sx = meta.width / (m.maxX - m.minX), sz = meta.height / (m.maxZ - m.minZ)
const left = Math.round((x0 - m.minX) * sx), top = Math.round((z0 - m.minZ) * sz), w = Math.round((x1 - x0) * sx), h = Math.round((z1 - z0) * sz)
const scale = Math.min(1500 / w, 1100 / h)
const W = Math.round(w * scale), H = Math.round(h * scale)
const step = (x1 - x0) > 700 ? 100 : 50
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`
for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) { const px = (x - x0) / (x1 - x0) * W; svg += `<line x1="${px}" y1="0" x2="${px}" y2="${H}" stroke="#fff" stroke-opacity=".35"/><text x="${px + 2}" y="12" fill="#ff0" font-size="12" font-family="monospace" stroke="#000" stroke-width=".4">${x}</text>` }
for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) { const pz = (z - z0) / (z1 - z0) * H; svg += `<line x1="0" y1="${pz}" x2="${W}" y2="${pz}" stroke="#fff" stroke-opacity=".35"/><text x="2" y="${pz - 2}" fill="#0ff" font-size="12" font-family="monospace" stroke="#000" stroke-width=".4">${z}</text>` }
svg += '</svg>'
await sharp('public/world/map.webp').extract({ left, top, width: w, height: h }).resize(W, H, { kernel: 'lanczos3' }).composite([{ input: Buffer.from(svg) }]).png().toFile(`tools/preview/out/crop-${name}.png`)
console.log(name, W, H)
