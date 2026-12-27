// The sound of touching. Listens to physics/contacts.js and picks, for every pair of materials, what is heard: energy sets
// loudness and layer (light, middle, heavy), size the pitch, the softness of the other side how bright it is. Dragging and
// rolling are held and follow the speed. A pile-up stays a pile-up: the loudest are heard, the rest is let go.
import { MATERIALS } from '../physics/materials.js'
import { ACTIONS, MATTER as SOUNDS } from './matter.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const R = Math.random
// what is left when a family cannot do something
const ELSE = { break: ['crumple', 'crack', 'heavy', 'hit'], shatter: ['break', 'crumple', 'heavy', 'hit'], crumple: ['break', 'heavy', 'hit'], topple: ['heavy', 'hit'], crack: ['hit'], heavy: ['hit'], scrape: ['slide'], slide: ['scrape'], roll: ['slide', 'scrape'], bits: [], touch: ['hit'], hit: ['touch'] }
// who is heard when two hard things rub
const RING = { car: 9, pipe: 8, sheet: 7, metal: 6, glass: 5, plastic: 4, wood: 3, stone: 2, concrete: 1, asphalt: 0 }
const SOFT = (fam) => (fam === 'pipe' || fam === 'car' ? 0.05 : MATERIALS[fam]?.soft ?? 0.3)
const REF = { touch: 0.22, hit: 0.5, heavy: 1.1, crack: 0.5, break: 0.9, shatter: 0.8, crumple: 0.7, topple: 1, bits: 0.6, scrape: 0.8, slide: 0.8, roll: 0.6 }
export const has = (fam, act) => { const l = ACTIONS[fam]; if (!l) return null; if (l.includes(act)) return act; for (const q of ELSE[act] || []) if (l.includes(q)) return q; return null }

// loudness at the source, 0 to about 1.2, from the energy lost in joules
export const loudOf = (E) => (E <= 0 ? 0 : E < 100 ? 0.07 * Math.pow(E, 0.35) : Math.min(1.25, 0.351 * Math.pow(E / 100, 0.16)))
// from the change of speed of a car, m/s
export const crashOf = (dv) => (dv < 1.2 ? 'tap' : dv < 4 ? 'bump' : dv < 8.8 ? 'hit' : dv < 15.5 ? 'crash' : 'wreck')

// material and shape to family: long thin metal is a pipe, metal that weighs little for its size is a sheet round air
const seen = new WeakMap()
export function familyOf(mat, body) {
  const f = MATERIALS[mat]?.sound || 'concrete'
  if (!body) return f
  if (body.car && (f === 'sheet' || f === 'metal' || f === 'plastic')) return 'car'
  if (f !== 'metal' && f !== 'sheet') return f
  let s = seen.get(body)
  if (s === undefined) {
    const h = [body.hx || 0, body.hy || 0, body.hz || 0].sort((a, b) => b - a), vol = 8 * h[0] * h[1] * h[2]
    s = !vol ? '' : h[0] > h[1] * 5 ? 'pipe' : body.mass / vol < 900 ? 'sheet' : 'metal'
    seen.set(body, s)
  }
  return s || f
}
const massOf = (e, body) => body?.mass || body?.car?.def?.mass || (e.speed > 0.1 ? (2 * e.energy) / (e.speed * e.speed) : 1)
// the same wall always answers a little different from the next one
const spot = (p) => { const h = Math.sin(Math.floor(p.x / 3) * 12.9898 + Math.floor(p.z / 3) * 78.233) * 43758.5453; return 0.95 + (h - Math.floor(h)) * 0.1 }
const pitchOf = (act, size, p) => (size > 0 ? clamp(Math.pow((REF[act] || 0.6) / size, 0.42), 0.55, 1.8) : spot(p))
// how much of the brightness is left with something soft on the other side, and in a slow blow
const cutOf = (soft, speed) => (500 + 19500 * Math.pow(1 - soft, 2.2)) * (0.35 + 0.65 * Math.min(1, speed / 4))

const bottomed = (e) => e.matA === 'rubber' && !!e.a?.car && !e.b && e.kind !== 'splash' && e.normal.y > 0.6

// one contact to a list of [name, loudness 0..1.25, pitch, cut-off Hz, delay]. Pure, so that it can be tested by table.
export function voicesFor(e, out = []) {
  out.length = 0
  const A = e.a, B = e.b, fa = familyOf(e.matA, A), fb = familyOf(e.matB, B)
  const add = (fam, act, loud, size, cut = 20000, delay = 0, bend = 1) => { const q = has(fam, act); if (q && loud > 0.008) out.push([`${fam}/${q}`, loud, clamp(pitchOf(q, size, e.pos) * bend, 0.45, 2.1), cut, delay]) }
  const L = loudOf(e.energy)
  // a spring at its end, told as the tyre against the ground: the thump is the car's, the ground gives a little
  if (bottomed(e)) { const l = clamp(0.08 + e.speed * 0.05, 0.2, 0.5); out.push(['car/stop', l, heavy(A.car) * (A.car.kind === 'bike' ? 1.25 : 1), 20000, 0]); add(fb, e.speed > 5 ? 'heavy' : 'hit', l * 0.5, 0); return out }
  if (e.kind === 'splash') {
    const big = Math.max(e.sizeA, 0.2) * Math.max(0.5, e.speed), loud = Math.max(L, clamp(0.05 * big, 0.05, 1.1))
    add('water', big > 6 ? 'heavy' : big > 1.2 ? 'hit' : 'touch', loud, clamp(e.sizeA, 0.2, 5))
    return out
  }
  if (e.kind === 'break' || e.kind === 'shatter' || e.kind === 'crumple' || e.kind === 'topple') {
    // the thing itself, then its pieces on the ground; a car that gives way is heard in its own layers
    const fam = fa === 'car' ? (e.kind === 'shatter' ? 'glass' : 'sheet') : fa, size = e.sizeA || 0.6
    const loud = Math.max(L, clamp(0.3 * Math.sqrt(size), 0.12, 0.8))
    add(fam, e.kind, loud, size)
    if (e.kind !== 'topple' && e.kind !== 'crumple' && has(fam, 'bits')) add(fam, 'bits', loud * 0.5, size, 20000, 0.28 + R() * 0.3)
    if (e.kind === 'topple' && !B) add(fb, L > 0.4 ? 'heavy' : 'hit', loud * 0.45, 0, cutOf(SOFT(fam), 3))
    return out
  }
  if (fa === 'car' || fb === 'car') return crash(e, fa, fb, add, out)
  const m = massOf(e, A), tier = e.kind === 'touch' || e.energy < 0.6 ? 'touch' : e.energy > 150 && m > 6 ? 'heavy' : 'hit'
  // the ground answers less than the thing that lands, unless it is the softer of the two
  const sa = SOFT(fa), sb = SOFT(fb), wa = 1 - 0.45 * sa, wb = B ? 1 - 0.45 * sb : sb > 0.5 ? 0.85 : 0.5
  if (fb === 'water') { add('water', tier, L, e.sizeA); return out }
  add(fa, tier, L * wa, e.sizeA, cutOf(sb, e.speed))
  // two of the same stuff and size give one sound
  if (fa !== fb || !B) add(fb, tier, L * wb * (fa === fb ? 0.6 : 1), B ? e.sizeB : 0, cutOf(sa, e.speed))
  if (tier === 'heavy' && e.speed > 7 && L > 0.4) add(sb < 0.5 && fb !== 'water' ? fb : fa, 'bits', L * 0.3, 0, 20000, 0.12 + R() * 0.12)
  return out
}

const heavy = (car) => clamp(Math.pow(1500 / (car?.def?.mass || 1500), 0.17), 0.68, 1.4)
function crash(e, fa, fb, add, out) {
  const flip = fa !== 'car', car = (flip ? e.b : e.a)?.car, other = flip ? e.a : e.b, fo = flip ? fa : fb, dv = Math.max(flip ? e.dvB : e.dvA, 0)
  const two = car?.kind === 'bike' || car?.def?.kind === 'bike', boat = car?.kind === 'boat' || car?.def?.kind === 'boat'
  // a light thing hardly moves a car, but is heard on its panels all the same
  // leaning on something is no knock
  if (e.kind === 'touch' && dv < 0.35 && !other?.actor) return out
  const act = crashOf(dv), k = heavy(car), loud = Math.max({ tap: 0.12 + dv * 0.12, bump: 0.3 + dv * 0.09, hit: 0.42 + dv * 0.05, crash: 0.6 + dv * 0.035, wreck: 1.15 }[act], Math.min(0.5, loudOf(e.energy) * 0.8))
  const q = car?.quat, up = q ? 1 - 2 * (q.x * q.x + q.z * q.z) : 1, floor = !other && Math.abs(e.normal.y) > 0.65
  const say = (name, l, p, cut, delay = 0) => out.push([name, l, clamp(p, 0.45, 2.1), cut, delay])
  if (fo === 'water') { add('water', dv > 2 ? 'heavy' : 'hit', Math.min(1, 0.35 + dv * 0.08), 3); return out }
  if (boat) say(dv > 3 ? 'plastic/break' : 'plastic/heavy', loud, k * 0.72, cutOf(SOFT(fo), dv + 2))
  else if (two) say(dv > 1.6 ? 'car/frame' : 'pipe/touch', loud, 1, cutOf(SOFT(fo), dv + 2))
  else if (floor) say(up > 0.4 ? 'car/under' : dv > 1.2 ? 'car/roof' : 'car/tap', loud, k, cutOf(SOFT(fo) * 0.6, dv + 2))
  else say('car/' + act, loud, k, cutOf(SOFT(fo) * 0.7, dv + 2))
  if (other?.car) { if (dv > 0.9) say(dv > 6 ? 'car/hit' : 'car/bump', loud * 0.55, heavy(other.car) * 1.12, 20000, 0.012) } else if (other?.actor) add('flesh', dv > 0.4 || e.speed > 5 ? 'heavy' : 'hit', Math.max(0.25, loudOf(e.energy) * 0.8), 1.6)
  else add(fo, dv > 2.5 ? 'heavy' : 'hit', loud * (floor ? 0.4 : 0.65), other ? (flip ? e.sizeA : e.sizeB) : 0, cutOf(0.05, dv + 2))
  // lamps, trim and hub caps come down after a hard one
  if (!boat && !floor && dv > 6) { add('plastic', 'bits', loud * 0.32, 0, 20000, 0.2 + R() * 0.2); if (dv > 10) add('sheet', 'bits', loud * 0.3, 0, 20000, 0.55 + R() * 0.3) }
  return out
}

// [name, loudness, pitch] of something dragged or rolled, or null
export function heldFor(e) {
  const fa = familyOf(e.matA, e.a), fb = familyOf(e.matB, e.b), sa = SOFT(fa), sb = SOFT(fb), v = Math.max(e.slide, e.kind === 'roll' ? e.speed : 0)
  let fam, act
  if (e.kind === 'roll') { const q = has(fa, 'roll'); if (!q) return null; if (sb > 0.6 && sa < 0.6 && has(fb, 'roll')) { fam = fb; act = has(fb, 'roll') } else { fam = fa; act = q } }
  // soft ground is heard more than what slides over it, a soft thing more than hard ground
  else if (sb > 0.55 && sa <= sb && fa !== 'car') { fam = fb; act = 'slide' } else if (sa > 0.55) { fam = fa; act = 'slide' }
  else if (sb > 0.55) { fam = fb; act = 'slide' } else { fam = (RING[fa] ?? 0) >= (RING[fb] ?? 0) ? fa : fb; act = e.impulse * 60 < 60 ? 'slide' : 'scrape' }
  act = has(fam, act)
  if (!act) return null
  const size = fam === fa ? e.sizeA : e.sizeB, watt = e.impulse * 60 * v
  return [`${fam}/${act}`, clamp(0.045 * Math.pow(Math.max(0, watt), 0.28), 0, 0.95), clamp((0.68 + 0.48 * Math.min(1.7, v / 5)) * Math.sqrt(pitchOf(act, size, e.pos)), 0.4, 2)]
}

const PAIR = 0.11, BODY = 0.045, RATE = { low: 9, medium: 13, high: 16 }, BURST = 7, FRAME = 4, HELD = 6
// a rub fades once nothing is told for FADE seconds and lets go of its voice after GONE: jolting along a wall is one sound
const FADE = 0.07, GONE = 0.4
export class Impacts {
  // play(name, options): game.audio.play. ears(): { x, y, z }. quality(): name of the graphics preset
  // mine(): the vehicle the player sits in; its springs are heard through carlife.js
  constructor({ play, ears, quality = () => 'high', mine = () => null }) {
    this.mine = mine; this.play = play; this.ears = ears; this.quality = quality
    this.t = 0; this.left = BURST; this.queue = []; this.pool = []; this.pairs = new Map(); this.bodies = new Map(); this.held = new Map()
    this.shards = []; this.tmp = []; this.stats = { heard: 0, played: 0, dropped: 0, held: 0 }; this.recent = 0; this.log = null; this.said = new Map()
    this.hear = this.hear.bind(this)
  }

  hear(e) {
    this.stats.heard++
    const p = this.ears(), d = Math.hypot(e.pos.x - p.x, e.pos.y - p.y, e.pos.z - p.z)
    if (d > 260) return
    if (e.held) return this._hold(e, d)
    if (bottomed(e) && e.a.car === this.mine()) return
    if (e.kind === 'shatter' && e.pos) { this.shards.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, t: this.t }); if (this.shards.length > 12) this.shards.shift() }
    const list = voicesFor(e, this.tmp)
    if (!list.length) return
    let top = 0
    for (const v of list) if (v[1] > top) top = v[1]
    // the same pair, and the same body, only again after a moment or when it is clearly harder
    const give = e.kind === 'break' || e.kind === 'shatter' || e.kind === 'crumple' ? 'b' : 'h', key = e.id + give, was = this.pairs.get(key)
    // things that lie against each other and tremble grow quiet: the wait gets longer with every knock that is no harder
    if (was) { if (this.t - was.t > 1.2) was.n = 0; if (this.t - was.t < PAIR * (1 + was.n * 0.8) && top < was.top * 1.6) { this.stats.dropped++; return } was.n = top > was.top * 1.3 ? 0 : Math.min(12, was.n + 1) }
    const body = e.a && e.a.id + give, w2 = body && this.bodies.get(body)
    if (w2 && this.t - w2.t < BODY && top < w2.top * 1.6) { this.stats.dropped++; return }
    if (was) { was.t = this.t; was.top = top } else this.pairs.set(key, { t: this.t, top, n: 0 })
    if (body) { if (w2) { w2.t = this.t; w2.top = top } else this.bodies.set(body, { t: this.t, top }) }
    for (const [name, loud, pitch, cut, delay] of list) {
      const s = SOUNDS[name], near = loud * (s.ref / (s.ref + Math.max(0, d - s.ref) * 1.15))
      if (d > s.max || near < 0.004) continue
      const q = this.pool.pop() || { pos: { x: 0, y: 0, z: 0 } }
      q.name = name; q.loud = loud; q.near = near; q.pitch = pitch; q.cut = cut; q.delay = delay; q.main = loud === top; q.pos.x = e.pos.x; q.pos.y = e.pos.y; q.pos.z = e.pos.z
      this.queue.push(q)
    }
  }

  _hold(e, d) {
    if (d > 90) return
    const h = heldFor(e)
    if (!h) return
    let o = this.held.get(e.id)
    if (o && o.name !== h[0] && this.t - o.since > 0.25) { o.s?.stop?.(); o.s = null; o.name = h[0]; o.since = this.t }
    if (!o) {
      if (h[1] < 0.02) return
      if (this.held.size >= HELD) { let w = null; for (const x of this.held.values()) if (!w || x.loud < w.loud) w = x; if (w.loud >= h[1]) return; w.s?.stop?.(); this.held.delete(w.id) }
      o = { id: e.id, name: h[0], since: this.t, pos: { x: 0, y: 0, z: 0 }, loud: 0, pitch: h[2], s: null }
      this.held.set(e.id, o); this.stats.held++
    }
    o.seen = this.t; o.want = h[1]; o.wantP = h[2]; o.pos.x = e.pos.x; o.pos.y = e.pos.y; o.pos.z = e.pos.z
  }

  update(dt) {
    this.t += dt
    this.left = Math.min(BURST, this.left + dt * (RATE[this.quality()] || RATE.high))
    this.recent = Math.max(0, this.recent - dt * 3)
    if (this.queue.length) {
      const Q = this.queue
      // what has just been said counts for less, so that a pile-up is more than one noise over and over
      for (const q of Q) { const s = this.said.get(q.name); q.rank = q.near * (s !== undefined && this.t - s < 0.45 ? 0.45 : 1) }
      if (Q.length > 1) Q.sort((a, b) => b.rank - a.rank)
      let n = 0
      for (const q of Q) {
        // out of breath: only what stands out from what is sounding already
        const ok = n < FRAME && (this.left >= 1 || (q.near > this.recent * 1.25 && q.main))
        if (ok) { n++; this.left = Math.max(0, this.left - (q.main ? 1 : 0.6)); if (q.near > this.recent) this.recent = q.near; this._say(q) } else this.stats.dropped++
        this.pool.push(q)
      }
      Q.length = 0
    }
    for (const [id, o] of this.held) {
      const gap = this.t - o.seen
      if (gap > GONE) { o.s?.stop?.(); this.held.delete(id); continue }
      if (gap > FADE) o.want = 0
      const k = Math.min(1, dt * (gap > FADE ? 22 : 14))
      o.loud += (o.want - o.loud) * k; o.pitch += (o.wantP - o.pitch) * k
      const volume = clamp(o.loud / SOUNDS[o.name].level, 0.001, 1)
      if (o.s) o.s.set?.({ volume, pitch: o.pitch }); else { o.s = this.play(o.name, { loop: true, key: 'rub:' + id, pos: o.pos, volume, pitch: o.pitch }); this.log?.push([this.t, o.name, volume, o.pitch]) }
    }
    if ((this.tidy = (this.tidy || 0) + dt) > 4) { this.tidy = 0; for (const m of [this.pairs, this.bodies]) for (const [k, v] of m) if (this.t - v.t > 2) m.delete(k) }
  }

  _say(q) {
    const volume = clamp((q.loud * (0.92 + R() * 0.16)) / SOUNDS[q.name].level, 0.03, 1), pitch = q.pitch * (0.97 + R() * 0.06)
    this.stats.played++; this.said.set(q.name, this.t)
    this.log?.push([this.t, q.name, volume, pitch])
    this.play(q.name, { pos: { x: q.pos.x, y: q.pos.y, z: q.pos.z }, volume, pitch, cut: q.cut, delay: q.delay })
  }

  // broken glass that lies here
  glassAt(p) { for (const s of this.shards) if (this.t - s.t < 90 && Math.abs(s.x - p.x) < 1.4 && Math.abs(s.z - p.z) < 1.4 && Math.abs(s.y - p.y) < 2.5) return true; return false }

  stop() { for (const o of this.held.values()) o.s?.stop?.(); this.held.clear(); this.queue.length = 0; this.pairs.clear(); this.bodies.clear(); this.shards.length = 0 }
}
