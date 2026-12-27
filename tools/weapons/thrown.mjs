// The grenade pack for systems/combat/skins.js: public/weapons/thrown.bin. The pack has shapes only, so colours, bands and wear are
// painted here, into the corners. Every shape comes with pin and lever last, so that the one in flight can go without them.
import fs from 'node:fs'
import os from 'node:os'
import zlib from 'node:zlib'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
const SRC = os.homedir() + '/Downloads/neon-vice-wave2/src/grenade-pack/model_', hex = (h) => [h >> 16, h >> 8 & 255, h & 255].map((v) => (v / 255) ** 2.2)
const STEEL = [0xaeb3b8, 0.28], LEVER = [0x747a6c, 0.45], FUZE = [0x63686a, 0.42], DARK = [0x24272b, 0.5]
// n: model; body: colour and roughness; own: other colours by piece; pin and lever by piece; bands: [from, to (mm along), colour]; k: size
const SHAPES = {
  grenade: { n: 5, body: [0x414d2e, 0.62], own: { 1: STEEL, 2: LEVER, 3: FUZE, 4: STEEL, 5: STEEL }, pin: [1, 4, 5], lever: [2], bands: [[25, 34.2, 0xc9a21e]], tris: 620 },
  smoke: { n: 0, body: [0x6e7763, 0.55], own: { 1: STEEL, 2: LEVER, 3: STEEL, 4: STEEL, 5: FUZE, 6: FUZE }, pin: [1, 3, 4], lever: [2], bands: [[-72, -60, 0x7b3f94], [18, 26, 0xe4c93a], [36, 46, 0x7b3f94]], tris: 440 },
  flash: { n: 2, body: [0x33363a, 0.4], own: { 1: STEEL, 2: LEVER, 3: STEEL, 4: DARK, 5: [0xc2c7cb, 0.25], 6: STEEL, 7: DARK, 8: FUZE }, pin: [1, 3, 6], lever: [2], bands: [], tris: 1150 },
  lemon: { n: 3, main: 1, body: [0x4c5836, 0.6], own: { 0: STEEL, 2: LEVER, 3: FUZE, 4: STEEL, 5: STEEL, 6: DARK, 7: FUZE }, pin: [0, 4, 5], lever: [2], bands: [[14, 20, 0xc9a21e]], tris: 460 },
  ball: { n: 4, main: 1, body: [0x46532f, 0.6], own: { 0: STEEL, 2: LEVER, 3: STEEL, 4: FUZE, 6: LEVER }, pin: [0, 3, 5, 7, 10], lever: [2, 6, 8, 9], bands: [], tris: 420 },
  gas: { n: 1, body: [0x8f979b, 0.5], own: { 1: STEEL, 2: LEVER, 3: STEEL, 4: STEEL, 5: FUZE, 6: FUZE }, pin: [1, 3, 4], lever: [2], bands: [[-30, -20, 0xb32a26], [-14, -10, 0xb32a26]], tris: 440 },
  marker: { n: 6, main: 1, body: [0xd6d4c8, 0.55], own: { 0: STEEL, 2: FUZE, 3: LEVER, 4: STEEL, 5: FUZE, 6: FUZE, 7: STEEL }, pin: [0, 4, 7], lever: [3], bands: [[-10, 8, 0xe07a1e]], tris: 440 },
  stun: { n: 7, body: [0x23262b, 0.5], own: { 1: LEVER, 2: STEEL, 3: STEEL, 4: STEEL, 5: FUZE, 6: STEEL, 7: [0x9aa0a4, 0.35], 8: FUZE }, pin: [2, 3, 4, 6], lever: [1], bands: [[-40, -34, 0x4d8ec4]], tris: 420 },
}
function read(n) {
  const V = [], F = [], at = new Map(), id = []
  for (const l of fs.readFileSync(SRC + n + '.obj', 'utf8').split('\n')) {
    if (l.startsWith('v ')) { const p = l.split(/\s+/).slice(1, 4).map(Number), k = p.map((x) => Math.round(x * 2e5)).join(); if (!at.has(k)) { at.set(k, V.length); V.push(p) } id.push(at.get(k)) }
    else if (l.startsWith('f ')) { const q = l.trim().split(/\s+/).slice(1).map((t) => id[parseInt(t) - 1]); for (let i = 1; i < q.length - 1; i++) if (new Set([q[0], q[i], q[i + 1]]).size === 3) F.push([q[0], q[i], q[i + 1]]) }
  }
  const seen = new Set(), G = F.filter((f) => { const k = [...f].sort().join(); return !seen.has(k) && seen.add(k) }), par = V.map((_, i) => i), root = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i }
  for (const [a, b, c] of G) { par[root(a)] = root(b); par[root(b)] = root(c) }
  const m = new Map(); for (const f of G) { const r = root(f[0]); (m.get(r) || m.set(r, []).get(r)).push(f) }
  return { V, pieces: [...m.values()].sort((a, b) => b.length - a.length) }
}
const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a)
const blobs = [], head = {}; let off = 0
const put = (u) => { const p = (4 - u.byteLength % 4) % 4, a = off; blobs.push(Buffer.from(u.buffer, u.byteOffset, u.byteLength), Buffer.alloc(p)); off += u.byteLength + p; return [a, u.byteLength] }
for (const [name, S] of Object.entries(SHAPES)) {
  const { V, pieces } = read(S.n), main = S.main ?? 0, B = pieces[main].flat().map((i) => V[i]), mid = [0, 1, 2].map((k) => (Math.min(...B.map((p) => p[k])) + Math.max(...B.map((p) => p[k]))) / 2), k = 1.12
  // the models stand in a row: bands count from the middle of each
  const Z = V.map((p) => p[2]), zc = (Math.min(...Z) + Math.max(...Z)) / 2; for (const p of V) p[2] -= zc; mid[2] -= zc
  const rows = [], index = [], order = pieces.map((_, i) => i).sort((a, b) => rank(a) - rank(b)), marks = []
  function rank(i) { return S.pin.includes(i) ? 2 : S.lever.includes(i) ? 1 : 0 }
  let last = 0
  for (const i of order) {
    if (rank(i) !== last) { while (last < rank(i)) { marks.push(index.length); last++ } }
    let T = pieces[i].map((f) => f.map((v) => V[v]))
    // rows of triangles are cut where a band begins, so that its edge is straight
    if (i === main) for (const z of S.bands.flatMap((b) => [b[0], b[1]])) T = T.flatMap((t) => {
      const d = t.map((p) => p[2] * 1000 - z), a = d.findIndex((x, j) => x > 0 !== d[(j + 1) % 3] > 0 && x > 0 !== d[(j + 2) % 3] > 0)
      if (a < 0 || Math.abs(d[a]) < 1e-3) return [t]
      const [A, P, Q] = [0, 1, 2].map((j) => t[(a + j) % 3]), [x, y, w] = [0, 1, 2].map((j) => d[(a + j) % 3]), m = (p, q, e, f) => p.map((v, c) => v + (q[c] - v) * e / (e - f)), p = m(A, P, x, y), q = m(A, Q, x, w)
      return [[A, p, q], [p, P, Q], [p, Q, q]].filter((r) => len(cross(sub(r[1], r[0]), sub(r[2], r[0]))) > 1e-10)
    })
    const [col, rough] = i === main ? S.body : S.own[i] || STEEL, bandOf = (t) => { const z = (t[0][2] + t[1][2] + t[2][2]) / 3 * 1000, b = i === main && S.bands.findIndex((q) => z > q[0] && z < q[1]); return b === false ? -1 : b }
    const map = new Map(), P = [], C = [], ix = []
    for (const t of T) { const b = bandOf(t); for (const p of t) { const q = p.map((x) => Math.round(x * 2e5)).join() + '|' + b; let v = map.get(q); if (v === undefined) { map.set(q, v = P.length); P.push(p); C.push(b) } ix.push(v) } }
    const want = i === main ? S.tris : rank(i) === 1 ? 110 : T.length > 1200 ? 150 : T.length > 250 ? 120 : 70, A = new Float32Array(C.map((c) => c)), F32 = new Float32Array(P.flat())
    let I = new Uint32Array(ix), e = 0.004; while (I.length > want * 3 && e < 0.06) { I = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(ix), F32, 3, A, 1, [40], null, want * 3, e, ['Prune'])[0]; e *= 1.6 }
    // normals: smooth below 40 degrees
    const fn = [], at = new Map(), key = (v) => P[v].map((x) => Math.round(x * 2e5)).join()
    for (let t = 0; t < I.length; t += 3) { fn.push(cross(sub(P[I[t + 1]], P[I[t]]), sub(P[I[t + 2]], P[I[t]]))); for (let j = 0; j < 3; j++) { const q = key(I[t + j]); (at.get(q) || at.set(q, []).get(q)).push(t / 3) } }
    const near = new Map(); for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) { const q = key(I[t + j]); const l = near.get(q) || near.set(q, []).get(q); l.push(P[I[t + (j + 1) % 3]], P[I[t + (j + 2) % 3]]) }
    const own = new Map()
    for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) {
      const v = I[t + j], q = key(v), f = fn[t / 3]; let n = [0, 0, 0]
      for (const s of at.get(q)) if (fn[s][0] * f[0] + fn[s][1] * f[1] + fn[s][2] * f[2] > 0.76 * len(fn[s]) * len(f)) n = n.map((x, c) => x + fn[s][c])
      const l = len(n) || 1; n = n.map((x) => x / l)
      // edges that stick out are rubbed bare, hollows keep dirt
      const nb = near.get(q), c0 = [0, 1, 2].map((c) => nb.reduce((s, p) => s + p[c], 0) / nb.length - P[v][c]), all = at.get(q).reduce((s, x) => s.map((y, c) => y + fn[x][c]), [0, 0, 0]), la = len(all) || 1, bulge = -(c0[0] * all[0] + c0[1] * all[1] + c0[2] * all[2]) / la * 1000
      const seed = Math.abs(Math.sin(P[v][0] * 9731 + P[v][1] * 5413 + P[v][2] * 7919) * 43758.5) % 1, wear = i === main || rank(i) === 1 ? Math.max(0, Math.min(1, (bulge - 0.7) / 2.2)) * (0.35 + 0.65 * seed) : 0, dirt = Math.max(0, Math.min(1, (-bulge - 0.2) / 1.5))
      let c = hex(C[v] >= 0 ? S.bands[C[v]][2] : col), r = rough
      c = c.map((x, a) => (x + (hex(0x9a9c98)[a] - x) * wear * 0.55) * (1 - dirt * 0.45) * (0.9 + 0.2 * seed)); r += (0.35 - r) * wear * 0.6
      const row = [(P[v][0] - mid[0]) * k, (P[v][2] - mid[2]) * k, -(P[v][1] - mid[1]) * k, n[0], n[2], -n[1], ...c.map((x) => Math.min(1, x)), r], w = row.map((x, a) => Math.round(x * (a < 3 ? 200000 : a < 6 ? 127 : 255))), z = w.join()
      let o = own.get(z); if (o === undefined) { own.set(z, o = rows.length); rows.push(w) } index.push(o)
    }
  }
  while (last < 2) { marks.push(index.length); last++ }
  const d = new DataView(new ArrayBuffer(rows.length * 16)); rows.forEach((w, i) => { for (let j = 0; j < 3; j++) d.setInt16(i * 16 + j * 2, w[j], true); for (let j = 0; j < 3; j++) d.setInt8(i * 16 + 8 + j, w[3 + j]); for (let j = 0; j < 4; j++) d.setUint8(i * 16 + 12 + j, w[6 + j]) })
  const ib = new Uint32Array(index); head[name] = { n: rows.length, i: index.length, lever: marks[0], pin: marks[1], v: put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(d.buffer), rows.length, 16)), x: put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ib.buffer), index.length, 4)) }
  console.log(name.padEnd(8), index.length / 3, 'triangles, lever from', marks[0] / 3, 'pin from', marks[1] / 3)
}
const h = Buffer.from(JSON.stringify(head)), l = Buffer.alloc(4), pad = (4 - h.length % 4) % 4; l.writeUInt32LE(h.length + pad)
const gz = zlib.gzipSync(Buffer.concat([l, h, Buffer.alloc(pad, 0x20), ...blobs]), { level: 9 }); fs.writeFileSync(new URL('../../public/weapons/thrown.bin', import.meta.url), gz); console.log((gz.length / 1024).toFixed(1), 'KB')
