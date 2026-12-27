// A small world without a browser for the physics tests: triangles, the real solver, the real car numbers.
import { readFileSync } from 'node:fs'
import { Solver, Body } from '../../src/physics/solver.js'
import { Car } from '../../src/physics/car.js'
import { specOf } from '../../src/physics/specs.js'
import { Contacts } from '../../src/physics/contacts.js'
import { CAR_SCALE } from '../../src/game/Scale.js'
import { STEP } from '../../src/physics/clock.js'

// CARS=<path to another cars.json> tries the vehicles of another folder
export const CARS = JSON.parse(readFileSync(process.env.CARS || new URL('../../public/cars/cars.json', import.meta.url)))
// the definition as the game has it: everything 1.2 times larger than the file (game/Scale.js, scaleDef in CarModels.js), then
// game/vehicles/kinds.js. tools/physics/ingame.mjs `same` compares these numbers with those of the running game
const LENGTHS = ['length', 'width', 'bodyWidth', 'height', 'wheelRadius', 'wheelRadiusRear', 'wheelBase', 'track', 'doorSide', 'engine', 'seats', 'waterline', 'draught', 'rotorRadius', 'tailRotor', 'mainRotor', 'propeller', 'bed', 'hull', 'skidHeight', 'deck', 'headlight', 'handlebar', 'pegs', 'ladder', 'spotlight', 'tailRotorRadius'], scaled = (v) => (Array.isArray(v) ? v.map(scaled) : v * CAR_SCALE)
export const defOf = (id) => {
  const raw = CARS.find(q => q.id === id), d = { ...raw, kind: raw.kind || 'car' }
  for (const f of LENGTHS) if (d[f] !== undefined) d[f] = scaled(d[f])
  if (raw.wheels) d.wheels = Object.fromEntries(Object.entries(raw.wheels).map(([n, v]) => [n, scaled(v)]))
  d.heavy = d.kind === 'truck' || d.kind === 'bus' || d.mass > 3000 && d.kind === 'car'
  d.bodyWidth ??= d.width; d.wheelRadius ||= 0.4
  const w = d.wheels
  if (w?.f) { d.wheelBase = w.f[2] - w.r[2]; d.track = 0.3; d.feet = [[0.15, 0, w.f[2]], [-0.15, 0, w.f[2]], [0.15, 0, w.r[2]], [-0.15, 0, w.r[2]]] }
  d.stop = d.kind === 'bus' ? 0.8 : d.kind === 'truck' ? 0.85 : 1
  return d
}
export const DEG = Math.PI / 180, STEPS = 60

export class Lab {
  constructor({ gravity } = {}) {
    this.t = []; this.surf = []; this.cars = []; this.sleepers = []; this.time = 0; this.sea = -1e6; this.contacts = new Contacts(); this.events = []
    this.contacts.on(e => { if (e.kind !== 'touch') this.events.push({ t: this.time, kind: e.kind, speed: e.speed, slide: e.slide, impulse: e.impulse, dvA: e.dvA, dvB: e.dvB, matA: e.matA, matB: e.matB, a: e.a, b: e.b, n: [e.normal.x, e.normal.y, e.normal.z], p: [e.pos.x, e.pos.y, e.pos.z], id: e.id }) })
    this.solver = new Solver({ fetch: (b, ...q) => this.fetch(b, ...q), near: (b, out) => { for (const s of this.sleepers) if (s !== b && s.asleep) out.push(s) }, stir: (b) => this.wake(b), wake: (b) => this.wake(b) }, { gravity, contacts: this.contacts }); this.solver.water = this.sea
  }
  wake(b) { this.sleepers = this.sleepers.filter(q => q !== b); b.asleep = false; if (b.car) { if (!this.solver.cars.includes(b)) this.solver.cars.push(b); b.keep() } else { b.asleep = true; this.solver.add(b) } }
  tri(a, b, c, s = 1) {
    const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n)
    this.t.push([...a, ...b, ...c, ...n.map(q => q / l)]); this.surf.push(s); return this
  }
  quad(a, b, c, d, s) { return this.tri(a, b, c, s).tri(a, c, d, s) }
  // flat floor, optionally in many small tiles as in the city
  floor(x0, z0, x1, z1, y = 0, s = 1, n = 1) { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, c = z0 + (z1 - z0) * j / n, d = z0 + (z1 - z0) * (j + 1) / n; this.quad([a, y, c], [a, y, d], [b, y, d], [b, y, c], s) } return this }
  // a plane tilted along z by `deg`, rising with +z
  slope(deg, len = 200, s = 1) { const k = Math.tan(deg * DEG); return this.quad([-60, -len * k, -len], [-60, len * k, len], [60, len * k, len], [60, -len * k, -len], s) }
  box(x, y, z, w, h, d, s = 0) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h
    return this.quad([a, y, c], [b, y, c], [b, t, c], [a, t, c], s).quad([a, y, e], [a, t, e], [b, t, e], [b, y, e], s).quad([a, y, c], [a, t, c], [a, t, e], [a, y, e], s).quad([b, y, c], [b, y, e], [b, t, e], [b, t, c], s).quad([a, t, c], [b, t, c], [b, t, e], [a, t, e], s)
  }
  fetch(b, x0, y0, z0, x1, y1, z1) {
    b.tri ||= new Float32Array(400 * 12); b.ts ||= new Uint8Array(400)
    let n = 0
    this.t.forEach((q, i) => {
      if (Math.max(q[0], q[3], q[6]) < x0 || Math.min(q[0], q[3], q[6]) > x1 || Math.max(q[1], q[4], q[7]) < y0 || Math.min(q[1], q[4], q[7]) > y1 || Math.max(q[2], q[5], q[8]) < z0 || Math.min(q[2], q[5], q[8]) > z1 || n >= 400) return
      b.tri.set(q, n * 12); b.ts[n++] = this.surf[i]
    })
    b.nt = n
  }
  car(id, x = 0, y = 0, z = 0, yaw = 0, over = {}) {
    const def = { ...defOf(id), ...over }, c = new Car(specOf(def))
    c.def = def; c.id = id; c.body.car = c; c.solver = this.solver; c.sea = this.sea; c.ctl = { throttle: 0, steer: 0, handbrake: false }
    c.put(x, y, z, yaw); this.solver.cars.push(c.body); this.cars.push(c)
    return c
  }
  thing(o, x, y, z, yaw = 0) { const b = new Body(o); b.place(x, y, z, yaw); b.prop = { K: {} }; this.solver.add(b); return b }
  step(n = 1, each) { for (let i = 0; i < n; i++) { this.contacts.hold = true; this.solver.step(STEP); this.contacts.hold = false; this.contacts.flush(); this.time += STEP; if (each?.(i) === false) return i + 1 } return n }
  run(seconds, each) { return this.step(Math.round(seconds * STEPS), each) }
}
export const pos = (c) => c.foot({ x: c.body.x, y: c.body.y, z: c.body.z, qx: c.body.qx, qy: c.body.qy, qz: c.body.qz, qw: c.body.qw }, {})
export const upright = (c) => c.body.R[4]
export const yawOf = (c) => Math.atan2(c.body.R[2], c.body.R[8])
export const speedOf = (b) => Math.hypot(b.vx, b.vy, b.vz)
export const f = (n, d = 2) => +(+n).toFixed(d)
