import * as THREE from 'three'
import { rng, hashSeed } from './looks.js'

export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, fingL: 8,
  armR: 9, foreR: 10, handR: 11, fingR: 12,
  thighL: 13, shinL: 14, footL: 15,
  thighR: 16, shinR: 17, footR: 18,
  toeL: 19, toeR: 20,
}
export const BONE_COUNT = 21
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
    shX: (f ? 0.162 : 0.186) + b * 0.012,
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
        const k = `${key[i]}|${col.id}|${w[i][0]}|${w[i][1]}`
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
          this.SI.push(w[i][0], w[i][1], 0, 0)
          this.SW.push(1 - w[i][2], w[i][2], 0, 0)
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

  // Ribbon along [a, y, halfWidth] points on a surface.
  strip(surf, path, off, col, W) {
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
    this.part(pts, ws, faces, (p, t) => surfNormal(surf, m[0], m[1], t))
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

function headSurface(sex) {
  const cv = headCurves[sex], t = [0, 0, 0, 0]
  // y is in head units above the chin.
  return (a, y) => {
    cv(clamp(y, 0, 0.267), t)
    const s = Math.sin(a), c = Math.cos(a)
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

function buildHead(m, look, hi) {
  const f = look.sex === 'f'
  const S = headSurface(look.sex)
  const skin = C(look.skin, 0.62)
  const dark = C(look.skin, 0.7, 0.62)
  const bald = look.hairStyle === 'bald'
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
  const glasses = look.glasses && look.glasses !== 'none'

  if (hi) {
    // Nose
    const nh = [0, 0.01, 0.024, 0.013, 0], nw = [0.007, 0.0095, 0.0155, 0.016, 0.012], nyy = [0.15, 0.123, 0.099, 0.087, 0.081]
    const pr = [0, 0.62, 1, 0.62, 0], px = [-1, -0.5, 0, 0.5, 1]
    const k = f ? 0.82 : 1
    m.grid(5, 5, (i, j) => {
      const p = S((px[i] * nw[j] * k) / 0.1, nyy[j])
      p.z += (nh[j] * pr[i] * k - (pr[i] === 0 ? 0.003 : 0)) * HS
      return p
    }, wHead, () => skin, { closed: false, orient: HC })

    for (const s of [-1, 1]) {
      const ea = [0, 0.7, 1, 0], ey = [-1, -0.55, 0.45, 1]
      m.grid(6, 4, (i, j) => {
        const t = (i / 6) * 2 * PI
        return new THREE.Vector3(s * (0.1 + Math.cos(t) * ea[j] * 0.013) * HS, CHIN + (0.112 + ey[j] * 0.03) * HS, (-0.014 + Math.sin(t) * ea[j] * 0.018 - ey[j] * 0.004) * HS)
      }, wHead, () => skin)

      if (!glasses) {
        m.decal(S, s * eyeA, eyeY, oval(0.0195, f ? 0.0165 : 0.0145, 9), 0.0022, C(0xf8f6f2, 0.3), wHead)
        const iris = [0x5a3418, 0x2f7f8f, 0x4a7a3a, 0x3a66a8][hashSeed(look.seed + 'eye') % 4]
        m.decal(S, s * (eyeA - 0.02), eyeY, oval(0.0108, 0.0125, 8), 0.0036, C(iris, 0.25), wHead)
        m.decal(S, s * (eyeA - 0.02), eyeY, oval(0.0058, 0.0068, 6), 0.0046, C(0x0a0808, 0.2), wHead)
        m.decal(S, s * (eyeA - 0.02) + 0.035, eyeY + 0.005, oval(0.0026, 0.0026, 4), 0.0056, C(0xffffff, 0.2), wHead)
        const lash = f ? 0.0038 : 0.0026
        m.strip(S, [[s * 0.17, eyeY + 0.004, 0.001], [s * 0.27, eyeY + 0.0135, lash], [s * 0.42, eyeY + 0.0155, lash], [s * (f ? 0.6 : 0.565), eyeY + (f ? 0.008 : 0.003), 0.0012]], 0.005, C(0x1a100c, 0.6), wHead)
      }
      const by = f ? 0.162 : 0.158
      const bw = f ? 0.0034 : 0.0058
      m.strip(S, [[s * 0.15, by - 0.002, bw], [s * 0.38, by + 0.006, bw], [s * 0.62, by - 0.003, bw * 0.45]], glasses ? 0.003 : 0.005, C(look.hair, 0.7, 0.8), wHead)
    }

    if (f) {
      const lip = C(0xc8385a, 0.4)
      m.strip(S, [[-0.21, 0.054, 0.0012], [-0.07, 0.0585, 0.0042], [0.07, 0.0585, 0.0042], [0.21, 0.054, 0.0012]], 0.003, lip, wHead)
      m.strip(S, [[-0.2, 0.053, 0.0012], [0, 0.047, 0.0055], [0.2, 0.053, 0.0012]], 0.0032, lip, wHead)
    } else {
      m.strip(S, [[-0.26, 0.057, 0.0014], [-0.1, 0.0525, 0.0028], [0.1, 0.052, 0.0028], [0.28, 0.0585, 0.0014]], 0.003, C(look.skin, 0.7, 0.3), wHead)
      m.strip(S, [[-0.15, 0.044, 0.001], [0, 0.043, 0.0032], [0.15, 0.044, 0.001]], 0.0026, C(look.skin, 0.55, 0.75), wHead)
    }
  }

  if (!hi && !glasses) {
    for (const s of [-1, 1]) m.decal(S, s * eyeA, eyeY, [[0.015, 0.013], [-0.015, 0.013], [-0.015, -0.013], [0.015, -0.013]], 0.006, C(0x1a1214, 0.4), wHead)
  }

  if (look.facial === 'beard' || look.facial === 'stubble') {
    const full = look.facial === 'beard'
    const as = [-1.45, -1.1, -0.7, -0.32, 0, 0.32, 0.7, 1.1, 1.45]
    const top = [0.105, 0.08, 0.06, 0.045, 0.036, 0.045, 0.06, 0.08, 0.105]
    if (full || hi) {
      m.grid(9, 4, (i, j) => {
        const y = [0, 0.012, 0.5, 1][j]
        const yy = j < 2 ? y : lerp(0.012, top[i], y)
        const th = full ? [0.002, 0.013, 0.012, 0.002][j] : 0.0016
        return offsetPoint(S, as[i], Math.max(yy, 0.004), th)
      }, wHead, () => (full ? hairCol : dark), { closed: false, orient: HC })
    }
  }
  if (hi && (look.facial === 'moustache' || look.facial === 'beard')) {
    m.strip(S, [[-0.33, 0.054, 0.004], [-0.17, 0.066, 0.0075], [0, 0.071, 0.005], [0.17, 0.066, 0.0075], [0.33, 0.054, 0.004]], 0.007, hairCol, wHead)
  }

  if (glasses) {
    const av = look.glasses === 'aviator'
    const lens = av
      ? [[0.03, 0.016], [0.0, 0.021], [-0.026, 0.017], [-0.022, -0.012], [-0.004, -0.025], [0.018, -0.021], [0.031, -0.004]]
      : [[0.034, 0.02], [0, 0.02], [-0.026, 0.017], [-0.023, -0.014], [0, -0.02], [0.026, -0.016]]
    const frame = C(av ? 0xe2b33c : 0x111217, 0.25)
    const glass = C(av ? 0x1c2230 : 0x15111c, 0.08)
    for (const s of [-1, 1]) {
      const mir = (k) => lens.map(([x, y]) => [x * s * k, y * k])
      m.decal(S, s * 0.37, eyeY + 0.002, mir(1.17), 0.011, frame, wHead)
      m.decal(S, s * 0.37, eyeY + 0.002, mir(0.96), 0.0128, glass, wHead)
      if (hi) m.strip(S, [[s * 0.68, eyeY + 0.014, 0.003], [s * 1.1, eyeY + 0.013, 0.003], [s * 1.55, eyeY + 0.01, 0.0025]], 0.009, frame, wHead)
    }
    if (hi) m.strip(S, [[-0.13, eyeY + 0.013, 0.003], [0.13, eyeY + 0.013, 0.003]], 0.02, frame, wHead)
  }

  buildHair(m, look, S, HC, hairCol, hi)
  buildHat(m, look, S, HC, hi)
}

function buildHair(m, look, S, HC, col, hi) {
  const style = look.hairStyle
  if (style === 'bald') return
  const half = hi ? [0, 0.45, 0.85, 1.15, 1.38, 1.62, 1.95, 2.3, 2.72, PI] : [0, 0.7, 1.25, 1.62, 2.2, PI]
  const as = [...half, ...half.slice(1, -1).reverse().map((a) => 2 * PI - a)]
  const lowC = curve([[0, 0.212], [0.45, 0.208], [0.85, 0.19], [1.15, 0.155], [1.38, 0.108], [1.62, 0.14], [1.95, 0.115], [2.3, 0.07], [2.72, 0.05], [PI, 0.045]])
  const tl = [0]
  const hatted = look.hat && !['none', 'headband', 'bandana'].includes(look.hat)
  const abs = (a) => (a > PI ? 2 * PI - a : a)
  const signed = (a) => (a > PI ? a - 2 * PI : a)
  const drop = { mullet: 0.13, long: 0.17, bob: 0.05 }[style] ?? 0
  const fr = hi ? [0, 0, 0.35, 0.68, 0.9, 1] : [0, 0, 0.6, 1]
  const last = fr.length - 1

  const low = (a) => {
    const b = abs(a)
    let y = lowC(b, tl)[0]
    if (style === 'long' || style === 'bob') y = lerp(y, 0.03 - drop, smooth(0.95, 1.3, b))
    if (style === 'mullet') y = lerp(y, 0.04 - drop, smooth(2.25, 2.7, b))
    if (style === 'buzz') y += 0.004
    if (style === 'ponytail') y += 0.004
    return y
  }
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
      case 'bob': th = 0.022 + 0.018 * smooth(0.6, 1, t); break
      case 'ponytail': th = 0.01 + 0.012 * smooth(0.6, 1, t); break
      default: th = 0.012 + 0.014 * smooth(0.6, 1, t) + 0.016 * Math.max(0, Math.sin(sa + 0.9)) * smooth(1.5, 0.7, b) * smooth(0.7, 0.95, t)
    }
    if (hatted && y > 0.15) th = Math.min(th, 0.006)
    if (j === 1) th *= 0.72
    return th
  }
  const topY = 0.262
  m.grid(as.length, fr.length, (i, j) => {
    const a = as[i], l = low(a)
    const y = j === last ? topY : lerp(l, topY, fr[j])
    if (j === last) return new THREE.Vector3(0, CHIN + (0.267 + thick(0.5, 0.267, j) * 0.72) * HS, -0.014)
    const ref = Math.max(y, 0.07)
    const p = S(a, ref)
    p.y = CHIN + y * HS
    const th = j === 0 ? 0.001 : thick(a, y, j)
    const d = v0.subVectors(p, HC)
    if (y < 0.1) d.y = 0
    d.normalize()
    p.addScaledVector(d, th * HS)
    if (y < 0) { p.z -= 0.012 - y * 0.12; p.x *= style === 'mullet' ? 1 : 1 - y * 2.2 }
    return p
  }, wHead, () => col, { orient: HC })

  if (style === 'ponytail') {
    const rows = [[0.215, -0.12, 0.012], [0.225, -0.155, 0.028], [0.17, -0.19, 0.036], [0.08, -0.198, 0.034], [-0.01, -0.18, 0.022], [-0.05, -0.165, 0.002]]
    const n = hi ? 6 : 4
    m.grid(n, rows.length, (i, j) => {
      const t = (i / n) * 2 * PI, [y, z, r] = rows[j]
      const flat = j < 2 ? 1 : 0
      return new THREE.Vector3(Math.sin(t) * r * HS, CHIN + (y + Math.cos(t) * r * flat) * HS, (z + Math.cos(t) * r * (1 - flat * 0.6)) * HS)
    }, wHead, () => col)
  }
}

function buildHat(m, look, S, HC, hi) {
  const hat = look.hat
  if (!hat || hat === 'none') return
  const col = C(look.hatColor, 0.8)
  const n = hi ? 12 : 8
  const E = (a, k, y, dy = 0) => new THREE.Vector3(Math.sin(a) * 0.113 * k * HS, CHIN + (y + dy) * HS, (Math.cos(a) * 0.126 * k - 0.014) * HS)
  const ring = (rows, c) => m.grid(n, rows.length, (i, j) => {
    const a = (i / n) * 2 * PI, [y, k, tilt = 0] = rows[j]
    return E(a, k, y, tilt * Math.cos(a))
  }, wHead, c, { orient: HC })
  const visor = (len, dropY, span, c, y0) => {
    const as = hi ? [-1, -0.6, -0.2, 0.2, 0.6, 1] : [-1, 0, 1]
    m.grid(as.length, 4, (i, j) => {
      const a = as[i] * span
      const l = Math.cos((as[i] * PI) / 2) ** 0.6
      const p = E(a, 1.0, y0)
      if (j === 1 || j === 2) { p.z += len * l * HS; p.y -= dropY * l * HS; p.x *= 1.04 }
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
  } else if (hat === 'baseball') {
    ring([[0.168, 0.98], [0.168, 1.01], [0.215, 1.02], [0.262, 0.86], [0.288, 0.5], [0.297, 0]], () => col)
    visor(0.085, 0.02, 0.95, C(look.hatColor, 0.8, 0.8), 0.178)
    const HB = (a, y) => E(a, y < 0.215 ? 1.015 : lerp(1.02, 0.86, (y - 0.215) / 0.047), y)
    m.decal(HB, 0, 0.214, [[0.03, 0.013], [-0.03, 0.013], [-0.03, -0.013], [0.03, -0.013]], 0.005, C(look.kind === 'guard' ? 0xe8b93c : 0xffffff, 0.6), wHead)
  } else if (hat === 'straw') {
    ring([[0.183, 1.0], [0.176, 1.68, -0.012], [0.17, 1.68, -0.012], [0.172, 0.98]], () => col)
    ring([[0.18, 1.03], [0.215, 1.03]], () => C(look.topColor, 0.7))
    ring([[0.213, 1.02], [0.275, 0.9], [0.302, 0.74, 0.008], [0.288, 0]], () => col)
  } else if (hat === 'bandana' || hat === 'headband') {
    const lo = hat === 'headband' ? 0.178 : 0.168, hiY = hat === 'headband' ? 0.205 : 0.216
    const R = look.hairStyle === 'afro' ? 1.12 : 1.05
    ring([[lo, 0.94], [lo, R], [hiY, R], [hiY + 0.002, 0.92]], () => col)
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
  tee: { hem: 0.93, sleeve: 'short', th: 0.007, flare: 0.008 },
  shirt: { hem: 0, sleeve: 'rolled', th: 0.007, collar: true, open: [[1.0, 0.03], [1.34, 0.03], [1.46, 0.42]], inner: 'skin' },
  hawaiian: { hem: 0.9, sleeve: 'short', th: 0.012, flare: 0.018, collar: true, open: [[0.9, 0.12], [1.0, 0.04], [1.26, 0.04], [1.46, 0.62]], inner: 'skin' },
  tank: { hem: 0.94, sleeve: 'none', th: 0.005, flare: 0.006, open: [[0.94, 0.03], [1.3, 0.03], [1.33, 0.3], [1.375, 0.62], [1.46, 0.85]], inner: 'skin', innerY: 1.3 },
  suit: { hem: 0.85, sleeve: 'rolled', th: 0.017, flare: 0.016, lapel: true, collar: true, open: [[0.85, 0.34], [1.0, 0.12], [1.1, 0.08], [1.3, 0.36], [1.46, 0.75]], inner: 'tee' },
  jacket: { hem: 0.96, sleeve: 'long', th: 0.018, flare: -0.004, collar: true, open: [[0.96, 0.06], [1.2, 0.08], [1.36, 0.24], [1.46, 0.6]], inner: 'tee', yoke: true },
  vest: { hem: 0.95, sleeve: 'none', th: 0.019, flare: 0.01, open: [[0.95, 0.46], [1.2, 0.42], [1.46, 0.8]], inner: 'tee' },
  uniform: { hem: 0, sleeve: 'short', th: 0.007, collar: true, open: [[1.0, 0.12], [1.12, 0.2], [1.4, 0.12], [1.46, 0.16]], inner: 'tie' },
}

function buildTorso(m, look, d, hi) {
  const T = TOPS[look.top] ?? TOPS.tee
  const S = torsoSurface(look, d)
  const skin = C(look.skin, 0.62)
  const cloth = C(look.topColor, look.top === 'vest' ? 0.55 : 0.85)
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
    if (look.top !== 'tank') return false
    const b = a > PI ? 2 * PI - a : a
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
    if (T.yoke && y > 1.33) return second
    return cloth
  }, { orient: new THREE.Vector3(0, 1.2, 0) })

  const W = (y) => torsoW(y)

  if (T.collar) {
    const cc = look.top === 'suit' || look.top === 'jacket' ? cloth : look.top === 'hawaiian' ? cloth : cloth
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
    const lap = C(look.topColor, 0.7, 0.86)
    for (const s of [-1, 1]) {
      m.strip(shirtSurf, [[s * 0.1, 1.11, 0.002], [s * 0.24, 1.18, 0.012], [s * 0.38, 1.25, 0.02], [s * 0.5, 1.3, 0.026], [s * 0.66, 1.355, 0.028], [s * 0.86, 1.405, 0.018]], 0.011, lap, W)
    }
    m.strip(shirtSurf, [[0.62, 1.262, 0.011], [0.95, 1.268, 0.011]], 0.006, C(look.topColor2, 0.7), W)
  }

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
  if (look.chain && hi) {
    m.strip(shirtSurf, [[-0.95, 1.425, 0.0045], [-0.6, 1.385, 0.0045], [-0.25, 1.352, 0.0045], [0, 1.342, 0.006], [0.25, 1.352, 0.0045], [0.6, 1.385, 0.0045], [0.95, 1.425, 0.0045]], 0.007, C(0xffc93c, 0.2), W)
  }

  // Pelvis
  const bot = C(look.bottomColor, 0.85)
  const pn = hi ? 12 : 8
  const pr = [[0.835, 0.12], [0.85, 0.5], [0.885, 0.84], [0.935, 0.97], [1.0, 1], [1.02, 0.98]]
  const wHips = [B.hips, B.hips, 0]
  m.grid(pn, pr.length, (i, j) => {
    const p = S((i / pn) * 2 * PI, Math.max(0.9, pr[j][0]), 0.003)
    p.x *= pr[j][1]; p.z *= pr[j][1]; p.y = pr[j][0]
    return p
  }, () => wHips, () => bot, { normalY: 0.15 })

  if (hem > 0.98 || look.top === 'vest' || look.top === 'suit') {
    const bc = C(look.belt, 0.5)
    const by = [0.976, 0.976, 1.014, 1.014], bt = [0, 0.012, 0.012, 0]
    m.grid(pn, 4, (i, j) => S((i / pn) * 2 * PI, by[j], bt[j]), () => wHips, () => bc, { orient: new THREE.Vector3(0, 0.995, 0) })
    const BS = (a, y) => S(a, y, 0.012)
    if (hi) m.decal(BS, 0, 0.995, [[0.024, 0.018], [-0.024, 0.018], [-0.024, -0.018], [0.024, -0.018]], 0.004, C(0xe8bf52, 0.25), () => wHips)
    if (look.top === 'uniform' && hi) {
      const x = S(PI / 2, 0.98).x
      m.box(-x - 0.022, 0.925, 0.0, 0.017, 0.065, 0.032, C(0x0f1116, 0.5), wHips)
      m.box(x + 0.016, 0.985, 0.03, 0.016, 0.04, 0.026, C(0x1a1d24, 0.5), wHips)
    }
  }
}

// ---- limbs ----------------------------------------------------------------
function buildArm(m, look, d, side, hi) {
  const T = TOPS[look.top] ?? TOPS.tee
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

  const cloth = C(look.topColor, 0.85)
  const sleeve = T.sleeve
  const sth = look.top === 'suit' || look.top === 'jacket' ? 0.013 : look.top === 'hawaiian' ? 0.013 : 0.009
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
    const cuff = look.top === 'suit' ? C(look.topColor2, 0.8) : look.top === 'jacket' ? C(look.topColor2, 0.85) : C(look.topColor, 0.85, 0.88)
    const ys = rolled ? [e + 0.005, e, e + 0.035, e + 0.045, -0.27, -0.23, -0.14, -0.04, 0.008, 0.034, 0.05] : [e + 0.004, e, e + 0.035, e + 0.05, -0.34, -0.27, -0.21, -0.12, -0.03, 0.01, 0.036, 0.05]
    const th = rolled ? [0, sth + 0.006, sth + 0.006, sth, sth, sth, sth, sth, sth * 0.8, sth * 0.5, 0] : [0, 0.006, 0.008, sth, sth + 0.002, sth, sth, sth, sth, sth * 0.8, sth * 0.5, 0]
    if (hi) tube(ys, th, (i, j) => (j < 2 ? cuff : cloth))
    else tube([e, -0.27, -0.12, 0.02, 0.05], [sth, sth, sth, sth, 0], cloth)
    skinTop = e + 0.02
  }
  const all = hi ? [-0.5, -0.43, -0.36, -0.305, -0.27, -0.235, -0.16, -0.08, -0.01, 0.028, 0.05] : [-0.5, -0.37, -0.27, -0.13, 0.015, 0.05]
  const ys = all.filter((y) => y < skinTop - 0.01)
  if (skinTop < 0.04) ys.push(skinTop)
  else ys.push(0.05)
  if (hi) { ys.unshift(-0.497); tube(ys, ys.map((_, j) => (j ? 0 : -0.014)), skin) } else tube(ys, ys.map(() => 0), skin)

  if (look.team != null) {
    tube([-0.146, -0.142, -0.086], [0, sth + 0.014, sth + 0.006], C(look.team, 0.45))
  }
  if (look.watch && L && hi && sleeve !== 'long') tube([-0.472, -0.466, -0.446], [0, 0.0065, 0.004], C(0xe8bf52, 0.25))

  // Hand, in bind pose: fingers down, thumb forward, palm inward.
  const hy = 0.875, wh = [bh, bh, 0], wf = [bg, bg, 0]
  const glove = look.gloves ? C(0x1a1c22, 0.6) : skin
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
    ], [0.0125, 0.0118, 0.0095, 0.002], wf)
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

  const bot = C(look.bottomColor, 0.85)
  const skin = C(look.skin, 0.62)
  const kind = look.bottom
  if (kind === 'shorts' || kind === 'hotpants') {
    const e = kind === 'shorts' ? 0.56 : 0.77
    const fl = kind === 'shorts' ? 0.02 : 0.008
    if (hi) tube([e + 0.004, e, 0.84, 0.94, 0.985], [0, fl, 0.01, 0.005, 0], bot)
    else tube([e, 0.86, 0.96, 0.985], [fl, 0.006, 0.003, 0], bot)
    const sock = C(0xf7f7f5, 0.9)
    const ys = (hi ? [0.06, 0.165, 0.17, 0.26, 0.36, 0.45, 0.5, 0.55, 0.62, 0.7] : [0.06, 0.17, 0.35, 0.5, 0.62, 0.7]).filter((y) => y < e)
    ys.push(e + 0.03)
    tube(ys, ys.map((y) => (y < 0.166 ? 0.005 : 0)), (i, j) => (ys[j] < 0.166 ? sock : skin))
  } else {
    const jeans = kind === 'jeans'
    const cuff = jeans ? 0.016 : 0.021
    const hem = C(look.bottomColor, 0.85, jeans ? 0.8 : 0.93)
    if (hi) tube([0.058, 0.05, 0.085, 0.21, 0.34, 0.44, 0.475, 0.51, 0.56, 0.7, 0.87, 0.945, 0.985], [0.002, cuff, cuff, 0.014, 0.01, 0.01, 0.01, 0.01, 0.01, 0.009, 0.008, 0.004, 0], (i, j) => (j < 2 ? hem : bot))
    else tube([0.05, 0.3, 0.44, 0.5, 0.57, 0.8, 0.94, 0.985], [cuff, 0.012, 0.01, 0.01, 0.01, 0.009, 0.004, 0], bot)
  }

  // Shoe
  const up = C(look.shoeColor, 0.55)
  const light = (look.shoeColor >> 8 & 255) > 150
  const sole = C(light ? 0xd8574a : 0xefe9dc, 0.8)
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
  }, wShoe, (i) => (i === 0 || i >= sn - 2 ? sole : up))
}

export function buildCharacterGeometry(look, detail = 'high') {
  const hi = detail === 'high'
  const d = bodyDims(look)
  const m = new Builder()
  buildHead(m, look, hi)
  buildTorso(m, look, d, hi)
  for (const s of [1, -1]) { buildArm(m, look, d, s, hi); buildLeg(m, look, d, s, hi) }
  return m.build()
}
