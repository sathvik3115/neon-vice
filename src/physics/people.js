// People as bodies: what a blow does to somebody on foot. No drawing, no game state, so tools/physics/people.test.mjs can ask it too.
// The change of speed a person gets decides, not the speed of the car: a bicycle or a car that only brushes past gives little.
export const PERSON = 78                 // kg
export const STUMBLE = 1.1, FALL = 2.6, THROWN = 6.5   // m/s of change

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// A blow by a moving thing of `mass` closing in at `speed` (m/s along the line between them); soft bodies hardly bounce.
export const kick = (mass, speed, bounce = 0.08) => (speed <= 0 ? 0 : speed * (1 + bounce) * mass / (mass + PERSON))
export const degree = (dv) => (dv < STUMBLE ? 0 : dv < FALL ? 1 : dv < THROWN ? 2 : 3)

// Somebody at local place (x, z) of a vehicle, x to its left, z forwards, that moves at (vx, vz) in its own frame while the person moves
// at (px, pz). Returns { dv, x, z: the way they are pushed (local), face: 'front' 'back' 'side', degree }.
const R = { dv: 0, x: 0, z: 0, face: 'front', degree: 0 }
export function struck(mass, halfWidth, halfLen, x, z, vx, vz, px = 0, pz = 0, out = R) {
  const dx = halfWidth - Math.abs(x), dz = halfLen - Math.abs(z), rx = vx - px, rz = vz - pz, sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1
  // how long ago each side was crossed: the later one is where they met
  const tz = rz * sz > 0.2 ? Math.max(0, dz) / (rz * sz) : 1e9, tx = rx * sx > 0.2 ? Math.max(0, dx) / (rx * sx) : 1e9
  const end = tz <= tx && tz < 0.1
  out.face = end ? (sz > 0 ? 'front' : 'back') : 'side'
  const close = end ? rz * sz : Math.max(0, rx * sx), slide = end ? 0 : Math.abs(rz)
  // along the side only the rubbing of the flank takes them with it
  out.dv = kick(mass, close) + Math.min(1.6, slide * 0.09)
  if (end) { const off = clamp(x / halfWidth, -1, 1); out.x = off * 0.45; out.z = sz } else { out.x = sx; out.z = clamp(rz * 0.05, -0.6, 0.6) }
  const l = Math.hypot(out.x, out.z) || 1; out.x /= l; out.z /= l
  out.degree = degree(out.dv)
  return out
}

// health lost for a change of speed: nothing for a shove, a pedestrian seldom survives 14 m/s (50 km/h)
export const harm = (dv, tough = false) => (tough ? clamp((dv - 3) * 3.2, 0, 70) : dv < FALL ? 0 : clamp(dv * 6, 0, 140))

// how wide a vehicle is for somebody on foot: an aeroplane is its fuselage, one walks under the wings
export const girth = (v) => (v.kind === 'plane' ? v.def.bodyWidth || 1.3 : v.def.width)

// Vehicles as the ragdoll wants them: fill(out) with a box for everything within `reach` of the point.
const FLAT = /van|truck|bus|heavy|lorry|machine|works/
const pool = []
export function boxes(list, x, y, z, reach, out) {
  for (const v of list) {
    // of an aeroplane the fuselage only: the wings are above the head or at the knee, never a wall eleven metres wide
    const d = v.def, plane = v.kind === 'plane', len = d.length / 2, dx = v.pos.x - x, dy = v.pos.y - y, dz = v.pos.z - z, far = len + reach
    if (dx * dx + dz * dz > far * far || Math.abs(dy) > 6 || v.kind === 'boat' || v.kind === 'heli') continue
    const b = (pool[out.length] ??= { m: new Float64Array(9), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, w: 0, len: 0, low: 0, high: 0, top: 0, nose: 0, cab: null, c: [0, 0] })
    const q = v.quat, a = q.x, e = q.y, c = q.z, w = q.w, m = b.m
    // rows are the axes of the vehicle in the world
    m[0] = 1 - 2 * (e * e + c * c); m[1] = 2 * (a * e + c * w); m[2] = 2 * (a * c - e * w)
    m[3] = 2 * (a * e - c * w); m[4] = 1 - 2 * (a * a + c * c); m[5] = 2 * (e * c + a * w)
    m[6] = 2 * (a * c + e * w); m[7] = 2 * (e * c - a * w); m[8] = 1 - 2 * (a * a + e * e)
    b.v = v; b.x = v.pos.x; b.y = v.pos.y; b.z = v.pos.z; b.vx = v.vel.x; b.vy = v.vel.y; b.vz = v.vel.z
    const flat = v.kind === 'bike' || plane || d.height > 2.35 || FLAT.test(d.class || d.type || '')
    b.w = (d.bodyWidth || (plane ? 1.3 : d.width)) / 2; b.len = len; b.low = v.kind === 'bike' ? 0.1 : plane ? 0.55 : 0.2; b.top = d.height; b.high = flat ? d.height * (v.kind === 'bike' ? 0.75 : plane ? 0.7 : 1) : d.height * 0.57
    b.nose = flat ? 0 : d.height * 0.45
    if (flat) b.cab = null; else { b.cab = b.c; b.c[0] = -len * 0.62; b.c[1] = len * 0.32 }
    out.push(b)
  }
  return out
}
