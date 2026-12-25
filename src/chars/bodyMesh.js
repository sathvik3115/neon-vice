import * as THREE from 'three'
import { rng, hashSeed } from './looks.js'

export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, fingL: 8,
  armR: 9, foreR: 10, handR: 11, fingR: 12,
  thighL: 13, shinL: 14, footL: 15,
  thighR: 16, shinR: 17, footR: 18,
  toeL: 19, toeR: 20,
  idxL: 21, idxR: 22, eyes: 23, lids: 24,
}
export const BONE_COUNT = 25
export const TOE_Z = 0.1

const PI = Math.PI
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// Piecewise monotone-ish cubic through rows of [key, ...values].
function curve(rows) {
  const n = rows[0].length - 1
  return (x, out) => {
    let i = 0
    while (i < rows.length - 2 && x > rows[i + 1][0]) i++
    const r0 = rows[Math.max(0, i - 1)], r1 = rows[i], r2 = rows[i + 1], r3 = rows[Math.min(rows.length - 1, i + 2)]
    const h = r2[0] - r1[0]
    const t = clamp((x - r1[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t
    for (let k = 1; k <= n; k++) {
      const m1 = r2 === r0 ? 0 : ((r2[k] - r0[k]) / (r2[0] - r0[0])) * h
      const m2 = r3 === r1 ? 0 : ((r3[k] - r1[k]) / (r3[0] - r1[0])) * h
      out[k - 1] = (2 * t3 - 3 * t2 + 1) * r1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * r2[k] + (t3 - t2) * m2
    }
    return out
  }
}

export function bodyDims(look) {
  const f = look.sex === 'f'
  const b = look.build ?? 0.3
  return {
    f, b,
    scale: (look.height ?? 1.8) / 1.8,
    shX: (f ? 0.162 : 0.186) + b * 0.012 + (look.shoulders ?? 0) * 0.012,
    sh: look.shoulders ?? 0,
    hipX: f ? 0.092 : 0.09,
    armR: (f ? 0.8 : 1) * (0.95 + b * 0.16),
    legR: (f ? 0.96 : 1) * (0.95 + b * 0.14),
  }
}

export function bindJoints(d) {
  const y = -0.01
  return [
    [0, 0.95, 0], [0, 1.04, 0], [0, 1.2, 0], [0, 1.45, -0.015], [0, 1.54, -0.01],
    [d.shX, 1.395, y], [d.shX, 1.125, y], [d.shX, 0.875, y], [d.shX, 0.785, y],
    [-d.shX, 1.395, y], [-d.shX, 1.125, y], [-d.shX, 0.875, y], [-d.shX, 0.785, y],
    [d.hipX, 0.915, 0], [d.hipX, 0.5, 0], [d.hipX, 0.085, 0],
    [-d.hipX, 0.915, 0], [-d.hipX, 0.5, 0], [-d.hipX, 0.085, 0],
    [d.hipX, 0, TOE_Z], [-d.hipX, 0, TOE_Z],
    [d.shX, 0.785, y], [-d.shX, 0.785, y], [0, 1.54, -0.01], [0, 1.54, -0.01],
  ]
}

const colCache = new Map()
const tc = new THREE.Color()
let colId = 0
function C(hex, rough = 0.82, mul = 1) {
  const k = `${hex}|${rough}|${mul}`
  let c = colCache.get(k)
  if (!c) {
    tc.set(hex)
    c = { id: colId++, r: tc.r * mul, g: tc.g * mul, b: tc.b * mul, a: rough }
    colCache.set(k, c)
  }
  return c
}

const tc2 = new THREE.Color()
const mixHex = (a, b, t) => tc.set(a).lerp(tc2.set(b), t).getHex()

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3()

class Builder {
  constructor() { this.P = []; this.N = []; this.C = []; this.SI = []; this.SW = []; this.I = [] }

  // pts: Vector3[], w: [b0,b1,t][], faces: [i,j,k,colour][]. Normals are smooth within a part.
  part(pts, w, faces, orient, normalY = 1) {
    const key = pts.map((p) => `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`)
    let sign = 1
    if (orient === undefined || orient.isVector3) {
      const c = orient ?? pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length)
      let vol = 0
      for (const [a, b, d] of faces) vol += v0.subVectors(pts[a], c).dot(v1.subVectors(pts[b], c).cross(v2.subVectors(pts[d], c)))
      sign = vol < 0 ? -1 : 1
    } else if (typeof orient === 'function') {
      let s = 0
      for (const [a, b, d] of faces) s += v0.subVectors(pts[b], pts[a]).cross(v1.subVectors(pts[d], pts[a])).dot(orient(pts[a], v2))
      sign = s < 0 ? -1 : 1
    } else sign = orient
    const acc = new Map()
    const out = []
    for (const [a, b0, d0, col] of faces) {
      const b = sign > 0 ? b0 : d0, d = sign > 0 ? d0 : b0
      if (key[a] === key[b] || key[b] === key[d] || key[a] === key[d]) continue
      const n = v0.subVectors(pts[b], pts[a]).cross(v1.subVectors(pts[d], pts[a]))
      for (const i of [a, b, d]) {
        const e = acc.get(key[i])
        if (e) e.add(n)
        else acc.set(key[i], n.clone())
      }
      out.push([a, b, d, col])
    }
    const vmap = new Map()
    for (const [a, b, d, col] of out) {
      for (const i of [a, b, d]) {
        const wi = w[i], k = `${key[i]}|${col.id}|${wi[0]}|${wi[1]}`
        let id = vmap.get(k)
        if (id === undefined) {
          id = this.P.length / 3
          vmap.set(k, id)
          const n = v3.copy(acc.get(key[i]))
          n.y *= normalY
          n.normalize()
          this.P.push(pts[i].x, pts[i].y, pts[i].z)
          this.N.push(n.x, n.y, n.z)
          this.C.push(col.r, col.g, col.b, col.a)
          const u = 1 - (wi[4] ?? 0)
          this.SI.push(wi[0], wi[1], wi[3] ?? 0, 0)
          this.SW.push((1 - wi[2]) * u, wi[2] * u, 1 - u, 0)
        }
        this.I.push(id)
      }
    }
  }

  // p(i, j) -> Vector3, w(j, i) -> weights, c(i, j) -> colour of the quad between columns i,i+1 and rows j,j+1
  grid(cols, rows, p, w, c, { closed = true, orient, normalY = 1 } = {}) {
    const pts = [], ws = [], faces = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { pts.push(p(i, j)); ws.push(w(j, i)) }
    const nc = closed ? cols : cols - 1
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < nc; i++) {
        const col = c(i, j)
        if (!col) continue
        const a = j * cols + i, b = j * cols + ((i + 1) % cols), d = b + cols, e = a + cols
        faces.push([a, b, d, col], [a, d, e, col])
      }
    }
    this.part(pts, ws, faces, orient, normalY)
  }

  box(x, y, z, hx, hy, hz, col, w) {
    for (let ax = 0; ax < 3; ax++) {
      for (const s of [-1, 1]) {
        const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
          const q = [0, 0, 0]
          q[ax] = s; q[(ax + 1) % 3] = u * s; q[(ax + 2) % 3] = v
          return new THREE.Vector3(x + q[0] * hx, y + q[1] * hy, z + q[2] * hz)
        })
        this.part(pts, [w, w, w, w], [[0, 1, 2, col], [0, 2, 3, col]], 1)
      }
    }
  }

  // Polygon laid on a surface; pts are [dx, dy] in metres around (a, y).
  // Outlines are convex, or star = true for alternating tip and inner points.
  decal(surf, a, y, pts, off, col, W, star = false) {
    const e = 0.01
    const da = v0.copy(surf(a + e, y)).distanceTo(surf(a - e, y)) / (2 * e)
    const out = [], ws = [], faces = []
    const add = (aa, yy) => { out.push(offsetPoint(surf, aa, yy, off)); ws.push(W(yy, aa)) }
    for (const [dx, dy] of pts) add(a + dx / da, y + dy)
    if (star) {
      const n = pts.length
      for (let i = 0; i < n; i += 2) faces.push([(i + n - 1) % n, i, i + 1, col])
      for (let i = 3; i < n - 1; i += 2) faces.push([1, i, i + 2, col])
    } else for (let i = 1; i < pts.length - 1; i++) faces.push([0, i, i + 1, col])
    this.part(out, ws, faces, (p, t) => surfNormal(surf, a, y, t))
  }

  // Like decal, with a centre vertex so large shapes follow the surface.
  fan(surf, a, y, pts, off, col, W) {
    const e = 0.3
    const da = v0.copy(surf(a + e, y)).distanceTo(surf(a - e, y)) / (2 * e)
    const out = [offsetPoint(surf, a, y, off)], ws = [W(y, a)], faces = []
    pts.forEach(([dx, dy], i) => {
      out.push(offsetPoint(surf, a + dx / da, y + dy, off)); ws.push(W(y + dy, a))
      faces.push([0, i + 1, ((i + 1) % pts.length) + 1, col])
    })
    this.part(out, ws, faces, (p, t) => surfNormal(surf, a, y, t))
  }

  // Panel spanning [a0, a1] x ys on a surface.
  patch(surf, a0, a1, na, ys, off, col, W) {
    const am = (a0 + a1) / 2, ym = ys[ys.length >> 1]
    this.grid(na, ys.length, (i, j) => offsetPoint(surf, lerp(a0, a1, i / (na - 1)), ys[j], off), (j, i) => W(ys[j]), () => col,
      { closed: false, orient: (p, t) => surfNormal(surf, am, ym, t) })
  }

  // Ribbon along [a, y, halfWidth] points on a surface.
  // orient: needed when the ribbon runs all the way round a limb, where no single normal fits.
  strip(surf, path, off, col, W, orient) {
    const pts = [], ws = [], faces = []
    path.forEach(([a, y, hw], i) => {
      const p = path[Math.max(0, i - 1)], q = path[Math.min(path.length - 1, i + 1)]
      const e = 0.01
      const da = Math.max(0.02, new THREE.Vector3().copy(surf(a + e, y)).distanceTo(surf(a - e, y)) / (2 * e))
      let tx = (q[0] - p[0]) * da, ty = q[1] - p[1]
      const l = Math.hypot(tx, ty) || 1
      tx /= l; ty /= l
      for (const s of [-1, 1]) {
        const aa = a + (-ty * hw * s) / da, yy = y + tx * hw * s
        pts.push(offsetPoint(surf, aa, yy, off)); ws.push(W(yy, aa))
      }
    })
    for (let i = 0; i < path.length - 1; i++) {
      const k = i * 2
      faces.push([k, k + 2, k + 3, col], [k, k + 3, k + 1, col])
    }
    const m = path[path.length >> 1]
    this.part(pts, ws, faces, orient ?? ((p, t) => surfNormal(surf, m[0], m[1], t)))
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 4))
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.SI, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4))
    g.setIndex(this.I)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4)
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1))
    return g
  }
}

const n1 = new THREE.Vector3(), n2 = new THREE.Vector3()
function surfNormal(surf, a, y, out) {
  const e = 0.02
  n1.subVectors(surf(a + e, y), surf(a - e, y))
  n2.subVectors(surf(a, y + 0.004), surf(a, y - 0.004))
  return out.crossVectors(n1, n2).normalize()
}
function offsetPoint(surf, a, y, off) {
  const n = surfNormal(surf, a, y, new THREE.Vector3())
  return new THREE.Vector3().copy(surf(a, y)).addScaledVector(n, off)
}

const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e)

// ---- head ----------------------------------------------------------------
const HS = 1.15, CHIN = 1.512
//                y      rx     zf     zb      backLift
const HEAD_M = [
  [0.0, 0.02, 0.078, 0.02, 0.035], [0.008, 0.05, 0.097, -0.03, 0.045], [0.03, 0.074, 0.104, -0.075, 0.035],
  [0.06, 0.088, 0.101, -0.1, 0.015], [0.09, 0.0955, 0.099, -0.114, 0], [0.12, 0.1, 0.096, -0.122, 0],
  [0.15, 0.1, 0.094, -0.126, 0], [0.18, 0.1, 0.098, -0.126, 0], [0.212, 0.095, 0.094, -0.119, 0],
  [0.24, 0.077, 0.075, -0.098, 0], [0.258, 0.047, 0.044, -0.06, 0], [0.267, 0.0, -0.008, -0.008, 0],
]
const HEAD_F = HEAD_M.map(([y, rx, zf, zb, l]) => [y, rx * (y < 0.1 ? 0.9 : 0.97), zf * (y < 0.05 ? 0.96 : 0.98), zb, l])
const headCurves = { m: curve(HEAD_M), f: curve(HEAD_F) }

// Changes stay below y 0.15, so hats and hairlines fit every face.
//            y     width  front   drop
const FACES = {
  round: [[0, 1.25, 0.001, 0], [0.03, 1.1, 0.001, 0], [0.065, 1.08, 0.002, 0], [0.1, 1.04, 0.001, 0], [0.15, 1, 0, 0]],
  square: [[0, 1.7, 0.002, 0], [0.012, 1.34, 0.002, 0], [0.03, 1.17, 0, 0], [0.065, 1.08, 0, 0], [0.11, 1, 0, 0], [0.15, 1, 0, 0]],
  long: [[0, 1.05, 0.005, 0.016], [0.03, 0.96, 0.003, 0.012], [0.07, 0.94, 0, 0.004], [0.11, 0.97, 0, 0], [0.15, 1, 0, 0]],
  heart: [[0, 0.75, 0.003, 0.003], [0.02, 0.82, 0, 0], [0.05, 0.94, 0, 0], [0.09, 1.05, 0, 0], [0.12, 1.02, 0, 0], [0.15, 1, 0, 0]],
  chiselled: [[0, 1.5, 0.007, 0.005], [0.014, 1.16, 0.006, 0.003], [0.045, 0.95, -0.002, 0], [0.085, 1.05, 0, 0], [0.115, 1.01, 0, 0], [0.15, 1, 0, 0]],
}
const faceCurves = Object.fromEntries(Object.entries(FACES).map(([k, rows]) => [k, curve(rows)]))

function headSurface(sex, face) {
  const cv = headCurves[sex], t = [0, 0, 0, 0], fc = faceCurves[face], e = [1, 0, 0]
  // y is in head units above the chin.
  return (a, y) => {
    cv(clamp(y, 0, 0.267), t)
    const s = Math.sin(a), c = Math.cos(a)
    if (fc) {
      fc(clamp(y, 0, 0.15), e)
      const front = clamp(c * 1.6 + 0.6, 0, 1)
      t[0] *= lerp(1, e[0], front); t[1] += e[1] * front; y -= e[2] * front
    }
    const zm = (t[1] + t[2]) / 2, rz = (t[1] - t[2]) / 2
    return new THREE.Vector3(
      sgnPow(s, 0.9) * Math.max(0, t[0]) * HS,
      CHIN + (y + (t[3] * (1 - c)) / 2) * HS,
      (zm + sgnPow(c, 0.9) * rz) * HS,
    )
  }
}

const W_HEAD = [B.head, B.head, 0]
const wHead = () => W_HEAD
const wEyes = () => [B.eyes, B.eyes, 0]
const wLids = () => [B.lids, B.lids, 0]

function buildHead(m, look, hi) {
  const f = look.sex === 'f'
  const S = headSurface(look.sex, look.face)
  const skin = C(look.skin, 0.62)
  const dark = C(look.skin, 0.7, 0.62)
  const bald = look.hairStyle === 'bald' || look.hairStyle === 'mohawk'
  const ys = hi ? [0, 0.008, 0.032, 0.062, 0.095, 0.135, 0.175, 0.222] : [0, 0.03, 0.09, 0.15, 0.222]
  if (bald) ys.push(0.25, 0.267)
  const nc = hi ? 14 : 8
  m.grid(nc, ys.length, (i, j) => S((i / nc) * 2 * PI, ys[j]), wHead, () => skin, { orient: new THREE.Vector3(0, CHIN + 0.14 * HS, -0.01) })

  const HC = new THREE.Vector3(0, CHIN + 0.14 * HS, -0.01)
  const hairCol = C(look.hair, 0.55)

  // Neck
  const nr = f ? 0.043 : 0.053
  const ny = [1.42, 1.46, 1.5, 1.555]
  const nn = hi ? 10 : 6
  m.grid(nn, 4, (i, j) => {
    const a = (i / nn) * 2 * PI
    const r = nr * [1.22, 1.03, 1, 1.02][j]
    return new THREE.Vector3(Math.sin(a) * r, ny[j], Math.cos(a) * r - 0.012 + j * 0.002)
  }, (j) => [[B.chest, B.neck, 0.2], [B.chest, B.neck, 0.6], [B.neck, B.head, 0.35], [B.neck, B.head, 0.9]][j], () => skin)

  const oval = (w, h, n, dx = 0, dy = 0) => Array.from({ length: n }, (_, i) => {
    const t = (i / n) * 2 * PI
    return [dx + Math.cos(t) * w, dy + Math.sin(t) * h]
  })
  const eyeA = 0.375, eyeY = 0.126
  const covered = look.hat && look.hat !== 'none' // pressed hair would let the ears through
  const clear = look.glasses === 'square' || look.glasses === 'reading' // the eyes stay visible behind these
  const glasses = look.glasses && look.glasses !== 'none' && !clear

  if (hi) {
    // Nose
    const nh = [0, 0.01, 0.024, 0.013, 0], nw = [0.007, 0.0095, 0.0155, 0.016, 0.012], nyy = [0.15, 0.123, 0.099, 0.087, 0.081]
    const pr = [0, 0.62, 1, 0.62, 0], px = [-1, -0.5, 0, 0.5, 1]
    const [k, kw] = { small: [0.72, 0.85], straight: [0.95, 0.88], wide: [0.92, 1.3], strong: [1.22, 1.08] }[look.nose] ?? (f ? [0.82, 0.82] : [1, 1])
    m.grid(5, 5, (i, j) => {
      const p = S((px[i] * nw[j] * kw) / 0.1, nyy[j])
      p.z += (nh[j] * pr[i] * k - (pr[i] === 0 ? 0.003 : 0)) * HS
      return p
    }, wHead, () => skin, { closed: false, orient: HC })

    for (const s of [-1, 1]) {
      const ea = [0, 0.7, 1, 0], ey = [-1, -0.55, 0.45, 1]
      if (look.mask !== 'balaclava' && look.hairStyle !== 'bob' && !(covered && ['long', 'bangs', 'perm'].includes(look.hairStyle))) m.grid(6, 4, (i, j) => {
        const t = (i / 6) * 2 * PI
        return new THREE.Vector3(s * (0.1 + Math.cos(t) * ea[j] * 0.013) * HS, CHIN + (0.112 + ey[j] * 0.03) * HS, (-0.014 + Math.sin(t) * ea[j] * 0.018 - ey[j] * 0.004) * HS)
      }, wHead, () => skin)

      if (!glasses) {
        m.decal(S, s * eyeA, eyeY, oval(0.0195, f ? 0.0165 : 0.0145, 9), 0.0022, C(0xf8f6f2, 0.3), wHead)
        const iris = look.eyes ?? [0x5a3418, 0x2f7f8f, 0x4a7a3a, 0x3a66a8][hashSeed(look.seed + 'eye') % 4]
        m.decal(S, s * (eyeA - 0.02), eyeY, oval(0.0108, 0.0125, 7), 0.0036, C(iris, 0.25), wEyes)
        m.decal(S, s * (eyeA - 0.02), eyeY, oval(0.0058, 0.0068, 5), 0.0046, C(0x0a0808, 0.2), wEyes)
        m.decal(S, s * (eyeA - 0.02) + 0.035, eyeY + 0.005, oval(0.0026, 0.0026, 4), 0.0056, C(0xffffff, 0.2), wHead)
        m.decal(S, s * eyeA, eyeY, oval(0.0205, f ? 0.0175 : 0.0155, 6), 0.0066, C(look.skin, 0.62, 0.86), wLids)
        const lash = f ? 0.0038 : 0.0026
        m.strip(S, [[s * 0.17, eyeY + 0.004, 0.001], [s * 0.27, eyeY + 0.0135, lash], [s * 0.42, eyeY + 0.0155, lash], [s * (f ? 0.6 : 0.565), eyeY + (f ? 0.008 : 0.003), 0.0012]], 0.005, C(0x1a100c, 0.6), wHead)
      }
      const by = f ? 0.162 : 0.158
      const bw = f ? 0.0034 : 0.0058
      m.strip(S, [[s * 0.15, by - 0.002, bw], [s * 0.38, by + 0.006, bw], [s * 0.62, by - 0.003, bw * 0.45]], glasses ? 0.003 : 0.005, C(look.brow ?? look.hair, 0.7, 0.8), wHead)
    }

    if (look.mask) { /* mouth covered */ } else if (look.lips === null ? f : f || look.lips != null) {
      const lip = look.lips === null ? C(look.skin, 0.5, 0.72) : C(look.lips ?? 0xc8385a, 0.4)
      m.strip(S, [[-0.21, 0.054, 0.0012], [-0.07, 0.0585, 0.0042], [0.07, 0.0585, 0.0042], [0.21, 0.054, 0.0012]], 0.003, lip, wHead)
      m.strip(S, [[-0.2, 0.053, 0.0012], [0, 0.047, 0.0055], [0.2, 0.053, 0.0012]], 0.0032, lip, wHead)
    } else {
      m.strip(S, [[-0.26, 0.057, 0.0014], [-0.1, 0.0525, 0.0028], [0.1, 0.052, 0.0028], [0.28, 0.0585, 0.0014]], 0.003, C(look.skin, 0.7, 0.3), wHead)
      m.strip(S, [[-0.15, 0.044, 0.001], [0, 0.043, 0.0032], [0.15, 0.044, 0.001]], 0.0026, C(look.skin, 0.55, 0.75), wHead)
    }
  }

  if (hi && look.age) {
    const line = C(look.skin, 0.7, 0.72)
    for (const s of [-1, 1]) {
      m.strip(S, [[s * 0.2, 0.09, 0.0008], [s * 0.36, 0.068, 0.0015], [s * 0.4, 0.05, 0.0006]], 0.0024, line, wHead)
      m.strip(S, [[s * 0.24, 0.182, 0.0008], [s * 0.02, 0.185, 0.0014]], 0.0024, line, wHead)
    }
  }

  if (hi && look.earrings) {
    const gold = C(look.metal ?? 0xffc93c, 0.2)
    for (const s of [-1, 1]) {
      const x = s * (0.107 + ({ long: 0.022, bangs: 0.02, bob: 0.018 }[look.hairStyle] ?? 0)) * HS, y = CHIN + 0.082 * HS, z = -0.012 * HS
      if (look.earrings === 'hoop') {
        const R = 0.026, r = 0.0035
        m.grid(7, 4, (i, j) => {
          const a = (i / 7) * 2 * PI, b = ((j % 3) / 3) * 2 * PI
          return new THREE.Vector3(x + s * (0.006 + Math.cos(b) * r), y - R + Math.cos(a) * (R + Math.sin(b) * r), z + Math.sin(a) * (R + Math.sin(b) * r))
        }, wHead, () => gold, { orient: s > 0 ? 1 : 1 })
      } else {
        m.box(x + s * 0.006, y, z, 0.005, 0.007, 0.006, gold, W_HEAD)
        if (look.earrings === 'drop') { m.box(x + s * 0.008, y - 0.022, z, 0.002, 0.016, 0.002, gold, W_HEAD); m.box(x + s * 0.008, y - 0.044, z, 0.005, 0.009, 0.007, gold, W_HEAD) }
      }
    }
  }

  if (!hi && !glasses) {
    for (const s of [-1, 1]) m.decal(S, s * eyeA, eyeY, [[0.015, 0.013], [-0.015, 0.013], [-0.015, -0.013], [0.015, -0.013]], 0.006, C(0x1a1214, 0.4), wHead)
  }

  const big = look.facial === 'bigbeard'
  if (look.facial === 'beard' || look.facial === 'stubble' || big) {
    const full = look.facial !== 'stubble'
    const as = [-1.45, -1.1, -0.7, -0.32, 0, 0.32, 0.7, 1.1, 1.45]
    const top = [0.105, 0.08, 0.06, 0.045, 0.036, 0.045, 0.06, 0.08, 0.105]
    if (full || hi) {
      m.grid(9, 4, (i, j) => {
        const y = [0, 0.012, 0.5, 1][j]
        const yy = j < 2 ? y : lerp(0.012, top[i], y)
        const th = full ? [0.002, 0.013, 0.012, 0.002][j] : 0.0028
        const q = offsetPoint(S, as[i], Math.max(yy, 0.004), big ? th * 1.7 : th)
        if (big && j < 2) { const c = Math.max(0, Math.cos(as[i] * 0.9)); q.y -= (j ? 0.055 : 0.05) * c; q.z += (j ? 0.012 : -0.01) * c }
        return q
      }, wHead, () => (full ? hairCol : dark), { closed: false, orient: HC })
    }
  }
  if (look.facial === 'goatee' && hi) {
    m.grid(5, 4, (i, j) => {
      const a = [-0.42, -0.24, 0, 0.24, 0.42][i], top = [0.05, 0.041, 0.036, 0.041, 0.05][i]
      const q = offsetPoint(S, a, Math.max(0.004, [0, 0.01, lerp(0.01, top, 0.5), top][j]), [0.002, 0.013, 0.011, 0.002][j])
      if (j < 2) q.y -= 0.012 * Math.cos(a * 3)
      return q
    }, wHead, () => hairCol, { closed: false, orient: HC })
  }
  if (hi && look.facial === 'handlebar') {
    m.strip(S, [[-0.46, 0.012, 0.004], [-0.42, 0.04, 0.0075], [-0.26, 0.064, 0.0095], [0, 0.071, 0.006], [0.26, 0.064, 0.0095], [0.42, 0.04, 0.0075], [0.46, 0.012, 0.004]], 0.008, hairCol, wHead)
  }
  if (hi && look.facial === 'pencil') m.strip(S, [[-0.3, 0.058, 0.0012], [-0.14, 0.0665, 0.0024], [-0.03, 0.068, 0.0016], [0.03, 0.068, 0.0016], [0.14, 0.0665, 0.0024], [0.3, 0.058, 0.0012]], 0.0032, hairCol, wHead)
  if (hi && (look.facial === 'soulpatch' || look.facial === 'vandyke')) m.strip(S, [[0, 0.041, 0.011], [0, 0.03, 0.01], [0, 0.016, 0.005]], 0.0045, hairCol, wHead)
  if (look.facial === 'vandyke') {
    m.grid(5, 4, (i, j) => {
      const q = offsetPoint(S, [-0.3, -0.16, 0, 0.16, 0.3][i], Math.max(0.004, [0, 0.008, 0.018, 0.026][j]), [0.002, 0.012, 0.011, 0.002][j])
      if (j < 2) q.y -= 0.03 * Math.max(0, Math.cos(i * 1.57 - 3.14))
      return q
    }, wHead, () => hairCol, { closed: false, orient: HC })
    if (hi) m.strip(S, [[-0.5, 0.074, 0.0014], [-0.36, 0.058, 0.0045], [-0.17, 0.066, 0.0065], [0, 0.071, 0.0045], [0.17, 0.066, 0.0065], [0.36, 0.058, 0.0045], [0.5, 0.074, 0.0014]], 0.008, hairCol, wHead)
  }
  if (hi && look.facial === 'chinstrap') m.strip(S, [[-1.42, 0.115, 0.007], [-1.2, 0.055, 0.0075], [-0.85, 0.024, 0.0075], [-0.4, 0.013, 0.0075], [0, 0.011, 0.008], [0.4, 0.013, 0.0075], [0.85, 0.024, 0.0075], [1.2, 0.055, 0.0075], [1.42, 0.115, 0.007]], 0.0045, hairCol, wHead)
  if (look.facial === 'chops') for (const s of [-1, 1]) {
    m.grid(4, 5, (i, j) => {
      const a = s * lerp([0.62, 0.72, 0.95, 1.18, 1.26][j], 1.5, i / 3), y = [0.03, 0.045, 0.07, 0.11, 0.145][j]
      return offsetPoint(S, a, y, i === 0 || i === 3 || j === 0 || j === 4 ? 0.0015 : 0.011)
    }, wHead, () => hairCol, { closed: false, orient: HC })
  }
  if (hi && look.sideburns) for (const s of [-1, 1]) m.patch(S, s * 1.22, s * 1.5, 2, [0.055, 0.09, 0.14], 0.0045, hairCol, wHead)
  if (hi && ['moustache', 'beard', 'bigbeard', 'goatee'].includes(look.facial)) {
    m.strip(S, [[-0.33, 0.054, 0.004], [-0.17, 0.066, 0.0075], [0, 0.071, 0.005], [0.17, 0.066, 0.0075], [0.33, 0.054, 0.004]], 0.007, hairCol, wHead)
  }

  if (glasses && look.glasses === 'visor') {
    const vn = hi ? 11 : 5, vy = [eyeY - 0.02, eyeY + 0.002, eyeY + 0.022]
    m.grid(vn, 3, (i, j) => { const a = lerp(-1.25, 1.25, i / (vn - 1)); return offsetPoint(S, a, vy[j], 0.016 + (hi ? 0.016 * Math.max(0, 1 - Math.abs(a) / 0.4) * (1 - j / 2) : 0)) }, wHead, () => C(look.lens ?? 0xff3d9a, 0.08), { closed: false, orient: HC })
    if (hi) m.strip(S, [[-1.3, eyeY + 0.024, 0.0035], [-0.7, eyeY + 0.025, 0.0035], [0, eyeY + 0.025, 0.0035], [0.7, eyeY + 0.025, 0.0035], [1.3, eyeY + 0.024, 0.0035]], 0.0185, C(look.frame ?? 0xffffff, 0.3), wHead)
  } else if (glasses) {
    const av = look.glasses === 'aviator'
    const lens = look.glasses === 'round' ? oval(0.0235, 0.0235, 9)
      : look.glasses === 'cat' ? [[0.044, 0.027], [0.016, 0.017], [-0.024, 0.014], [-0.027, -0.004], [-0.008, -0.02], [0.018, -0.018], [0.033, -0.002]]
      : av
      ? [[0.03, 0.016], [0.0, 0.021], [-0.026, 0.017], [-0.022, -0.012], [-0.004, -0.025], [0.018, -0.021], [0.031, -0.004]]
      : [[0.034, 0.02], [0, 0.02], [-0.026, 0.017], [-0.023, -0.014], [0, -0.02], [0.026, -0.016]]
    const frame = C(look.frame ?? (av ? 0xe2b33c : 0x111217), 0.25)
    const glass = C(look.lens ?? (av ? 0x1c2230 : 0x15111c), 0.08)
    for (const s of [-1, 1]) {
      const mir = (k) => lens.map(([x, y]) => [x * s * k, y * k])
      m.decal(S, s * 0.37, eyeY + 0.002, mir(1.17), 0.011, frame, wHead)
      m.decal(S, s * 0.37, eyeY + 0.002, mir(0.96), 0.0128, glass, wHead)
      if (hi) m.strip(S, [[s * 0.68, eyeY + 0.014, 0.003], [s * 1.1, eyeY + 0.013, 0.003], [s * 1.55, eyeY + 0.01, 0.0025]], 0.009, frame, wHead)
    }
    if (hi) m.strip(S, [[-0.13, eyeY + 0.013, 0.003], [0.13, eyeY + 0.013, 0.003]], 0.02, frame, wHead)
  }

  if (clear && hi) {
    const sq = look.glasses === 'square', frame = C(look.frame ?? (sq ? 0x111217 : 0xc9a24a), 0.25)
    const loop = sq ? [[0.03, 0.019], [0, 0.021], [-0.026, 0.017], [-0.025, -0.013], [0, -0.019], [0.027, -0.015]] : [[0.025, -0.006], [-0.022, -0.006], [-0.021, -0.017], [-0.008, -0.026], [0.012, -0.026], [0.024, -0.017]]
    for (const s of [-1, 1]) {
      const at = (k) => { const [x, y] = loop[k % loop.length]; return [s * 0.38 + (x * s) / 0.105, eyeY + 0.002 + y, sq ? 0.0028 : 0.0017] }
      for (let k = 0; k < loop.length; k++) { const p = at(k), q = at(k + 1); m.strip(S, [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2]], q], 0.012, frame, wHead) }
      m.strip(S, [[s * 0.66, eyeY + (sq ? 0.014 : -0.004), 0.0024], [s * 1.1, eyeY + 0.01, 0.0022], [s * 1.55, eyeY + 0.01, 0.002]], 0.01, frame, wHead)
    }
    m.strip(S, [[-0.13, eyeY + (sq ? 0.012 : -0.004), 0.0024], [0.13, eyeY + (sq ? 0.012 : -0.004), 0.0024]], sq ? 0.02 : 0.026, frame, wHead)
  }

  if (hi && look.tattooNeck) {
    const ink = inkOf(look)
    if (look.tattooNeck === 'cheek') m.decal(S, 0.72, 0.088, STAR(0.0135), 0.003, ink, wHead, true)
    else if (look.mask !== 'balaclava') {
      const N = (a, y) => new THREE.Vector3(Math.sin(a) * nr * 1.045, y, Math.cos(a) * nr * 1.045 - 0.009), W = () => [B.neck, B.head, 0.35]
      if (look.tattooNeck === 'star') for (const s of [-1, 1]) m.decal(N, s * 1.75, 1.503, STAR(0.016), 0.003, ink, W, true)
      else for (const s of [-1, 1]) for (let k = 0; k < 6; k++) m.strip(N, [[s * (1.45 + k * 0.13), 1.488, [0.0022, 0.0012, 0.003][k % 3]], [s * (1.45 + k * 0.13), 1.52, [0.0022, 0.0012, 0.003][k % 3]]], 0.003, ink, W)
    }
  }
  if (hi && look.chain === 'choker' && look.mask !== 'balaclava') {
    const r = nr * 1.1, band = C(0x15151c, 0.5)
    m.grid(nn, 4, (i, j) => { const a = (i / nn) * 2 * PI, q = [0.97, 1.02, 1.02, 0.97][j]; return new THREE.Vector3(Math.sin(a) * r * q, [1.489, 1.489, 1.503, 1.503][j], Math.cos(a) * r * q - 0.009) }, () => [B.neck, B.head, 0.2], () => band)
    m.box(0, 1.488, r - 0.006, 0.006, 0.008, 0.004, C(look.metal ?? 0xffc93c, 0.2), [B.neck, B.head, 0.2])
  }
  buildMask(m, look, S, HC, hi)
  buildHair(m, look, S, HC, hairCol, hi)
  buildHat(m, look, S, HC, hi)
}

const STAR = (r) => Array.from({ length: 10 }, (_, i) => { const q = i % 2 ? r * 0.45 : r, t = PI / 2 + (i / 10) * 2 * PI; return [Math.cos(t) * q, Math.sin(t) * q] })
const inkOf = (look) => C(mixHex(look.skin, look.ink ?? 0x123040, 0.8), 0.62)

// Bandana over nose and mouth, or a balaclava
function buildMask(m, look, S, HC, hi) {
  if (!look.mask) return
  const col = C(look.mask === 'balaclava' ? 0x17181d : look.maskColor ?? 0xe8344a, 0.85)
  const nose = (a, y) => 0.031 * Math.max(0, 1 - Math.abs(a) / 0.34) * smooth(0.055, 0.085, y) * smooth(0.135, 0.095, y)
  if (look.mask === 'bandana') {
    const as = hi ? [-1.62, -1.2, -0.8, -0.45, -0.2, 0, 0.2, 0.45, 0.8, 1.2, 1.62] : [-1.6, -0.8, 0, 0.8, 1.6], ys = hi ? [-0.03, 0.004, 0.035, 0.065, 0.088, 0.107] : [-0.025, 0.05, 0.105]
    m.grid(as.length, ys.length, (i, j) => {
      const a = as[i], k = Math.max(0, Math.cos(a * 0.95)), top = ys[j] > 0.1 ? lerp(ys[j], 0.098, k * 0.6) : ys[j]
      const y = lerp(0.1 + (j / (ys.length - 1)) * 0.022, top, Math.sqrt(k)), p = offsetPoint(S, a, Math.max(0.01, y), 0.0055 + nose(a, y) * (hi ? 1 : 0.8) + (j === 0 ? 0.004 : 0))
      if (y < 0.01) { p.y -= (0.01 - y) * HS; p.z -= 0.004 }
      return p
    }, wHead, () => col, { closed: false, orient: HC })
    if (hi) for (const [a, y] of [[-0.75, 0.05], [-0.4, 0.03], [0, 0.02], [0.4, 0.03], [0.75, 0.05]]) m.decal(S, a, y, [[0.006, 0], [0, 0.006], [-0.006, 0], [0, -0.006]], 0.011, C(0xf7f2e6, 0.85), wHead)
    return
  }
  const n = hi ? 16 : 9, ys = hi ? [-0.045, 0.0, 0.03, 0.065, 0.09, 0.103, 0.148, 0.18, 0.222, 0.25, 0.267] : [-0.04, 0.03, 0.09, 0.15, 0.222, 0.267]
  m.grid(n, ys.length, (i, j) => {
    const a = (i / n) * 2 * PI, sa = a > PI ? a - 2 * PI : a, y = ys[j]
    if (y < 0) { const r = 0.068; return new THREE.Vector3(Math.sin(a) * r, CHIN + y * HS, Math.cos(a) * r - 0.012) }
    const p = offsetPoint(S, a, Math.min(0.262, Math.max(0.006, y)), 0.0065 + nose(sa, y))
    if (y > 0.262) { p.set(0, CHIN + 0.267 * HS + 0.007, -0.01) }
    if (y > 0.02 && y < 0.2) p.x += Math.sign(p.x) * 0.012 * smooth(0.5, 1, Math.abs(Math.sin(a))) * smooth(0.02, 0.08, y) * smooth(0.2, 0.15, y) // room for the ears
    return p
  }, (j) => (ys[j] < 0 ? [B.neck, B.head, 0.35] : W_HEAD), (i, j) => {
    const a = ((i + 0.5) / n) * 2 * PI, b = a > PI ? 2 * PI - a : a
    return hi ? (j === 5 && b < 0.8 ? null : col) : (j === 2 && b < 0.8 ? null : col)
  }, { orient: HC })
}

function buildHair(m, look, S, HC, col, hi) {
  const style = look.hairStyle
  if (style === 'bald' || look.mask === 'balaclava') return
  const banded = BANDS.has(look.hat), hatted = look.hat && look.hat !== 'none' && !banded
  if (style === 'mohawk' && !hatted) return buildMohawk(m, look, col, hi, banded)
  const shorn = style === 'undercut' || style === 'topknot' || style === 'mohawk', scalp = C(mixHex(look.skin, look.hair, 0.5), 0.75)
  const half = hi ? [0, 0.45, 0.85, 1.15, 1.38, 1.62, 1.95, 2.3, 2.72, PI] : [0, 0.7, 1.25, 1.62, 2.2, PI]
  const curly = hi && style === 'perm', rowed = hi && style === 'cornrows'
  const as = curly || rowed ? Array.from({ length: rowed ? 26 : 20 }, (_, i, l) => (i / (rowed ? 26 : 20)) * 2 * PI) : [...half, ...half.slice(1, -1).reverse().map((a) => 2 * PI - a)]
  const lowC = curve([[0, 0.212], [0.45, 0.208], [0.85, 0.19], [1.15, 0.155], [1.38, 0.108], [1.62, 0.14], [1.95, 0.115], [2.3, 0.07], [2.72, 0.05], [PI, 0.045]])
  const tl = [0]
  const abs = (a) => (a > PI ? 2 * PI - a : a)
  const signed = (a) => (a > PI ? a - 2 * PI : a)
  const drop = { mullet: 0.13, long: 0.17, bob: 0.05, bangs: 0.055, perm: 0.17, shag: 0.1, curtains: -0.045, bowl: -0.06 }[style] ?? 0
  const fr = curly ? [0, 0, 0.18, 0.36, 0.54, 0.72, 0.9, 1] : hi ? [0, 0, 0.35, 0.68, 0.9, 1] : [0, 0, 0.6, 1]
  const last = fr.length - 1

  const low = (a) => {
    const b = abs(a)
    let y = lowC(b, tl)[0]
    if (style === 'long' || style === 'bob' || style === 'bangs' || style === 'perm') y = lerp(y, 0.03 - drop, smooth(0.95, 1.3, b))
    if (style === 'bangs') y = Math.min(y, lerp(0.166, 0.2, smooth(0.6, 1.0, b)))
    if (style === 'bowl') y = lerp(0.162, 0.09, smooth(0.9, 1.7, b))
    if (style === 'curtains') y = b < 1.15 ? lerp(lerp(0.236, 0.168, smooth(0, 0.4, b)), 0.075, smooth(0.45, 1.1, b)) : lerp(0.075, 0.05, smooth(1.15, 2.2, b))
    if (style === 'dreads') y = lerp(y, 0.06, smooth(1.1, 1.6, b))
    if (style === 'shag') y = lerp(lerp(y, 0.07, smooth(1.0, 1.25, b)), 0.03 - drop, smooth(1.7, 2.3, b))
    if (style === 'mullet') y = lerp(y, 0.04 - drop, smooth(2.25, 2.7, b))
    if (style === 'buzz') y += 0.004
    if (style === 'ponytail') y += 0.004
    return y
  }
  const l0 = (a) => low(a) > 0.188
  const thick = (a, y, j) => {
    const b = abs(a), sa = signed(a), t = y / 0.267
    let th
    switch (style) {
      case 'buzz': th = 0.005; break
      case 'slick': th = 0.01 + 0.012 * smooth(0.6, 1, t); break
      case 'quiff': th = 0.011 + 0.012 * smooth(0.6, 1, t) + 0.034 * smooth(0.72, 0.95, t) * smooth(1.3, 0.2, b); break
      case 'mullet': th = 0.014 + 0.02 * smooth(0.65, 1, t) + 0.012 * smooth(1.8, 2.6, b); break
      case 'afro': th = 0.05 + 0.03 * smooth(0.3, 0.9, t) - 0.012 * smooth(0.9, 0, b); break
      case 'long': th = 0.018 + 0.014 * smooth(0.5, 0.2, t) + 0.016 * smooth(0.6, 1, t) + 0.014 * Math.max(0, Math.sin(sa * 1.0 + 0.9)) * smooth(0.6, 0.9, t); break
      case 'bangs': th = 0.022 + 0.018 * smooth(0.6, 1, t) + 0.006 * smooth(0.5, 0.1, t); break
      case 'crop': th = 0.018 + 0.012 * smooth(0.5, 1, t); break
      case 'flattop': th = 0.012; break
      case 'bouffant': th = 0.024 + 0.044 * smooth(0.45, 0.95, t); break
      case 'shag': th = 0.018 + 0.022 * smooth(0.55, 1, t) + 0.01 * Math.sin(sa * 5 + 1) * smooth(0.9, 0.4, t); break
      case 'perm': th = 0.052 + 0.016 * smooth(0.6, 1, t) - 0.022 * smooth(0.75, 0.3, b) + 0.02 * smooth(0.4, 0, t) * smooth(1, 1.4, b); break
      case 'sidepony': case 'bun': th = 0.011 + 0.014 * smooth(0.6, 1, t); break
      case 'sidepart': th = 0.011 + 0.012 * smooth(0.6, 1, t) + 0.026 * smooth(0.62, 0.92, t) * smooth(1.5, 0.2, Math.abs(sa - 0.55)) - 0.008 * smooth(0.35, 0.1, Math.abs(sa + 0.55)) * smooth(0.7, 0.9, t); break
      case 'undercut': th = y > 0.196 || l0(a) ? 0.016 + 0.03 * smooth(0.75, 0.97, t) * (1 - 0.3 * smooth(1, 2.6, b)) : 0.0025; break
      case 'topknot': th = y > 0.204 || l0(a) ? 0.012 : 0.0025; break
      case 'mohawk': th = 0.0025; break
      case 'bowl': th = 0.024 + 0.01 * smooth(0.6, 1, t); break
      case 'curtains': th = 0.018 + 0.016 * smooth(0.6, 1, t) - 0.012 * smooth(0.25, 0, b) * smooth(0.85, 1, t); break
      case 'cornrows': th = 0.004; break
      case 'dreads': th = 0.02 + 0.016 * smooth(0.6, 1, t); break
      case 'pigtails': case 'braid': th = 0.01 + 0.012 * smooth(0.6, 1, t); break
      case 'bob': th = 0.022 + 0.018 * smooth(0.6, 1, t); break
      case 'ponytail': th = 0.01 + 0.012 * smooth(0.6, 1, t); break
      default: th = 0.012 + 0.014 * smooth(0.6, 1, t) + 0.016 * Math.max(0, Math.sin(sa + 0.9)) * smooth(1.5, 0.7, b) * smooth(0.7, 0.95, t)
    }
    if (hatted && y > 0.15) th = Math.min(th, 0.006)
    if (banded && hi && y > 0.15 && y < 0.222) th = Math.min(th, 0.01); else if (banded && shorn) th = Math.min(th, 0.014) // a band presses the hair down
    if (j === 1) th *= 0.72
    return th
  }
  const topY = 0.262
  const press = hatted ? (fr.length === 8 ? [0, 0, 0.115, 0.151, 0.19, 0.225, 0.25] : [0, 0, 0.151, 0.2, 0.24]) : fr.length === 8 ? [0, 0, 0.13, 0.162, 0.221, 0.236, 0.25] : [0, 0, 0.162, 0.221, 0.24]
  const edge = style === 'topknot' ? 0.2 : 0.192 // shaved below, long above
  const rowY = (l, j) => (j === last ? topY : shorn && hi && j > 1 ? [0, 0, lerp(l, Math.max(edge, l), 0.5), Math.max(banded ? 0.17 : edge, l + 0.002), Math.max(banded ? 0.24 : 0.235, l + 0.004)][j] : !(banded || hatted) || !hi || j < 2 || l > 0.2 ? lerp(l, topY, fr[j]) : Math.max(press[j], l + 0.004 * j))
  const loose = (y) => !(hatted && y > 0.15) && !(banded && y > 0.15 && y < 0.222)
  m.grid(as.length, fr.length, (i, j) => {
    const a = as[i], l = low(a)
    const y = rowY(l, j)
    if (j === last) return new THREE.Vector3(0, CHIN + (style === 'flattop' && !hatted ? 0.305 : 0.267 + thick(0.5, 0.267, j) * 0.72) * HS, -0.014)
    const ref = Math.max(y, 0.07)
    const p = S(a, ref)
    p.y = CHIN + y * HS
    if (style === 'flattop' && j > 0 && !hatted) {
      const q = S(a, j === 1 ? ref : 0.2), k = j === 1 ? 1.16 : fr[j] < 0.5 ? 1.09 : fr[j] < 0.8 ? 1.1 : 0.6
      q.x *= k; q.z = (q.z + 0.014) * k - 0.014
      q.y = CHIN + (j === 1 ? y : fr[j] < 0.5 ? 0.24 : 0.305) * HS
      return q
    }
    let th = j === 0 ? 0.001 : thick(a, y, j)
    if (curly && j > 0 && loose(y)) th += (i + j) % 2 ? 0.013 : -0.011
    if (hi && (style === 'shag' || style === 'dreads') && j > 0 && loose(y)) th += i % 2 ? 0.007 : -0.005
    if (rowed && j > 0) th += i % 2 ? 0.004 : -0.002
    const d = v0.subVectors(p, HC)
    if (y < 0.1) d.y = 0
    d.normalize()
    p.addScaledVector(d, th * HS)
    if (y < 0) { p.z -= 0.012 - y * 0.12; p.x *= style === 'mullet' ? 1 : 1 - y * 2.2 }
    return p
  }, wHead, (i, j) => (rowed ? (i % 2 ? col : scalp) : shorn && (hi ? j < 3 && Math.min(low(as[i]), low(as[(i + 1) % as.length])) < edge - 0.004 : j < 1) || (style === 'mohawk') ? scalp : col), { orient: HC })

  const tail = (rows, n) => m.grid(n, rows.length, (i, j) => { const t = (i / n) * 2 * PI, [x, y, z, r] = rows[j]; return new THREE.Vector3((x + Math.sin(t) * r) * HS, CHIN + y * HS, (z + Math.cos(t) * r) * HS) }, wHead, () => col)
  if (style === 'dreads') {
    const n = hi ? 13 : 5
    for (let i = 0; i < n; i++) {
      const a = lerp(1.2, 2 * PI - 1.2, i / (n - 1)), p = S(a, 0.1), x = p.x / HS, z = p.z / HS, w = i % 2, len = -0.05 - 0.035 * w, o = 1.16 + 0.07 * w
      tail([[x * 1.0, hatted ? 0.13 : 0.16, z, 0.006], [x * o, 0.1, z * o, 0.0135], [x * o * 1.02, 0.02, z * o - 0.004, 0.013], [x * o * 0.98, len, z * o - 0.014, 0.004]], hi ? 4 : 3)
    }
  }
  if (style === 'cornrows' && hi) for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.022; tail([[x, 0.07, -0.108, 0.007], [x, 0.02, -0.118, 0.0085], [x * 1.05, -0.03, -0.126, 0.008], [x * 1.05, -0.055, -0.13, 0.002]], 4) }
  if (style === 'pigtails') for (const s of [-1, 1]) {
    tail([[s * 0.092, 0.15, -0.055, 0.012], [s * 0.125, 0.145, -0.065, 0.03], [s * 0.148, 0.09, -0.065, 0.034], [s * 0.15, 0.02, -0.055, 0.028], [s * 0.142, -0.035, -0.045, 0.003]], hi ? 6 : 4)
    if (hi) m.box(s * 0.112 * HS, CHIN + 0.146 * HS, -0.06 * HS, 0.008, 0.017, 0.02, C(look.hatColor ?? 0xe8344a, 0.6), W_HEAD)
  }
  if (style === 'braid') {
    const rows = [[0, 0.09, -0.112, 0.014]]
    for (let k = 0; k < (hi ? 6 : 2); k++) { const y = 0.075 - k * (hi ? 0.04 : 0.12); rows.push([0, y, -0.138 - k * (hi ? 0.0065 : 0.02), 0.027 - k * 0.0015], [0, y - (hi ? 0.026 : 0.08), -0.138 - k * (hi ? 0.0065 : 0.02), 0.019]) }
    rows.push([0, rows[rows.length - 1][1] - 0.03, -0.17, 0.003])
    tail(rows, hi ? 6 : 4)
  }
  if (style === 'topknot' && !hatted) {
    const n = hi ? 7 : 4, R = 0.036
    m.grid(n, 5, (i, j) => { const t = (i / n) * 2 * PI, e = -PI / 2 + (j / 4) * PI, r = Math.cos(e) * R; return new THREE.Vector3(Math.sin(t) * r * HS, CHIN + (0.295 + Math.sin(e) * R) * HS, (-0.055 + Math.cos(t) * r) * HS) }, wHead, () => col)
  }

  if (style === 'bun') {
    const n = hi ? 8 : 5, R = 0.05
    m.grid(n, 5, (i, j) => {
      const t = (i / n) * 2 * PI, e = -PI / 2 + (j / 4) * PI, r = Math.cos(e) * R
      return new THREE.Vector3(Math.sin(t) * r * HS, CHIN + ((hatted || banded ? 0.1 : 0.255) + Math.sin(e) * R * 0.85) * HS, ((hatted || banded ? -0.15 : -0.1) + Math.cos(t) * r) * HS) // low in the neck under a hat
    }, wHead, () => col)
  }
  if (style === 'sidepony') {
    const rows = [[0.07, 0.225, -0.075, 0.012], [0.1, 0.25, -0.09, 0.034], [0.145, 0.215, -0.1, 0.042], [0.158, 0.13, -0.1, 0.04], [0.145, 0.05, -0.085, 0.03], [0.128, -0.01, -0.07, 0.002]]
    if (hatted || banded) { rows[0] = [0.085, 0.125, -0.06, 0.012]; rows[1] = [0.115, 0.14, -0.075, 0.03]; rows[2] = [0.145, 0.12, -0.085, 0.036]; rows[3] = [0.152, 0.07, -0.085, 0.036]; rows[4] = [0.145, 0.01, -0.075, 0.028]; rows[5] = [0.13, -0.04, -0.065, 0.002] }
    const n = hi ? 7 : 4
    m.grid(n, rows.length, (i, j) => {
      const t = (i / n) * 2 * PI, [x, y, z, r] = rows[j], flat = j < 2 ? 1 : 0
      return new THREE.Vector3((x + Math.sin(t) * r * (1 - flat * 0.55)) * HS, CHIN + (y + Math.sin(t) * r * flat * 0.8) * HS, (z + Math.cos(t) * r) * HS)
    }, wHead, () => col)
    if (hi) m.box((hatted || banded ? 0.102 : 0.088) * HS, CHIN + (hatted || banded ? 0.133 : 0.236) * HS, (hatted || banded ? -0.068 : -0.08) * HS, 0.013, 0.02, 0.024, C(look.hatColor, 0.6), W_HEAD)
  }
  if (style === 'ponytail') {
    const rows = [[0.215, -0.12, 0.012], [0.225, -0.155, 0.028], [0.17, -0.19, 0.036], [0.08, -0.198, 0.034], [-0.01, -0.18, 0.022], [-0.05, -0.165, 0.002]]
    if ((hatted && look.hat !== 'baseball') || banded) { rows[0] = [0.1, -0.115, 0.012]; rows[1] = [0.115, -0.15, 0.026]; rows[2] = [0.075, -0.175, 0.034]; rows[3] = [0.02, -0.18, 0.032]; rows[4] = [-0.05, -0.175, 0.022]; rows[5] = [-0.085, -0.17, 0.002] }
    const n = hi ? 6 : 4
    m.grid(n, rows.length, (i, j) => {
      const t = (i / n) * 2 * PI, [y, z, r] = rows[j]
      const flat = j < 2 ? 1 : 0
      return new THREE.Vector3(Math.sin(t) * r * HS, CHIN + (y + Math.cos(t) * r * flat) * HS, (z + Math.cos(t) * r * (1 - flat * 0.6)) * HS)
    }, wHead, () => col)
  }
}

const BANDS = new Set(['headband', 'bandana', 'visor'])

function buildMohawk(m, look, col, hi, banded) {
  // Ridge from brow to nape
  const rows = banded ? [[0.23, 0.08, 0.03], [0.264, 0.055, 0.08], [0.282, 0.0, 0.1], [0.268, -0.065, 0.09], [0.24, -0.1, 0.06], [0.228, -0.11, 0.02]] : [[0.2, 0.085, 0.02], [0.262, 0.06, 0.085], [0.282, 0.0, 0.1], [0.262, -0.075, 0.095], [0.18, -0.125, 0.08], [0.09, -0.115, 0.05]]
  const n = hi ? rows.length : 4
  m.grid(4, n, (i, j) => {
    const [y, z, h] = rows[hi ? j : [0, 2, 3, 5][j]]
    const u = new THREE.Vector3(0, y - 0.13, z + 0.01).normalize()
    const side = [1, 0, -1, 0][i]
    const e = i === 1 ? h * (j % 2 ? 1.12 : 0.92) : -0.02
    return new THREE.Vector3(side * 0.026 * HS, CHIN + (y + u.y * e) * HS, (z + u.z * e) * HS)
  }, wHead, (i) => (i > 1 ? null : col), { orient: new THREE.Vector3(0, CHIN + 0.14 * HS, -0.01) })
}

function buildHat(m, look, S, HC, hi) {
  const hat = look.hat
  if (!hat || hat === 'none') return
  const col = C(look.hatColor, 0.8)
  const n = hi ? (BANDS.has(hat) ? 18 : 12) : 8
  const E = (a, k, y, dy = 0) => new THREE.Vector3(Math.sin(a) * 0.113 * k * HS, CHIN + (y + dy) * HS, (Math.cos(a) * 0.126 * k - 0.014) * HS)
  const ring = (rows, c) => m.grid(n, rows.length, (i, j) => {
    const a = (i / n) * 2 * PI, [y, k, tilt = 0, curl = 0] = rows[j]
    return E(a, k, y, tilt * Math.cos(a) + curl * Math.sin(a) ** 2)
  }, wHead, c, { orient: HC })
  const visor = (len, dropY, span, c, y0, back = 1) => {
    const as = hi ? [-1, -0.6, -0.2, 0.2, 0.6, 1] : [-1, 0, 1]
    m.grid(as.length, 4, (i, j) => {
      const a = as[i] * span
      const l = Math.cos((as[i] * PI) / 2) ** 0.6
      const p = E(back > 0 ? a : PI - a, 1.0, y0)
      if (j === 1 || j === 2) { p.z += back * len * l * HS; p.y -= dropY * l * HS; p.x *= 1.04 }
      if (j >= 2) p.y -= 0.006
      return p
    }, wHead, () => c, { closed: false })
  }

  if (hat === 'police') {
    ring([[0.17, 0.98], [0.17, 1.0], [0.212, 1.0]], () => C(0x0e1320, 0.45))
    ring([[0.21, 1.0], [0.225, 1.03], [0.272, 1.3, 0.022], [0.288, 1.24, 0.024], [0.285, 0.0, 0]], () => col)
    visor(0.058, 0.026, 1.05, C(0x0b0d13, 0.18), 0.178)
    const HB = (a, y) => E(a, y < 0.225 ? 1.03 : lerp(1.03, 1.3, (y - 0.225) / 0.047), y, y < 0.225 ? 0 : 0.022 * ((y - 0.225) / 0.047) * Math.cos(a))
    m.decal(HB, 0, 0.243, [[0.02, 0.014], [0, 0.021], [-0.02, 0.014], [-0.016, -0.012], [0, -0.022], [0.016, -0.012]], 0.004, C(0xffcb45, 0.25), wHead)
  } else if (hat === 'beanie') {
    const knit = C(look.hatColor, 0.95, 0.86)
    ring([[0.158, 0.98], [0.158, 1.065], [0.2, 1.07], [0.203, 1.03]], () => knit)
    ring([[0.198, 1.035], [0.24, 1.0], [0.278, 0.74], [0.3, 0.38], [0.306, 0]], () => col)
  } else if (hat === 'beret') {
    ring([[0.186, 0.98], [0.186, 1.03], [0.2, 1.03]], () => C(look.hatColor, 0.8, 0.75))
    m.grid(n, 5, (i, j) => { const a = (i / n) * 2 * PI, [y, k] = [[0.198, 1.02], [0.222, 1.26], [0.25, 1.22], [0.276, 0.75], [0.284, 0]][j], q = E(a, k, y); q.x += [0, 0.02, 0.026, 0.02, 0.016][j]; q.y -= [0, 0.02, 0.018, 0.008, 0][j] * Math.sin(a) + 0; q.z -= [0, 0.006, 0.01, 0.008, 0.006][j]; return q }, wHead, () => col, { orient: HC })
    if (hi) m.box(0.016, CHIN + 0.289 * HS, -0.022, 0.003, 0.009, 0.003, col, W_HEAD)
  } else if (hat === 'cowboy') {
    ring([[0.19, 1.0], [0.184, 1.3, -0.006, 0.006], [0.188, 1.78, -0.03, 0.05], [0.181, 1.78, -0.03, 0.05], [0.178, 1.3, -0.006, 0.006], [0.176, 0.98]], () => col)
    ring([[0.186, 1.035], [0.21, 1.03]], () => C(look.hatBand ?? 0x3a2418, 0.5))
    ring([[0.208, 1.015], [0.275, 0.93], [0.325, 0.78, 0.012, 0.006], [0.33, 0.5, 0.012, 0.014], [0.302, 0]], () => col)
  } else if (hat === 'baseball' || hat === 'backwards') {
    const turned = hat === 'backwards' ? -1 : 1
    ring([[0.168, 0.98], [0.168, 1.01], [0.215, 1.02], [0.262, 0.86], [0.288, 0.5], [0.297, 0]], () => col)
    visor(0.085, 0.02, 0.95, C(look.hatColor, 0.8, 0.8), 0.178, turned)
    const HB = (a, y) => E(a, y < 0.215 ? 1.015 : lerp(1.02, 0.86, (y - 0.215) / 0.047), y)
    if (turned > 0) m.decal(HB, 0, 0.214, [[0.03, 0.013], [-0.03, 0.013], [-0.03, -0.013], [0.03, -0.013]], 0.005, C(look.kind === 'guard' ? 0xe8b93c : 0xffffff, 0.6), wHead)
  } else if (hat === 'fedora') {
    ring([[0.188, 1.0], [0.186, 1.5, -0.022], [0.18, 1.5, -0.022], [0.176, 0.98]], () => col)
    ring([[0.184, 1.03], [0.215, 1.02]], () => C(look.hatBand ?? 0x1a1a20, 0.6))
    ring([[0.213, 1.01], [0.262, 0.95], [0.312, 0.72, 0.016], [0.288, 0]], () => col)
  } else if (hat === 'visor') {
    ring([[0.174, 0.95], [0.174, 1.045], [0.214, 1.045], [0.214, 0.95]], () => col)
    visor(0.09, 0.03, 1.1, C(look.hatBand ?? look.hatColor, 0.3), 0.18)
  } else if (hat === 'straw') {
    ring([[0.183, 1.0], [0.176, 1.68, -0.012], [0.17, 1.68, -0.012], [0.172, 0.98]], () => col)
    ring([[0.18, 1.03], [0.215, 1.03]], () => C(look.topColor, 0.7))
    ring([[0.213, 1.02], [0.275, 0.9], [0.302, 0.74, 0.008], [0.288, 0]], () => col)
  } else if (hat === 'bandana' || hat === 'headband') {
    const lo = hat === 'headband' ? 0.183 : 0.168, hiY = hat === 'headband' ? 0.212 : 0.216
    const R = !hi && ['afro', 'perm', 'bouffant'].includes(look.hairStyle) && look.mask !== 'balaclava' ? 1.5 : ['bald', 'buzz', 'mohawk', 'cornrows'].includes(look.hairStyle) || look.mask === 'balaclava' ? 0.985 : 1.04
    if (hat === 'bandana' && (look.hairStyle === 'bald' || look.mask === 'balaclava')) ring([[lo - 0.01, 0.96], [lo - 0.01, 1.03, 0.01], [0.225, 1.0], [0.268, 0.72], [0.285, 0.0]], () => col)
    else ring([[lo, 0.94], [lo, R], [hiY, R], [hiY + 0.002, 0.92]], () => col)
    if (hat === 'bandana') {
      const back = -0.135 * HS * R - 0.012
      for (const s of [-1, 1]) {
        const pts = [[0, 0.195, 0], [s * 0.016, 0.2, -0.008], [s * 0.05, 0.12, -0.022], [s * 0.02, 0.105, -0.026]]
          .map(([x, y, z]) => new THREE.Vector3(x * HS, CHIN + y * HS, back + z * HS))
        m.part(pts, pts.map(() => W_HEAD), [[0, 1, 2, col], [0, 2, 3, col]], 1)
        m.part(pts, pts.map(() => W_HEAD), [[0, 1, 2, col], [0, 2, 3, col]], -1)
      }
      m.box(0, CHIN + 0.193 * HS, back + 0.004, 0.017, 0.013, 0.01, col, W_HEAD)
    }
  }
}

// ---- torso ----------------------------------------------------------------
function torsoSurface(look, d) {
  const { f, b } = d
  const belly = b * 0.055, wide = b * 0.02
  //          y     rx     zf     zb
  const rows = f ? [
    [0.84, 0.158, 0.1, -0.122], [0.92, 0.16, 0.1, -0.12], [1.0, 0.142, 0.095, -0.1], [1.08, 0.122, 0.09, -0.088],
    [1.16, 0.128, 0.094, -0.09], [1.24, 0.145, 0.105, -0.098], [1.32, 0.162, 0.108, -0.102], [1.385, 0.176, 0.09, -0.098],
    [1.425, 0.166, 0.066, -0.085], [1.455, 0.105, 0.048, -0.07], [1.475, 0.058, 0.042, -0.06],
  ] : [
    [0.84, 0.16, 0.108, -0.122], [0.92, 0.16, 0.106, -0.118], [1.0, 0.153, 0.103, -0.105], [1.08, 0.152, 0.104, -0.098],
    [1.16, 0.165, 0.112, -0.102], [1.24, 0.182, 0.121, -0.11], [1.32, 0.196, 0.124, -0.116], [1.385, 0.208, 0.106, -0.112],
    [1.425, 0.2, 0.08, -0.098], [1.458, 0.13, 0.058, -0.084], [1.48, 0.07, 0.05, -0.07],
  ]
  for (const r of rows) {
    const k = smooth(0.8, 1.02, r[0]) * smooth(1.34, 1.1, r[0])
    r[1] += wide * smooth(1.45, 1.36, r[0]) + belly * 0.35 * k
    r[2] += belly * k
    r[1] += d.sh * 0.014 * smooth(1.16, 1.32, r[0]) * smooth(1.48, 1.4, r[0])
  }
  const cv = curve(rows), t = [0, 0, 0]
  return (a, y, th = 0) => {
    cv(clamp(y, 0.84, 1.48), t)
    const s = Math.sin(a), c = Math.cos(a)
    const cc = sgnPow(c, 0.86)
    let z = cc > 0 ? t[1] * cc : -t[2] * cc
    if (c > 0) {
      const sx = Math.abs(s)
      const g = Math.exp(-(((sx - (f ? 0.42 : 0.45)) / 0.3) ** 2) - (((y - (f ? 1.285 : 1.31)) / (f ? 0.055 : 0.05)) ** 2))
      z += g * (f ? 0.034 : 0.01)
    }
    return new THREE.Vector3(sgnPow(s, 0.86) * (t[0] + th), y, z + sgnPow(c, 0.86) * th)
  }
}

function torsoW(y) {
  if (y < 1.0) return [B.hips, B.hips, 0]
  if (y < 1.12) return [B.hips, B.spine, smooth(0.99, 1.12, y)]
  if (y < 1.3) return [B.spine, B.chest, smooth(1.12, 1.29, y)]
  return [B.chest, B.neck, smooth(1.44, 1.52, y) * 0.4]
}

const TOPS = {
  track: { hem: 0.95, sleeve: 'long', th: 0.015, flare: -0.003, collar: true, open: [[0.95, 0.03], [1.3, 0.04], [1.38, 0.12], [1.46, 0.4]], inner: 'tee' },
  leather: { hem: 0.93, sleeve: 'long', th: 0.02, lapel: true, collar: true, open: [[0.93, 0.32], [1.1, 0.26], [1.3, 0.42], [1.46, 0.75]], inner: 'tee' },
  dress: { hem: 0, sleeve: 'none', th: 0.006 },
  leotard: { hem: 0, sleeve: 'none', th: 0.004 },
  overalls: { hem: 0, sleeve: 'short', th: 0.007 },
  bare: { hem: 0, sleeve: 'none', th: 0 },
  crop: { hem: 0, sleeve: 'short', th: 0.007 },
  sport: { hem: 0, sleeve: 'none', th: 0.005 },
  tee: { hem: 0.93, sleeve: 'short', th: 0.007, flare: 0.008 },
  shirt: { hem: 0, sleeve: 'rolled', th: 0.007, collar: true, open: [[1.0, 0.03], [1.34, 0.03], [1.46, 0.42]], inner: 'skin' },
  hawaiian: { hem: 0.9, sleeve: 'short', th: 0.012, flare: 0.018, collar: true, open: [[0.9, 0.12], [1.0, 0.04], [1.26, 0.04], [1.46, 0.62]], inner: 'skin' },
  tank: { hem: 0.94, sleeve: 'none', th: 0.005, flare: 0.006, open: [[0.94, 0.03], [1.3, 0.03], [1.33, 0.3], [1.375, 0.62], [1.46, 0.85]], inner: 'skin', innerY: 1.3 },
  suit: { hem: 0.85, sleeve: 'rolled', th: 0.017, flare: 0.016, lapel: true, collar: true, open: [[0.85, 0.34], [1.0, 0.12], [1.1, 0.08], [1.3, 0.36], [1.46, 0.75]], inner: 'tee' },
  jacket: { hem: 0.96, sleeve: 'long', th: 0.018, flare: -0.004, collar: true, open: [[0.96, 0.06], [1.2, 0.08], [1.36, 0.24], [1.46, 0.6]], inner: 'tee', yoke: true },
  vest: { hem: 0.95, sleeve: 'none', th: 0.019, flare: 0.01, open: [[0.95, 0.46], [1.2, 0.42], [1.46, 0.8]], inner: 'tee' },
  uniform: { hem: 0, sleeve: 'short', th: 0.007, collar: true, open: [[1.0, 0.12], [1.12, 0.2], [1.4, 0.12], [1.46, 0.16]], inner: 'tie' },
}

// `sleeve` and `closed` in a look override the garment's defaults.
function topSpec(look) {
  let T = TOPS[look.top] ?? TOPS.tee
  if (look.sleeve) T = { ...T, sleeve: look.sleeve }
  if (look.closed && T.open) T = { ...T, lapel: false, open: [[T.hem || 1, 0.03], [1.36, 0.04], [1.46, 0.4]] }
  return T
}

const BARE_HIPS = { dress: 1, leotard: 1, overalls: 1 }

function buildTorso(m, look, d, hi) {
  const T = topSpec(look)
  const S = torsoSurface(look, d)
  const skin = C(look.skin, 0.62)
  const top_ = look.top
  const cloth = top_ === 'bare' ? skin : C(look.topColor, look.gloss ?? (top_ === 'vest' ? 0.55 : 0.85))
  const second = C(look.topColor2, 0.85)
  const tuckHem = 1.0
  const hem = T.hem || tuckHem
  const nc = hi ? 15 : 10
  const top = 1.472
  const inner = T.open ? 1 : 0
  const openC = T.open ? curve(T.open) : null
  const t0 = [0]
  const openAt = (y) => (openC ? openC(y, t0)[0] : 0)
  const thAt = (y) => T.th + (T.flare ?? 0) * smooth(1.08, hem, y)

  let ys = hi ? [1.06, 1.13, 1.2, 1.26, 1.32, 1.375, 1.415, 1.448, top] : [1.12, 1.24, 1.34, 1.42, top]
  ys = [...(hem < 0.98 ? (hi ? [hem, hem, 1.0] : [hem, 1.02]) : [hem]), ...ys, top]
  const lastRow = ys.length - 1
  const shirtSurf = (a, y) => S(a, y, thAt(y))

  const isSkinFace = (a, y) => {
    const b = a > PI ? 2 * PI - a : a
    if (top_ === 'dress') return y > 1.36 || (y > 1.27 && b > 2.2)
    if (top_ === 'leotard') return y > 1.42 || (y > 1.335 && b > 1.2 && b < 2.1) || (y > 1.27 && b > 2.5)
    if (top_ === 'crop') return y < 1.12
    if (top_ === 'sport') return y < 1.165 || y > 1.4 || (y > 1.3 && b > 1.2 && b < 2.1) || (y > 1.25 && b > 1.9)
    if (top_ !== 'tank') return false
    return (y > 1.335 && b > 1.2 && b < 2.1) || y > 1.44
  }
  const pt = (i, j) => {
    const y = ys[j]
    let th = thAt(y)
    if (j === 0 && hem < 0.98 && hi) th -= 0.014
    if (j === lastRow) return S((i / nc) * 2 * PI, 1.46, -0.075).setY(1.452)
    if (inner && i === nc - 1) return S(0, y, th - (T.inner === 'tie' ? -0.003 : T.th * 0.7))
    const o = openAt(y), n = nc - 1 - inner
    const a = inner ? lerp(o, 2 * PI - o, i / n) : (i / nc) * 2 * PI
    return S(a, y, th)
  }
  m.grid(nc, ys.length, pt, (j) => torsoW(ys[j]), (i, j) => {
    const y = (ys[j] + ys[j + 1]) / 2
    if (inner && i >= nc - 2) {
      if (T.inner === 'skin') return y > (T.innerY ?? 1.27) ? skin : cloth
      if (T.inner === 'tie') return second
      if (look.top === 'vest') return look.topColor2 === 0xffffff ? skin : second
      return y > 1.405 ? skin : T.yoke ? C(look.topColor3, 0.85) : second
    }
    const a = inner ? lerp(openAt(y), 2 * PI - openAt(y), (i + 0.5) / (nc - 2)) : ((i + 0.5) / nc) * 2 * PI
    if (isSkinFace(a, y)) return skin
    if (top_ === 'overalls') return y < 1.08 ? cloth : second
    if (T.yoke && y > 1.33) return second
    return cloth
  }, { orient: new THREE.Vector3(0, 1.2, 0) })

  const W = (y) => torsoW(y)
  if (hi && look.tattooBody) {
    const j = (y) => { let k = 0; while (k < ys.length - 2 && ys[k + 1] <= y) k++; return k }
    const bare = top_ === 'bare' ? () => true : ['tank', 'dress', 'leotard', 'crop', 'sport'].includes(top_) ? (a, y) => {
      const q = ((a % (2 * PI)) + 2 * PI) % (2 * PI), k = j(y)
      if (inner && (q < openAt(y) || q > 2 * PI - openAt(y))) return false
      const o = inner ? openAt((ys[k] + ys[k + 1]) / 2) : 0, n = inner ? nc - 2 : nc, i = Math.floor(((q - o) / (2 * PI - 2 * o)) * n)
      return isSkinFace(o + ((i + 0.5) / n) * (2 * PI - 2 * o), (ys[k] + ys[k + 1]) / 2)
    } : null
    if (bare) buildBodyInk(m, look, shirtSurf, W, bare)
  }

  if (T.collar) {
    const cc = top_ === 'track' ? second : cloth
    const n = hi ? 9 : 5
    const r = d.f ? 0.052 : 0.064
    const gap = look.top === 'uniform' ? 0.3 : 0.62
    m.grid(n, 4, (i, j) => {
      const a = lerp(gap, 2 * PI - gap, i / (n - 1))
      const front = smooth(1.6, gap, Math.min(a, 2 * PI - a))
      const rr = r + [0, 0.004, 0.012, 0.028 + front * 0.04][j]
      const y = [1.455, 1.497 - front * 0.02, 1.497 - front * 0.02, 1.462 - front * 0.028][j]
      return new THREE.Vector3(Math.sin(a) * rr * 1.06, y, Math.cos(a) * rr - 0.012 + front * (j === 3 ? 0.024 : 0.014))
    }, () => [B.chest, B.neck, 0.3], () => cc, { closed: false, orient: (p, t) => t.set(p.x, 0, p.z + 0.012) })
  }

  if (hi && T.lapel) {
    const lap = C(look.topColor, look.gloss ?? 0.7, top_ === 'leather' ? 1.6 : 0.86)
    for (const s of [-1, 1]) {
      m.strip(shirtSurf, [[s * 0.1, 1.11, 0.002], [s * 0.24, 1.18, 0.012], [s * 0.38, 1.25, 0.02], [s * 0.5, 1.3, 0.026], [s * 0.66, 1.355, 0.028], [s * 0.86, 1.405, 0.018]], 0.011, lap, W)
    }
    if (top_ === 'suit') m.strip(shirtSurf, [[0.62, 1.262, 0.011], [0.95, 1.268, 0.011]], 0.006, C(look.topColor2, 0.7), W)
  }
  if (hi) buildTopDetail(m, look, shirtSurf, W, d)

  if (look.top === 'hawaiian' && hi) {
    const r = rng(hashSeed(look.seed + 'flowers'))
    const petal = C(look.topColor2, 0.85), leaf = C(look.topColor3, 0.85)
    const flower = (k, rot) => Array.from({ length: 10 }, (_, i) => {
      const q = (i % 2 ? 0.52 : 1) * k, t = rot + (i / 10) * 2 * PI
      return [Math.cos(t) * q, Math.sin(t) * q]
    })
    const rows = [0.965, 1.075, 1.185, 1.295]
    rows.forEach((y, j) => {
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + ((i + 0.25 + (j % 2) * 0.5) / 4) * (2 * PI - 1) + (r() - 0.5) * 0.2
        if (a < 0.4 || a > 2 * PI - 0.4) continue
        const yy = y + (r() - 0.5) * 0.03
        m.decal(shirtSurf, a, yy, flower(0.042, r() * 3), 0.0075, petal, W, true)
        const s = r() < 0.5 ? -1 : 1
        m.decal(shirtSurf, a + s * 0.32, yy + 0.045, [[0.024, 0.017], [-0.01, 0.012], [-0.022, -0.017], [0.01, -0.012]], 0.0065, leaf, W)
      }
    })
  }

  if (look.top === 'uniform' && hi) {
    const badge = C(look.topColor3, 0.25)
    m.decal(shirtSurf, 0.6, 1.305, [[0.018, 0.012], [0, 0.021], [-0.018, 0.012], [-0.014, -0.012], [0, -0.022], [0.014, -0.012]], 0.005, badge, W)
    m.strip(shirtSurf, [[-0.44, 1.31, 0.007], [-0.78, 1.31, 0.007]], 0.005, look.kind === 'cop' ? badge : second, W)
    for (const s of [-1, 1]) {
      m.strip(shirtSurf, [[s * 1.35, 1.425, 0.016], [s * 1.55, 1.398, 0.016]], 0.006, second, W)
    }
  }
  if (look.top === 'tee' && hi) {
    m.strip(shirtSurf, Array.from({ length: 15 }, (_, i) => [-1.75 + i * 0.25, 1.255, 0.02]), 0.006, second, W)
  }
  if (look.chain && look.chain !== 'choker' && hi) {
    const chainCol = C(look.metal ?? 0xffc93c, 0.2)
    m.strip(shirtSurf, [[-0.95, 1.425, 0.0045], [-0.6, 1.385, 0.0045], [-0.25, 1.352, 0.0045], [0, 1.342, 0.006], [0.25, 1.352, 0.0045], [0.6, 1.385, 0.0045], [0.95, 1.425, 0.0045]], top_ === 'track' ? 0.017 : 0.007, chainCol, W)
    if (look.chain === 'pendant') m.decal(shirtSurf, 0, 1.325, [[0.014, 0.012], [0, 0.018], [-0.014, 0.012], [-0.011, -0.012], [0, -0.018], [0.011, -0.012]], 0.01, chainCol, W)
  }

  // Pelvis
  const bot = C(top_ === 'dress' || top_ === 'leotard' || top_ === 'overalls' ? look.topColor : look.bottomColor, BARE_HIPS[top_] ? (look.gloss ?? 0.85) : 0.85)
  const pn = hi ? 12 : 8
  const pr = [[0.835, 0.12], [0.85, 0.5], [0.885, 0.84], [0.935, 0.97], [1.0, 1], [1.02, 0.98]]
  const wHips = [B.hips, B.hips, 0]
  m.grid(pn, pr.length, (i, j) => {
    const p = S((i / pn) * 2 * PI, Math.max(0.9, pr[j][0]), 0.003)
    p.x *= pr[j][1]; p.z *= pr[j][1]; p.y = pr[j][0]
    return p
  }, () => wHips, () => bot, { normalY: 0.15 })

  if (look.skirt) buildSkirt(m, look, S, hi)
  if (look.belt != null && !BARE_HIPS[top_] && (hem > 0.98 || top_ === 'vest' || top_ === 'suit' || top_ === 'leather')) {
    const bc = C(look.belt, 0.5)
    const by = [0.976, 0.976, 1.014, 1.014], bt = [0, 0.012, 0.012, 0]
    m.grid(pn, 4, (i, j) => S((i / pn) * 2 * PI, by[j], bt[j]), () => wHips, () => bc, { orient: new THREE.Vector3(0, 0.995, 0) })
    const BS = (a, y) => S(a, y, 0.012)
    if (hi && top_ !== 'bare' && top_ !== 'sport') m.decal(BS, 0, 0.995, [[0.024, 0.018], [-0.024, 0.018], [-0.024, -0.018], [0.024, -0.018]], 0.004, C(0xe8bf52, 0.25), () => wHips)
    if (look.top === 'uniform' && hi) {
      const x = S(PI / 2, 0.98).x
      m.box(-x - 0.022, 0.925, 0.0, 0.017, 0.065, 0.032, C(0x0f1116, 0.5), wHips)
      m.box(x + 0.016, 0.985, 0.03, 0.016, 0.04, 0.026, C(0x1a1d24, 0.5), wHips)
    }
  }
}

// Fishtail numbers, suns, wings and palms: large enough to read at game camera distance.
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' }
function buildEmblem(m, look, surf, W) {
  const c1 = C(look.emblemColor ?? 0xffd23e, 0.7), c2 = C(look.emblemColor2 ?? look.topColor, 0.8)
  const A = PI, y0 = 1.27, da = 0.17
  const circle = (r, n) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 2 * PI) * r, Math.sin((i / n) * 2 * PI) * r])
  const kind = look.emblem
  if (kind === 'sun') {
    m.fan(surf, A, y0 + 0.01, circle(0.088, 14), 0.008, c1, W)
    ;[[-0.012, 0.092, 0.005], [-0.036, 0.084, 0.0075], [-0.062, 0.066, 0.0095]].forEach(([dy, hw, h]) => {
      const w = hw / da
      m.strip(surf, [[A - w, y0 + dy, h], [A - w * 0.35, y0 + dy, h], [A + w * 0.35, y0 + dy, h], [A + w, y0 + dy, h]], 0.0125, c2, W)
    })
  } else if (kind === 'wings') {
    for (const s of [-1, 1]) {
      ;[[0.05, 0.16, 0.017], [0.012, 0.145, 0.015], [-0.024, 0.115, 0.013]].forEach(([dy, len, h], i) => {
        const a = (k) => A + (s * k) / da
        m.strip(surf, [[a(0.028), y0 + dy - 0.022, h], [a(len * 0.55), y0 + dy, h], [a(len), y0 + dy + 0.03, h * 0.25]], 0.008 + i * 0.001, c1, W)
      })
    }
    m.fan(surf, A, y0 + 0.012, [[0.04, 0], [0.02, 0.05], [-0.02, 0.05], [-0.04, 0], [0, -0.06]], 0.012, c2, W)
    m.fan(surf, A, y0 + 0.016, circle(0.018, 6), 0.016, c1, W)
  } else if (kind === 'number') {
    const w = 0.032, h = 0.044, t = 0.0095
    String(look.number ?? '86').split('').forEach((ch, i, all) => {
      const cx = (i - (all.length - 1) / 2) * 0.095 // a > PI is the viewer's right from behind
      const P = (x, y) => [A + (cx + x) / da, y0 + y, t]
      const seg = { a: [[-w, h * 2], [w, h * 2]], g: [[-w, 0], [w, 0]], d: [[-w, -h * 2], [w, -h * 2]], b: [[w, h * 2], [w, 0]], c: [[w, 0], [w, -h * 2]], f: [[-w, h * 2], [-w, 0]], e: [[-w, 0], [-w, -h * 2]] }
      for (const k of SEG[ch] ?? '') {
        const [p, q] = seg[k], up = p[0] === q[0]
        const e = up ? [0, t] : [t, 0]
        const sg = up ? Math.sign(p[1] - q[1]) : Math.sign(p[0] - q[0])
        const a = P(p[0] + e[0] * sg, p[1] * 0.72 + e[1] * sg), b = P(q[0] - e[0] * sg, q[1] * 0.72 - e[1] * sg)
        m.strip(surf, [a, b], 0.011, c1, W)
      }
    })
  } else if (kind === 'palm') {
    m.strip(surf, [[A + 0.12, y0 - 0.1, 0.011], [A + 0.02, y0 - 0.03, 0.008], [A, y0 + 0.045, 0.006]], 0.009, c1, W)
    ;[[0.095, -0.01], [0.085, 0.045], [0.02, 0.075], [-0.07, 0.055], [-0.095, 0]].forEach(([dx, dy], i) => {
      m.strip(surf, [[A, y0 + 0.045, 0.004], [A + (dx * 0.55) / da, y0 + 0.052 + dy * 0.8, 0.014], [A + dx / da, y0 + 0.03 + dy, 0.001]], 0.01 + i * 0.0006, c1, W)
    })
  } else if (kind === 'bolt') {
    m.fan(surf, A, y0, [[0.03, 0.09], [-0.035, 0.0], [-0.004, 0.004], [-0.03, -0.09], [0.036, 0.012], [0.004, 0.01]], 0.01, c1, W)
  }
}

function buildTopDetail(m, look, surf, W, d) {
  const top = look.top
  const c = C(look.topColor, look.gloss ?? 0.85)
  if (top === 'overalls') {
    m.patch(surf, -0.68, 0.68, 5, [1.03, 1.13, 1.22, 1.3], 0.007, c, W)
    m.patch(surf, -0.24, 0.24, 2, [1.2, 1.245, 1.28], 0.012, C(look.topColor, 0.85, 0.78), W)
    for (const s of [-1, 1]) {
      m.strip(surf, [[s * 0.52, 1.28, 0.017], [s * 0.62, 1.34, 0.016], [s * 0.78, 1.395, 0.016], [s * 1.0, 1.435, 0.016], [s * 1.55, 1.456, 0.016]], 0.009, c, W)
      m.strip(surf, [[s * 1.55, 1.456, 0.016], [s * 2.2, 1.43, 0.016], [s * 2.5, 1.36, 0.016], [s * 2.72, 1.26, 0.016], [s * 2.95, 1.16, 0.016], [s * 3.1, 1.04, 0.018]], 0.009, c, W)
      m.decal(surf, s * 0.52, 1.283, [[0.012, 0.011], [-0.012, 0.011], [-0.012, -0.011], [0.012, -0.011]], 0.019, C(0xe8bf52, 0.25), W)
    }
  }
  if (top === 'dress') {
    for (const s of [-1, 1]) m.strip(surf, [[s * 0.5, 1.35, 0.006], [s * 0.68, 1.395, 0.006], [s * 0.95, 1.435, 0.006], [s * 1.6, 1.456, 0.006], [s * 2.3, 1.41, 0.006], [s * 2.55, 1.33, 0.006], [s * 2.6, 1.25, 0.006]], 0.005, c, W)
    m.strip(surf, Array.from({ length: 11 }, (_, i) => [-PI + (i / 10) * 2 * PI, 1.1, 0.017]), 0.011, C(look.topColor2, 0.4), W)
  }
  if (top === 'leotard') {
    const c2 = C(look.topColor2, 0.6)
    m.strip(surf, [[-0.95, 1.33, 0.014], [-0.5, 1.25, 0.016], [0, 1.17, 0.018], [0.5, 1.25, 0.016], [0.95, 1.33, 0.014]], 0.0055, c2, W)
    m.strip(surf, Array.from({ length: 11 }, (_, i) => [-PI + (i / 10) * 2 * PI, 1.07, 0.017]), 0.007, C(look.topColor3, 0.5), W)
  }
  if (top === 'track') for (const s of [-1, 1]) m.strip(surf, [[s * 0.03, 1.345, 0.011], [s * 0.7, 1.33, 0.011], [s * 1.35, 1.325, 0.011]], 0.012, C(look.topColor2, 0.8), W)
  if (top === 'bare') {
    const line = C(look.skin, 0.62, 0.8)
    for (const s of [-1, 1]) m.strip(surf, [[s * 0.12, 1.235, 0.002], [s * 0.5, 1.24, 0.0035], [s * 0.95, 1.275, 0.001]], 0.003, line, W)
    m.strip(surf, [[0, 1.24, 0.001], [0, 1.16, 0.0025], [0, 1.09, 0.002]], 0.003, line, W)
    m.strip(surf, [[-0.36, 1.165, 0.001], [0, 1.16, 0.002], [0.36, 1.165, 0.001]], 0.0032, line, W)
  }
  if (look.studs) for (const s of [-1, 1]) for (const [a, y] of [[0.75, 1.42], [1.0, 1.435], [2.2, 1.425]]) m.decal(surf, s * a, y, [[0.009, 0], [0, 0.009], [-0.009, 0], [0, -0.009]], 0.009, C(0xd9dee8, 0.2), W)
  if (look.emblem) buildEmblem(m, look, surf, W)
  if (look.cord) { // open shirt cord, towel or scarf round the neck
    const cc = C(look.cord, 0.9)
    for (const s of [-1, 1]) m.strip(surf, [[s * 0.42, 1.2, 0.026], [s * 0.5, 1.3, 0.026], [s * 0.66, 1.385, 0.024], [s * 1.1, 1.44, 0.022], [s * 2.2, 1.45, 0.022], [s * PI, 1.43, 0.024]], 0.016, cc, W)
  }
}

// Drawings on bare skin. A stroke is cut wherever cloth covers it, so no garment has to know about them.
function buildBodyInk(m, look, surf, W, bare) {
  const ink = inkOf(look), kind = look.tattooBody, off = 0.005
  const stroke = (path) => {
    const fine = []
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 5; k++) fine.push([0, 1, 2].map((q) => lerp(path[i][q], path[i + 1][q], k / 5)))
    fine.push(path[path.length - 1])
    let run = []
    const end = () => { if (run.length > 3) m.strip(surf, run, off, ink, W); run = [] }
    for (const q of fine) if ([-1, 0, 1].every((s) => bare(q[0], q[1] + s * (q[2] + 0.004)) && bare(q[0] + (s * (q[2] + 0.004)) / 0.17, q[1]))) run.push(q); else end()
    end()
  }
  const da = 0.17
  const sun = (A, y0, r) => {
    for (let k = 0; k < 6; k++) { const dy = r * (0.86 - k * 0.32), hw = Math.sqrt(Math.max(0, r * r - dy * dy)) / da; stroke([[A - hw, y0 + dy, 0.0015], [A - hw * 0.6, y0 + dy, r * (0.15 - k * 0.018)], [A + hw * 0.6, y0 + dy, r * (0.15 - k * 0.018)], [A + hw, y0 + dy, 0.0015]]) }
    for (let k = 0; k < 7; k++) { const t = 0.15 * PI + (k / 6) * 0.7 * PI, c = Math.cos(t), s = Math.sin(t); stroke([[A + (c * r * 1.18) / da, y0 + s * r * 1.18, 0.0045], [A + (c * r * 1.5) / da, y0 + s * r * 1.5, 0.001]]) }
  }
  const collar = () => { for (const s of [-1, 1]) {
    stroke([[s * 0.12, 1.385, 0.002], [s * 0.4, 1.396, 0.006], [s * 0.75, 1.409, 0.004], [s * 1.0, 1.423, 0.001]])
    stroke([[s * 0.3, 1.376, 0.001], [s * 0.6, 1.386, 0.005], [s * 0.95, 1.4, 0.001]])
  } }
  const wings = () => { for (const s of [-1, 1]) [[0.045, 0.155, 0.013], [0.014, 0.145, 0.012], [-0.016, 0.122, 0.011], [-0.044, 0.09, 0.009]].forEach(([dy, len, h]) => stroke([[PI + (s * 0.022) / da, 1.325 + dy - 0.03, h * 0.5], [PI + (s * len * 0.5) / da, 1.325 + dy, h], [PI + (s * len) / da, 1.325 + dy + 0.028, 0.001]])) }
  const palm = () => {
    stroke([[PI + 0.1, 1.245, 0.009], [PI + 0.02, 1.3, 0.006], [PI, 1.355, 0.005]])
    for (const [dx, dy] of [[0.085, -0.02], [0.075, 0.03], [0.015, 0.055], [-0.065, 0.04], [-0.085, -0.012]]) stroke([[PI, 1.355, 0.002], [PI + (dx * 0.55) / da, 1.362 + dy * 0.8, 0.009], [PI + dx / da, 1.345 + dy, 0.001]])
    stroke([[PI - 0.45, 1.236, 0.001], [PI, 1.232, 0.004], [PI + 0.45, 1.236, 0.001]])
  }
  if (kind === 'chestSun' || kind === 'full') sun(0, 1.3, 0.05)
  if (kind === 'collar' || kind === 'full') collar()
  if (kind === 'backWings' || kind === 'full') wings()
  if (kind === 'backPalm') palm()
  if (kind === 'backSun') sun(PI, 1.32, 0.062)
  if (kind === 'full') for (const s of [-1, 1]) for (const y of [1.12, 1.16, 1.2]) stroke([[s * 0.55, y, 0.001], [s * 0.85, y + 0.008, 0.006], [s * 1.25, y + 0.014, 0.001]])
}

const SKIRTS = { mini: [0.7, 0.004], flare: [0.63, 0.075], pencil: [0.56, -0.012] }
function buildSkirt(m, look, S, hi) {
  const [hem, flare] = SKIRTS[look.skirt] ?? SKIRTS.mini
  const own = look.top === 'dress' || look.skirtColor == null
  const base = own ? (look.top === 'dress' ? look.topColor : look.bottomColor) : look.skirtColor
  const col = C(base, look.gloss ?? 0.8), under = C(base, 0.95, 0.55)
  const topHem = topSpec(look).hem || 1.03, cover = topHem < 0.98
  const y0 = cover ? topHem + 0.02 : 1.01, y1 = cover ? topHem - 0.012 : 0.98, y2 = cover ? Math.min(0.88, topHem - 0.07) : 0.88
  const ys = hi ? [y0, lerp(y1, y2, 0.45), y2, lerp(y2, hem, 0.5), hem, hem + 0.012, y2] : [y0, y2, hem, y2] // the last rows are the lining
  const last = hi ? 4 : 2
  const n = hi ? 16 : 9
  const w = (x, y) => {
    const k = smooth(0.97, 0.84, y) * (look.skirt === 'flare' ? 0.8 : 0.95), l = smooth(-0.09, 0.09, x)
    return [B.thighR, B.thighL, l, B.hips, 1 - k]
  }
  const pts = [], ws = [], faces = []
  ys.forEach((y, j) => {
    const t = clamp((0.88 - y) / (0.88 - hem), 0, 1), inner = j > last
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI
      const p = S(a, Math.max(0.9, y), cover ? 0.004 : 0.012)
      const rx = lerp(0.19, 0.178, t) + flare * t, front = 0.118 + flare * t * 0.9, back = 0.142 - 0.012 * t + flare * t * 0.9
      const q = smooth(y1, y2, y)
      const pleat = flare > 0.03 ? 1 + 0.045 * t * (i % 2 ? 1 : -1) : 1
      const z = Math.cos(a), g = inner ? 0.94 : 1
      p.x = lerp(p.x, sgnPow(Math.sin(a), 0.9) * rx, q) * pleat * g
      p.z = lerp(p.z, sgnPow(z, 0.9) * (z > 0 ? front : back), q) * pleat * g
      p.y = y
      pts.push(p); ws.push(w(p.x, y))
    }
  })
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = j >= last ? under : col
    faces.push([a, b, b + n, c], [a, b + n, a + n, c])
  }
  m.part(pts, ws, faces, new THREE.Vector3(0, 0.85, 0))
}

// ---- limbs ----------------------------------------------------------------
function buildArm(m, look, d, side, hi) {
  const T = topSpec(look), ix = side > 0 ? B.idxL : B.idxR
  const L = side > 0
  const [bu, bf, bh, bg] = L ? [B.armL, B.foreL, B.handL, B.fingL] : [B.armR, B.foreR, B.handR, B.fingR]
  const x0 = side * d.shX, y0 = 1.395, z0 = -0.01, k = d.armR
  const skin = C(look.skin, 0.62)
  const n = hi ? 8 : 6
  //          y      r       bulge z
  const prof = curve([[-0.52, 0.026, 0], [-0.5, 0.0285, 0], [-0.43, 0.036, 0.001], [-0.36, 0.045, 0.002], [-0.3, 0.0435, 0], [-0.27, 0.042, -0.003], [-0.22, 0.044, 0], [-0.13, 0.053, 0.004], [-0.06, 0.058, 0.001], [-0.01, 0.058, 0], [0.022, 0.048, 0], [0.042, 0.03, 0], [0.05, 0.004, 0]])
  const t = [0, 0]
  const wArm = (y) => [bu, bf, smooth(-0.215, -0.325, y)]
  const surf = (th) => (a, y) => {
    prof(y, t)
    const r = t[0] * k + th
    return new THREE.Vector3(x0 + Math.sin(a) * r * 0.96 - side * 0.004 * smooth(-0.2, 0.05, y), y0 + y, z0 + Math.cos(a) * r + t[1])
  }
  const tube = (ys, ths, col, wfn = wArm) => {
    const s0 = ys.map((_, j) => surf(ths[j]))
    m.grid(n, ys.length, (i, j) => s0[j]((i / n) * 2 * PI, ys[j]), (j) => wfn(ys[j]), typeof col === 'function' ? col : () => col, { orient: new THREE.Vector3(x0, y0 - 0.2, z0) })
  }

  const cloth = C(look.top === 'overalls' ? look.topColor2 : look.topColor, look.gloss ?? 0.85)
  const sleeve = T.sleeve
  const sth = ['suit', 'jacket', 'track', 'leather'].includes(look.top) ? 0.013 : look.top === 'hawaiian' ? 0.013 : 0.009
  let skinTop = 0.05
  if (sleeve === 'short') {
    const e = -0.165, fl = look.top === 'hawaiian' ? 0.012 : 0.005
    tube(hi ? [e + 0.004, e, -0.1, -0.03, 0.01, 0.036, 0.05] : [e, -0.05, 0.02, 0.05], hi ? [0, sth + fl, sth + fl * 0.5, sth, sth * 0.8, sth * 0.5, 0] : [sth + fl, sth, sth * 0.6, 0], cloth)
    skinTop = -0.12
    if (look.top === 'hawaiian' && hi) {
      const s = surf(sth + fl * 0.6), W = (y) => wArm(y)
      const fpts = (r0) => Array.from({ length: 10 }, (_, i) => { const q = (i % 2 ? 0.52 : 1) * 0.032, u = r0 + (i / 10) * 2 * PI; return [Math.cos(u) * q, Math.sin(u) * q] })
      m.decal(s, side * 1.2, -0.075, fpts(0.3), 0.0075, C(look.topColor2, 0.85), W, true)
    }
    if (look.top === 'uniform' && hi) {
      m.decal(surf(sth), side * PI / 2, -0.075, [[0.02, 0.016], [-0.02, 0.016], [-0.02, -0.01], [0, -0.024], [0.02, -0.01]], 0.0035, C(look.topColor3, 0.6), (y) => wArm(y))
    }
  } else if (sleeve === 'long' || sleeve === 'rolled') {
    const rolled = sleeve === 'rolled'
    const e = rolled ? -0.35 : -0.485
    const cuff = look.top === 'suit' ? C(look.topColor2, 0.8) : look.top === 'jacket' || look.top === 'track' ? C(look.topColor2, 0.85) : C(look.topColor, look.gloss ?? 0.85, 0.88)
    const ys = rolled ? [e + 0.005, e, e + 0.035, e + 0.045, -0.27, -0.23, -0.14, -0.04, 0.008, 0.034, 0.05] : [e + 0.004, e, e + 0.035, e + 0.05, -0.34, -0.27, -0.21, -0.12, -0.03, 0.01, 0.036, 0.05]
    const th = rolled ? [0, sth + 0.006, sth + 0.006, sth, sth, sth, sth, sth, sth * 0.8, sth * 0.5, 0] : [0, 0.006, 0.008, sth, sth + 0.002, sth, sth, sth, sth, sth * 0.8, sth * 0.5, 0]
    if (hi) tube(ys, th, (i, j) => (j < 2 ? cuff : cloth))
    else tube([e, -0.27, -0.12, 0.02, 0.05], [sth, sth, sth, sth, 0], cloth)
    skinTop = e + 0.02
    if (look.stripes && hi) for (const k of [-0.32, 0.32]) {
      m.strip(surf(sth), [[side * PI / 2 + k, e + 0.05, 0.006], [side * PI / 2 + k, -0.3, 0.006], [side * PI / 2 + k, -0.16, 0.006], [side * PI / 2 + k, -0.03, 0.006], [side * PI / 2 + k, 0.03, 0.004]], 0.004, C(look.topColor2, 0.8), (y) => wArm(y))
    }
  }
  const all = hi ? [-0.5, -0.43, -0.36, -0.305, -0.27, -0.235, -0.16, -0.08, -0.01, 0.028, 0.05] : [-0.5, -0.37, -0.27, -0.13, 0.015, 0.05]
  const ys = all.filter((y) => y < skinTop - 0.01)
  if (skinTop < 0.04) ys.push(skinTop)
  else ys.push(0.05)
  if (hi) { ys.unshift(-0.497); tube(ys, ys.map((_, j) => (j ? 0 : -0.014)), skin) } else tube(ys, ys.map(() => 0), look.tattooStyle === 'sleeve' && (look.tattoo === 'both' || look.tattoo === (L ? 'left' : 'right')) ? C(mixHex(look.skin, look.ink ?? 0x123040, 0.45), 0.62) : skin)

  if (look.team != null) {
    tube([-0.146, -0.142, -0.086], [0, sth + 0.014, sth + 0.006], C(look.team, 0.45))
  }
  const inked = look.tattoo === 'both' || look.tattoo === (L ? 'left' : 'right')
  if (inked && hi && sleeve !== 'long') {
    const ink = inkOf(look), W = (y) => wArm(y), sk = surf(0), o = side * PI / 2
    const top = sleeve === 'none' ? (['tank', 'vest', 'bare', 'sport', 'dress', 'leotard'].includes(look.top) ? 0.005 : -0.02) : skinTop - 0.012, low = look.gloves ? -0.455 : -0.488
    const ok = (y, h = 0) => y + h < top && y - h > low
    const ring = (y, h) => { if (ok(y, h)) m.strip(sk, Array.from({ length: 9 }, (_, i) => [o - PI + (i / 8) * 2 * PI, y, h]), 0.0026, ink, W, round) }
    const round = (p, t) => t.set(p.x - x0, 0, p.z - z0)
    const barb = (a, y, k) => { if (ok(y, 0.03 * k)) m.decal(sk, a, y, [[0.021 * k, 0], [0, 0.03 * k], [-0.021 * k, 0], [0, -0.03 * k]], 0.0045, ink, W) }
    const line = (path) => { const run = path.filter(([, y, h]) => ok(y, h)); if (run.length > 1) m.strip(sk, run, 0.0032, ink, W, round) }
    const style = look.tattooStyle ?? 'bands'
    if (style === 'bands') {
      ring(-0.2, 0.0065); ring(-0.222, 0.003); ring(-0.43, 0.005)
      for (const a of [-0.75, 0, 0.75]) { barb(o + a, -0.375, 0.85); barb(o + a * 1.2, -0.315, 0.7) }
      barb(o, -0.11, 1.35); barb(o + 0.85, -0.13, 0.9); barb(o - 0.85, -0.13, 0.9)
    } else if (style === 'waves') {
      for (const y0 of [-0.045, -0.085, -0.125, -0.18, -0.31, -0.35, -0.39, -0.43]) line(Array.from({ length: 13 }, (_, i) => [o - PI + (i / 12) * 2 * PI, y0 + (i % 2 ? 0.011 : -0.004), i % 2 ? 0.0055 : 0.003]))
    } else if (style === 'flames') {
      ring(-0.455, 0.006)
      for (let i = 0; i < 7; i++) { const a = o + (i / 7) * 2 * PI, h = i % 2 ? 0.12 : 0.2, q = 0.13; line([[a, -0.45, 0.013], [a + q, -0.45 + h * 0.3, 0.012], [a - q * 0.4, -0.45 + h * 0.62, 0.007], [a + q * 0.5, -0.45 + h, 0.001]]) }
      for (let i = 0; i < 6; i++) { const a = o + (i / 6) * 2 * PI, h = i % 2 ? 0.08 : 0.13; line([[a, -0.2, 0.013], [a + 0.13, -0.2 + h * 0.35, 0.011], [a - 0.05, -0.2 + h * 0.7, 0.006], [a + 0.08, -0.2 + h, 0.001]]) }
    } else {
      for (let k = 0; k < 11; k++) { const y = -0.465 + k * 0.045; for (let i = 0; i < 5; i++) barb(o + ((i + (k % 2) * 0.5) / 5) * 2 * PI, y, 0.86 + (k % 3) * 0.08) }
      for (const y of [-0.478, -0.2, 0]) ring(y, 0.004)
    }
  }
  if (look.bangles && hi && sleeve !== 'long') {
    const c = C(look.metal ?? 0xffc93c, 0.2)
    tube([-0.474, -0.468, -0.456], [0, 0.007, 0], c)
    if (L) tube([-0.446, -0.44, -0.428], [0, 0.0075, 0.001], C(look.topColor2, 0.4))
  }
  if (look.watch && L && hi && sleeve !== 'long') tube([-0.472, -0.466, -0.446], [0, 0.0065, 0.004], C(0xe8bf52, 0.25))

  // Hand, in bind pose: fingers down, thumb forward, palm inward.
  const hy = 0.875, wh = [bh, bh, 0], wf = [bg, bg, 0]
  const glove = look.gloves ? C(look.gloveColor ?? 0x1a1c22, 0.6) : skin
  const pal = [[0.02, 0.026, 0.026], [-0.012, 0.0255, 0.03], [-0.045, 0.0205, 0.041], [-0.09, 0.0165, 0.043], [-0.104, 0.002, 0.03]]
  const hn = hi ? 8 : 5
  const pr = hi ? pal : [pal[0], pal[2], pal[3], [-0.17, 0.012, 0.03]]
  m.grid(hn, pr.length, (i, j) => {
    const a = (i / hn) * 2 * PI
    const [y, rx, rz] = pr[j]
    return new THREE.Vector3(x0 + sgnPow(Math.sin(a), 0.8) * rx, hy + y, z0 + sgnPow(Math.cos(a), 0.8) * rz + 0.002)
  }, () => wh, () => glove)
  if (!hi) return
  const digit = (pts, rs, w) => {
    const fn = 4
    const dir = new THREE.Vector3().subVectors(pts[2], pts[0]).normalize()
    const ax = new THREE.Vector3(0, 0, 1).addScaledVector(dir, -dir.z).normalize()
    const ay = new THREE.Vector3().crossVectors(dir, ax)
    m.grid(fn, 4, (i, j) => {
      const a = (i / fn) * 2 * PI
      const q = pts[j].clone()
      return q.addScaledVector(ax, Math.cos(a) * rs[j]).addScaledVector(ay, Math.sin(a) * rs[j])
    }, () => w, () => glove)
  }
  for (let q = 0; q < 4; q++) {
    const z = z0 + 0.034 - q * 0.0215
    const len = [0.92, 1.05, 1, 0.8][q]
    digit([
      new THREE.Vector3(x0, hy - 0.086, z), new THREE.Vector3(x0 - side * 0.004, hy - 0.09 - 0.04 * len, z),
      new THREE.Vector3(x0 - side * 0.018, hy - 0.09 - 0.072 * len, z), new THREE.Vector3(x0 - side * 0.022, hy - 0.09 - 0.078 * len, z),
    ], [0.0125, 0.0118, 0.0095, 0.002], q ? wf : [ix, ix, 0])
  }
  digit([
    new THREE.Vector3(x0 - side * 0.004, hy - 0.02, z0 + 0.026), new THREE.Vector3(x0 - side * 0.014, hy - 0.052, z0 + 0.05),
    new THREE.Vector3(x0 - side * 0.022, hy - 0.086, z0 + 0.06), new THREE.Vector3(x0 - side * 0.023, hy - 0.094, z0 + 0.061),
  ], [0.016, 0.0145, 0.011, 0.002], wh)
}

function buildLeg(m, look, d, side, hi) {
  const [bt, bs, bf, btoe] = side > 0 ? [B.thighL, B.shinL, B.footL, B.toeL] : [B.thighR, B.shinR, B.footR, B.toeR]
  const x0 = side * d.hipX, k = d.legR
  const n = hi ? 8 : 6
  const prof = curve([[0.06, 0.036, 0], [0.13, 0.039, -0.004], [0.24, 0.047, -0.011], [0.34, 0.056, -0.014], [0.44, 0.052, -0.004], [0.5, 0.054, 0.003], [0.57, 0.06, 0.003], [0.68, 0.071, 0.003], [0.8, 0.081, -0.004], [0.885, 0.086, -0.012], [0.94, 0.08, -0.012], [0.975, 0.05, 0], [0.985, 0.005, 0]])
  const t = [0, 0]
  const w = (y) => (y > 0.3 ? [bt, bs, smooth(0.57, 0.43, y)] : [bs, bf, smooth(0.1, 0.07, y) * 0.4])
  const tube = (ys, ths, col) => m.grid(n, ys.length, (i, j) => {
    prof(ys[j], t)
    const a = (i / n) * 2 * PI, r = t[0] * k + ths[j]
    return new THREE.Vector3(x0 + Math.sin(a) * r * 0.97, ys[j], Math.cos(a) * r * 1.05 + t[1])
  }, (j) => w(ys[j]), typeof col === 'function' ? col : () => col, { orient: new THREE.Vector3(x0, 0.5, 0) })

  const over = look.top === 'overalls'
  const bot = C(over ? look.topColor : look.bottomColor, look.bottomGloss ?? 0.85)
  const skin = C(look.skin, 0.62)
  const kind = look.bottom
  const shoe = look.shoe ?? 'sneaker'
  const legSurf = (th) => (a, y) => {
    prof(y, t)
    const r = t[0] * k + th
    return new THREE.Vector3(x0 + Math.sin(a) * r * 0.97, y, Math.cos(a) * r * 1.05 + t[1])
  }
  if (kind === 'shorts' || kind === 'hotpants') {
    const e = kind === 'shorts' ? 0.56 : 0.77
    const fl = kind === 'shorts' ? 0.02 : 0.008
    if (hi) tube([e + 0.004, e, 0.84, 0.94, 0.985], [0, fl, 0.01, 0.005, 0], bot)
    else tube([e, 0.86, 0.96, 0.985], [fl, 0.006, 0.003, 0], bot)
    const sock = shoe === 'sneaker' && look.sock !== 'none' ? C(look.sock ?? 0xf7f7f5, 0.9) : skin
    const ys = (hi ? [0.06, 0.165, 0.17, 0.26, 0.36, 0.45, 0.5, 0.55, 0.62, 0.7] : [0.06, 0.17, 0.35, 0.5, 0.62, 0.7]).filter((y) => y < e)
    ys.push(e + 0.03)
    tube(ys, ys.map((y) => (y < 0.166 ? 0.005 : 0)), (i, j) => (ys[j] < 0.166 ? sock : skin))
  } else if (kind === 'leggings') {
    if (hi) tube([0.06, 0.13, 0.24, 0.34, 0.44, 0.475, 0.51, 0.56, 0.7, 0.87, 0.945, 0.985], [0.004, 0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.002, 0], bot)
    else tube([0.06, 0.3, 0.44, 0.5, 0.57, 0.8, 0.94, 0.985], [0.003, 0.003, 0.003, 0.003, 0.003, 0.003, 0.002, 0], bot)
  } else {
    const jeans = kind === 'jeans'
    const cuff = jeans ? 0.016 : 0.021
    const hem = C(look.bottomColor, 0.85, jeans ? 0.8 : 0.93)
    if (hi) tube([0.058, 0.05, 0.085, 0.21, 0.34, 0.44, 0.475, 0.51, 0.56, 0.7, 0.87, 0.945, 0.985], [0.002, cuff, cuff, 0.014, 0.01, 0.01, 0.01, 0.01, 0.01, 0.009, 0.008, 0.004, 0], (i, j) => (j < 2 ? hem : bot))
    else tube([0.05, 0.3, 0.44, 0.5, 0.57, 0.8, 0.94, 0.985], [cuff, 0.012, 0.01, 0.01, 0.01, 0.009, 0.004, 0], bot)
  }

  if (hi && (kind === 'shorts' || kind === 'hotpants') && look.warmers == null && (look.tattooLeg === 'both' || look.tattooLeg === (side > 0 ? 'left' : 'right'))) {
    const ink = inkOf(look), S = legSurf(0), o = side * PI / 2, y0 = shoe === 'boot' ? 0.36 : 0.19, W = (y) => w(y)
    for (let i = 0; i < 5; i++) { const y = y0 + i * 0.042; if (y < 0.42) m.strip(S, Array.from({ length: 11 }, (_, k) => [o - PI + (k / 10) * 2 * PI, y + (k % 2 ? 0.012 : -0.003), k % 2 ? 0.006 : 0.003]), 0.0032, ink, W, (p, t) => t.set(p.x - x0, 0, p.z)) }
    m.decal(S, o, 0.455, STAR(0.024), 0.004, ink, W, true)
  }
  if (look.legStripe != null && hi) {
    m.strip(legSurf(0.012), [[side * PI / 2, 0.1, 0.012], [side * PI / 2, 0.3, 0.012], [side * PI / 2, 0.44, 0.012], [side * PI / 2, 0.52, 0.012], [side * PI / 2, 0.7, 0.012], [side * PI / 2, 0.93, 0.012]], 0.0045, C(look.legStripe, 0.8), (y) => w(y))
  }
  if (look.warmers != null) {
    const c = C(look.warmers, 0.95)
    tube(hi ? [0.075, 0.08, 0.13, 0.18, 0.24, 0.3, 0.335, 0.34] : [0.08, 0.2, 0.335], hi ? [0.004, 0.028, 0.018, 0.024, 0.014, 0.016, 0.02, 0.003] : [0.022, 0.02, 0.012], c)
  }
  if (shoe === 'boot' && (kind !== 'trousers' && kind !== 'jeans')) {
    tube(hi ? [0.05, 0.13, 0.24, 0.33, 0.335] : [0.05, 0.2, 0.33], hi ? [0.012, 0.012, 0.01, 0.012, 0.001] : [0.012, 0.01, 0.01], C(look.shoeColor, 0.4))
  }

  // Shoe
  const bareFoot = shoe === 'bare', open = shoe === 'pump' || shoe === 'sandal'
  const up = bareFoot ? skin : C(look.shoeColor, shoe === 'pump' ? 0.25 : shoe === 'boot' ? 0.4 : 0.55)
  const light = (look.shoeColor >> 8 & 255) > 150
  const sole = bareFoot ? skin : C(look.soleColor ?? (open ? look.shoeColor : shoe === 'boot' ? 0x16161a : light ? 0xd8574a : 0xefe9dc), 0.8, open ? 0.8 : 1)
  const rows = hi
    ? [[-0.084, 0.012, 0.045], [-0.076, 0.036, 0.08], [-0.02, 0.042, 0.1], [0.05, 0.046, 0.08], [0.115, 0.0525, 0.062], [0.168, 0.038, 0.045], [0.187, 0.006, 0.028]]
    : [[-0.082, 0.02, 0.06], [-0.03, 0.041, 0.1], [0.08, 0.05, 0.07], [0.18, 0.026, 0.038]]
  const sn = hi ? 8 : 6
  const wShoe = (j) => [bf, btoe, smooth(0.07, 0.15, rows[j][0])]
  m.grid(sn, rows.length, (i, j) => {
    const [z, rw, h] = rows[j]
    const a = ((i + 0.5) / sn) * 2 * PI
    const s = Math.sin(a), c = -Math.cos(a)
    const toe = j >= rows.length - 2 ? 0.008 : 0
    if (j === 0 || j === rows.length - 1) return new THREE.Vector3(x0, j ? 0.018 : 0.035, z)
    return new THREE.Vector3(x0 + sgnPow(s, 0.65) * rw * (1 + (c < 0 ? 0.06 : 0)) + side * 0.004 * smooth(0, 0.15, z), Math.max(toe, h * (0.5 + 0.5 * sgnPow(c, 0.7))), z)
  }, wShoe, (i, j) => {
    if (i === 0 || i >= sn - 2) return sole
    if (open && hi && i >= 2 && i <= sn - 4 && j >= 1 && j <= (shoe === 'pump' ? 2 : 1)) return skin
    if (shoe === 'sandal' && hi && j >= 4) return skin
    return up
  })
}

// Combinations that cannot be worn together are settled here, so every caller gets the same answer.
function settle(look) {
  const out = { ...look }
  if (out.mask === 'balaclava') { out.earrings = null; if (out.glasses === 'visor') out.glasses = 'aviator' }
  if (out.mask) out.facial = 'none'
  if (out.hat && !['none', 'headband', 'bandana', 'visor'].includes(out.hat) && out.hairStyle === 'bouffant') out.hairStyle = 'bob'
  return out
}

export function buildCharacterGeometry(look, detail = 'high') {
  look = settle(look)
  const hi = detail === 'high'
  const d = bodyDims(look)
  const m = new Builder()
  buildHead(m, look, hi)
  buildTorso(m, look, d, hi)
  for (const s of [1, -1]) { buildArm(m, look, d, s, hi); buildLeg(m, look, d, s, hi) }
  return m.build()
}
