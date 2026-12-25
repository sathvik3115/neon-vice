// Measures objects of known real-world size in the cached map (cache units = current metres).
import fs from 'node:fs'
const C = new URL('./.cache/', import.meta.url).pathname
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texs = JSON.parse(fs.readFileSync(C + 'textures.json'))
const name = new Map(texs.map(t => [t.sha, t.names.join('|').toUpperCase()]))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2) : null }
const show = (label, a, real) => console.log(label.padEnd(34), 'n=' + String(a.length).padEnd(5), 'p10', pct(a, 0.1), 'p25', pct(a, 0.25), 'p50', pct(a, 0.5), 'p75', pct(a, 0.75), 'p90', pct(a, 0.9), ' real', real, ' ratio(p50)', a.length ? (pct(a, 0.5) / real).toFixed(2) : '-')

// 1. doors: vertical quads with a door texture; height and width of each quad
const doorH = [], doorW = [], railH = [], fenceH = [], netDims = [], stepH = []
for (const p of prims) {
  const n = name.get(p.tex) || ''
  const isDoor = /DOOR/.test(n) && !/GARAGE|SHUTTER|ROLL/.test(n)
  const isRail = /RAILING|_RAIL\b|RAIL_|BANNISTER|DBRAILINGS|LIGHTRAILING/.test(n)
  const isFence = /FENCE|MESHFENCE|CHAINLINK/.test(n)
  const isNet = /TENNNET|TENNISNET/.test(n)
  if (!isDoor && !isRail && !isFence && !isNet) continue
  const pos = rd(p.pos, p.vcount * 3, Float32Array), idx = rd(p.idx, p.icount, Uint32Array)
  if (isNet) { netDims.push([+(p.max[0] - p.min[0]).toFixed(2), +(p.max[1] - p.min[1]).toFixed(2), +(p.max[2] - p.min[2]).toFixed(2)]); continue }
  // group triangles into quads by pairs; measure vertical extent of each connected pair
  for (let i = 0; i + 5 < idx.length; i += 6) {
    const vs = new Set([idx[i], idx[i + 1], idx[i + 2], idx[i + 3], idx[i + 4], idx[i + 5]])
    if (vs.size !== 4) continue
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const v of vs) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    const h = y1 - y0, w = Math.hypot(x1 - x0, z1 - z0)
    if (h < 0.3 || w < 0.3) continue
    if (isDoor && h > 1.5 && h < 5 && w < 4) { doorH.push(h); doorW.push(w) }
    if (isRail && h < 2.5) railH.push(h)
    if (isFence && h < 6) fenceH.push(h)
  }
}
show('door quad height', doorH, 2.05)
show('door quad width', doorW, 0.9)
show('railing quad height', railH, 1.05)
show('fence quad height', fenceH, 1.8)
console.log('tennis net prims (dx, dy, dz):', JSON.stringify(netDims.slice(0, 8)), ' real: 12.8 wide, 1.07 high')
