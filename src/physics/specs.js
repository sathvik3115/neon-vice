// Arcade before realism: tyres hold about three times what real ones do, steering is quick, brakes are strong, and nobody rolls over
// from steering alone. What makes classes differ is in the table: pace of the steering, how loose the tail is, weight, springs.
// Numbers for driving: what a class of vehicle has in common, and what follows for each one from its mass, size and
// wheelbase in cars.json. Engine power and air drag are worked out so that the time to 100 km/h and the top speed come
// out as cars.json asks (accel in m/s2 when pulling away, topSpeed in m/s).
import { GRAVITY } from './clock.js'

// com height of the centre of mass; hz of the body on its springs; damp share of critical; bar anti-roll as a share of the
// springs; drive front rear all; peak slip angle where a tyre holds best (rad); fall grip lost when sliding; help 0..1 how
// much traction control and yaw help the driver gets; abs; roll height of the roll centre as a share of `com`
// drive and gears are for vehicles whose definition does not say: def.drive, def.gears and def.motor come first
const CLASS = {
  compact: { com: 0.53, hz: 1.45, damp: 0.42, bar: 0.5, drive: 'front', gears: 5, red: 6300, shift: 0.24, peak: 0.13, fall: 0.16, help: 0.8, front: 0.6 },
  sedan:   { com: 0.55, hz: 1.35, damp: 0.42, bar: 0.5, drive: 'rear', gears: 5, red: 6000, shift: 0.26, peak: 0.135, fall: 0.16, help: 0.8, front: 0.54 },
  suv:     { com: 0.7, hz: 1.35, damp: 0.42, bar: 0.6, drive: 'all', gears: 5, red: 5400, shift: 0.3, peak: 0.145, fall: 0.16, help: 0.8, front: 0.54 },
  van:     { com: 0.8, hz: 1.4, damp: 0.42, bar: 0.6, drive: 'rear', gears: 5, red: 4600, shift: 0.34, peak: 0.15, fall: 0.17, help: 0.75, front: 0.52 },
  muscle:  { com: 0.5, hz: 1.5, damp: 0.36, bar: 0.6, drive: 'rear', gears: 5, red: 6200, shift: 0.22, peak: 0.13, fall: 0.2, help: 0.3, front: 0.52, rear: 1.2 },
  sport:   { com: 0.45, hz: 1.75, damp: 0.42, bar: 0.7, drive: 'rear', gears: 6, red: 7600, shift: 0.14, peak: 0.12, fall: 0.17, help: 0.5, front: 0.46, rear: 1.12 },
  hyper:   { com: 0.41, hz: 1.8, damp: 0.46, bar: 0.8, drive: 'all', gears: 6, red: 8400, shift: 0.08, peak: 0.115, fall: 0.18, help: 0.6, front: 0.43 },
  race:    { com: 0.36, hz: 2.1, damp: 0.5, bar: 1, drive: 'rear', gears: 6, red: 9500, shift: 0.05, peak: 0.11, fall: 0.17, help: 0.55, front: 0.44, rear: 1.14, grip: 1.12 },
  classic: { com: 0.6, hz: 1.2, damp: 0.26, bar: 0.35, drive: 'rear', gears: 4, red: 4800, shift: 0.42, peak: 0.16, fall: 0.2, help: 0.55, front: 0.54, abs: false },
  service: { com: 0.6, hz: 1.35, damp: 0.38, bar: 0.6, drive: 'rear', gears: 5, red: 5200, shift: 0.3, peak: 0.145, fall: 0.17, help: 0.8, front: 0.53 },
  truck:   { com: 1.12, hz: 1.35, damp: 0.42, bar: 1.1, drive: 'rear', gears: 6, red: 2700, shift: 0.45, peak: 0.17, fall: 0.18, help: 0.9, front: 0.42, grip: 0.8 },
  bus:     { com: 1.15, hz: 1.2, damp: 0.45, bar: 1.2, drive: 'rear', gears: 6, red: 2500, shift: 0.45, peak: 0.17, fall: 0.18, help: 0.95, front: 0.4, grip: 0.8 },
  bike:    { com: 0.56, hz: 1.7, damp: 0.42, bar: 0, drive: 'rear', gears: 6, red: 10500, shift: 0.12, peak: 0.14, fall: 0.16, help: 0.8, front: 0.5, grip: 1.05 },
}
// rack: how fast the steering goes over when a key is pressed (1/s); spin: the most it turns (rad/s); firm: how directly the nose
// follows; loose: grip the tail loses under full throttle in a bend; most: share of the grip steering asks for
const FEEL = {
  compact: { rack: 7, spin: 2.4, firm: 15, loose: 0 }, sedan: { rack: 6.4, spin: 2.2, firm: 14, loose: 0.03 }, suv: { rack: 5.8, spin: 2, firm: 12, loose: 0.02 },
  van: { rack: 5.4, spin: 1.8, firm: 11, loose: 0.02 }, muscle: { rack: 6.2, spin: 2.3, firm: 11, loose: 0.2 }, sport: { rack: 7.4, spin: 2.5, firm: 16, loose: 0.07 },
  hyper: { rack: 7.6, spin: 2.5, firm: 18, loose: 0.03 }, race: { rack: 8, spin: 2.6, firm: 20, loose: 0.02 }, classic: { rack: 5.4, spin: 2, firm: 10, loose: 0.1 },
  service: { rack: 6.2, spin: 2.1, firm: 13, loose: 0.02 }, truck: { rack: 3.8, spin: 1.4, firm: 9, loose: 0 }, bus: { rack: 3.6, spin: 1.3, firm: 9, loose: 0 }, bike: { rack: 7, spin: 2.1, firm: 14, loose: 0.05 },
}
// a motorcycle leans as if gravity were this much stronger, or it would lie on the road in every bend
export const LEANS = 2.1
const DRIVE = { police: 'all', swat: 'all', ambulance: 'all' }
const lerp = (a, b, k) => a + (b - a) * k

// torque against revs, both as shares of the most
const TORQUE = [[0, 0.5], [0.16, 0.66], [0.35, 0.9], [0.5, 1], [0.72, 0.98], [0.9, 0.88], [1, 0.76], [1.05, 0]]
// an electric motor pulls hardest from standstill, and above a third of its revs with the same power
const ELECTRIC = [[0, 1], [0.32, 1], [0.45, 0.72], [0.65, 0.5], [0.85, 0.38], [1, 0.32], [1.05, 0]]
export function torqueAt(x, electric = false) {
  const T = electric ? ELECTRIC : TORQUE
  if (!(x > 0)) return T[0][1]
  for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return lerp(p, q, (x - a) / (b - a)) }
  return 0
}

export const classOf = (d) => d.kind === 'bike' ? 'bike' : d.kind === 'bus' ? 'bus' : d.kind === 'truck' || d.heavy ? 'truck' : CLASS[d.class] ? d.class : 'sedan'

const cache = new WeakMap()
export function specOf(def) {
  let s = cache.get(def)
  if (!s) cache.set(def, s = make(def))
  return s
}

function make(d) {
  const kind = classOf(d), C = CLASS[kind], m = d.mass, w = d.wheels || {}, quad = kind === 'bike' && (d.quad || d.id === 'quad'), bike = kind === 'bike' && !quad && !w.fl
  const s = { kind, bike, quad, mass: m, r: d.wheelRadius || 0.4, wheelBase: d.wheelBase || 2.6, drive: d.drive || DRIVE[d.id] || C.drive, electric: d.motor === 'electric', help: C.help, rear: C.rear || 1 + 0.06 * C.help, abs: C.abs !== false, peak: C.peak, fall: C.fall, stop: d.stop || 1 }
  const W = d.bodyWidth || d.width, H = d.height, L = d.length
  // tall bodies carry their weight higher, but never beyond what still stands on its wheels
  s.com = quad ? 0.44 : kind === 'truck' || kind === 'bus' ? Math.min(1.3, Math.max(0.95, H * 0.35)) : Math.min(H * 0.46, C.com * (kind === 'classic' && H > 1.9 ? 1.35 : 1))
  const z0 = w.fl ? (w.fl[2] + w.rl[2]) / 2 : w.f ? (w.f[2] + w.r[2]) / 2 : 0
  s.comZ = z0 + (C.front - 0.5) * s.wheelBase
  const qx = W / 2 - 0.16
  s.feet = quad && w.f ? [[qx, 0, w.f[2]], [-qx, 0, w.f[2]], [qx, 0, w.r[2]], [-qx, 0, w.r[2]]] : w.fl ? [w.fl, w.fr, w.rl, w.rr] : w.f ? [[0, 0, w.f[2]], [0, 0, w.r[2]]] : d.feet
  s.n = s.feet.length
  s.track = quad ? qx * 2 : d.track || 0
  s.inertia = bike ? [m * (L * L * 0.7 + 1) / 12, m * (L * L * 0.7) / 12, m * 0.11] : [m * (L * L * 0.85 + H * H) / 12, m * (L * L * 0.85 + W * W) / 12, m * (W * W + H * H) / 11]

  // springs by the load of each corner
  const om = C.hz * Math.PI * 2
  s.sag = GRAVITY / (om * om)
  s.droop = Math.min(0.16, s.sag * 1.15); s.bump = d.heavy ? 0.13 : bike ? 0.12 : kind === 'suv' ? 0.14 : kind === 'sport' || kind === 'hyper' || kind === 'race' ? 0.07 : 0.1
  s.load = s.feet.map((f) => { const front = f[2] > z0, share = front ? C.front : 1 - C.front; return m * GRAVITY * share / (bike ? 1 : 2) })
  s.k = s.load.map(l => l / s.sag); s.c = s.load.map(l => 2 * C.damp * om * l / GRAVITY); s.bar = s.k.map(k => k * C.bar)

  s.mu = (2.75 + 0.55 * (d.grip || 0.75)) * (C.grip || 1)
  Object.assign(s, FEEL[kind])
  // side forces and brakes reach the body close below its centre of mass: it leans and dives a little, but tyres alone cannot tip it
  s.roll = bike ? s.com * (1 - 1 / LEANS) : s.com - Math.min(s.com * 0.62, (s.track || 1.4) / 2 / s.mu / 1.45)
  s.dive = bike ? s.com * 0.62 : s.com - Math.min(s.com * 0.7, s.wheelBase / 2 / s.mu / 1.5)
  s.brakes = (kind === 'truck' || kind === 'bus' ? 1.35 : bike ? 1.75 : 1.95) * Math.sqrt(d.stop || 1)      // g
  s.down = kind === 'race' ? 2.2 : kind === 'hyper' ? 0.9 : kind === 'sport' ? 0.45 : 0       // newton per (m/s)2 of downforce

  // gearbox: speed at the red line in each gear, first to last in even steps
  const n = s.gears = d.gears || C.gears, last = d.topSpeed * 1.06, v1 = n > 1 ? d.topSpeed * ([0.6, 0.42, 0.33, 0.28][n - 2] || 0.24) : last
  s.red = C.red * (d.class === 'bike' && m < 130 ? 0.8 : 1); s.shift = Math.min(0.24, C.shift * 0.7); s.idle = s.electric ? 0 : C.red < 3000 ? 550 : C.red > 9000 ? 1300 : 850
  s.top = Array.from({ length: n }, (_, i) => v1 * Math.pow(last / v1, i / Math.max(1, n - 1)))
  s.ratio = s.top.map(v => s.red * Math.PI / 30 * s.r / v)
  s.back = s.ratio[0] * 0.95
  s.driven = s.feet.map(f => s.drive === 'all' || (f[2] > z0) === (s.drive === 'front'))
  s.nd = s.driven.filter(Boolean).length
  s.wheelI = 0.5 * (bike || quad ? Math.min(11, m * 0.06) : d.heavy ? 70 : 19) * s.r * s.r
  s.flyI = bike || quad ? 0.003 * Math.min(1, m / 180) ** 3 : d.heavy ? 0.5 : 0.045

  // torque and drag: a short run in one dimension, repeated until it fits
  const a0 = (d.accel || 5) * 1.2, vm = d.topSpeed || 40, to = Math.min(27.8, vm * 0.75)
  let want = 0
  for (let v = 0, dv = to / 200; v < to; v += dv) want += dv / (a0 * (1 - Math.pow(v / vm, 1.6)))
  s.want = want; s.wantTo = to
  // first gear may ask for more than the tyres hold (traction control sees to that), but not for silly amounts
  s.most = Math.max(0.6, 1.2 * 0.38 * W * H); s.vmax = vm
  let hi = s.mu * s.rear * m * GRAVITY * Math.min(1, share(s) * (s.drive === 'front' ? 0.9 : 1.15)) * s.r / s.ratio[0] * (s.help < 0.4 ? 1.5 : bike ? 3.4 : 1.9), lo = hi * 0.05
  for (let k = 0; k < 26; k++) { s.torque = (lo + hi) / 2; drag(s, vm); if (sprint(s, to) > want) lo = s.torque; else hi = s.torque }
  drag(s, vm)
  hull(s, d, W, H, L)
  return s
}

function drag(s, vm) {
  const g = s.gears - 1, f = s.torque * torqueAt(vm / s.top[g], s.electric) * s.ratio[g] / s.r
  s.drag = Math.min(s.most, Math.max(0.12, (f - 0.013 * s.mass * GRAVITY) / (vm * vm)))
}
// how much still pulls while the gear changes: enough that nobody is thrown forward
export const SHIFTING = 0.55
// share of the weight on the driven wheels
const share = (s) => s.driven.reduce((a, on, i) => a + (on ? s.load[i] : 0), 0) / (s.mass * GRAVITY)
// seconds from standing to `to`, with grip and gear changes
export function sprint(s, to) {
  const h = 1 / 60
  let v = 0, t = 0, g = 0, cut = 0
  const part = share(s)
  let a = 0
  while (v < to && t < 60) {
    const x = Math.max(v / s.top[g], g || s.electric ? 0 : 0.42)
    let f = (cut > 0 ? SHIFTING : 1) * s.torque * torqueAt(x, s.electric) * s.ratio[g] / s.r
    const shift = a * (s.com - s.dive) / s.wheelBase / GRAVITY * (s.drive === 'all' ? 0 : s.drive === 'front' ? -1 : 1)
    f = Math.min(f, s.mu * (s.drive === 'front' ? 1 : s.rear) * s.mass * GRAVITY * Math.max(0.1, part + shift))
    a = (f - s.drag * v * v) / s.mass - 0.013 * GRAVITY
    v = Math.max(0, v + a * h); t += h; cut -= h
    if (cut <= 0 && g < s.gears - 1 && v > s.top[g] * 0.95) { g++; cut = s.shift }
  }
  return t
}

// what touches the world: balls in the corners, bars between them (solver.js, _hull), and one box for other cars and things
function hull(s, d, W, H, L) {
  const box = s.kind === 'truck' || s.kind === 'bus' || s.kind === 'van' || d.service && H > 2, cy = s.com, cz = s.comZ
  const low = s.clear = s.bike ? 0.2 : Math.max(0.16, Math.min(0.42, s.r * (d.heavy ? 0.8 : 0.52)))
  const B = [], add = (x, y, z, r) => { B.push(x, y - cy, z - cz, r) }
  if (s.bike) {
    // wheels, bars and saddle: lying on its side it rests on pegs and handlebar
    const r = 0.13, x = Math.max(0.12, W / 2 - r - 0.08)
    for (const z of [L / 2 - 0.3, -L / 2 + 0.3]) add(0, low + r, z, r)
    for (const q of [x, -x]) add(q, Math.min(H, 1.05) - r, L * 0.16, r)
    for (const q of [0.13, -0.13]) add(q, 0.42, -L * 0.06, 0.1)
    add(0, Math.min(H, 1) - r - 0.12, -L * 0.3, r)
    s.hull = { balls: B, bars: [0, 1] }
  } else {
    const r = Math.min(0.3, W * 0.16), x = W / 2 - r, z = L / 2 - r, y = low + r, rx = (box ? W / 2 : W * 0.4) - r, ry = H - r, zf = box ? L / 2 - r - 0.1 : L * 0.1, zr = box ? -L / 2 + r : -L * 0.3
    add(x, y, z, r); add(-x, y, z, r); add(x, y, -z, r); add(-x, y, -z, r)
    add(rx, ry, zf, r); add(-rx, ry, zf, r); add(rx, ry, zr, r); add(-rx, ry, zr, r)
    s.hull = { balls: B, bars: [0, 1, 2, 3, 0, 2, 1, 3, 4, 6, 5, 7, 4, 5, 6, 7, 0, 4, 1, 5, 2, 6, 3, 7] }
  }
  s.box = [W / 2, (H - low) / 2, L / 2]
  s.off = [0, (H + low) / 2 - cy, -cz]
  s.edge = box || s.bike ? 0 : 0.76       // bonnet and boot are this much of half the height lower than the roof
}
