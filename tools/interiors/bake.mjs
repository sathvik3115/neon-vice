// Lays every patch out in one light map, works out the light on it (soft shadows, one bounce, daylight and two
// switchable groups kept apart) and packs the result: <type>.bin (geometry and data) and <type>.webp (light).
import * as THREE from 'three'
import fs from 'node:fs'
import zlib from 'node:zlib'
import sharp from 'sharp'
import { MeshBVH } from 'three-mesh-bvh'

let seed = 1
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const at = (p, s, t, out) => { // point and normal on a patch
  const { nu, nv, P } = p, x = Math.min(nu - 1e-4, Math.max(0, s * nu)), y = Math.min(nv - 1e-4, Math.max(0, t * nv)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, w = nu + 1
  const k = (j * w + i) * 3, l = k + 3, m = k + w * 3, n = m + 3
  for (let q = 0; q < 3; q++) out[q] = (P[k + q] * (1 - a) + P[l + q] * a) * (1 - b) + (P[m + q] * (1 - a) + P[n + q] * a) * b
  let ux = 0, uy = 0, uz = 0, vx = 0, vy = 0, vz = 0
  if (nu === 1 && nv === 1 || !p.wrap) { ux = (P[l] - P[k]) * (1 - b) + (P[n] - P[m]) * b; uy = (P[l + 1] - P[k + 1]) * (1 - b) + (P[n + 1] - P[m + 1]) * b; uz = (P[l + 2] - P[k + 2]) * (1 - b) + (P[n + 2] - P[m + 2]) * b } else {
    // round shapes: the tangent is smoothed over the neighbouring facets
    const wrap = (q) => (q + nu) % nu, g = (i0, c) => { const e = (j * w + wrap(i0)) * 3, f = e + w * 3; return P[e + c] * (1 - b) + P[f + c] * b }
    const T = (c) => { const d0 = (g(i + 1, c) - g(i - 1, c)) / 2, d1 = (g(i + 2, c) - g(i, c)) / 2; return d0 * (1 - a) + d1 * a }
    ux = T(0); uy = T(1); uz = T(2)
    if (ux * ux + uy * uy + uz * uz < 1e-9) { const e = (Math.min(nv, j + (b > 0.5 ? 0 : 1)) * w + i) * 3; ux = P[e + 3] - P[e]; uy = P[e + 4] - P[e + 1]; uz = P[e + 5] - P[e + 2] }
  }
  vx = (P[m] - P[k]) * (1 - a) + (P[n] - P[l]) * a; vy = (P[m + 1] - P[k + 1]) * (1 - a) + (P[n + 1] - P[l + 1]) * a; vz = (P[m + 2] - P[k + 2]) * (1 - a) + (P[n + 2] - P[l + 2]) * a
  let X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; const h = Math.hypot(X, Y, Z) || 1
  out[3] = X / h; out[4] = Y / h; out[5] = Z / h
}

export async function bake(cell, dir, { rays = 40, preview = false } = {}) {
  const t0 = Date.now(), pats = cell.patches
  // ---- layout: shelves of rectangles, denser where people look
  let size = cell.sheet || 512, dens = cell.density, place = null
  for (;;) {
    for (const p of pats) { const d = dens * p.dens; p.w = Math.min(size - 4, Math.max(p.wrap ? 6 : 2, Math.round(p.su * d) + 1)); p.h = Math.min(size - 4, Math.max(2, Math.round(p.sv * d) + 1)) }
    const order = [...pats].sort((a, b) => b.h - a.h || b.w - a.w); let x = 0, y = 0, row = 0, ok = true
    for (const p of order) { if (x + p.w + 2 > size) { x = 0; y += row; row = 0 } if (y + p.h + 2 > size) { ok = false; break } p.x = x + 1; p.y = y + 1; x += p.w + 2; row = Math.max(row, p.h + 2) }
    if (ok) { place = { size, used: (y + row) / size }; break }
    dens *= 0.93
  }
  // ---- geometry for the rays
  const clear = (p) => p.mat.cut || p.wrap && p.mat.e > 0 || p.part && cell.parts[p.part - 1].kind === 'cupboard' // leaves, glass tubes and lamp shades let light through; cupboards are lit inside as if open
  let tris = 0; for (const p of pats) if (!clear(p)) tris += p.nu * p.nv * 2
  const meshes = cell.meshes || []
  for (const q of meshes) if (!q.mat.cut) tris += q.I.length / 3
  const pos = new Float32Array(tris * 9), who = new Int32Array(tris), st = new Float32Array(tris * 6); let n = 0
  pats.forEach((p, id) => { if (clear(p)) return; const w = p.nu + 1; for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) for (const q of [[0, 1, w + 1], [0, w + 1, w]]) { q.forEach((o, k) => { const v = j * w + i + o; pos.set(p.P.subarray(v * 3, v * 3 + 3), n * 9 + k * 3); st[n * 6 + k * 2] = (v % w) / p.nu; st[n * 6 + k * 2 + 1] = Math.floor(v / w) / p.nv }); who[n++] = id } })
  const corner = [] // for hits on pack furniture: which three corners
  meshes.forEach((q, id) => { if (q.mat.cut) return; for (let t = 0; t < q.I.length; t += 3) { for (let k = 0; k < 3; k++) pos.set(q.P.subarray(q.I[t + k] * 3, q.I[t + k] * 3 + 3), n * 9 + k * 3); who[n] = -1 - id; corner[n] = [q.I[t], q.I[t + 1], q.I[t + 2]]; n++ } })
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex([...Array(tris * 3).keys()])
  const src = new Uint32Array(geo.index.array), bvh = new MeshBVH(geo, { maxLeafTris: 4, indirect: true })
  const ray = new THREE.Ray(), hitAny = (ox, oy, oz, dx, dy, dz, far) => { ray.origin.set(ox, oy, oz); ray.direction.set(dx, dy, dz); return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far) }
  const C = 6 // main r g b, day, a, b
  const Ls = cell.lights.map(l => { const d = l.dir, up = d ? (Math.abs(d[1]) > 0.9 ? [Math.cos(l.yaw), 0, -Math.sin(l.yaw)] : [0, 1, 0]) : [1, 0, 0], N = d || [0, -1, 0]; const u = [N[1] * up[2] - N[2] * up[1], N[2] * up[0] - N[0] * up[2], N[0] * up[1] - N[1] * up[0]], k = Math.hypot(...u) || 1, U = u.map(v => v / k), V = [U[1] * N[2] - U[2] * N[1], U[2] * N[0] - U[0] * N[2], U[0] * N[1] - U[1] * N[0]]; const flat = d && Math.abs(d[1]) > 0.9; return { ...l, U: flat ? V : U, V: flat ? U : V, n: 9 } })
  const direct = (x, y, z, nx, ny, nz, out, mul = 1) => {
    for (const l of Ls) {
      let dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z; const far = Math.hypot(dx, dy, dz)
      if (far > l.range) continue
      if (nx !== null && dx * nx + dy * ny + dz * nz < -Math.max(...l.size)) continue
      let sum = 0; const N = mul < 1 ? 1 : far < 2.5 ? 25 : l.n, g = Math.round(Math.sqrt(N))
      for (let k = 0; k < N; k++) {
        const a = N >= 9 ? ((k % g) + rnd()) / g - 0.5 : rnd() - 0.5, b = N >= 9 ? (Math.floor(k / g) + rnd()) / g - 0.5 : rnd() - 0.5
        const X = l.p[0] + l.U[0] * a * l.size[0] + l.V[0] * b * l.size[1] - x, Y = l.p[1] + l.U[1] * a * l.size[0] + l.V[1] * b * l.size[1] - y, Z = l.p[2] + l.U[2] * a * l.size[0] + l.V[2] * b * l.size[1] - z
        const d = Math.hypot(X, Y, Z) || 1e-3; let c = nx === null ? 0.5 : (X * nx + Y * ny + Z * nz) / d
        if (c <= 0) continue
        if (l.dir) { const e = -(X * l.dir[0] + Y * l.dir[1] + Z * l.dir[2]) / d; if (e <= 0) continue; c *= l.cone ? e ** (l.cone * 2) : e }
        const f = 1 - (d / l.range) ** 4; if (f <= 0) continue
        if (hitAny(x, y, z, X / d, Y / d, Z / d, d - 0.03)) continue
        sum += c * f / Math.max(d * d, 0.18)
      }
      if (!sum) continue
      const e = sum / N * l.power
      if (l.group === 0) { out[0] += e * l.color[0]; out[1] += e * l.color[1]; out[2] += e * l.color[2] } else out[2 + l.group] += e
    }
  }
  // ---- first pass: straight from the lamps
  const S = size, A = new Float32Array(S * S * C), B = new Float32Array(S * S * C), q = new Float64Array(6), E = new Float64Array(C)
  const each = (fn) => { for (const p of pats) for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const e = 0.02, s = p.wrap ? i / (p.w - 1) : Math.min(1 - e / Math.max(p.su, 0.1), Math.max(e / Math.max(p.su, 0.1), i / (p.w - 1))), t = Math.min(1 - e / Math.max(p.sv, 0.1), Math.max(e / Math.max(p.sv, 0.1), j / (p.h - 1))); at(p, s, t, q); fn(p, ((p.y + j) * S + p.x + i) * C) } }
  each((p, k) => { E.fill(0); const o = 0.012; if (p.mat.cut) { direct(q[0], q[1], q[2], null, 0, 0, E) } else if (p.two) { const D = [E, new Float64Array(C)]; direct(q[0] + q[3] * o, q[1] + q[4] * o, q[2] + q[5] * o, q[3], q[4], q[5], D[0]); direct(q[0] - q[3] * o, q[1] - q[4] * o, q[2] - q[5] * o, -q[3], -q[4], -q[5], D[1]); for (let c = 0; c < C; c++) E[c] = Math.max(D[0][c], D[1][c] * 0.9) } else direct(q[0] + q[3] * o, q[1] + q[4] * o, q[2] + q[5] * o, q[3], q[4], q[5], E); for (let c = 0; c < C; c++) A[k + c] = E[c] })
  // the corners of pack furniture are lit one by one
  const lift = (q, v, out) => { for (let c = 0; c < 3; c++) out[c] = q.P[v * 3 + c] + q.N[v * 3 + c] * 0.012; out[1] += 0.004 }
  const o3 = [0, 0, 0]
  for (const q of meshes) {
    const nv = q.P.length / 3; q.A = new Float32Array(nv * C)
    for (let v = 0; v < nv; v++) {
      lift(q, v, o3); E.fill(0); direct(o3[0], o3[1], o3[2], q.N[v * 3], q.N[v * 3 + 1], q.N[v * 3 + 2], E)
      if (q.mat.cut) { const F2 = new Float64Array(C); direct(o3[0], o3[1], o3[2], -q.N[v * 3], -q.N[v * 3 + 1], -q.N[v * 3 + 2], F2); for (let c = 0; c < C; c++) E[c] = Math.max(E[c], F2[c] * 0.9) }
      for (let c = 0; c < C; c++) q.A[v * C + c] = E[c]
    }
  }
  // ---- second pass: what the room throws back
  const near = (id, s, t) => { const p = pats[id]; return ((p.y + Math.round(t * (p.h - 1))) * S + p.x + Math.round(s * (p.w - 1))) * C }
  const gather = (x, y, z, nx, ny, nz, N, out, amb) => {
    let open = 0; const w1 = Math.abs(ny) > 0.9 ? [1, 0, 0] : [0, 1, 0], tx = [ny * w1[2] - nz * w1[1], nz * w1[0] - nx * w1[2], nx * w1[1] - ny * w1[0]], tl = Math.hypot(...tx); tx[0] /= tl; tx[1] /= tl; tx[2] /= tl
    const by = [ny * tx[2] - nz * tx[1], nz * tx[0] - nx * tx[2], nx * tx[1] - ny * tx[0]], r0 = rnd()
    for (let k = 0; k < N; k++) {
      const u = (k + rnd()) / N, a = (k * 0.618034 + r0) * 6.283185, r = Math.sqrt(u), h = Math.sqrt(1 - u), ca = Math.cos(a) * r, sa = Math.sin(a) * r
      const dx = tx[0] * ca + by[0] * sa + nx * h, dy = tx[1] * ca + by[1] * sa + ny * h, dz = tx[2] * ca + by[2] * sa + nz * h
      const f = hitAny(x, y, z, dx, dy, dz, 30)
      if (!f) { open += 1; continue }
      open += Math.min(1, f.distance / 2.2)
      const T = f.faceIndex, id = who[T], p = id >= 0 ? pats[id] : meshes[-1 - id], i0 = T * 9, fx = f.point.x, fy = f.point.y, fz = f.point.z
      // barycentric place on the patch
      const ax = pos[i0], ay = pos[i0 + 1], az = pos[i0 + 2], e1x = pos[i0 + 3] - ax, e1y = pos[i0 + 4] - ay, e1z = pos[i0 + 5] - az, e2x = pos[i0 + 6] - ax, e2y = pos[i0 + 7] - ay, e2z = pos[i0 + 8] - az, px = fx - ax, py = fy - ay, pz = fz - az
      const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z, p1 = px * e1x + py * e1y + pz * e1z, p2 = px * e2x + py * e2y + pz * e2z, D = d11 * d22 - d12 * d12 || 1, v = (d22 * p1 - d12 * p2) / D, w = (d11 * p2 - d12 * p1) / D, s = st[T * 6] * (1 - v - w) + st[T * 6 + 2] * v + st[T * 6 + 4] * w, t = st[T * 6 + 1] * (1 - v - w) + st[T * 6 + 3] * v + st[T * 6 + 5] * w
      const al = p.mat.avg, g = (al[0] + al[1] + al[2]) / 3
      let L = A, m = 0, w0 = 1
      if (id >= 0) m = near(id, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, t))); else { // the nearest of the three corners
        const c = corner[T]; w0 = 0; L = p.A; m = c[v > 0.5 ? 1 : w > 0.5 ? 2 : 0] * C
      }
      out[0] += L[m] * al[0]; out[1] += L[m + 1] * al[1]; out[2] += L[m + 2] * al[2]; out[3] += L[m + 3] * g; out[4] += L[m + 4] * g; out[5] += L[m + 5] * g
    }
    const b = 1.45 / N; for (let c = 0; c < C; c++) out[c] *= b
    const o = open / N; out[0] += amb[0] * o; out[1] += amb[1] * o; out[2] += amb[2] * o
  }
  const G = new Float64Array(C)
  for (const q of meshes) {
    const nv = q.P.length / 3; q.B = new Float32Array(nv * C)
    for (let v = 0; v < nv; v++) { lift(q, v, o3); G.fill(0); gather(o3[0], o3[1], o3[2], q.N[v * 3], q.N[v * 3 + 1], q.N[v * 3 + 2], rays >> 1, G, cell.ambient); for (let c = 0; c < C; c++) q.B[v * C + c] = G[c] }
  }
  each((p, k) => { G.fill(0); const o = 0.012; gather(q[0] + q[3] * o, q[1] + q[4] * o, q[2] + q[5] * o, q[3], q[4], q[5], p.w * p.h < 60 ? rays >> 1 : rays, G, cell.ambient); for (let c = 0; c < C; c++) B[k + c] = G[c] })
  // the bounce is smooth by nature: blur away its noise inside each patch, then add the direct light
  const tmp = new Float32Array(S * C)
  for (const p of pats) for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < p.h; j++) { const b = ((p.y + j) * S + p.x) * C; for (let i = 0; i < p.w; i++) for (let c = 0; c < C; c++) { let s = 0, w = 0; for (let d = -2; d <= 2; d++) { const x = i + d; if (x < 0 || x >= p.w) continue; const g = 3 - Math.abs(d); s += B[b + x * C + c] * g; w += g } tmp[i * C + c] = s / w } B.set(tmp.subarray(0, p.w * C), b) }
    for (let i = 0; i < p.w; i++) { const b = (p.y * S + p.x + i) * C; for (let j = 0; j < p.h; j++) for (let c = 0; c < C; c++) { let s = 0, w = 0; for (let d = -2; d <= 2; d++) { const y = j + d; if (y < 0 || y >= p.h) continue; const g = 3 - Math.abs(d); s += B[b + y * S * C + c] * g; w += g } tmp[j * C + c] = s / w } for (let j = 0; j < p.h; j++) for (let c = 0; c < C; c++) B[b + j * S * C + c] = tmp[j * C + c] }
  }
  for (const p of pats) { // one light pass over the direct light takes the grain out of soft shadow edges
    for (let j = 0; j < p.h; j++) { const b = ((p.y + j) * S + p.x) * C; for (let i = 0; i < p.w; i++) for (let c = 0; c < C; c++) tmp[i * C + c] = (A[b + Math.max(0, i - 1) * C + c] + A[b + i * C + c] * 2 + A[b + Math.min(p.w - 1, i + 1) * C + c]) / 4; A.set(tmp.subarray(0, p.w * C), b) }
    for (let i = 0; i < p.w; i++) { const b = (p.y * S + p.x + i) * C; for (let j = 0; j < p.h; j++) for (let c = 0; c < C; c++) tmp[j * C + c] = (A[b + Math.max(0, j - 1) * S * C + c] + A[b + j * S * C + c] * 2 + A[b + Math.min(p.h - 1, j + 1) * S * C + c]) / 4; for (let j = 0; j < p.h; j++) for (let c = 0; c < C; c++) A[b + j * S * C + c] = tmp[j * C + c] }
  }
  const px = Buffer.alloc(S * S * 2 * 3), enc = (v) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 4) * 255)); let sum = 0, cnt = 0
  for (const p of pats) for (let j = -1; j <= p.h; j++) for (let i = -1; i <= p.w; i++) { const J = Math.min(p.h - 1, Math.max(0, j)), I = Math.min(p.w - 1, Math.max(0, i)), k = ((p.y + J) * S + p.x + I) * C, o = ((p.y + j) * S + p.x + i) * 3; for (let c = 0; c < 3; c++) { px[o + c] = enc(A[k + c] + B[k + c]); px[o + S * S * 3 + c] = enc(A[k + 3 + c] + B[k + 3 + c]) } if (p.floor) { sum += A[k] + B[k]; cnt++ } }
  await sharp(px, { raw: { width: S, height: S * 2, channels: 3 } }).webp({ quality: 88, smartSubsample: true, effort: 5 }).toFile(`${dir}${cell.type}.webp`)

  // ---- light where people stand, for lighting them: every metre at chest height
  const probes = []
  for (const lv of cell.levels) {
    const nx = Math.ceil(lv.x1 - lv.x0) + 1, nz = Math.ceil(lv.z1 - lv.z0) + 1, d = new Uint8Array(nx * nz * 6)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { G.fill(0); const x = lv.x0 + i, z = lv.z0 + j, y = lv.y + 1.4; for (const [a, b, c] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) { E.fill(0); direct(x, y, z, a, b, c, E); const H = new Float64Array(C); gather(x, y, z, a, b, c, 12, H, cell.ambient); for (let k = 0; k < C; k++) G[k] += (E[k] + H[k]) / 5 } for (let k = 0; k < 6; k++) d[(j * nx + i) * 6 + k] = enc(G[k]) }
    probes.push({ y: lv.y, x0: lv.x0, z0: lv.z0, nx, nz, d: Buffer.from(d).toString('base64') })
  }
  // ---- where people can walk: 0.25 m cells free of every fixed box
  const walk = [], CELL = 0.25, R = 0.3
  const solid = cell.boxes.filter(b => !b.part)
  // stairs are no floor of a storey: they are crossed by their link, and block where a head or a foot would touch them
  const slanted = (b, x, z, y) => {
    const dx = x - b.c[0], dz = z - b.c[2], s = Math.sin(b.yaw), c = Math.cos(b.yaw), lx = Math.abs(dx * c - dz * s) - b.h[0], lz = dx * s + dz * c, len = b.h[2] * Math.cos(b.pitch)
    if (lx > R || Math.abs(lz) > len + R) return false
    const mid = b.c[1] + Math.max(-len, Math.min(len, lz)) * Math.tan(b.pitch), t = b.h[1] / Math.cos(b.pitch)
    return mid + t > y + 0.25 && mid - t < y + 1.75
  }
  for (const lv of cell.levels) {
    const nx = Math.ceil((lv.x1 - lv.x0) / CELL), nz = Math.ceil((lv.z1 - lv.z0) / CELL), g = new Uint8Array(nx * nz)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = lv.x0 + (i + 0.5) * CELL, z = lv.z0 + (j + 0.5) * CELL; let floor = false, bad = false; for (const b of solid) { if (b.pitch) { if (slanted(b, x, z, lv.y)) { bad = true; break } continue } const dx = x - b.c[0], dz = z - b.c[2], s = Math.sin(b.yaw), c = Math.cos(b.yaw), lx = Math.abs(dx * c - dz * s) - b.h[0], lz = Math.abs(dx * s + dz * c) - b.h[2], top = b.c[1] + b.h[1], bot = b.c[1] - b.h[1]; if (top > lv.y - 0.12 && top < lv.y + 0.34) { if (lx < 0 && lz < 0) floor = true; continue } if (top < lv.y + 0.2 || bot > lv.y + 1.7) continue; if (Math.hypot(Math.max(0, lx), Math.max(0, lz)) < R) { bad = true; break } } g[j * nx + i] = floor && !bad ? 1 : 0 }
    walk.push({ y: lv.y, x0: lv.x0, z0: lv.z0, nx, nz, cell: CELL, g })
  }
  // ---- can every point of interest be reached from the door?
  const flood = walk.map(w => new Uint8Array(w.nx * w.nz)), idx = (w, x, z) => { const i = Math.floor((x - w.x0) / CELL), j = Math.floor((z - w.z0) / CELL); return i < 0 || j < 0 || i >= w.nx || j >= w.nz ? -1 : j * w.nx + i }
  const from = (li, x, z) => { const w = walk[li], f = flood[li], st = []; for (let r = 0; r < 4 && !st.length; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const k = idx(w, x + a * CELL, z + b * CELL); if (k >= 0 && w.g[k] && !f[k]) { f[k] = 1; st.push(k) } } while (st.length) { const k = st.pop(), i = k % w.nx, j = (k - i) / w.nx; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= w.nx || J >= w.nz) continue; const m = J * w.nx + I; if (w.g[m] && !f[m]) { f[m] = 1; st.push(m) } } } }
  const lvl = (y) => { let b = 0; walk.forEach((w, i) => { if (Math.abs(w.y - y) < Math.abs(walk[b].y - y)) b = i }); return b }
  from(0, 0, 1.5); for (const u of cell.uses) if (u.kind === 'lift') from(lvl(u.at[1]), u.cabin[0], u.cabin[2])
  const wet = (q) => { const l = lvl(q[1]), k = idx(walk[l], q[0], q[2]); return k >= 0 && flood[l][k] }
  for (let pass = 0; pass <= cell.links.length; pass++) for (const l of cell.links) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) if (wet(a) && !wet(b)) from(lvl(b[1]), b[0], b[2])
  const miss = [], near2 = (p, r) => { const l = lvl(p[1]), w = walk[l]; for (let a = -r; a <= r; a += CELL) for (let b = -r; b <= r; b += CELL) { if (a * a + b * b > r * r + 0.01) continue; const k = idx(w, p[0] + a, p[2] + b); if (k >= 0 && flood[l][k]) return true } return false }
  for (const u of cell.uses) if (!near2(u.at, 0.75)) miss.push('use ' + u.kind + ' ' + u.at.map(v => v.toFixed(1)))
  for (const s of cell.seats) { // where to stand up: the nearest free floor to the wanted spot that joins the way out
    const e = s.exit || s.at, l = lvl(e[1]), w = walk[l]; let best = 1e9, to = null
    for (let k = 0; k < w.g.length; k++) if (flood[l][k]) { const x = w.x0 + (k % w.nx + 0.5) * CELL, z = w.z0 + (Math.floor(k / w.nx) + 0.5) * CELL, d = Math.hypot(x - e[0], z - e[2]) + Math.hypot(x - s.at[0], z - s.at[2]); if (d < best) { best = d; to = [x, s.at[1] > 0.25 && Math.abs(s.at[1] - w.y) < 1 ? s.at[1] : w.y, z] } }
    if (!to || Math.hypot(to[0] - s.at[0], to[2] - s.at[2]) > 1.7) miss.push('seat ' + s.kind + ' ' + s.at.map(v => v.toFixed(1))); else s.exit = to
  }
  for (const l of cell.links) for (const q of [l.a, l.b]) if (!wet(q)) miss.push('stairs ' + q.map(v => v.toFixed(1)))
  for (const p of cell.parts) if (p.at && !near2(p.at, 0.75)) miss.push('part ' + p.label + ' ' + p.at.map(v => v.toFixed(1)))
  for (const k in cell.anchors) for (const a of cell.anchors[k]) if (!near2(a, 0.75)) miss.push('anchor ' + k + ' ' + a.slice(0, 3).map(v => v.toFixed(1)))
  // ---- mesh
  let nv = 0, ni = 0; for (const p of pats) { nv += (p.nu + 1) * (p.nv + 1); ni += p.nu * p.nv * 6 }
  for (const q of meshes) { nv += q.P.length / 3; ni += q.I.length }
  const vb = Buffer.alloc(nv * 24), ib = new Uint32Array(ni), cut = [], solidI = [], floorI = []; let v = 0
  for (const p of pats) {
    const w = p.nu + 1, base = v
    for (let j = 0; j <= p.nv; j++) for (let i = 0; i <= p.nu; i++, v++) {
      const k = j * w + i, o = v * 24
      for (let c = 0; c < 3; c++) vb.writeInt16LE(Math.round(p.P[k * 3 + c] * 1000), o + c * 2)
      vb.writeUInt8(p.part, o + 6); vb.writeUInt8(p.mat.layer, o + 7)
      for (let c = 0; c < 2; c++) vb.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(p.UV[k * 2 + c] * (p.mat.layer > 127 ? 1024 : 512)))), o + 8 + c * 2)
      vb.writeUInt16LE(Math.round((p.x + 0.5 + i / p.nu * (p.w - 1)) / S * 65535), o + 12); vb.writeUInt16LE(Math.round((p.y + 0.5 + j / p.nv * (p.h - 1)) / S * 65535), o + 14)
      for (let c = 0; c < 3; c++) vb.writeUInt8(Math.round(p.mat.tint[c] * 255), o + 16 + c)
      vb.writeUInt8(Math.min(255, Math.round(p.mat.gloss * 255)), o + 19); vb.writeUInt8(Math.min(255, Math.round((p.mat.e || 0) * 32)), o + 20); vb.writeUInt8(['main', 'day', 'a', 'b'].indexOf(p.mat.eg) + (p.mat.tv ? 4 : 0) + (p.mat.paint ? 16 : 0), o + 21)
    }
    const to = p.mat.cut ? cut : solidI
    for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) { const a = base + j * w + i; to.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); if (p.floor) floorI.push(a, a + 1, a + w + 1, a, a + w + 1, a + w) }
  }
  for (const q of meshes) {
    const base = v, n2 = q.P.length / 3, mat = q.mat
    for (let i = 0; i < n2; i++, v++) {
      const o = v * 24
      for (let c = 0; c < 3; c++) vb.writeInt16LE(Math.round(q.P[i * 3 + c] * 1000), o + c * 2)
      vb.writeUInt8(q.part, o + 6); vb.writeUInt8(mat.layer, o + 7)
      for (let c = 0; c < 2; c++) vb.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(q.U[i * 2 + c] * mat.uvk))), o + 8 + c * 2)
      const L = (c) => enc(q.A[i * C + c] + q.B[i * C + c]) & 0xfc   // six bits pack much better and cannot be told apart
      for (let c = 0; c < 4; c++) vb.writeUInt8(L(c), o + 12 + c)
      vb.writeUInt8(L(4), o + 22); vb.writeUInt8(L(5), o + 23)
      for (let c = 0; c < 3; c++) vb.writeUInt8(Math.round(mat.tint[c] * 255), o + 16 + c)
      vb.writeUInt8(Math.min(255, Math.round(mat.gloss * 255)), o + 19); vb.writeUInt8(Math.min(255, Math.round((mat.e || 0) * 32)), o + 20)
      vb.writeUInt8(['main', 'day', 'a', 'b'].indexOf(mat.eg || 'main') + 8 + (mat.paint ? 16 : 0), o + 21)
    }
    const to = mat.cut ? cut : solidI
    for (let k = 0; k < q.I.length; k++) to.push(base + q.I[k])
  }
  ib.set(solidI); ib.set(cut, solidI.length)
  const r3 = (o) => JSON.parse(JSON.stringify(o, (k, x) => typeof x === 'number' ? Math.round(x * 1000) / 1000 : x))
  const head = { v: 1, tex: cell.tex?.length ? cell.tex : undefined, paints: cell.paints, type: cell.type, verts: nv, solid: solidI.length, cut: cut.length, floor: floorI.length, ...r3({ env: cell.env, spawn: cell.spawn || [0, 0, 1.5, 0], groups: cell.groups || {}, gleam: cell.lights.filter(l => l.group !== 1 && l.power >= 1.5).map(l => [...l.p, ...l.color.map(c => c * Math.min(8, l.power) / 8), l.group]), boxes: cell.boxes.map(b => [...b.c, ...b.h, b.yaw, b.part, ...(b.pitch ? [b.pitch] : [])]), links: cell.links, parts: cell.parts, uses: cell.uses, seats: cell.seats, npcs: cell.npcs, anchors: cell.anchors, spots: cell.spots, levels: cell.levels }), probes, walk: walk.map(({ g, ...w }) => ({ ...w, g: Buffer.from(g).toString('base64') })) }
  const js = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (js.length + 4) % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(js.length + pad.length)
  const bin = zlib.deflateRawSync(Buffer.concat([len, js, pad, vb, Buffer.from(ib.buffer), Buffer.from(new Uint32Array(floorI).buffer)]), { level: 9 })
  fs.writeFileSync(`${dir}${cell.type}.bin`, bin)

  const kB = (f) => Math.round(fs.statSync(f).size / 1024)
  console.log(`${cell.type}: ${pats.length} patches, ${nv} verts, ${ni / 3} tris, map ${S} at ${dens.toFixed(1)}/m, ${cell.lights.length} lamps, floor light ${(sum / Math.max(1, cnt)).toFixed(2)}, ${cell.parts.length} parts, ${cell.seats.length} seats, ${cell.npcs.length} people, ${meshes.reduce((a, q) => a + q.I.length / 3, 0)} furniture tris, ${cell.tex?.length || 0} pictures, ${kB(`${dir}${cell.type}.bin`)} + ${kB(`${dir}${cell.type}.webp`)} kB, ${((Date.now() - t0) / 1000).toFixed(0)} s${miss.length ? '\n  OUT OF REACH: ' + miss.join('; ') : ''}`)
}
