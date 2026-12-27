// The gull and the bird of the owner's packs for ambientlife/birds.js: public/animals/birds.bin. Both packs hold one pose many
// times over, so the wings are moved by the shader; the folded wing, the legs and the colours are made here.
import fs from 'node:fs'
import os from 'node:os'
import zlib from 'node:zlib'
import { MeshoptSimplifier } from 'meshoptimizer'
await MeshoptSimplifier.ready
const SRC = os.homedir() + '/Downloads/neon-vice-wave2/src/', clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
function read(f, turn) {
  const P = [], F = [], at = new Map(), id = []
  for (const l of fs.readFileSync(SRC + f, 'utf8').split('\n')) {
    if (l.startsWith('v ')) { const p = turn(l.split(/\s+/).slice(1, 4).map(Number)), k = p.map((x) => x.toFixed(4)).join(); if (!at.has(k)) { at.set(k, P.length); P.push(p) } id.push(at.get(k)) }
    else if (l.startsWith('f ')) { const q = l.trim().split(/\s+/).slice(1).map((t) => id[parseInt(t) - 1]); for (let i = 1; i < q.length - 1; i++) if (new Set([q[0], q[i], q[i + 1]]).size === 3) F.push(q[0], q[i], q[i + 1]) }
  }
  const seen = new Set(), G = []; for (let t = 0; t < F.length; t += 3) { const k = [F[t], F[t + 1], F[t + 2]].sort().join(); if (!seen.has(k)) { seen.add(k); G.push(F[t], F[t + 1], F[t + 2]) } }
  return { P, F: G }
}
const thin = ({ P, F }, n) => ({ P, F: [...MeshoptSimplifier.simplify(new Uint32Array(F), new Float32Array(P.flat()), 3, n * 3, 0.05)[0]] })
// x across, z forward, wing span 1.44, middle of the body at the origin
const gull = read('seagull/model_0.obj', ([x, y, z]) => [z * 0.0904, (y - 0.25) * 0.0904, -x * 0.0904 + 0.02])
const dove = read('birds/model_0.obj', ([x, y, z]) => [y * 0.30, (z - 1.05) * 0.42, x * 0.30]), beak = read('birds/model_1.obj', ([x, y, z]) => [y * 0.24, (z - 1.05) * 0.38, 0.27 + (x - 0.91) * 0.25])
const out = []
function bird(name, { P, F }, isGull, extra) {
  const T = [], WHITE = [0.95, 0.95, 0.94], GREY = [0.62, 0.66, 0.71], TIP = [0.07, 0.07, 0.09], BEAK = [0.96, 0.7, 0.14]
  const zmax = Math.max(...P.map((p) => p[2])), wide = isGull ? 0.085 : 0.07
  // the leading edge along the span
  const lead = (s) => { let m = -9; for (const p of P) if (Math.abs(Math.abs(p[0]) - s) < 0.04) m = Math.max(m, p[2]); return m }
  const L = Array.from({ length: 41 }, (_, i) => lead(Math.max(i * 0.02, wide + 0.02))), at = (s) => L[clamp(Math.round(s / 0.02), 0, 40)]
  const wing = (p) => Math.abs(p[0]) > wide && p[2] > (isGull ? -0.16 : -0.21)
  const fold = (p) => {
    if (!wing(p)) return p
    const m = Math.sign(p[0]), s = Math.abs(p[0]) - wide, c = Math.max(0, at(Math.abs(p[0])) - p[2]), t = Math.min(1, s / 0.27), u = Math.max(0, s - 0.27)
    const a = [wide * (1.02 + 0.12 * t), 0.065 - 0.075 * t - c * 0.12, 0.12 - c * 0.95], b = [wide * 1.1 - u * 0.14, 0.0 - c * 0.42 + u * 0.10, 0.10 - u * 1.02 - c * 0.12]
    const q = mix(a, b, step(0.0, 0.10, u)); return [q[0] * m, q[1], q[2]]
  }
  // standing: chest up, head raised and level, tail closed
  const stand = ([x, y, z]) => {
    const h = step(isGull ? 0.14 : 0.11, isGull ? 0.23 : 0.2, z), t = step(-0.14, -0.26, z), a = isGull ? 0.30 : 0.42, c = Math.cos(a), q = Math.sin(a), zz = z - h * (isGull ? 0.055 : 0.05)
    const Y = y * c + zz * q, Z = zz * c - y * q, zn = isGull ? 0.17 : 0.13, ly = y + zn * q + (isGull ? 0.045 : 0.05), lz = zz * 0.95
    return [x * (1 - t * 0.55), Y + (ly - Y) * h, Z + (lz - Z) * h]
  }
  const paint = (p, n) => {
    const s = Math.abs(p[0]), c = at(s) - p[2]
    if (isGull) {
      if (p[2] > zmax - 0.052) return BEAK
      if (wing(p)) return s > 0.56 ? TIP : n[1] > 0 ? (c > 0.15 ? mix(GREY, WHITE, 0.65) : GREY) : WHITE
      return n[1] > 0.5 && p[2] < 0.1 && p[2] > -0.12 ? GREY : WHITE
    }
    const body = [0.36, 0.40, 0.47]
    if (wing(p)) return s > 0.42 ? [0.16, 0.17, 0.21] : c > 0.13 ? [0.2, 0.22, 0.27] : [0.52, 0.55, 0.61]
    if (p[2] > 0.12 && p[2] < 0.215) return p[1] > 0.02 ? [0.18, 0.40, 0.34] : [0.40, 0.26, 0.42]
    return p[2] < -0.24 ? [0.15, 0.16, 0.2] : body
  }
  const tri = (A, B, C, part, col) => {
    const e = [0, 1, 2].map((i) => B[i] - A[i]), f = [0, 1, 2].map((i) => C[i] - A[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, m = n.map((x) => x / l)
    for (const p of [A, B, C]) T.push({ p, r: part === 2 ? p : stand(fold(p)), n: m, w: part ?? (wing(p) ? 1 : 0), c: col || paint([0, 1, 2].map((i) => (A[i] + B[i] + C[i]) / 3 * 0.55 + p[i] * 0.45), m) })
  }
  for (let t = 0; t < F.length; t += 3) tri(P[F[t]], P[F[t + 1]], P[F[t + 2]])
  if (extra) for (let t = 0; t < beak.F.length; t += 3) tri(beak.P[beak.F[t]], beak.P[beak.F[t + 1]], beak.P[beak.F[t + 2]], 0, [0.32, 0.3, 0.3])
  // eyes and legs
  const ez = isGull ? zmax - 0.10 : 0.245, H = P.filter((p) => Math.abs(p[2] - ez) < 0.03), ey = Math.max(...H.map((p) => p[1])) * 0.55 + Math.min(...H.map((p) => p[1])) * 0.45, E = [Math.max(...H.filter((p) => Math.abs(p[1] - ey) < 0.03).map((p) => Math.abs(p[0]))) * 1.01, ey + 0.004, ez]
  for (const m of [1, -1]) {
    const o = (y, z) => [E[0] * m, E[1] + y, E[2] + z]; tri(o(-0.006, -0.007), o(-0.006, 0.007), o(0.007, 0), 0, [0.03, 0.03, 0.03])
    const x = 0.035 * m, h = isGull ? 0.19 : 0.14, leg = isGull ? [0.93, 0.62, 0.3] : [0.72, 0.3, 0.3]
    for (const [dx, dz] of [[0.007, 0], [0, 0.007]]) tri([x - dx, -0.04, -0.01 - dz], [x + dx, -0.04, -0.01 + dz], [x, -h, 0], 2, leg)
    tri([x - 0.025, -h, 0.05], [x + 0.025, -h, 0.05], [x, -h + 0.006, -0.01], 2, leg)
  }
  const smooth = new Map(), k = (q) => q.map((x) => x.toFixed(3)).join(); for (const v of T) if (v.w !== 2) { const a = smooth.get(k(v.p)) || [0, 0, 0]; smooth.set(k(v.p), a.map((x, i) => x + v.n[i])) }
  for (const v of T) if (v.w !== 2) { const a = smooth.get(k(v.p)), l = Math.hypot(...a) || 1; if (a[0] * v.n[0] + a[1] * v.n[1] + a[2] * v.n[2] > 0.4 * l) v.n = a.map((x) => x / l) }
  const map = new Map(), rows = [], ix = T.map((v) => { const r = [...v.p.map((x) => x * 20000), ...v.r.map((x) => x * 20000), ...v.n.map((x) => x * 127), v.w, ...v.c.map((x) => x * 255)].map(Math.round), q = r.join(); let i = map.get(q); if (i === undefined) { map.set(q, i = rows.length); rows.push(r) } return i })
  out.push({ name, rows, ix }); console.log(name, T.length / 3, 'triangles', rows.length, 'corners')
}
bird('gull', thin(gull, 300), true); bird('far', thin(gull, 110), true); bird('dove', dove, false, true)
const head = JSON.stringify(out.map((o) => [o.name, o.rows.length, o.ix.length])), H = Buffer.alloc(4 + Math.ceil(head.length / 4) * 4, 0x20); H.writeUInt32LE(H.length - 4); H.write(head, 4)
const body = out.map(({ rows, ix }) => { const n = rows.length, d = new DataView(new ArrayBuffer(n * 20 + ix.length * 2)); rows.forEach((r, i) => { for (let k = 0; k < 6; k++) d.setInt16(i * 20 + k * 2, r[k], true); for (let k = 0; k < 3; k++) d.setInt8(i * 20 + 12 + k, r[6 + k]); d.setUint8(i * 20 + 15, r[9]); for (let k = 0; k < 3; k++) d.setUint8(i * 20 + 16 + k, r[10 + k]) }); ix.forEach((v, i) => d.setUint16(n * 20 + i * 2, v, true)); return Buffer.from(d.buffer) })
const gz = zlib.gzipSync(Buffer.concat([H, ...body]), { level: 9 }); fs.writeFileSync(new URL('../../public/animals/birds.bin', import.meta.url), gz); console.log((gz.length / 1024).toFixed(1), 'KB')
