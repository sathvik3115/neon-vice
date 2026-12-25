// prints what the nav grid knows at mission coordinates
import sharp from 'sharp'
import fs from 'node:fs'
const d = JSON.parse(fs.readFileSync('public/world/manifest.json')).nav
const { data } = await sharp('public/world/nav.png').raw().toBuffer({ resolveWithObject: true })
const N = ['other', 'road', 'pave', 'grass', 'sand', 'dirt', 'water', 'tarmac']
const cell = (x, z) => { const ix = Math.floor((x - d.x0) / d.res), iz = Math.floor((z - d.z0) / d.res); return iz * d.w + ix }
const at = (x, z) => { const i = cell(x, z) * 3; const v = data[i]; return { surf: v === 255 ? 'none' : N[v & 0x3f], wall: !!(v & 0x40) && v !== 255, h: +(((data[i + 1] << 8) | data[i + 2]) / d.yScale - d.yBias).toFixed(1) } }
const pts = JSON.parse(process.argv[2])
for (const [name, x, z] of pts) {
  const a = at(x, z)
  // histogram of heights within 20 m
  const hs = []
  for (let dx = -20; dx <= 20; dx += 2) for (let dz = -20; dz <= 20; dz += 2) { const b = at(x + dx, z + dz); if (b.surf !== 'none') hs.push(b.h) }
  hs.sort((p, q) => p - q)
  let best = null
  for (let r = 0; r <= 40 && !best; r += 2) for (let a2 = 0; a2 < 16; a2++) { const px = x + Math.cos(a2 / 16 * 6.283) * r, pz = z + Math.sin(a2 / 16 * 6.283) * r; const b = at(px, pz); if (['road', 'pave', 'tarmac'].includes(b.surf) && !b.wall && Math.abs(b.h - hs[Math.floor(hs.length * 0.2)]) < 2) { best = [Math.round(px), Math.round(pz), b.surf, b.h]; break } }
  console.log(name.padEnd(14), x, z, JSON.stringify(a), 'p20', hs[Math.floor(hs.length * 0.2)], 'p80', hs[Math.floor(hs.length * 0.8)], 'nearest street', JSON.stringify(best))
}
