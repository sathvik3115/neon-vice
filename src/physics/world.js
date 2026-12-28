// The physics of the game: one clock and one solver for cars and loose things. `game.physics`.
// Vehicles hand over their bodies every frame (game/Vehicles.js); loose things register themselves as `things`:
//   { step(h, run), near(body, out), extra(body, solver), wake(body, contact) }; `run(h)` is the solver's own step
import * as THREE from 'three'
import { Clock } from './clock.js'
import { contacts } from './contacts.js'
import { Solver } from './solver.js'

const _box = new THREE.Box3()
const MOST = { car: 460, thing: 220 }, LIMIT = 6000       // to begin with; a list that is full grows: a piece left out could be the road itself

export class Physics {
  constructor(game) {
    this.game = game
    this.clock = new Clock(); this.contacts = contacts
    this.solver = new Solver(this, { contacts })
    this.things = null
    this.sleepers = []          // cars that stand still; filled by Vehicles every frame
    this.free = { car: [], thing: [] }
    this.ms = 0; this.worst = 0; this.over = 0
    this._run = (h) => this.solver.step(h)
    this.clock.add({ order: 0, step: (h) => this._step(h) })
    this._tri = { intersectsBounds: (q) => q.intersectsBox(_box), intersectsTriangle: (t, index) => this._take(t, index) }
    // standing furniture is solid for people; cars meet the thing itself, which can give way (nv-peds)
    this._into = (c) => { if (!c.props && !(c.standing && this._b.car)) { this._c = c; c.bvh.shapecast(this._tri) } }
  }

  update(dt) {
    const t0 = performance.now()
    contacts.hold = true
    try { this.clock.update(dt) } finally { contacts.hold = false }
    contacts.flush()
    const ms = performance.now() - t0
    this.ms += (ms - this.ms) * 0.05; this.worst = Math.max(ms, this.worst * 0.995)
  }

  _step(h) {
    if (this.things) this.things.step(h, this._run); else if (this.solver.cars.length) this._run(h)
  }

  // ---- what the solver asks ----
  // triangles of the city round a body, with the surface of each
  fetch(b, x0, y0, z0, x1, y1, z1) {
    const kind = b.car ? 'car' : 'thing', first = MOST[kind]
    if (!b.tri) { const s = this.free[kind].pop(); b.tri = s ? s[0] : new Float32Array(first * 12); b.ts = s ? s[1] : new Uint8Array(first) }
    _box.min.set(x0, y0, z0); _box.max.set(x1, y1, z1)
    this._b = b; this._n = 0; this._most = b.ts.length
    this.game.world.forEachCollider(_box, this._into)
    b.nt = this._n
    if (this._n >= LIMIT) this.over++
  }
  _take(t, index) {
    let n = this._n
    if (n >= this._most) {
      if (n >= LIMIT) return true
      const b = this._b, tri = new Float32Array(n * 24), ts = new Uint8Array(n * 2); tri.set(b.tri); ts.set(b.ts); b.tri = tri; b.ts = ts; this._most = n * 2
    }
    const p = t.a, q = t.b, r = t.c, a = _box.min, b = _box.max
    if (p.y < a.y && q.y < a.y && r.y < a.y || p.y > b.y && q.y > b.y && r.y > b.y || p.x < a.x && q.x < a.x && r.x < a.x || p.x > b.x && q.x > b.x && r.x > b.x || p.z < a.z && q.z < a.z && r.z < a.z || p.z > b.z && q.z > b.z && r.z > b.z) return false
    const at = this._c.index[index * 3]
    if (this._c.fix?.[at]) return false      // a post or a fence that can give way: it is in the list of things
    const ux = q.x - p.x, uy = q.y - p.y, uz = q.z - p.z, vx = r.x - p.x, vy = r.y - p.y, vz = r.z - p.z
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (l < 1e-8) return false
    const T = this._b.tri, o = n * 12, c = this._c
    T[o] = p.x; T[o + 1] = p.y; T[o + 2] = p.z; T[o + 3] = q.x; T[o + 4] = q.y; T[o + 5] = q.z; T[o + 6] = r.x; T[o + 7] = r.y; T[o + 8] = r.z; T[o + 9] = nx / l; T[o + 10] = ny / l; T[o + 11] = nz / l
    this._b.ts[n] = c.surf ? c.surf[at] : 0
    this._n = n + 1
    return false
  }
  // the triangles of a body that rests are given back
  release(b) { if (!b.tri) return; this.free[b.car ? 'car' : 'thing'].push([b.tri, b.ts]); b.tri = b.ts = null; b.nt = 0; b.cx0 = 1; b.cx1 = 0 }

  near(b, out) {
    // cars on rails keep to their line: parked ones beside it are not their business
    if (!b.fixed) for (const s of this.sleepers) if (s !== b && Math.abs(s.gx - b.gx) < s.rad + b.rad && Math.abs(s.gz - b.gz) < s.rad + b.rad) out.push(s)
    this.things?.near?.(b, out)
  }
  extra(b, solver) { this.things?.extra?.(b, solver) }
  wake(b, c) { if (b.car) this.rouse(b); else this.things?.wake?.(b, c) }
  // a car standing still, or moved along its rails, is about to be run into: it becomes a body like any other now
  stir(b, a) {
    const V = a.V, W = b.V, r = Math.abs(V[0] - W[0]) + Math.abs(V[2] - W[2]) + Math.abs(V[1] - W[1])
    if (r > 0.3 && a.im * 40 < 1) this.rouse(b)
  }
  rouse(b) {
    if (!b.car.onTouched?.()) return
    const i = this.sleepers.indexOf(b)
    if (i >= 0) this.sleepers.splice(i, 1)
    if (!this.solver.cars.includes(b)) { this.solver.cars.push(b); this.solver.all.push(b) }
  }

  stats() { const S = this.solver; return { ms: +this.ms.toFixed(3), worst: +this.worst.toFixed(2), cars: S.cars.length, things: S.awake.length, sleeping: this.sleepers.length, contacts: S.n, steps: this.clock.steps, over: this.over } }
}
