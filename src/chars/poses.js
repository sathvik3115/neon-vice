// Full-body poses. Lengths are for a 1.8 m character, root space (+Z ahead, +X the character's left);
// real-world distances are divided by the character's scale `s` by the caller.
const PI = Math.PI, TAU = PI * 2
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const mod1 = (x) => x - Math.floor(x)

export const ANKLE = 0.085

// Offsets in a pose array. A foot is [x, y, z, pitch, yaw, knee pole x, y, z].
// A hand is [grip x, y, z, finger direction, palm normal, elbow pole, curl].
export const O = { hips: 0, hipR: 3, chest: 6, head: 9, footL: 12, footR: 20, handL: 28, handR: 41 }
export const SIZE = 54

const D = {
  hips: [0, 0.935, 0], hipR: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
  footL: [0.105, ANKLE, 0.01, 0, 0.16], kneeL: [0.15, 0, 1],
  handL: [0.24, 0.8, 0.06], dirL: [0, -1, 0.1], palmL: [-1, 0, 0], elbowL: [0.3, 0, -1], curlL: 0.4,
}
const flip = (v) => [-v[0], ...v.slice(1)]
const flipFoot = (v) => [-v[0], v[1], v[2], v[3], -(v[4] ?? 0)]

// Right-hand values mirror the left unless given.
export function pose(o = {}, base = null) {
  const g = { ...(base?.src ?? D), ...o }
  for (const k of ['foot', 'knee', 'hand', 'dir', 'palm', 'elbow', 'curl']) {
    if (o[k + 'L'] !== undefined && o[k + 'R'] === undefined) delete g[k + 'R']
    if (g[k + 'R'] === undefined) g[k + 'R'] = k === 'curl' ? g[k + 'L'] : k === 'foot' ? flipFoot(g[k + 'L']) : flip(g[k + 'L'])
  }
  const f = (v) => [v[0], v[1], v[2], v[3] ?? 0, v[4] ?? 0]
  const p = new Float64Array([
    ...g.hips, ...g.hipR, ...g.chest, ...g.head, ...f(g.footL), ...g.kneeL, ...f(g.footR), ...g.kneeR,
    ...g.handL, ...g.dirL, ...g.palmL, ...g.elbowL, g.curlL, ...g.handR, ...g.dirR, ...g.palmR, ...g.elbowR, g.curlR])
  p.src = g
  return p
}

export function mix(out, a, b, t) {
  for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t
  return out
}

// keys: [[time, pose], ...] with eased segments
export function track(out, keys, u) {
  let i = 0
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++
  const [t0, a] = keys[i], [t1, b] = keys[i + 1]
  return mix(out, a, b, smooth(t0, t1, u))
}

const foot = (m, side, x, y, z, pitch = 0, yaw = 0, kx = side * 0.15, ky = 0, kz = 1) => {
  const o = side > 0 ? O.footL : O.footR
  m[o] = x; m[o + 1] = y; m[o + 2] = z; m[o + 3] = pitch; m[o + 4] = yaw; m[o + 5] = kx; m[o + 6] = ky; m[o + 7] = kz
}
const hand = (m, side, x, y, z, dx, dy, dz, nx, ny, nz, ex, ey, ez, curl) => {
  const o = side > 0 ? O.handL : O.handR
  m[o] = x; m[o + 1] = y; m[o + 2] = z; m[o + 3] = dx; m[o + 4] = dy; m[o + 5] = dz; m[o + 6] = nx; m[o + 7] = ny; m[o + 8] = nz
  m[o + 9] = ex; m[o + 10] = ey; m[o + 11] = ez; m[o + 12] = curl
}
const body = (m, x, y, z, hp, hy, hr, cp, cy, cr, ep, ey, er) => {
  m[0] = x; m[1] = y; m[2] = z; m[3] = hp; m[4] = hy; m[5] = hr; m[6] = cp; m[7] = cy; m[8] = cr; m[9] = ep; m[10] = ey; m[11] = er
}

// Seat heights above the floor, metres.
export const SIT_HEIGHT = { chair: 0.45, bench: 0.45, stool: 0.74, ground: 0 }
// Motorcycle contact points relative to the saddle, metres. `saddle` is its height above the road.
export const RIDE = { bike: { bars: [0.34, 0.3, 0.56], pegs: [0.17, -0.4, 0.0], saddle: 0.8 } }
// Distances the poses are built for, metres.
export const REACHES = { swimSurface: 1.45, swimCentre: 1.0, climbWall: 0.42, hangEdge: [2.15, 0.4], mantleWall: 0.44, leanWall: 0.3 }

const SIT = {
  chair: (h) => pose({ hips: [0, 0.125, 0], hipR: [-0.1, 0, 0], chest: [0.02, 0, 0], footL: [0.12, ANKLE - h, 0.4, 0, 0.12], kneeL: [0.12, 1, 0.6], handL: [0.12, 0.235, 0.27], dirL: [-0.25, -0.2, 0.95], palmL: [0, -1, -0.1], elbowL: [0.8, -0.3, -0.6], curlL: 0.3 }),
  bench: (h) => pose({
    hips: [0, 0.125, 0.04], hipR: [-0.32, 0, 0], chest: [-0.2, 0.1, 0], footL: [0.1, ANKLE - h, 0.5, 0, 0.2], footR: [-0.13, ANKLE - h, 0.36, 0, -0.25], kneeL: [0.2, 1, 0.6],
    handL: [0.1, 0.235, 0.27], dirL: [-0.3, -0.2, 0.95], palmL: [0, -1, -0.1], elbowL: [0.8, -0.3, -0.6], curlL: 0.3,
    handR: [-0.55, 0.5, -0.17], dirR: [-1, 0, 0.12], palmR: [0, -1, 0.1], elbowR: [-0.3, -0.4, -1], curlR: 0.5,
  }),
  stool: (h) => pose({ hips: [0, 0.125, 0], hipR: [0.02, 0, 0], chest: [0.16, 0, 0], footL: [0.13, ANKLE - h + 0.2, 0.3, 0.1, 0.2], footR: [-0.14, ANKLE - h + 0.27, 0.27, 0.1, -0.2], kneeL: [0.25, 1, 0.8], handL: [0.13, 0.22, 0.26], dirL: [-0.4, -0.25, 0.9], palmL: [0, -1, -0.1], elbowL: [0.9, -0.3, -0.5], curlL: 0.3 }),
  ground: () => pose({ hips: [0, 0.115, 0], hipR: [-0.22, 0, 0], chest: [0.2, 0, 0], footL: [0.12, ANKLE, 0.5, 0, 0.1], kneeL: [0.12, 1, 0.1], handL: [0.045, 0.36, 0.49], dirL: [-0.95, -0.2, 0.15], palmL: [-0.1, -0.1, -1], elbowL: [1, -0.4, 0], curlL: 0.7 }),
}
const sitCache = new Map()

const swimTable = [ // breaststroke: phase, hands ahead / forward of the chest / apart, feet back / behind / apart
  [0, 0.52, 0.02, 0.05, 0.84, 0, 0.07], [0.32, 0.52, 0.02, 0.05, 0.84, 0, 0.07], [0.5, 0.26, 0.05, 0.44, 0.82, 0, 0.07], [0.66, -0.06, 0.2, 0.24, 0.66, -0.12, 0.12],
  [0.8, 0.14, 0.2, 0.07, 0.44, -0.2, 0.2], [0.9, 0.4, 0.1, 0.05, 0.64, -0.06, 0.36], [1, 0.52, 0.02, 0.05, 0.84, 0, 0.07],
]
const row = new Float64Array(7)
function cycle(rows, p) {
  let i = 0
  while (i < rows.length - 2 && p > rows[i + 1][0]) i++
  const t = smooth(rows[i][0], rows[i + 1][0], p)
  for (let k = 1; k < 7; k++) row[k] = lerp(rows[i][k], rows[i + 1][k], t)
  return row
}

// Climbing limb: held against the wall for `duty` of the cycle, then moved up
const reachOut = { y: 0, out: 0 }
function climbLimb(p, S) {
  const duty = 0.62, a = (S * duty) / 2
  if (p < duty) { reachOut.y = lerp(a, -a, p / duty); reachOut.out = 0 } else {
    const u = (p - duty) / (1 - duty)
    reachOut.y = lerp(-a, a, smooth(0, 1, u)); reachOut.out = Math.sin(PI * u)
  }
  return reachOut
}

// Every generator fills m. c: { t, dt, s, ph (cycle phase kept by the caller), speed, strafe, vy, steer, lean, breathe, sway, ... }
// Forward bend with which the hands reach the bars: 0 upright, 1 folded. The hips take 0.55 rad of it, the chest 0.95.
function bent(R, s) {
  if (R.fold === undefined) {
    const [x, y, z] = R.bars.map((v) => v / s)
    let a = 0.4
    while (a < 1.35 && Math.hypot(z + 0.03 - 0.26 * Math.sin(a * 0.55) - 0.2 * Math.sin(a * 0.95), y - 0.125 - 0.26 * Math.cos(a * 0.55) - 0.2 * Math.cos(a * 0.95), x - 0.19) > 0.53) a += 0.04
    R.fold = a
  }
  return R.fold
}
// Outward pull of the knee that takes it past a tank of half the width `w`.
function splay(w, fx, fy, fz) {
  const d = Math.hypot(fx - 0.1, fy - 0.09, fz), h = Math.sqrt(Math.max(0.0025, 0.172 - d * d / 4)), r = clamp((w - (fx + 0.1) / 2) / h, 0, 0.88)
  return (r / Math.sqrt(1 - r * r)) * 1.12
}

export const MODES = {
  // Surface: treading water, blending to front crawl. Hands and feet are relative to the shoulder centre and hips.
  swim1(m, c) {
    const v = Math.max(0, c.speed), k = smooth(0.35, 1.3, v)
    c.advance((0.55 + 0.17 * v) * c.dt)
    const ph = c.ph, a = ph * TAU, surf = REACHES.swimSurface / c.s
    const roll = Math.cos(a) * 0.42 * k
    const bob = Math.sin(c.t * 1.9) * 0.014
    body(m, 0, lerp(surf - 0.42, surf - 0.1, k) + bob, lerp(-0.02, -0.42, k),
      lerp(0.16, 1.44, k), 0, roll * 0.6, lerp(0.06, 1.36, k), 0, roll, lerp(-0.05, 0.62, k), Math.sin(a) * -0.55 * k * smooth(0.55, 1, Math.sin(a)), roll * 0.3)
    c.rel = true
    for (const sd of [1, -1]) {
      const th = a + (sd > 0 ? 0 : PI), cs = Math.cos(th), sn = Math.sin(th), under = sn > 0
      // Crawl: in at the front, down and back under the body, over the water again
      const cx = sd * (0.17 - 0.05 * Math.max(0, sn)), cy = under ? -0.4 * sn : -0.26 * sn, cz = 0.02 + 0.47 * cs
      const w = c.t * 3.4 + (sd > 0 ? 0 : 0.4), sc = Math.sin(w)
      hand(m, sd,
        lerp(sd * (0.4 + 0.11 * sc), cx, k), lerp(-0.13 + 0.02 * Math.cos(w), cy, k), lerp(0.26, cz, k),
        lerp(sd * 0.5, 0, k), lerp(-0.1, under ? -Math.max(0.15, sn) : -0.35, k), lerp(0.75, under ? cs * 0.9 + 0.25 : 0.75, k),
        lerp(sd * 0.35 * Math.cos(w), 0, k), lerp(-1, under ? -Math.max(0.1, cs) : -1, k), lerp(0, under ? -Math.max(0.2, sn) : 0, k),
        sd * 0.9, lerp(-0.4, 0.8, k), lerp(-0.4, -0.15, k), lerp(0.2, 0.15, k))
      const e = c.t * 4.2 + (sd > 0 ? 0 : PI), kick = Math.sin(a * 3 + (sd > 0 ? 0 : PI))
      foot(m, sd,
        m[0] + lerp(sd * (0.17 + 0.06 * Math.cos(e)), sd * 0.075, k), m[1] + lerp(-0.68 + 0.05 * Math.sin(e), -0.05 + kick * 0.11, k), m[2] + lerp(0.05 + 0.13 * Math.sin(e), -0.85, k),
        lerp(0.55, 2.25, k), sd * 0.12, sd * lerp(0.5, 0.05, k), lerp(0, -1, k), lerp(1, 0.25, k))
    }
  },
  // Under water: breaststroke along the direction of travel
  swim2(m, c) {
    const v = Math.max(0, c.speed), sp = Math.hypot(v, c.vy), k = smooth(0.25, 1.1, sp)
    c.advance((0.42 + 0.13 * sp) * c.dt)
    const r = cycle(swimTable, c.ph)
    const pitch = lerp(0.35 + Math.sin(c.t * 0.9) * 0.05, PI / 2 - clamp(Math.atan2(c.vy, Math.max(0.05, v)), -1.35, 1.35), k)
    const surge = (r[1] - 0.3) * 0.1 * k
    const uy = Math.cos(pitch), uz = Math.sin(pitch), ny = -uz, nz = uy // u: towards the head, n: out of the chest
    const cy = REACHES.swimCentre / c.s
    const wave = (0.5 - r[1]) * 0.45 * k
    body(m, 0, cy - uy * 0.2 + surge * uy, -uz * 0.2 + surge * uz, pitch - wave * 0.3, 0, 0, pitch - wave, 0, 0, pitch - lerp(0.35, 1.0, k), 0, 0)
    c.rel = true
    const amp = lerp(0.45, 1, k)
    for (const sd of [1, -1]) {
      const a = lerp(-0.12, r[1], amp), b = lerp(0.24, r[2], amp), w = lerp(0.36, r[3], amp)
      const pull = smooth(0.32, 0.5, c.ph) * smooth(0.8, 0.62, c.ph)
      hand(m, sd, sd * w, uy * a + ny * b, uz * a + nz * b,
        sd * pull * 0.8, uy - ny * 0 + ny * pull * 0.7, uz + nz * pull * 0.7,
        sd * lerp(0.3, -0.1, pull), ny * (1 - pull) - uy * pull, nz * (1 - pull) - uz * pull,
        sd * 1, uy * 0.2, uz * 0.2 - 0.1, 0.15)
      const back = lerp(0.74, r[4], amp), be = r[5], ap = lerp(0.1, r[6], amp), fl = Math.sin(c.t * 3 + (sd > 0 ? 0 : PI)) * 0.06 * (1 - k)
      foot(m, sd, sd * ap, m[1] - uy * back + ny * (be + fl), m[2] - uz * back + nz * (be + fl), pitch + lerp(0.75, 0.1, smooth(0.6, 0.45, back)), sd * lerp(0.1, 0.9, smooth(0.8, 0.5, back)), sd * lerp(0.15, 1.1, smooth(0.8, 0.5, back)), ny, nz)
    }
  },
  climb(m, c) {
    const fence = c.kind === 'fence', S = (fence ? 0.72 : 0.6) / c.s
    c.advance((c.climbSpeed / c.s) * c.dt / S)
    const z = REACHES.climbWall / c.s, ph = c.ph, sw = Math.sin(ph * TAU)
    const going = clamp(c.climbSpeed * 2, -1, 1)
    body(m, sw * 0.022, 0.93, z - (fence ? 0.37 : 0.4), 0.1, sw * 0.05, sw * 0.05, 0.05, sw * -0.06, sw * -0.05, going < -0.2 ? 0.42 : -0.3 * Math.max(0.35, going), going < -0.2 ? 0.5 : sw * 0.06, 0)
    for (const sd of [1, -1]) {
      const o = sd > 0 ? 0 : 0.5
      let r = climbLimb(mod1(ph + o), S)
      const hx = fence ? 0.235 : 0.175
      hand(m, sd, sd * hx, 1.64 + r.y, z - 0.005 - r.out * 0.07, fence ? sd * 0.05 : 0, fence ? 1 : 0.75, fence ? 0.12 : 0.7, 0, fence ? 0.1 : -0.7, fence ? 1 : 0.75, sd * 0.7, -1, -0.35, lerp(fence ? 0.85 : 1.35, 0.35, r.out))
      r = climbLimb(mod1(ph + o + 0.5), S)
      foot(m, sd, sd * (fence ? 0.17 : 0.115), 0.37 + r.y, z - (fence ? 0.17 : 0.13) - r.out * 0.05, fence ? -0.28 : 0.05, sd * (fence ? 0.45 : 0.12), sd * 1, 0.1, 0.55)
    }
  },
  hang(m, c) {
    const y = REACHES.hangEdge[0] / c.s, z = REACHES.hangEdge[1] / c.s
    const v = c.strafe / c.s, S = 0.42
    c.advance((v * c.dt) / S)
    const k = smooth(0.05, 0.3, Math.abs(v)), sw = Math.sin(c.t * 1.5) * 0.02
    body(m, sw * 0.6, y - 0.945, z - 0.27, 0.03 + sw, 0, sw * 1.2 + v * 0.05, 0.02, 0, sw * 0.4, -0.35, clamp(v * 0.5, -0.6, 0.6), 0)
    for (const sd of [1, -1]) {
      const p = mod1(c.ph + (sd > 0 ? 0 : 0.5))
      const held = p < 0.6, u = held ? p / 0.6 : (p - 0.6) / 0.4, dirn = v < 0 ? -1 : 1
      const x = held ? lerp(0.126, -0.126, u) : lerp(-0.126, 0.126, smooth(0, 1, u))
      hand(m, sd, sd * 0.21 + x * k * (dirn > 0 ? 1 : 1), y + 0.012 + (held ? 0 : Math.sin(PI * u) * 0.05 * k), z + 0.035, 0, 0.18, 1, 0, -1, 0.1, sd * 0.5, -1, -0.45, 1.0)
    }
    foot(m, 1, 0.1, y - 1.62, z - 0.12, -0.35 + sw, 0.08, 0.4, 0.2, 1)
    foot(m, -1, -0.1 + sw, y - 1.75, z - 0.27 + sw * 2, 0.55, -0.1)
  },
  slide(m, c) {
    const j = Math.sin(c.t * 31) * 0.004
    body(m, 0, 0.15 + j, 0, -0.62, 0.12, 0.08, -0.42, -0.1, 0.05, 0.08, 0.05, 0)
    foot(m, 1, 0.1, 0.1 + j, 0.82, -0.42, 0.1, 0.2, 1, 0.1)
    foot(m, -1, -0.03, 0.1, 0.36, 0.5, 0.9, -1, 0.28, 0.4)
    hand(m, 1, 0.34, 0.045, -0.34, 0.45, -0.25, -0.85, 0, -1, 0.1, 0.5, 0.2, -1, 0.15)
    hand(m, -1, -0.4, 0.62, 0.24, -0.5, 0.35, 0.75, 0, -0.9, 0.3, -0.7, -0.7, -0.3, 0.3)
  },
  sit(m, c) {
    const h = (c.seatHeight ?? SIT_HEIGHT[c.kind] ?? 0.45) / c.s, key = `${c.kind}|${h.toFixed(3)}`
    let p = sitCache.get(key)
    if (!p) sitCache.set(key, (p = (SIT[c.kind] ?? SIT.chair)(h)))
    m.set(p)
    m[6] += c.breathe * 0.012; m[8] += c.sway * 0.02; m[7] += Math.sin(c.t * 0.41) * 0.05
    m[O.footL + 3] -= Math.max(0, Math.sin(c.t * 0.7)) * Math.max(0, Math.sin(c.t * 7)) * 0.18 * (c.kind === 'chair' ? 1 : 0)
  },
  ride(m, c) {
    const R = c.bike, s = c.s, stop = 1 - smooth(0.5, 1.8, Math.abs(c.speed))
    const tuck = smooth(8, 28, Math.abs(c.speed)), ln = clamp(c.lean, -0.9, 0.9)
// The hands decide how far the rider bends forward: upright on a chopper, folded over the tank of a racer
    const fold = Math.max(0.36 + tuck * 0.4, bent(R, s) + tuck * 0.08)
    body(m, -ln * 0.05, 0.125, -0.03, fold * 0.55, 0, ln * 0.1, fold * 0.95, -c.steer * 0.1, ln * 0.22, 0.02 + tuck * 0.1 - Math.max(0, fold - 0.4) * 0.12, -c.steer * 0.3 - ln * 0.15, -ln * 0.25)
    const a = -c.steer * 0.38, ca = Math.cos(a), sa = Math.sin(a), [bx, by, bz] = R.bars
    for (const sd of [1, -1]) {
      // Bars turn about the steering head, a little ahead of the grips
      const px = sd * bx, pz = -0.1
      hand(m, sd, (px * ca + pz * sa) / s, by / s, (bz + 0.1 - px * sa + pz * ca) / s, sa * 1 - sd * 0.12, -0.42, 0.9 * ca, 0, -0.9, -0.42, sd * 0.9, -0.35, -0.35, 1.3)
      const down = sd > 0 && !R.pillion ? stop : 0
      // pedals go round, the left one half a turn behind
      const cr = R.crank || 0, ty = cr * Math.cos(R.turn || 0) * sd, tz = cr * Math.sin(R.turn || 0) * sd
      const fx = lerp(R.pegs[0], Math.max(0.3, (R.knee || 0) + 0.13), down) / s, fy = lerp((R.pegs[1] - ty) / s + ANKLE, -R.saddle / s + ANKLE, down), fz = lerp((R.pegs[2] - tz) / s - 0.06, 0.06, down)
      foot(m, sd, sd * fx, fy, fz, lerp(0.08, 0, down), sd * lerp(0.05, 0.35, down), sd * Math.max(lerp(0.12, 0.5, down), splay((R.knee || 0) / s + 0.075, fx, fy, fz)), 0.5, 1)
    }
  },
  lean(m, c) {
    const w = REACHES.leanWall / c.s
    body(m, 0.01, 0.905, -w + 0.155, -0.1, 0.04, 0.02, -0.02 + c.breathe * 0.012, 0.02, 0, 0.03, 0, 0)
    c.look = 1
    foot(m, 1, 0.1, ANKLE, -w + 0.34, 0, 0.25)
    foot(m, -1, -0.085, 0.4, -w + 0.095, 1.42, -0.08, -0.12, 0.2, 1)
    // Folded arms, targets relative to the chest
    const y = 1.17 + c.breathe * 0.004, z = -w + 0.155
    hand(m, -1, 0.1, y + 0.035, z + 0.19, 1, 0.22, -0.25, -0.1, 0, -1, -1, -0.75, 0.1, 0.45)
    hand(m, 1, -0.1, y - 0.03, z + 0.165, -1, 0.05, -0.35, 0.1, 0, -1, 1, -0.75, 0.1, 0.6)
  },
  dance(m, c) {
    c.advance(c.dt * 0.95) // two beats a cycle
    const a = c.ph * TAU, b2 = Math.abs(Math.sin(a)), sn = Math.sin(a), cs = Math.cos(a)
    const kind = c.variant % 3
    if (kind === 1) { // point to the ceiling
      const up = smooth(-0.5, 0.5, sn)
      body(m, sn * 0.05, 0.9 - 0.035 * b2, 0, 0, sn * -0.25, sn * 0.1, 0.04, sn * 0.25, sn * -0.1, -0.12 * up, 0.3 * sn, sn * -0.1)
      hand(m, -1, lerp(0.13, -0.44, up), lerp(0.98, 1.86, up), lerp(0.24, 0.12, up), lerp(0.6, -0.45, up), lerp(-0.8, 1, up), 0.2, lerp(0, 0.5, up), 0, lerp(-1, 0.8, up), -0.8, -0.5, -0.1, 0.25)
      hand(m, 1, 0.24, 1.0, 0.03, -0.8, -0.35, 0.4, -0.7, 0, -0.7, 1, -0.1, -0.5, 0.5)
    } else if (kind === 2) { // rolling hips, arms overhead
      body(m, sn * 0.065, 0.895 + 0.02 * Math.cos(a * 2), cs * 0.035, 0.05 - cs * 0.08, cs * 0.12, sn * 0.17, 0.02 + cs * 0.05, 0, sn * -0.14, -0.05, sn * 0.2, sn * -0.12)
      for (const sd of [1, -1]) hand(m, sd, sd * (0.2 + 0.05 * Math.sin(a + sd)) + sn * 0.07, 1.83 + 0.05 * Math.sin(a * 2 + sd), 0.1, -sd * 0.35, 1, 0.1, -sd * 0.8, 0, 0.5, sd * 1, -0.35, 0.1, 0.3)
    } else { // two-step with pumping arms
      body(m, sn * 0.075, 0.9 - 0.04 * b2, 0, 0.06, sn * 0.18, sn * -0.05, 0.08, sn * -0.28, sn * 0.05, 0.05 * Math.cos(a * 2), sn * 0.12, 0)
      for (const sd of [1, -1]) { const p = Math.sin(a * 2 + (sd > 0 ? 0 : PI)); hand(m, sd, sd * 0.2 + sn * 0.05, 1.18 + p * 0.09, 0.3, -sd * 0.35, 0.65 + p * 0.3, 0.7, -sd, 0, 0, sd * 0.9, -0.7, -0.4, 1.3) }
    }
    for (const sd of [1, -1]) {
      const lift = Math.max(0, -sd * sn) // the free foot taps
      foot(m, sd, sd * (0.13 + 0.03 * lift), ANKLE + lift * 0.035, sd * 0.02 + lift * 0.03, lift * 0.42, sd * 0.28, sd * 0.4, 0, 1)
    }
  },
}

// ---- one-shots -----------------------------------------------------------
const STAND = pose()
const CROUCH = pose({ hips: [0, 0.6, -0.08], hipR: [0.4, 0, 0], chest: [0.65, 0, 0], head: [0.1, 0, 0], footL: [0.12, ANKLE, 0.1, 0, 0.15], footR: [-0.12, 0.12, -0.16, 0.5, -0.15], handL: [0.24, 0.6, 0.3], dirL: [0, -0.5, 0.85], palmL: [-0.7, -0.5, 0], elbowL: [0.7, -0.2, -0.8] })

const VAULT = [
  [0, pose({ hips: [0, 0.86, -0.02], hipR: [0.2, 0, 0], chest: [0.35, 0, 0], footL: [0.1, 0.12, 0.2, 0.2, 0], footR: [-0.1, 0.14, -0.28, 0.7, 0], handL: [0.2, 1.05, 0.44], dirL: [0, -0.1, 1], palmL: [0, -1, 0], elbowL: [0.6, -0.4, -0.7], curlL: 0.1, handR: [-0.32, 1.1, 0.05], dirR: [-0.3, -0.4, 0.8], palmR: [0.5, -0.7, 0] })],
  [0.36, pose({ hips: [-0.06, 0.93, 0], hipR: [0.35, -0.12, 0.3], chest: [0.55, 0.05, 0.12], head: [0.12, 0, 0], footL: [-0.14, 0.48, 0.1, 0.35, -0.3], footR: [-0.4, 0.56, -0.08, 0.6, -0.4], kneeL: [-0.35, 0.3, 1], kneeR: [-0.75, 0.35, 0.8], handL: [0.2, 0.4, 0.2], dirL: [0.2, -0.35, 0.9], palmL: [0, -1, 0], elbowL: [0.8, 0.1, -0.6], curlL: 0.1, handR: [-0.5, 1.3, 0.12], dirR: [-0.9, 0.1, 0.4], palmR: [0, -1, 0.1] })],
  [0.66, pose({ hips: [-0.02, 0.9, 0], hipR: [0.05, -0.05, 0.1], chest: [0.25, 0, 0], footL: [0.08, 0.26, 0.38, -0.05, 0], footR: [-0.14, 0.42, 0.12, 0.3, -0.1], handL: [0.36, 0.95, -0.05], dirL: [0.4, -0.6, 0.4], palmL: [-0.3, -0.8, 0], handR: [-0.42, 1.12, 0.2], dirR: [-0.6, 0, 0.7], palmR: [0, -1, 0] })],
  [0.86, pose({ hips: [0, 0.76, -0.04], hipR: [0.3, 0, 0], chest: [0.45, 0, 0], footL: [0.11, ANKLE, 0.16, 0, 0.1], footR: [-0.11, 0.15, -0.16, 0.6, -0.1], handL: [0.32, 0.85, 0.2], dirL: [0.2, -0.6, 0.7], palmL: [-0.3, -0.8, 0] })],
  [1, STAND],
]
const MANTLE = [
  [0, pose({ hips: [0, 0.94, 0.02], hipR: [-0.02, 0, 0], chest: [-0.05, 0, 0], head: [-0.4, 0, 0], footL: [0.1, 0.12, 0.02, 0.5, 0], footR: [-0.1, 0.14, -0.04, 0.6, 0] })],
  [0.26, pose({ hips: [0, 0.96, 0.04], hipR: [0.05, 0, 0], chest: [0.1, 0, 0], head: [-0.2, 0, 0], footL: [0.1, 0.32, 0.22, -0.1, 0], footR: [-0.1, 0.12, 0.02, 0.7, 0], kneeL: [0.5, 0.3, 1] })],
  [0.52, pose({ hips: [0, 0.86, 0.02], hipR: [0.5, 0, 0], chest: [0.95, 0, 0], head: [0.25, 0, 0], footL: [0.12, 0.05, 0.04, 0.8, 0], footR: [-0.14, 0.24, 0.2, 0.25, -0.1], kneeR: [-0.6, 0.6, 1] })],
  [0.76, pose({ hips: [0, 0.6, -0.04], hipR: [0.6, 0, 0], chest: [0.95, 0, 0], head: [0.35, 0, 0], footL: [0.12, 0.13, -0.26, 0.8, 0], footR: [-0.13, ANKLE, 0.18, 0, -0.1], kneeR: [-0.35, 0.3, 1], handL: [0.2, 0.42, 0.28], dirL: [0, -0.7, 0.7], palmL: [0, -0.7, -0.6] })],
  [1, STAND],
]
const TUCK = pose({ hips: [0, 0.3, -0.24], hipR: [0.75, 0, 0], chest: [1.5, 0, 0], head: [2.35, 0, 0], footL: [0.1, 0.14, 0.02, 0.35, 0], kneeL: [0.35, 0.6, 1], handL: [0.17, 0.3, 0.22], dirL: [-0.4, -0.7, -0.3], palmL: [-0.4, 0.1, -1], elbowL: [1, 0.2, 0.3], curlL: 0.6 })
const ROLL = [
  [0, pose({ hips: [0, 0.72, -0.06], hipR: [0.5, 0, 0], chest: [0.95, 0, 0], head: [0.8, 0, 0], footL: [0.11, ANKLE, 0.16, 0, 0], footR: [-0.11, 0.16, -0.22, 0.7, 0], handL: [0.2, 0.34, 0.5], dirL: [-0.2, -0.6, 0.8], palmL: [0, -0.9, 0.4], elbowL: [1, 0.2, -0.2], curlL: 0.1 })],
  [0.24, TUCK], [0.72, TUCK],
  [0.88, CROUCH], [1, STAND],
]
const GUARD = { handL: [0.1, 1.28, 0.34], dirL: [-0.15, 0.75, 0.6], palmL: [-0.8, -0.1, -0.35], elbowL: [0.5, -1, 0], curlL: 1.4, handR: [-0.13, 1.26, 0.25], dirR: [0.15, 0.75, 0.6], palmR: [0.8, -0.1, -0.35] }
const KICK = [
  [0, pose({ ...GUARD, footL: [0.1, ANKLE, 0.08, 0, 0.3], footR: [-0.1, ANKLE, -0.12, 0.2, -0.2] })],
  [0.3, pose({ ...GUARD, hips: [0.04, 0.93, -0.02], hipR: [-0.12, 0.1, 0], chest: [-0.05, 0.1, 0], footL: [0.08, ANKLE, 0.02, 0, 0.5], footR: [-0.08, 0.62, 0.2, 0.3, 0], kneeR: [-0.1, 0.8, 1] })],
  [0.48, pose({ ...GUARD, hips: [0.04, 0.93, 0.05], hipR: [-0.42, 0.2, 0], chest: [-0.36, -0.05, 0], head: [0.05, 0, 0], footL: [0.08, ANKLE, 0.0, 0, 0.7], footR: [-0.05, 1.02, 0.8, -0.75, 0], kneeR: [0, 1, 0.3], handR: [-0.34, 1.1, -0.02], dirR: [-0.3, -0.6, 0.6] })],
  [0.58, pose({ ...GUARD, hips: [0.04, 0.93, 0.05], hipR: [-0.4, 0.2, 0], chest: [-0.34, -0.05, 0], head: [0.05, 0, 0], footL: [0.08, ANKLE, 0.0, 0, 0.7], footR: [-0.05, 1.0, 0.79, -0.72, 0], kneeR: [0, 1, 0.3], handR: [-0.34, 1.1, -0.02], dirR: [-0.3, -0.6, 0.6] })],
  [0.78, pose({ ...GUARD, hips: [0.03, 0.93, 0], hipR: [-0.1, 0.1, 0], chest: [0.02, 0, 0], footL: [0.09, ANKLE, 0.02, 0, 0.4], footR: [-0.09, 0.4, 0.22, 0.25, 0] })],
  [1, pose({ ...GUARD, footL: [0.1, ANKLE, 0.08, 0, 0.3], footR: [-0.1, ANKLE, -0.06, 0.1, -0.2] })],
]
const UP_BACK = [
  [0, pose({ hips: [0, 0.12, 0], hipR: [-1.5, 0, 0], chest: [-1.5, 0, 0], head: [-1.2, 0, 0], footL: [0.13, 0.07, 0.86, -1.1, 0.3], handL: [0.34, 0.05, 0.02], dirL: [0.2, 0, 1], palmL: [0, -1, 0], elbowL: [1, 0, -0.2] })],
  [0.36, pose({ hips: [0, 0.125, 0.02], hipR: [-0.55, 0, 0], chest: [-0.1, 0.05, 0], head: [0.1, 0, 0], footL: [0.14, ANKLE, 0.42, 0, 0.2], footR: [-0.14, ANKLE, 0.34, 0, -0.2], kneeL: [0.3, 1, 0.2], handL: [0.3, 0.05, -0.24], dirL: [0.35, -0.2, -0.9], palmL: [0, -1, 0], elbowL: [0.6, 0.2, -1], curlL: 0.1 })],
  [0.6, pose({ hips: [0, 0.38, 0.06], hipR: [0.5, 0, 0], chest: [0.9, 0.05, 0], head: [0.35, 0, 0], footL: [0.13, ANKLE, 0.24, 0, 0.2], footR: [-0.14, ANKLE, 0.12, 0.1, -0.2], kneeL: [0.4, 0.3, 1], handL: [0.2, 0.42, 0.42], dirL: [-0.2, -0.5, 0.8], palmL: [0, -1, 0], elbowL: [1, 0.2, -0.3], handR: [-0.32, 0.1, 0.02], dirR: [-0.3, -0.7, 0.2], palmR: [0, -0.8, 0.5], curlR: 0.1 })],
  [0.82, pose({ hips: [0, 0.75, 0], hipR: [0.35, 0, 0], chest: [0.5, 0, 0], head: [0.1, 0, 0], footL: [0.12, ANKLE, 0.1, 0, 0.2], footR: [-0.12, 0.1, -0.02, 0.15, -0.2], handL: [0.22, 0.68, 0.22], dirL: [0, -0.8, 0.5], palmL: [-0.6, -0.5, -0.4] })],
  [1, STAND],
]
const UP_FRONT = [
  [0, pose({ hips: [0, 0.115, -0.02], hipR: [1.52, 0, 0], chest: [1.45, 0, 0], head: [1.1, 0.5, 0], footL: [0.12, 0.1, -0.86, 1.35, 0], kneeL: [0.1, -1, 0], handL: [0.3, 0.035, 0.36], dirL: [0.1, 0, 1], palmL: [0, -1, 0], elbowL: [1, 0.7, -0.4], curlL: 0.05 })],
  [0.32, pose({ hips: [0, 0.34, -0.14], hipR: [1.3, 0, 0], chest: [1.0, 0, 0], head: [0.55, 0, 0], footL: [0.12, 0.13, -0.72, 1.15, 0], kneeL: [0.1, -1, 0.3], handL: [0.24, 0.035, 0.32], dirL: [0.05, 0, 1], palmL: [0, -1, 0], elbowL: [1, 0.2, -0.6], curlL: 0.05 })],
  [0.58, pose({ hips: [0, 0.52, -0.12], hipR: [0.7, 0, 0], chest: [0.75, 0, 0], head: [0.25, 0, 0], footL: [0.12, 0.13, -0.46, 1.0, 0], footR: [-0.13, ANKLE, 0.14, 0, -0.1], kneeL: [0.1, -0.6, 1], kneeR: [-0.3, 0.3, 1], handL: [0.24, 0.32, 0.26], dirL: [0, -0.7, 0.6], palmL: [-0.3, -0.8, -0.3], handR: [-0.14, 0.54, 0.24], dirR: [0.1, -0.4, 0.9], palmR: [0, -1, -0.2], elbowR: [-1, 0.2, -0.3] })],
  [0.82, pose({ hips: [0, 0.78, -0.04], hipR: [0.35, 0, 0], chest: [0.45, 0, 0], head: [0.1, 0, 0], footL: [0.11, 0.14, -0.14, 0.45, 0.1], footR: [-0.12, ANKLE, 0.08, 0, -0.15], handL: [0.24, 0.72, 0.2], dirL: [0, -0.8, 0.5], palmL: [-0.6, -0.5, -0.4] })],
  [1, STAND],
]

export const SHOTS = {
  vault: { dur: 0.68, keys: VAULT }, mantle: { dur: 1, keys: MANTLE }, roll: { dur: 0.74, keys: ROLL }, kick: { dur: 0.6, keys: KICK },
  upBack: { dur: 1.45, keys: UP_BACK }, upFront: { dur: 1.3, keys: UP_FRONT },
}
export const rollAngle = (u) => TAU * (0.28 * smooth(0.06, 0.3, u) + 0.72 * smooth(0.16, 0.86, u))
