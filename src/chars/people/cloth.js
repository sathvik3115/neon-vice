// From the people library (~/Downloads/neon-vice-chars/lab); changes for the game are marked "game:".
import * as THREE from 'three'
// Vertex cloth on top of a skinned mesh. Every cloth vertex follows its skinned position but may leave it by its own
// maximum distance, held together by springs, kept off the legs by capsules and never pressed into the body.
const HZ = 60, DT = 1 / HZ, G = -9.8 * DT * DT
const v = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), inv = new THREE.Matrix3()
const DAMP = [0, 0.965, 0.93, 0.955, 0.97], PULL = [0, 0.018, 0.12, 0.05, 0.02], WIND = [0, 1, 0.35, 1.1, 0.15], BACK = [0, 0.002, 0.003, 0.012, 0.002], DAMP2 = DAMP.map(d => d * d)

export function clothMaterial(mat) {
  const patch = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 clothO;\nattribute vec3 clothN;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal += clothN;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += clothO;')
  }
  mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => 'cloth'
  return mat
}

export class Cloth {
  constructor(mesh, data) {
    this.mesh = mesh; this.d = data
    const n = this.n = data.d.length, F = Float32Array, g = mesh.geometry
    this.max = F.from(data.d); this.kind = Uint8Array.from(data.k); this.T = new F(n * 3); this.T0 = new F(n * 3); this.X = new F(n * 3); this.V = new F(n * 3); this.TN = new F(n * 3); this.XN = new F(n * 3); this.C = new F(n * 3)
    this.tri = Uint16Array.from(data.tri); this.e = Uint16Array.from(data.e); this.el = F.from(data.el); this.b = Uint16Array.from(data.b); this.bl = F.from(data.bl)
    this.rv = Uint32Array.from(data.rv); this.rs = Uint16Array.from(data.rs)
    if (data.rw) { this.rw = F.from(data.rw); this.DO = new F(n * 3); this.DN = new F(n * 3) }
    const cnt = g.attributes.position.count
    this.O = new THREE.BufferAttribute(new F(cnt * 3), 3).setUsage(THREE.DynamicDrawUsage); this.N = new THREE.BufferAttribute(new F(cnt * 3), 3).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('clothO', this.O); g.setAttribute('clothN', this.N)
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = g.attributes.position
    this.bi = new Uint8Array(n * 4); this.bw = new F(n * 4); this.bp = new F(n * 3)
    data.rep.forEach((r, i) => { for (let k = 0; k < 4; k++) { this.bi[i * 4 + k] = si.getComponent(r, k); this.bw[i * 4 + k] = sw.getComponent(r, k) } for (let k = 0; k < 3; k++) this.bp[i * 3 + k] = p.getComponent(r, k) })
    const bones = mesh.skeleton.bones, at = (s) => bones.findIndex(b => b.name === s)
    this.caps = data.caps.map(c => ({ a: at(c.a), b: at(c.b), r0: c.r[0], r1: c.r[1], s: c.s ? F.from(c.s) : null, v: Uint16Array.from([...data.d.keys()].filter(i => data.d[i] > 0 && c.k.includes(data.k[i]))), p: new THREE.Vector3(), q: new THREE.Vector3() }))
    if (data.follow) { const f = data.follow; this.fs = F.from(f.s); this.fk = F.from(f.k); this.fg = F.from(f.g); this.lg = new F(n); this.leg = ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'Hips'].map(at); this.TW = new F(n * 3); this.TWN = new F(n * 3); this.lap() } else { this.TW = this.T; this.TWN = this.TN }
    this.w = F.from(data.d, x => (x > 0 ? 1 : 0)); this.acc = 0; this.time = Math.random() * 50; this.fresh = true; this.wind = new THREE.Vector3(0.9, 0, 0.35); this.on = true; this.h = 1; this.level = 0; this.skip = 0; this.out = 0; this.outY = 0; this.outZ = 0; this.back = Math.max(0, at('Spine2')); this.top = Infinity // detail: 0 full, 1 half rate, 2 no solving
    const bone = this.mats = bones.map(() => new F(12)); void bone
  }
  skin() {
    const { mesh, mats, bi, bw, bp, T, n } = this, B = mesh.skeleton.bones, IB = mesh.skeleton.boneInverses
    for (let i = 0; i < B.length; i++) { m.multiplyMatrices(B[i].matrixWorld, IB[i]).multiply(mesh.bindMatrix); const e = m.elements, o = mats[i]; o[0] = e[0]; o[1] = e[4]; o[2] = e[8]; o[3] = e[12]; o[4] = e[1]; o[5] = e[5]; o[6] = e[9]; o[7] = e[13]; o[8] = e[2]; o[9] = e[6]; o[10] = e[10]; o[11] = e[14] }
    for (let i = 0; i < n; i++) {
      const x = bp[i * 3], y = bp[i * 3 + 1], z = bp[i * 3 + 2]; let a = 0, b = 0, c = 0
      for (let k = i * 4; k < i * 4 + 4; k++) { const w = bw[k]; if (!w) continue; const o = mats[bi[k]]; a += w * (o[0] * x + o[1] * y + o[2] * z + o[3]); b += w * (o[4] * x + o[5] * y + o[6] * z + o[7]); c += w * (o[8] * x + o[9] * y + o[10] * z + o[11]) }
      T[i * 3] = a; T[i * 3 + 1] = b; T[i * 3 + 2] = c
    }
    if (this.leg) this.follow()
    for (const c of this.caps) { c.p.setFromMatrixPosition(B[c.a].matrixWorld); c.q.setFromMatrixPosition(B[c.b].matrixWorld) }
  }
  lap() { // how far the front of each cloth point hangs clear of the leg while standing, taken up as the leg is lifted
    const { mesh, leg, bp, fs, n } = this, at = leg.map(i => new THREE.Vector3().setFromMatrixPosition(m.copy(mesh.skeleton.boneInverses[i]).invert()).applyMatrix4(mesh.bindMatrixInverse))
    const cap = (i) => this.caps.find(c => c.a === leg[i]), R = [cap(0), cap(1)]; this.fz = new Float32Array(n); this.ff = new Float32Array(n); this.bz = new Float32Array(n); this.bk = new Float32Array(n)
    let hem = 9; for (let i = 0; i < n; i++) hem = Math.min(hem, bp[i * 3 + 1]); const long = hem < at[1].y - 0.14 ? 1 : 0
    for (let i = 0; i < n; i++) {
      const o = i * 3, y = bp[o + 1], k = fs[i] > 0.5 ? 0 : 2, H = at[k], K = at[k + 1], u = Math.min(1, Math.max(0, (H.y - y) / (H.y - K.y))), z = H.z + (K.z - H.z) * u, low = y < K.y, c = R[low ? 1 : 0]
      const rad = c ? low ? c.r0 : c.r0 + (c.r1 - c.r0) * u : 0.07, d = bp[o + 2] - z; let f = Math.min(1, Math.max(0, d / 0.07)); f = f * f * (3 - 2 * f); { let e = Math.min(1, Math.max(0, -d / 0.06)); e = e * e * (3 - 2 * e); this.bk[i] = long * e * Math.min(1, Math.max(0, (K.y + 0.10 - y) / 0.16)); this.bz[i] = Math.max(0, -d - rad - 0.02) * e * 0.85 } this.ff[i] = f; this.fz[i] = Math.max(0, d - rad - 0.014) * f * 0.85
    }
  }
  follow() { // the further a thigh is lifted, the more the cloth over it rides on that leg instead of hanging from the hips
    const { T, TW, bp, fs, fk, fg, mats, leg, n } = this, h = mats[leg[4]]; TW.set(T); const lift = [0, 2].map(i => { const u = mats[leg[i]], c = u[1] * h[1] + u[5] * h[5] + u[9] * h[9], fwd = -(u[1] * h[2] + u[5] * h[6] + u[9] * h[10]), a = Math.atan2(fwd, c), t = Math.min(1, Math.max(0, (a - 0.30) / 0.48)); return t * t * (3 - 2 * t) })
    this.lg.fill(0); const [A, B, D, E] = leg.map(i => mats[i]), bend = [[A, B], [D, E]].map(([u, s], i) => { const c = u[1] * s[1] + u[5] * s[5] + u[9] * s[9], t = Math.min(1, Math.max(0, (Math.acos(Math.min(1, c)) - 0.45) / 0.7)); return t * t * (3 - 2 * t) * (1 - lift[i]) }) // a heel kicked up behind carries the back of a long skirt
    const ly = Math.min(1, Math.max(0, (0.75 - Math.abs(h[5])) / 0.4)); this.lie = ly // lying down: the slack settles onto the legs and spreads sideways
    if (ly > 0) for (let i = 0; i < n; i++) { const d = (this.bz[i] - this.fz[i] * 0.95) * ly * fg[i], x = (fs[i] - 0.5) * 0.10 * this.ff[i] * ly * fg[i], o = i * 3; if (d || x) { T[o] += h[2] * d + h[0] * x; T[o + 1] += h[6] * d + h[4] * x; T[o + 2] += h[10] * d + h[8] * x } }
    if (lift[0] + lift[1] + bend[0] + bend[1] < 1e-3) return
    for (let i = 0; i < n; i++) {
      const s = fs[i], g = fg[i] * (s * lift[0] + (1 - s) * lift[1]); { const s2 = s > 0.5 ? Math.min(1, (s - 0.35) / 0.4) : Math.min(1, (0.65 - s) / 0.4), h = this.bk[i] * s2 * bend[s > 0.5 ? 0 : 1] * (1 - g); if (h > 1e-3) { const M = s > 0.5 ? B : E, o = i * 3, x = bp[o], y = bp[o + 1], z = bp[o + 2] + this.bz[i] * h; for (let c = 0; c < 3; c++) { const q = c * 4; T[o + c] += (M[q] * x + M[q + 1] * y + M[q + 2] * z + M[q + 3] - T[o + c]) * h } } }
      if (g < 1e-3) continue; this.lg[i] = g
      const o = i * 3, x = bp[o], y = bp[o + 1], z = bp[o + 2] - this.fz[i] * g, k = fk[i], a = s * (1 - k), b = s * k, d = (1 - s) * (1 - k), e = (1 - s) * k
      for (let c = 0; c < 3; c++) { const q = c * 4, v = a * (A[q] * x + A[q + 1] * y + A[q + 2] * z + A[q + 3]) + b * (B[q] * x + B[q + 1] * y + B[q + 2] * z + B[q + 3]) + d * (D[q] * x + D[q + 1] * y + D[q + 2] * z + D[q + 3]) + e * (E[q] * x + E[q + 1] * y + E[q + 2] * z + E[q + 3]); T[o + c] += (v - T[o + c]) * g }
    }
  }
  normals(P, N) {
    const t = this.tri; N.fill(0)
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2]
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx
      N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z
    }
    for (let i = 0; i < N.length; i += 3) { const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) + 1e-12); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l }
  }
  springs(e, L, k) {
    const X = this.X, w = this.w
    for (let j = 0; j < L.length; j++) {
      const a = e[j * 2], b = e[j * 2 + 1], s = w[a] + w[b]
      const i = a * 3, o = b * 3, x = X[o] - X[i], y = X[o + 1] - X[i + 1], z = X[o + 2] - X[i + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-9, f = k * (l - L[j]) / l / s, p = f * w[a], r = f * w[b]
      X[i] += x * p; X[i + 1] += y * p; X[i + 2] += z * p; X[o] -= x * r; X[o + 1] -= y * r; X[o + 2] -= z * r
    }
  }
  collide() { // keep the cloth outside the legs
    const { X } = this
    for (const c of this.caps) {
      const ax = c.p.x, ay = c.p.y, az = c.p.z, dx = c.q.x - ax, dy = c.q.y - ay, dz = c.q.z - az, dd = dx * dx + dy * dy + dz * dz, far = Math.max(c.r0, c.r1)
      for (const i of c.v) {
        const o = i * 3, x = X[o] - ax, y = X[o + 1] - ay, z = X[o + 2] - az; let t = (x * dx + y * dy + z * dz) / dd; t = t < 0 ? 0 : t > 1 ? 1 : t
        const px = x - dx * t, py = y - dy * t, pz = z - dz * t, l2 = px * px + py * py + pz * pz; if (l2 > far * far) continue
        const r = (c.r0 + (c.r1 - c.r0) * t) * (c.s ? c.s[i] : 0.6), l = Math.sqrt(l2) + 1e-9; if (l < r) { const f = r / l - 1; X[o] += px * f; X[o + 1] += py * f; X[o + 2] += pz * f }
      }
    }
  }
  limits() {
    const { X, C, max, n, kind, TN } = this, fl = this.mesh.matrixWorld.elements[13] + 0.008; this.collide()
    for (let i = 0; i < n; i++) {
      const o = i * 3, r = max[i] * (this.lg ? 1 + this.lg[i] * (1 - 1.55 * this.ff[i]) : 1); if (!r) { X[o] = C[o]; X[o + 1] = C[o + 1]; X[o + 2] = C[o + 2]; continue }
      let x = X[o] - C[o], y = X[o + 1] - C[o + 1], z = X[o + 2] - C[o + 2]; const q = this.out && kind[i] === 3 ? this.out * Math.min(1, Math.max(0, (this.outY - this.bp[o + 1]) / 0.05)) : 0, h = x * TN[o] + y * TN[o + 1] + z * TN[o + 2], b = -BACK[kind[i]] - (this.lg ? this.lg[i] * r * 0.9 : 0)
      if (h < b) { const f = b - h; x += TN[o] * f; y += TN[o + 1] * f; z += TN[o + 2] * f }
      if (q) { const S = this.mats[this.back], bx = this.bp[o], bz = this.bp[o + 2] - this.outZ, k = 1 / (Math.hypot(bx, bz) + 1e-6), u = (S[0] * bx + S[2] * bz) * k, v = (S[4] * bx + S[6] * bz) * k, w = (S[8] * bx + S[10] * bz) * k, d = q - x * u - y * v - z * w; if (d > 0) { x += u * d; y += v * d; z += w * d } }
      const l = Math.sqrt(x * x + y * y + z * z), r1 = r + q; if (l > r1) { const f = r1 / l; x *= f; y *= f; z *= f }
      X[o] = C[o] + x; X[o + 1] = Math.max(C[o + 1] + y, Math.min(fl, C[o + 1])); /* in a saddle the root is above the ground */ X[o + 2] = C[o + 2] + z
    }
  }
  step(f) {
    const { X, V, C, T, T0, n, w, kind, TN, h } = this, hh = h * h, damp = h === 1 ? DAMP : DAMP2; this.time += DT * h; const t = this.time, gust = 0.55 + 0.45 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1), W = this.wind
    for (let i = 0; i < n * 3; i++) C[i] = T0[i] + (T[i] - T0[i]) * f
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue
      const o = i * 3, k = kind[i], a = (W.x * TN[o] + W.y * TN[o + 1] + W.z * TN[o + 2]) * gust + 0.35 * Math.sin(t * 3.1 + C[o] * 9 + C[o + 1] * 7) * Math.hypot(W.x, W.z), s = a * WIND[k] * 2.2 * DT * DT * hh
      for (let c = 0; c < 3; c++) { const x = X[o + c], vel = (x - V[o + c]) * damp[k]; V[o + c] = x; X[o + c] = x + vel + TN[o + c] * s + (c === 1 ? G * 0.6 * hh : 0) + (C[o + c] - x) * PULL[k] * h * (this.lg ? 1 - 0.75 * this.lg[i] : 1) }
    }
    this.springs(this.e, this.el, 0.95); if (this.bl.length) this.springs(this.b, this.bl, 0.5); this.limits(); this.springs(this.e, this.el, 0.95); this.springs(this.e, this.el, 0.9); this.limits(); if (this.lg) { this.collide(); this.collide() } // the leg has the last word
  }
  update(dt) {
    const { mesh, T, T0, X, V, n } = this, still = this.level === 2
    if (still) { if (this.skip++ % 3) return; this.skin(); this.normals(T, this.TN); if (this.leg) this.normals(this.TW, this.TWN); X.set(T); V.set(T); this.XN.set(this.TN); this.fresh = true; return this.write() }
    T0.set(T); this.skin(); this.normals(T, this.TN); if (this.leg) this.normals(this.TW, this.TWN)
    if (this.fresh || Math.hypot(T[0] - T0[0], T[1] - T0[1], T[2] - T0[2]) > 1.5) { T0.set(T); X.set(T); V.set(T); this.fresh = false }
    const D = DT * this.h; this.acc = Math.min(this.acc + dt, 3 * DT); const k = Math.floor(this.acc / D + 1e-6); this.acc -= k * D
    for (let i = 1; i <= k; i++) this.step(i / k)
    if (!k) { for (let i = 0; i < n * 3; i++) { const d = T[i] - T0[i]; X[i] += d; V[i] += d } }
    if (!k && this.h > 1) return // the offsets stay as they are, the skeleton still moves the cloth
    this.normals(X, this.XN); this.write()
  }
  write() {
    const { mesh, T, X, n } = this
    // back into the mesh's own space, only for the vertices that move
    inv.setFromMatrix4(mesh.matrixWorld).invert(); const e = inv.elements, O = this.O.array, N = this.N.array, { rv, rs, TN, XN } = this, on = this.on ? 1 : 0
    const w = (o, i, A, P, Q) => { const x = (P[i] - Q[i]) * on, y = (P[i + 1] - Q[i + 1]) * on, z = (P[i + 2] - Q[i + 2]) * on; A[o] = e[0] * x + e[3] * y + e[6] * z; A[o + 1] = e[1] * x + e[4] * y + e[7] * z; A[o + 2] = e[2] * x + e[5] * y + e[8] * z }
    if (this.rw) { // smooth mesh: work out each solved vertex once, then mix up to four of them
      const { rw, DO, DN } = this; for (let i = 0; i < n; i++) if (this.w[i]) { w(i * 3, i * 3, DO, X, this.TW); w(i * 3, i * 3, DN, XN, this.TWN) }
      const top = this.top; for (let j = 0, k = 0; j < rv.length && rv[j] < top; j++, k += 4) { let a = 0, b = 0, c = 0, f = 0, g = 0, h = 0; for (let i = k; i < k + 4; i++) { const u = rw[i]; if (!u) break; const s = rs[i] * 3; a += u * DO[s]; b += u * DO[s + 1]; c += u * DO[s + 2]; f += u * DN[s]; g += u * DN[s + 1]; h += u * DN[s + 2] } const o = rv[j] * 3; O[o] = a; O[o + 1] = b; O[o + 2] = c; N[o] = f; N[o + 1] = g; N[o + 2] = h }
    } else for (let j = 0; j < rv.length; j++) { w(rv[j] * 3, rs[j] * 3, O, X, T); w(rv[j] * 3, rs[j] * 3, N, XN, TN) }
    for (const r of this.d.riders) { let x = 0, y = 0, z = 0; r.s.forEach((s, i) => { x += (X[s * 3] - T[s * 3]) * r.w[i] * on; y += (X[s * 3 + 1] - T[s * 3 + 1]) * r.w[i] * on; z += (X[s * 3 + 2] - T[s * 3 + 2]) * r.w[i] * on }); for (const u of r.v) { O[u * 3] = e[0] * x + e[3] * y + e[6] * z; O[u * 3 + 1] = e[1] * x + e[4] * y + e[7] * z; O[u * 3 + 2] = e[2] * x + e[5] * y + e[8] * z } }
    if (this.top < this.O.count) for (const A of [this.O, this.N]) { A.clearUpdateRanges(); A.addUpdateRange(0, this.top * 3) } else for (const A of [this.O, this.N]) A.clearUpdateRanges()
    this.O.needsUpdate = this.N.needsUpdate = true
  }
}
