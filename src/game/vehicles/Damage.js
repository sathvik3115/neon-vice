// Damage of one vehicle: what is hit gives way, part by part (src/physics/injury.js), and this shows it: dents, glass,
// lamps, tyres, hanging and lost parts, leaks, smoke, fire. Blows come from the contacts of the physics and from nowhere
// else (`listen` below). The machine that simulates the vehicle decides; `pack` travels to the others, who only show it.
// `hp` (1000 = whole) stays the one number for others: how much is left of the vehicle as a whole.
import * as THREE from 'three'
import { setCarDamage, repairCar, carHitDetail, carSmokePoint, detachCarPart, detachCarWheel, disposeCarPart, carParts, carBending } from '../../vehicles/CarModels.js'
import { Injury, specFor } from '../../physics/injury.js'
import { contacts } from '../../physics/contacts.js'
import { t } from '../../ui/i18n.js'
import { Holes } from './Holes.js'

export const ZONES = ['front', 'rear', 'left', 'right', 'roof']
const GLASS = ['windscreen', 'rear', 'left', 'right'], LAMPS = ['hl', 'hr', 'tl', 'tr']
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const R = Math.random
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _det = {}, _out = {}
export const SMOKE = 400, OVERHEAT = 260
const LAST = 6                 // seconds of clear warning before a burning tank goes up
const SPAN = 0.12              // one crash: what lands within this time counts as one blow

export class Damage {
  constructor(v) {
    this.v = v
    this.game = v.game
    this.holes = null
    this.inj = new Injury(specFor(v.def))
    this.drive = this.inj.drive
    this.clear()
    this.seq = 0; this.sent = 0
  }

  clear() {
    this.inj.reset()
    this.gone = 0; this.loose = 0
    this.fire = 0; this.fireAll = 0; this.boom = false; this.spark = 0; this.over = 0
    this.coolant = 1; this.dirty = false; this.burnt = false
    this.flat = 0; this.pull = 0
    this.waiting = false
    this.off = 0; this.offW = 0          // parts and wheels taken off this machine's model
    this.sum = 0; this.done = 0; this.sumT = -9
  }

  // ---- as others know it: five zones, bits for tyres and lamps
  get z() { return this.inj.zone }
  get glass() { return this.inj.glass }
  get lamps() { return this.inj.lamps } set lamps(b) { this.inj.lamps = b }
  get tyres() { const y = this.inj.tyre; return y[0] | y[1] << 1 | y[2] << 2 | y[3] << 3 }
  get wheelsOff() { const y = this.inj.off; return y[0] | y[1] << 1 | y[2] << 2 | y[3] << 3 }
  get dead() { return this.inj.dead }
  get heat() { return 0 }
  get any() { return this.gone > 0 || this.loose > 0 || this.burnt || this.inj.any }
  changed() { this.seq++; this.dirty = true; this._tyres() }
  _tyres() {
    this.inj.act()
    let n = 0
    for (let i = 0; i < 4; i++) if (this.inj.tyre[i] || this.inj.off[i]) n++
    this.flat = n; this.pull = this.drive.pull
  }

  // ---- what happens to it -------------------------------------------------------------
  // a blow at a world point that changed the speed of the body by `dv` m/s along `push` (world, unit length). Pieces of one
  // crash that follow each other within a moment are one blow: only what goes beyond the part already counted hurts.
  impact(point, dv, push = null, by = null) {
    const v = this.v, now = this.game.time
    if (v.wrecked || !(dv > 0)) return 0
    if (now - this.sumT > SPAN) this.sum = this.done = 0
    this.sumT = now
    this.sum += dv
    const before = this.done, all = this.sum
    if (all < 1.5 || all < before * 1.06 + 0.2) return 0
    this.done = all
    _q.copy(v.quat).invert()
    _p.copy(point).sub(v.pos).applyQuaternion(_q)
    if (push) _n.copy(push).applyQuaternion(_q); else this._side(_p, _n)
    // in slow pieces a crash must not count more than in one
    const I = this.inj, panes = I.glass[0] + I.glass[1] + I.glass[2] + I.glass[3], o = I.blow(_p.x, _p.y, _p.z, _n.x, _n.y, _n.z, Math.max(1.51, before ? Math.sqrt(all * all - before * before) : all), v.hp / 1000, _out)
    if (!o.stage) return 0
    if (by) v.lastHitBy = by
    v.hp = Math.max(1, v.hp - o.hp)
    this._show(o, _p, panes)
    if (I.dead || v.hp <= 1) this._die(o.hard)
    if (!this.fire && R() < I.risk(o.hard)) this.spark = 1.5 + R() * 9
    this.changed()
    return o.hp
  }

  // the way a blow at this place of the outline pushes, when nobody can tell
  _side(p, n) {
    const d = this.v.def, x = p.x / (d.bodyWidth / 2), z = p.z / (d.length / 2), y = p.y / d.height
    if (y > 0.95 && Math.abs(x) < 0.9 && Math.abs(z) < 0.7) return n.set(0, -1, 0)
    if (y < 0.12 && Math.abs(x) < 0.8 && Math.abs(z) < 0.8) return n.set(0, 1, 0)
    return Math.abs(z) + 0.12 >= Math.abs(x) ? n.set(0, 0, -Math.sign(z) || -1) : n.set(-Math.sign(x) || -1, 0, 0)
  }

  // lamps, glass, doors and lids of the side that was struck
  _show(o, p, panes) {
    const v = this.v, z = this.z, dv = o.hard, hard = dv > 9.5, at = o.zone, k = ZONES.indexOf(at), side = p.x > 0 ? 'l' : 'r'
    if (k === 0 || k === 1) {
      const base = k ? 2 : 0, now = Math.max(z[k], z[5 + base + (p.x > 0 ? 0 : 1)] * 0.8)
      if (dv > 2.6) this.lamps |= (Math.abs(p.x) < v.def.width * 0.16 ? (dv > 6 ? 3 : 0) : p.x > 0 ? 1 : 2) << base
      if (now > 0.55) this.lamps |= 3 << base
      this._glass(k, now > 0.62 ? 2 : now > 0.3 ? 1 : 0)
      const lid = this._part(k ? 'boot' : 'bonnet')
      if (dv > 5 && R() < 0.2 + (dv - 5) * 0.12) this._hang(lid)
      if (hard && R() < (dv - 9) * 0.09) this._lose(lid)
      if (dv > 13 && !k && R() < 0.5) this._hang(this._part('door_f' + side))
    } else if (k === 2 || k === 3) {
      const now = z[k], s = k === 2 ? 'l' : 'r', rear = this._part('door_r' + s), door = p.z < -0.35 && rear >= 0 ? rear : this._part('door_f' + s)
      this._glass(k, now > 0.5 ? 2 : now > 0.24 ? 1 : 0)
      if (now > 0.12 && p.z > 0.2) this.inj.mirrors |= k === 2 ? 1 : 2
      if (dv > 5 && R() < 0.15 + (dv - 5) * 0.12) this._hang(door)
      if (hard && R() < (dv - 9) * 0.1) this._lose(door)
    } else if (k === 4 && this.glass[0] + this.glass[1] + this.glass[2] + this.glass[3] > panes) this._shatter(true)      // once, when they go
    // a part that already hangs loose does not take much more
    if (dv > 6) for (let i = 0; i < v.def.partNames.length; i++) if (this.loose & (1 << i) && R() < 0.12 + dv * 0.02) this._lose(i)
    if (o.burst >= 0) this._sound('tyreBurst', {})
  }

  // a bullet that struck the body at a local point; power about 1 for a pistol
  shot(local, power = 1) {
    const v = this.v, d = carHitDetail(v.vis, local, _det)
    if (d.tyre >= 0) { if (R() < 0.5 + power * 0.3) this.burst(d.tyre); return d }
    let news = false
    if (d.lamp) { const b = 1 << LAMPS.indexOf(d.lamp); if (!(this.lamps & b)) { this.lamps |= b; news = true; this._shatter(false) } }
    if (d.glass) { const i = GLASS.indexOf(d.glass); if (this.glass[i] < 2) { this._glass(i, this.glass[i] + (R() < 0.6 * power ? 1 : this.glass[i] ? 0 : 1)); news = true } } else if (!d.lamp) {
      const part = this.inj.shot(local.x, local.y, local.z, power)
      if (part) news = true
      if (part === 'tank' && !this.fire && this.inj.tank > 0.5 && R() < 0.05 * power) this.ignite()
      if (this.inj.dead) this._die(0)
    }
    if (news) this.changed()
    return d
  }

  // shots, blows by hand and blasts, as a number (Vehicle.damage). Returns true when this blew it up
  wear(amount) {
    const v = this.v
    // whoever keeps shooting at a burning car brings the end nearer: about 675 more, however long it would have burnt
    if (this.fire) { this.boom = true; this.fire = Math.max(0.05, this.fire - amount * this.fireAll / 675); return false }
    v.hp -= amount * v.def.tough
    if (v.hp > 0) return false
    if (amount > 600) return true
    v.hp = 1
    this.over += amount
    this._die(0)
    // riddled: every further hit may set it alight, in the end one does
    if (R() < 0.3 + this.over / 260) this.ignite(20 + R() * 12)
    return false
  }

  // the engine has had it
  _die(hard) {
    const v = this.v, was = this.inj.dead && this.told
    this.inj.engine = 1; this.told = true
    v.hp = Math.min(v.hp, 120)
    this.changed()
    if (was) return
    if (hard > 12 && R() < 0.12) this.spark = 3 + R() * 10
    this.game.events.emit('engineDead', { vehicle: v, by: v.lastHitBy || null })
    if (v.driver && v.driver === this.game.player) this.game.ui?.hud?.notify(t('veh.dead'), 'warn')
  }

  blast(amount) {
    const I = this.inj
    for (let i = 0; i < 5; i++) this.z[i] = clamp(this.z[i] + amount * (0.35 + R() * 0.5))
    for (const p of ['radiator', 'steering', 'brakes']) I[p] = clamp(I[p] + amount * R() * 0.5)
    if (amount > 0.35) for (let i = 0; i < 4; i++) this._glass(i, amount > 0.6 ? 2 : 1)
    this.changed()
  }

  burst(i) {
    if (i < 0 || i >= (this.v.def.kind === 'bike' ? 2 : 4) || !this.v.def.wheels) return
    // a motorcycle has its wheels at places 0 and 2, others know them as 0 and 1
    if (!this.inj.flat(this.v.def.kind === 'bike' ? i * 2 : i)) return
    this._sound('tyreBurst', {})
    this.changed()
  }

  _part(name) { return this.v.def.partNames.indexOf(name) }
  _glass(i, s) { if (s <= this.glass[i]) return; this.glass[i] = s; this._shatter(s > 1) }
  _hang(i) { if (i >= 0 && !(this.gone & (1 << i))) this.loose |= 1 << i }
  _lose(i) { if (i >= 0) { this.gone |= 1 << i; this.loose &= ~(1 << i) } }
  // a pane or a lamp of this car gives way: told like every other breaking (audio/impacts.js plays it)
  _shatter(big) { contacts.emit({ kind: 'shatter', a: this.v.motion?.rb || null, matA: 'glass', matB: 'sheet', pos: this.v.pos, speed: big ? 7 : 4, impulse: big ? 40 : 6, energy: big ? 220 : 25, dvA: 0, sizeA: big ? 1.1 : 0.25 }) }
  _sound(name, o) { this.game.audio?.play(name, { pos: this.v.pos, ...o }) }

  // ---- engine -------------------------------------------------------------------------
  // how much of the engine is left, 0..1
  get power() {
    const hp = this.v.hp, I = this.inj
    if (I.dead) return 0
    const worn = Math.min(1 - 0.72 * Math.pow(I.engine, 1.3), hp > SMOKE ? 1 : clamp(0.42 + 0.58 * hp / SMOKE))
    return (this.fire ? 0.3 : 1) * worn * (worn < 0.72 && Math.sin(this.game.time * 23) > 0.75 ? 0.15 : 1)
  }

  // sets it alight. Without a number: 20 to 60 seconds, and not every burning car explodes
  ignite(seconds = 0) {
    const v = this.v
    if (this.fire || v.wrecked || v.sunk) return
    this.fire = this.fireAll = seconds || 20 + R() * 40
    this.boom = !!seconds || R() < 0.35 + 0.5 * Math.min(1, v.fuel * 1.4)
    this.spark = 0
    this.seq++
    this.game.vehicles.onFire(v)
  }

  // on the simulating machine
  engine(dt, throttle) {
    const v = this.v, I = this.inj
    if (v.wrecked || v.sunk) { this.fire = this.spark = 0; return }
    if (this.fire > 0) {
      if (this.fire > this.fireAll) { this.fireAll = this.fire; this.boom = true }      // lit by somebody else (jobs, missions)
      const was = this.fire
      this.fire -= dt
      v.hp = Math.min(v.hp, 60)
      if (this.boom && was > LAST && this.fire <= LAST) this.game.vehicles.onFire(v, true)
      if (this.fire <= 0) { this.fire = 0; if (this.boom) v.explode(); else v.burnOut() }
      return
    }
    if (this.fireAll) { this.fireAll = 0; this.boom = false }      // put out
    if (this.spark > 0 && (this.spark -= dt) <= 0) { this.ignite(); return }
    // leaks: water gone in two minutes from a torn radiator, fuel slower
    if (I.radiator > 0.12 && this.coolant > 0) this.coolant = Math.max(0, this.coolant - dt * I.radiator / 110)
    if (I.tank > 0.25 && v.fuel > 0) v.fuel = Math.max(0, v.fuel - dt * I.tank * 0.004)
  }
  // the engine boiled over: it is never quite the same, and one day it seizes
  boiled() {
    const I = this.inj
    I.engine = clamp(I.engine + 0.12 + (1 - this.coolant) * 0.14)
    if (I.dead) { this._die(0); if (R() < 0.15) this.spark = 2 + R() * 6 } else this.changed()
  }

  // ---- showing it ---------------------------------------------------------------------
  // rebuilding a dented body costs milliseconds: Vehicles spreads these calls over frames
  apply() {
    const v = this.v, z = this.z, L = this.lamps, I = this.inj, two = v.def.kind === 'bike'
    this.dirty = false
    const T = two ? [I.tyre[0], I.tyre[2]] : I.tyre
    setCarDamage(v.vis, {
      front: z[0], rear: z[1], left: z[2], right: z[3], roof: z[4], fl: z[5], fr: z[6], rl: z[7], rr: z[8], burnt: this.burnt,
      glass: { windscreen: this.glass[0], rear: this.glass[1], left: this.glass[2], right: this.glass[3] },
      lamps: { hl: !!(L & 1), hr: !!(L & 2), tl: !!(L & 4), tr: !!(L & 8) }, tyres: T.map(Boolean), wheelsOff: [0, 1, 2, 3].map((i) => !!(this.offW & 1 << i)),      // those already taken off
    })
    v.rebase()
    if (carBending(v.vis)) this.waiting = true; else this._parts()
  }

  // the new shape has arrived: what came off can fly now
  bent() { if (carBending(this.v.vis)) return; this.waiting = false; this._parts() }

  _parts() {
    const v = this.v, names = v.def.partNames
    for (let i = 0; i < names.length; i++) {
      const b = 1 << i
      if (!(this.gone & b) || this.off & b) continue
      this.off |= b
      if (carParts(v.vis).includes(names[i])) this._fly(detachCarPart, names[i], names[i][0] === 'd' ? 24 : 16, 'sheet')
    }
    const W = this.wheelsOff
    if (W & ~this.offW) for (let i = 0; i < 4; i++) if (W & ~this.offW & (1 << i)) { this.offW |= 1 << i; this._fly(detachCarWheel, WHEELS[i], v.def.heavy ? 90 : 19, 'rubber', true) }
  }
  // off the car and into the world, where the solver has it (game/vehicles/Debris.js)
  _fly(take, name, mass, mat, round = false) {
    const v = this.v
    v.vis.position.copy(v.pos); v.vis.quaternion.copy(v.quat)
    const m = take(v.vis, name)
    if (!m) return
    _w.copy(m.position).sub(v.pos).setY(0).normalize()
    _v.copy(v.vel).multiplyScalar(0.85).addScaledVector(_w, 1.2 + R() * 2); _v.y = Math.max(0, v.vel.y) + 1 + R() * 1.6 + (this.burnt ? 5 : 0)
    if (this.quiet) { disposeCarPart(m); return }      // it came off long ago, somewhere else
    if (!round) contacts.emit({ kind: 'break', a: v.motion?.rb || null, matA: 'sheet', matB: 'sheet', pos: m.position, speed: 6, impulse: mass * 6, energy: 180, dvA: 0, sizeA: 1.1 })
    this.game.vehicles.debris.add(m, _v, { mass, mat, round, car: v })
  }

  // marks belong to the body, which leans and sinks on its springs and tyres
  mark(local, normal) {
    const m = this.v._model
    _p.copy(local).sub(m.position).applyQuaternion(_q.copy(m.quaternion).invert()).multiplyScalar(1 / m.scale.y)
    _w.copy(normal).applyQuaternion(_q)
    ;(this.holes ||= new Holes(m)).add(_p, _w, 1 / m.scale.y)
  }
  smokePoint(out) { return carSmokePoint(this.v.vis, out).applyQuaternion(this.v.quat).add(this.v.pos) }

  repair() {
    repairCar(this.v.vis)
    this.clear()
    this.told = false
    this.holes?.clear()
    this.seq++
    this.v.rebase()
  }

  // a garage may do one job at a time: 'engine' 'radiator' 'tank' 'gearbox' 'steering' 'brakes' 'wheels' 'body'
  get worn() {
    const I = this.inj, l = {}
    for (const p of ['engine', 'radiator', 'tank', 'gearbox', 'steering', 'brakes']) if (I[p] > 0.04) l[p] = I[p]
    const w = I.susp.reduce((s, u, i) => s + u * 0.5 + I.tyre[i] * 0.4 + Math.abs(I.bent[i]) * 0.3 + I.off[i], 0) / 2
    if (w > 0.02) l.wheels = clamp(w)
    const b = clamp((I.zone.reduce((s, x) => s + x, 0) + I.glass.reduce((s, x) => s + x, 0) * 0.15) / 3 + (this.gone ? 0.3 : 0) + (this.loose ? 0.1 : 0) + (I.lamps ? 0.05 : 0))
    if (b > 0.01) l.body = b
    return l
  }
  mend(what) {
    const v = this.v, l = this.worn, all = Object.values(l).reduce((s, x) => s + x, 0), share = all ? (l[what] || 0) / all : 1
    const S = [this.gone, this.loose]
    this.inj.mend(what)
    if (what === 'radiator') { this.coolant = 1; v.boiled = false; v.temp = Math.min(v.temp, 0.4) }
    if (what === 'engine') { this.told = false; this.over = 0; v.hp = Math.max(v.hp, 420) }
    if (what === 'body') { this.gone = this.loose = 0; this.holes?.clear() }
    v.hp = Object.keys(this.worn).length ? Math.max(v.hp, Math.min(1000, v.hp + (1000 - v.hp) * share)) : Math.max(1000, v.hp)
    if ((what === 'body' && S[0]) || (what === 'wheels' && this.offW)) { repairCar(v.vis); this.off = this.offW = 0 }
    this.changed()
  }

  // whatever has to go on needs a car that drives: an engine that turns, four wheels
  limp() { const I = this.inj; if (I.engine > 0.6) I.engine = 0.6; I.off.fill(0); this.told = false; this.spark = 0; this.v.hp = Math.max(this.v.hp, 260); this.changed() }
  // wear that goes away by itself, for drivers of the game who must stay in it; k: share of a part
  ease(k) { const I = this.inj; for (const p of ['engine', 'radiator', 'tank', 'gearbox', 'steering', 'brakes']) I[p] = Math.max(0, I[p] - k); for (let i = 0; i < 4; i++) { I.susp[i] = Math.max(0, I.susp[i] - k); I.bent[i] *= 1 - k; if (I.tyre[i] && R() < k) I.tyre[i] = 0 } this._tyres() }

  // ---- on the wire ----------------------------------------------------------------------
  pack() { return [...this.inj.pack(), this.gone, this.loose, this.burnt ? 1 : 0] }

  unpack(a, quiet = false) {
    const wasGone = this.gone, wasOff = this.wheelsOff, g = this.glass.reduce((s, x) => s + x, 0), y = this.tyres, had = this.any, big = this.z.reduce((s, x) => s + x, 0)
    const i = this.inj.unpack(a)
    this.gone = a[i]; this.loose = a[i + 1]; this.burnt = !!a[i + 2]
    // something is whole again that was not: the model starts anew
    if (wasGone & ~this.gone || wasOff & ~this.wheelsOff || (had && this.z.reduce((s, x) => s + x, 0) < big - 0.1)) { repairCar(this.v.vis); this.holes?.clear(); this.off = this.offW = 0; this.v.rebase() }
    this.quiet = quiet
    if (!quiet) { if (this.glass.reduce((s, x) => s + x, 0) > g) this._shatter(true); if (this.tyres & ~y) this._sound('tyreBurst', {}) }
    this.dirty = true
    this._tyres()
  }

  dispose() { this.holes?.dispose() }
}
const WHEELS = ['fl', 'fr', 'rl', 'rr']

// The one ear for blows: every hit of a body that is a car, on the machine that simulates that car. Returns how to stop.
export function listen(game) {
  const push = new THREE.Vector3(), at = new THREE.Vector3()
  const one = (e, me, other, dv, sign) => {
    const v = me.car
    if (!v?.dmg || v.wrecked || v.sunk || dv < 0.4 || !game.vehicles.isMine(v)) return
    // a person or a light thing cannot dent it; how much it weighs is in dv already
    push.set(e.normal.x * sign, e.normal.y * sign, e.normal.z * sign); at.set(e.pos.x, e.pos.y, e.pos.z)
    const by = other?.car?.driver || other?.prop?.by || null, was = v.dmg.sum
    const hurt = v.dmg.impact(at, dv, push, by)
    // a landing on both wheels is what a rider's knees are for
    const most = push.y > 0.75 && v.rb.R[4] > 0.6 ? 12 : 6.5
    if (v.kind === 'bike' && v.dmg.sum > most && was <= most) game.vehicles.throwRiders(v, v.dmg.sum)
    return hurt
  }
  return contacts.on((e) => {
    if (e.remote) return
    if (e.a?.car) one(e, e.a, e.b, e.dvA, 1)
    if (e.b?.car) one(e, e.b, e.a, e.dvB, -1)
  }, ['hit'])
}
