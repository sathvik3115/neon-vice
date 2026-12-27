// The one place where touching is told. The physics reports every contact that matters, damage and sound listen; nobody
// makes a noise or takes health because of an impact in any other way.
//
//   const off = contacts.on(fn)                       every event
//   const off = contacts.on(fn, ['hit', 'scrape'])    only these kinds
//
// Event (reused: copy what you keep, never store the object):
//   kind      touch (soft), hit, scrape, roll, break, shatter, crumple, topple, splash
//   a, b      who: a physics body with `.car` (Vehicle), `.prop` (Prop) or `.actor`; b null for the city itself
//   matA matB names in materials.js
//   pos, normal   Vector3-like { x, y, z }; normal points from b to a
//   speed     m/s at which they closed; slide: m/s along the surface
//   impulse   newton seconds along the normal; energy: joules lost there
//   dvA, dvB  change of speed of each because of it, m/s (0 for the city)
//   sizeA, sizeB  largest measure in metres (b null: 0)
//   id        same number for the same pair as long as they keep touching; scrape and roll come again every frame with it
//   held      true for scrape and roll: whoever plays them stops when 0.12 s pass without one
//   remote    true when another machine decided it and sent it here
import { MATERIALS } from './materials.js'

export const KINDS = ['touch', 'hit', 'scrape', 'roll', 'break', 'shatter', 'crumple', 'topple', 'splash']
export const HELD = { scrape: true, roll: true }
const SOFT = 0.9, RUB = 0.7, POOL = 96

const blank = () => ({ kind: 'hit', a: null, b: null, matA: 'metal', matB: 'concrete', pos: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, speed: 0, slide: 0, impulse: 0, energy: 0, dvA: 0, dvB: 0, sizeA: 0, sizeB: 0, id: 0, held: false, remote: false })
const idOf = (a, b) => (a ? a.id : 0) * 65536 + (b ? b.id : 0)

export class Contacts {
  constructor() { this.subs = []; this.pool = Array.from({ length: POOL }, blank); this.n = 0; this.count = {}; this.total = 0; this.lost = 0; this.busy = false; this.hold = false; for (const k of KINDS) this.count[k] = 0 }

  on(fn, kinds = null) {
    const s = { fn, kinds: kinds && new Set(kinds) }
    this.subs = [...this.subs, s]
    return () => { this.subs = this.subs.filter(q => q !== s) }
  }

  // tell one now. Anything left out keeps a sensible value. For breaking, splashing and what other machines sent;
  // plain touching is reported by the solver through `add`.
  emit(o) {
    const e = this._take()
    if (!e) return
    e.kind = o.kind || 'hit'; e.a = o.a || null; e.b = o.b || null
    e.matA = o.matA || e.a?.mat || 'metal'; e.matB = o.matB || e.b?.mat || 'concrete'
    const p = o.pos || e.a || ORIGIN, q = o.normal || UP
    e.pos.x = p.x; e.pos.y = p.y; e.pos.z = p.z; e.normal.x = q.x; e.normal.y = q.y; e.normal.z = q.z
    e.speed = o.speed || 0; e.slide = o.slide || 0; e.impulse = o.impulse || 0
    e.energy = o.energy ?? 0.5 * e.impulse * e.speed
    e.dvA = o.dvA ?? (e.a?.im ? e.impulse * e.a.im : 0); e.dvB = o.dvB ?? (e.b?.im ? e.impulse * e.b.im : 0)
    e.sizeA = o.sizeA ?? sizeOf(e.a); e.sizeB = o.sizeB ?? sizeOf(e.b)
    e.id = o.id || idOf(e.a, e.b); e.held = !!HELD[e.kind]; e.remote = !!o.remote
    if (!this.busy) this.flush()
  }

  // From the solver, during a step: kept until `flush`, when all bodies have their new speeds. The same pair counts once
  // a frame: the hardest blow stays, impulses of its points add up.
  add(a, b, matA, matB, x, y, z, nx, ny, nz, speed, slide, impulse, rolling = false) {
    const id = idOf(a, b), kind = rolling ? 'roll' : speed > SOFT ? 'hit' : slide > RUB ? 'scrape' : 'touch'
    for (let i = 0; i < this.n; i++) {
      const e = this.pool[i]
      if (e.id !== id || e.a !== a || e.held !== !!HELD[kind] || !SAME[e.kind]) continue
      e.impulse += impulse
      if (speed * 4 + slide > e.speed * 4 + e.slide) { e.kind = kind; e.speed = speed; e.slide = slide; e.pos.x = x; e.pos.y = y; e.pos.z = z; e.normal.x = nx; e.normal.y = ny; e.normal.z = nz; e.matB = matB }
      this._sum(e)
      return e
    }
    const e = this._take()
    if (!e) return null
    e.kind = kind; e.a = a; e.b = b; e.matA = matA; e.matB = matB
    e.pos.x = x; e.pos.y = y; e.pos.z = z; e.normal.x = nx; e.normal.y = ny; e.normal.z = nz
    e.speed = speed; e.slide = slide; e.impulse = impulse; e.id = id; e.held = !!HELD[kind]; e.remote = false
    e.sizeA = sizeOf(a); e.sizeB = sizeOf(b)
    this._sum(e)
    return e
  }
  _sum(e) { e.energy = 0.5 * e.impulse * e.speed + (e.held ? 0.3 * e.impulse * e.slide : 0); e.dvA = e.a ? e.impulse * (e.a.im || 0) : 0; e.dvB = e.b ? e.impulse * (e.b.im || 0) : 0 }

  _take() { if (this.n >= POOL) { this.lost++; return null } return this.pool[this.n++] }

  // deliver; a listener may emit more, those go out in the same call
  flush() {
    if (this.busy || this.hold) return      // hold: a step is being worked out, nobody may change bodies now
    this.busy = true
    for (let i = 0; i < this.n; i++) {
      const e = this.pool[i]
      this.count[e.kind]++; this.total++
      for (const s of this.subs) if (!s.kinds || s.kinds.has(e.kind)) { try { s.fn(e) } catch (err) { console.error('[contacts]', err) } }
      e.a = e.b = null
    }
    this.n = 0
    this.busy = false
  }

  reset() { this.n = 0; this.total = 0; this.lost = 0; for (const k of KINDS) this.count[k] = 0 }
}
const SAME = { touch: 1, hit: 1, scrape: 1, roll: 1 }
const ORIGIN = { x: 0, y: 0, z: 0 }, UP = { x: 0, y: 1, z: 0 }
const sizeOf = (b) => (b ? 2 * Math.max(b.hx || 0, b.hy || 0, b.hz || 0) : 0)

// one for the whole game
export const contacts = new Contacts()
export const materialOf = (body) => MATERIALS[body?.mat] || MATERIALS.metal
