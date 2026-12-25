import fs from 'node:fs'
const C = new URL('./.cache/', import.meta.url).pathname
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const texs = JSON.parse(fs.readFileSync(C + 'textures.json'))
const name = new Map(texs.map(t => [t.sha, t.names.join('|').toUpperCase()]))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2) : null }
const show = (label, a, real) => console.log(label.padEnd(36), 'n=' + String(a.length).padEnd(5), 'p10', pct(a, 0.1), 'p25', pct(a, 0.25), 'p50', pct(a, 0.5), 'p75', pct(a, 0.75), 'p90', pct(a, 0.9), ' real', real)
const lines = [], garH = [], garW = [], stepRise = []
for (const p of prims) {
  const n = name.get(p.tex) || ''
  const isLine = /CARPARK_LINE|STAD_PARKING|PARKING1/.test(n)
  const isGar = /GARAGE|SHUTTER|ROLLER/.test(n)
  const isStair = /STAIR|STEP/.test(n)
  if (!isLine && !isGar && !isStair) continue
  const pos = rd(p.pos, p.vcount * 3, Float32Array), idx = rd(p.idx, p.icount, Uint32Array)
  const ys = new Set()
  for (let i = 0; i + 5 < idx.length; i += 6) {
    const vs = new Set([idx[i], idx[i + 1], idx[i + 2], idx[i + 3], idx[i + 4], idx[i + 5]])
    if (vs.size !== 4) continue
    const P = [...vs].map(v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]])
    const y0 = Math.min(...P.map(q => q[1])), y1 = Math.max(...P.map(q => q[1]))
    const cx = P.reduce((a, q) => a + q[0], 0) / 4, cz = P.reduce((a, q) => a + q[2], 0) / 4
    // edge lengths
    const d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])
    const ds = [d(P[0], P[1]), d(P[0], P[2]), d(P[0], P[3]), d(P[1], P[2]), d(P[1], P[3]), d(P[2], P[3])].sort((a, b) => a - b)
    const short = ds[0], long = ds[2]
    if (isLine && y1 - y0 < 0.3 && long > 2 && short < 0.6) {
      // direction of the long edge
      let best = null
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const L = d(P[a], P[b]); if (Math.abs(L - long) < 1e-3) best = [P[b][0] - P[a][0], P[b][2] - P[a][2]] }
      const ang = Math.atan2(best[1], best[0])
      lines.push({ cx, cz, len: long, ang: ((ang % Math.PI) + Math.PI) % Math.PI, y: y0 })
    }
    if (isGar && y1 - y0 > 1.5) { garH.push(y1 - y0); garW.push(Math.hypot(Math.max(...P.map(q => q[0])) - Math.min(...P.map(q => q[0])), Math.max(...P.map(q => q[2])) - Math.min(...P.map(q => q[2])))) }
    if (isStair && y1 - y0 < 0.02) ys.add(Math.round(y0 * 100) / 100)
  }
  if (isStair && ys.size >= 4) { const s = [...ys].sort((a, b) => a - b); for (let i = 1; i < s.length; i++) { const r = s[i] - s[i - 1]; if (r > 0.05 && r < 0.6) stepRise.push(r) } }
}
show('parking line length (bay depth)', lines.map(l => l.len), 4.8)
const gap = []
for (let i = 0; i < lines.length; i++) {
  const a = lines[i]; let best = 1e9
  for (let j = 0; j < lines.length; j++) {
    if (i === j) continue
    const b = lines[j]
    let da = Math.abs(a.ang - b.ang); da = Math.min(da, Math.PI - da)
    if (da > 0.08 || Math.abs(a.y - b.y) > 0.5 || Math.abs(a.len - b.len) > 0.6) continue
    const dx = b.cx - a.cx, dz = b.cz - a.cz
    const along = Math.abs(dx * Math.cos(a.ang) + dz * Math.sin(a.ang)), across = Math.abs(-dx * Math.sin(a.ang) + dz * Math.cos(a.ang))
    if (along < 1 && across > 1.2 && across < best) best = across
  }
  if (best < 8) gap.push(best)
}
show('parking bay width (line spacing)', gap, 2.5)
show('garage door height', garH, 2.2)
show('garage door width', garW, 2.5)
show('stair riser', stepRise, 0.17)
