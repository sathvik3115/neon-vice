// The shape of damage: how a car body gives way, worked out on plain arrays so that a worker can do it.
// A body is split once per model (long edges get vertices to bend), then bent for every new state of damage.
const LEVELS = [['paint', 'trim', 'glass', 'lights', 'decal'], ['lod1'], ['lod2']]
const BEND = [{ edge: 0.2, max: 26000 }, { edge: 0.5, max: 5000 }, { edge: 1.2, max: 1300 }]
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

const LAT = new Float32Array(4096)
for (let i = 0, s = 1234567; i < LAT.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; LAT[i] = s / 0x7fffffff }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy)
  const h = (a, b) => LAT[(a * 73 + b * 151) & 4095]
  const p = h(i, j), q = h(i + 1, j), r = h(i, j + 1), s = h(i + 1, j + 1)
  return p + (q - p) * u + (r - p) * w + (p - q - r + s) * u * w
}
const fold = x => Math.abs(x - Math.floor(x) - 0.5) * 4 - 1

export const O = [0, 0, 0]
export function field(F, d, s, x, y, z) {
  let X = x, Y = y, Z = z
  const up = clamp((y - F.y0) / (F.H - F.y0)), sx = x / F.half
  for (let e = 0; e < 2; e++) {
    const a = e ? d.rear : d.front
    if (!a) continue
    const dz = e ? z - F.z0 : F.z1 - z
    if (dz >= F.zone) continue
    const w = smooth(0, 1, 1 - dz / F.zone), dir = e ? 1 : -1, mid = 4 * w * (1 - w), k = s + e * 17
    const n = noise(x * 1.9 + k, y * 2.3 + k), m = noise(x * 4.5 + k, z * 4.5 + y * 3)
    const skew = 1 + 0.35 * sx * (((k * 7) | 0) % 2 ? 1 : -1)
    Z += dir * a * w * F.zone * (0.17 + 0.24 * n) * skew
    const lid = smooth(0.42, 0.62, up)
    Y += a * mid * lid * (0.075 * fold(dz * 2.7 + 0.5 * n + sx * 0.18) + a * 0.17 * (1 - sx * sx * 0.8) * (0.6 + 0.8 * m))
    Z += dir * a * w * 0.09 * (1 - lid) * fold(x * 2.1 + k) * up
    Y -= a * w * w * 0.05 * lid
    X += a * w * (0.12 * (m - 0.5) * 2 - 0.05 * sx * (1 - up)) + a * mid * 0.045 * Math.sign(x) * smooth(0.6, 0.95, Math.abs(sx)) * fold(dz * 3.4 + 0.5 + y * 0.6)
  }
  for (let e = 0; e < 2; e++) {
    const a = e ? d.right : d.left, side = e ? -1 : 1
    if (!a || x * side <= F.half * 0.2) continue
    const w = smooth(0.22, 0.88, x * side / F.half), c = (z - (F.z0 + F.z1) / 2) / (F.L / 2), wz = 1 - smooth(0.55, 0.95, Math.abs(c)), wy = smooth(-0.35, 0.3, up) * (1 - 0.72 * smooth(0.55, 1, up)), k = s + 31 + e * 13
    const n = noise(z * 1.35 + k, y * 1.1 + k), m = noise(z * 3.1 + k, y * 3.4 + k)
    X -= side * a * w * wz * wy * (0.05 + 0.34 * n * n + 0.09 * m * m + 0.034 * fold(y * 2.6 + 0.9 * n + z * 0.5))
  }
  // corners: pushed in from both sides at once, the wing folds over the wheel
  if (d.fl || d.fr || d.rl || d.rr) for (let e = 0; e < 4; e++) {
    const a = e === 0 ? d.fl : e === 1 ? d.fr : e === 2 ? d.rl : d.rr
    if (!a) continue
    const side = e & 1 ? -1 : 1, back = e > 1, dz = back ? z - F.z0 : F.z1 - z, u = x * side / F.half
    if (dz >= F.zone * 1.1 || u <= -0.1) continue
    const w = smooth(-0.1, 0.85, u) * smooth(0, 1, 1 - dz / (F.zone * 1.1)), dir = back ? 1 : -1, k = s + 53 + e * 11, low = 1 - 0.35 * smooth(0.7, 1, up)
    const n = noise(x * 2.2 + k, y * 2.1 + z * 1.7 + k), m = noise(z * 3.9 + k, y * 3.7 + k)
    Z += dir * a * w * F.zone * (0.13 + 0.2 * n) * low
    X -= side * a * w * F.half * (0.1 + 0.2 * m) * low
    Y += a * w * (1 - w) * 4 * smooth(0.45, 0.75, up) * (0.05 * fold(dz * 3.1 + x * 1.3 + k) + 0.05 * a * m)
  }
  if (d.roof) {
    const w = smooth(0.5, 0.97, up)
    if (w > 0) {
      const zc = (F.roof[0] + F.roof[1]) / 2, zr = (F.roof[1] - F.roof[0]) / 2 + 0.25, c = clamp(Math.abs(z - zc) / zr)
      const n = noise(x * 1.7 + s + 5, z * 1.5 + s), k = 1 - 0.55 * c * c
      Y -= d.roof * w * k * ((F.H - F.y0) * (0.06 + 0.17 * n) + 0.034 * fold(z * 2.1 + n + sx * 0.6)) * (1 - 0.35 * sx * sx)
      X -= d.roof * w * 0.05 * sx
    }
  }
  O[0] = X; O[1] = Y; O[2] = Z
}

// arrays as the model has them (rawBody in CarModels.js) to plain numbers in unscaled metres
export function unpackBody({ groups, matrix: M, body }) {
  const out = {}
  const read = (r, k, n) => {
    if (!r) return null
    const o = new Float32Array(n * k), T = r.a.constructor, d = !r.n || T === Float32Array ? 1 : T === Int16Array ? 32767 : T === Uint16Array ? 65535 : T === Int8Array ? 127 : 255
    for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = d === 1 ? r.a[i * r.s + c] : Math.max(-1, r.a[i * r.s + c] / d)
    return o
  }
  for (const g in groups) {
    const { count, position, normal, uv, color, index, ranges } = groups[g], pos = read(position, 3, count)
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2]
      pos[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]
    }
    out[g] = { pos, nor: read(normal, 3, count), uv: read(uv, 2, count), col: read(color, 3, count), index, ranges }
  }
  return { groups: out, body }
}

// shortest edge a level may be split to without passing its triangle limit; big vehicles bend in larger facets
function bendEdge(src, level) {
  src.edge ??= []
  if (src.edge[level]) return src.edge[level]
  const tris = []
  for (const g of LEVELS[level]) if (src.groups[g]) { const { pos, index } = src.groups[g]; for (const i of index) tris.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]) }
  // same splitting rule as densify, counting only
  const count = (ax, ay, az, bx, by, bz, cx, cy, cz, e, depth) => {
    if (!depth) return 1
    const ab = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2 > e, bc = (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2 > e, ca = (cx - ax) ** 2 + (cy - ay) ** 2 + (cz - az) ** 2 > e
    const k = ab + bc + ca, d = depth - 1
    if (!k) return 1
    const px = (ax + bx) / 2, py = (ay + by) / 2, pz = (az + bz) / 2, qx = (bx + cx) / 2, qy = (by + cy) / 2, qz = (bz + cz) / 2, rx = (cx + ax) / 2, ry = (cy + ay) / 2, rz = (cz + az) / 2
    if (k === 3) return count(ax, ay, az, px, py, pz, rx, ry, rz, e, d) + count(px, py, pz, bx, by, bz, qx, qy, qz, e, d) + count(rx, ry, rz, qx, qy, qz, cx, cy, cz, e, d) + count(px, py, pz, qx, qy, qz, rx, ry, rz, e, d)
    if (k === 1 ? !ab : ab) return count(bx, by, bz, cx, cy, cz, ax, ay, az, e, depth)
    if (k === 1) return count(ax, ay, az, px, py, pz, cx, cy, cz, e, d) + count(px, py, pz, bx, by, bz, cx, cy, cz, e, d)
    return count(ax, ay, az, bx, by, bz, qx, qy, qz, e, d) + count(ax, ay, az, qx, qy, qz, rx, ry, rz, e, d) + count(rx, ry, rz, qx, qy, qz, cx, cy, cz, e, d)
  }
  let { edge, max } = BEND[level]
  max = Math.max(max, (tris.length / 9) * 1.25)
  for (; edge < 6; edge *= 1.18) {
    let n = 0
    for (let i = 0; i < tris.length && n <= max; i += 9) n += count(tris[i], tris[i + 1], tris[i + 2], tris[i + 3], tris[i + 4], tris[i + 5], tris[i + 6], tris[i + 7], tris[i + 8], edge * edge, 4)
    if (n <= max) break
  }
  return (src.edge[level] = edge)
}

export function densify(src, g) {
  const edge = bendEdge(src, LEVELS.findIndex(l => l.includes(g))) ** 2, S = src.groups[g]
  const pos = Array.from(S.pos), nor = Array.from(S.nor), uv = S.uv && Array.from(S.uv), col = S.col && Array.from(S.col)
  const mids = new Map(), long = (a, b) => (pos[3 * a] - pos[3 * b]) ** 2 + (pos[3 * a + 1] - pos[3 * b + 1]) ** 2 + (pos[3 * a + 2] - pos[3 * b + 2]) ** 2 > edge
  const mid = (a, b) => {
    const k = a < b ? a * 131072 + b : b * 131072 + a
    let m = mids.get(k)
    if (m === undefined) {
      m = pos.length / 3; mids.set(k, m)
      for (let c = 0; c < 3; c++) { pos.push((pos[3 * a + c] + pos[3 * b + c]) / 2); nor.push((nor[3 * a + c] + nor[3 * b + c]) / 2) }
      if (uv) { const w = g === 'decal' ? 0.5 : 0; uv.push(uv[2 * a] * (1 - w) + uv[2 * b] * w, uv[2 * a + 1] * (1 - w) + uv[2 * b + 1] * w) }
      if (col) for (let c = 0; c < 3; c++) col.push(col[3 * a + c])
    }
    return m
  }
  const index = [], ranges = new Map()
  for (const [part, [s, c]] of S.ranges) {
    let cur = Array.from(S.index.subarray(s, s + c))
    for (let pass = 0; pass < 4; pass++) {
      const next = []; let any = false
      for (let i = 0; i < cur.length; i += 3) {
        const a = cur[i], b = cur[i + 1], q = cur[i + 2], ab = long(a, b), bq = long(b, q), qa = long(q, a), k = ab + bq + qa
        if (!k) { next.push(a, b, q); continue }
        any = true
        if (k === 3) { const x = mid(a, b), y = mid(b, q), z = mid(q, a); next.push(a, x, z, x, b, y, z, y, q, x, y, z); continue }
        const [A, B, C, one] = k === 1 ? (ab ? [a, b, q, 1] : bq ? [b, q, a, 1] : [q, a, b, 1]) : (!ab ? [a, b, q, 0] : !bq ? [b, q, a, 0] : [q, a, b, 0])
        if (one) { const x = mid(A, B); next.push(A, x, C, x, B, C) } else { const y = mid(B, C), z = mid(C, A); next.push(A, B, y, A, y, z, z, y, C) }
      }
      cur = next
      if (!any) break
    }
    ranges.set(part, [index.length, cur.length])
    for (const i of cur) index.push(i)
  }
  const count = pos.length / 3
  return {
    pos: new Float32Array(pos), nor: new Float32Array(nor), count, index: count > 65535 ? new Uint32Array(index) : new Uint16Array(index), ranges,
    uv: uv && new Uint16Array(uv.map(x => Math.round(x * 65535))),
    col: col && new Uint8Array(Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.round(col[(i >> 2) * 3 + (i % 4)] * 255)))),
  }
}

// D from densify; body: { F, c, slab, hubs, wr }. Returns packed positions and normals, and how far the paint is dented.
export function deform(D, g, body, seed, d) {
  const { F, c, slab, hubs, wr } = body, E = 0.012, P = new Int16Array(D.count * 4), N = new Int16Array(D.count * 4), A = g === 'paint' ? new Uint8Array(D.count * 4) : null
  const I = D.pos, J = D.nor, U = D.uv, trim = g === 'trim' || g === 'decal', far = g.startsWith('lod')
  for (let i = 0; i < D.count; i++) {
    const x = I[3 * i], y = I[3 * i + 1], z = I[3 * i + 2]
    let nx = J[3 * i], ny = J[3 * i + 1], nz = J[3 * i + 2]
    field(F, d, seed, x, y, z)
    let X = O[0], Y = O[1], Z = O[2]; const m = Math.abs(X - x) + Math.abs(Y - y) + Math.abs(Z - z)
    if (m > 1e-5) {
      // normal = inverse transpose of the field's Jacobian, taken numerically
      field(F, d, seed, x + E, y, z); const ax = (O[0] - X) / E, ay = (O[1] - Y) / E, az = (O[2] - Z) / E
      field(F, d, seed, x, y + E, z); const bx = (O[0] - X) / E, by = (O[1] - Y) / E, bz = (O[2] - Z) / E
      field(F, d, seed, x, y, z + E); const cx = (O[0] - X) / E, cy = (O[1] - Y) / E, cz = (O[2] - Z) / E
      const ux = by * cz - bz * cy, uy = bz * cx - bx * cz, uz = bx * cy - by * cx, vx = cy * az - cz * ay, vy = cz * ax - cx * az, vz = cx * ay - cy * ax, wx = ay * bz - az * by, wy = az * bx - ax * bz, wz = ax * by - ay * bx
      const px = ux * nx + vx * ny + wx * nz, py = uy * nx + vy * ny + wy * nz, pz = uz * nx + vz * ny + wz * nz, l = Math.hypot(px, py, pz)
      if (l > 1e-6) { nx = px / l; ny = py / l; nz = pz / l }
    }
    const o = i * 4
    // lettering, shutters and stripes ride a little proud of a bent panel
    if (slab && m > 1e-5 && (trim || (far && U[2 * i + 1] < 2048)) && Math.max(Math.abs(J[3 * i]), Math.abs(J[3 * i + 2])) > 0.985 && !hubs.some(h => (y - h[1]) ** 2 + (z - h[2]) ** 2 < wr)) { const q = Math.min(0.035, m * 0.2) * (g === 'decal' ? 1.9 : 1); X += nx * q; Y += ny * q; Z += nz * q }
    P[o] = clamp((X - c.x) / c.w, -1, 1) * 32767; P[o + 1] = clamp((Y - c.y) / c.w, -1, 1) * 32767; P[o + 2] = clamp((Z - c.z) / c.w, -1, 1) * 32767
    N[o] = nx * 32767; N[o + 1] = ny * 32767; N[o + 2] = nz * 32767
    if (A) A[o] = clamp(m * 4.2) * 255
  }
  return { P, N, A }
}
