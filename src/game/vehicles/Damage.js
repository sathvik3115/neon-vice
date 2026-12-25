// Damage of one vehicle: dents by zone, glass, lamps, tyres, hanging and lost parts, engine heat and fire.
// The machine that simulates the vehicle decides; `pack` travels to the others, who only show it.
import * as THREE from 'three'
import { setCarDamage, repairCar, carImpactZone, carHitDetail, carSmokePoint, detachCarPart, carParts, carBending } from '../../vehicles/CarModels.js'
import { Holes } from './Holes.js'

export const ZONES = ['front', 'rear', 'left', 'right', 'roof']
const GLASS = ['windscreen', 'rear', 'left', 'right'], LAMPS = ['hl', 'hr', 'tl', 'tr']
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _det = {}
export const SMOKE = 400, OVERHEAT = 260, FUSE = 7.5

export class Damage {
  constructor(v) {
    this.v = v
    this.game = v.game
    this.holes = null
    this.clear()
    this.seq = 0; this.sent = 0
  }

  clear() {
    this.z = [0, 0, 0, 0, 0]; this.glass = [0, 0, 0, 0]
    this.lamps = 0; this.tyres = 0; this.gone = 0; this.loose = 0
    this.heat = 0; this.fire = 0; this.dirty = false; this.burnt = false
    this.flat = 0; this.pull = 0
    this.waiting = false
    this.off = 0          // parts taken off this machine's model
  }

  get any() { return this.lamps || this.tyres || this.gone || this.loose || this.burnt || this.z.some(Boolean) || this.glass.some(Boolean) }
  changed() { this.seq++; this.dirty = true; this._tyres() }

  _tyres() {
    let n = 0, pull = 0
    const two = this.v.def.kind === 'bike'
    for (let i = 0; i < 4; i++) if (this.tyres & (1 << i)) { n++; if (!two) pull += (i % 2 ? -1 : 1) * (i < 2 ? 1 : 0.4) }
    this.flat = n; this.pull = pull
  }

  // ---- what happens to it -------------------------------------------------------------
  // a blow at a world point; `dv` is the change of speed in m/s
  impact(point, dv) {
    const v = this.v
    if (dv < 2.4 || v.wrecked) return
    _p.copy(point).sub(v.pos).applyQuaternion(_q.copy(v.quat).invert())
    const zone = carImpactZone(v.vis, _p), k = ZONES.indexOf(zone)
    const add = Math.pow(clamp((dv - 2) / 21, 0, 1.4), 1.25) * (v.def.heavy ? 0.55 : 1) + 0.02
    const was = this.z[k], now = this.z[k] = clamp(was + add * (1 - was * 0.45))
    const hard = dv > 7
    if (k < 2) {
      // the lamp on the side that was hit goes first
      const base = k ? 2 : 0, side = Math.abs(_p.x) < v.def.width * 0.16 ? 3 : _p.x > 0 ? 1 : 2
      if (dv > 4.5) this.lamps |= side << base
      if (now > 0.5) this.lamps |= 3 << base
      this._glass(k, now > 0.72 ? 2 : now > 0.3 ? 1 : 0)
      const lid = this._part(k ? 'boot' : 'bonnet')
      if (now > 0.3 && Math.random() < 0.35 + add) this._hang(lid)
      if (now > 0.62 && hard && Math.random() < 0.5) this._lose(lid)
      if (now > 0.8 && !k) { const s = _p.x > 0 ? 'l' : 'r'; if (Math.random() < 0.5) this._hang(this._part('door_f' + s)) }
    } else if (k < 4) {
      this._glass(k, now > 0.55 ? 2 : now > 0.22 ? 1 : 0)
      const s = k === 2 ? 'l' : 'r', rear = this._part('door_r' + s), door = _p.z < -0.35 && rear >= 0 ? rear : this._part('door_f' + s)
      if (now > 0.28 && Math.random() < 0.3 + add) this._hang(door)
      if (now > 0.6 && hard && Math.random() < 0.55) this._lose(door)
    } else for (let i = 0; i < 4; i++) this._glass(i, now > 0.5 ? 2 : 1)
    // a part that already hangs loose does not take much more
    if (hard) for (let i = 0; i < v.def.partNames.length; i++) if (this.loose & (1 << i) && Math.random() < 0.35) this._lose(i)
    if (hard && k < 4 && Math.random() < (dv - 7) * 0.03) this.burst(this._nearTyre(_p))
    this.changed()
  }

  // a bullet that struck the body at a local point; power about 1 for a pistol
  shot(local, power = 1) {
    const v = this.v, d = carHitDetail(v.vis, local, _det)
    if (d.tyre >= 0) { if (Math.random() < 0.5 + power * 0.3) { this.burst(d.tyre); this.changed() } return d }
    let news = false
    if (d.lamp) { const b = 1 << LAMPS.indexOf(d.lamp); if (!(this.lamps & b)) { this.lamps |= b; news = true; this._sound('glass', { size: 'small', volume: 0.6 }) } }
    if (d.glass) { const i = GLASS.indexOf(d.glass); if (this.glass[i] < 2) { this._glass(i, this.glass[i] + (Math.random() < 0.6 * power ? 1 : this.glass[i] ? 0 : 1)); news = true } }
    if (news) this.changed()
    return d
  }

  blast(amount) {
    for (let i = 0; i < 5; i++) this.z[i] = clamp(this.z[i] + amount * (0.35 + Math.random() * 0.5))
    if (amount > 0.35) for (let i = 0; i < 4; i++) this._glass(i, amount > 0.6 ? 2 : 1)
    this.changed()
  }

  burst(i) {
    if (i < 0 || i >= (this.v.def.kind === 'bike' ? 2 : 4) || !this.v.def.wheels || this.tyres & (1 << i)) return
    this.tyres |= 1 << i
    this._sound('tyreBurst', {})
    this.seq++; this.dirty = true; this._tyres()
  }

  _nearTyre(p) { let b = -1, bd = 1.3; this.v.def.feet.forEach((f, i) => { const d = Math.hypot(f[0] - p.x, f[2] - p.z); if (d < bd) { bd = d; b = i } }); return b }
  _part(name) { return this.v.def.partNames.indexOf(name) }
  _glass(i, s) { if (s <= this.glass[i]) return; this.glass[i] = s; this._sound('glass', { size: s > 1 ? 'large' : 'small', volume: s > 1 ? 0.9 : 0.6 }) }
  _hang(i) { if (i >= 0 && !(this.gone & (1 << i))) this.loose |= 1 << i }
  _lose(i) { if (i >= 0) { this.gone |= 1 << i; this.loose &= ~(1 << i) } }
  _sound(name, o) { this.game.audio?.play(name, { pos: this.v.pos, ...o }) }

  // ---- engine -------------------------------------------------------------------------
  // how much of the engine is left, 0..1
  get power() { const hp = this.v.hp; return this.fire ? 0.3 : hp > SMOKE ? 1 : clamp(0.42 + 0.58 * hp / SMOKE) * (this.heat > 0.55 && Math.sin(this.game.time * 23) > 0.75 ? 0.15 : 1) }

  ignite(seconds = FUSE) {
    if (this.fire || this.v.wrecked || this.v.sunk) return
    this.fire = seconds
    this.seq++
    this.game.vehicles.onFire(this.v)
  }

  // on the simulating machine
  engine(dt, throttle) {
    const v = this.v
    if (v.wrecked || v.sunk) { this.fire = 0; return }
    if (this.fire > 0) {
      this.fire -= dt
      v.hp = Math.min(v.hp, 60)
      if (this.fire <= 0) { this.fire = 0; v.explode() }
      return
    }
    if (v.hp < OVERHEAT) {
      this.heat = Math.min(1, this.heat + dt * (0.012 + 0.05 * Math.abs(throttle)) * (1.4 - v.hp / OVERHEAT))
      if (this.heat >= 1) this.ignite()
    } else if (this.heat) this.heat = Math.max(0, this.heat - dt * 0.05)
  }

  // ---- showing it ---------------------------------------------------------------------
  // rebuilding a dented body costs milliseconds: Vehicles spreads these calls over frames
  apply() {
    const v = this.v, z = this.z, L = this.lamps, T = this.tyres
    this.dirty = false
    setCarDamage(v.vis, {
      front: z[0], rear: z[1], left: z[2], right: z[3], roof: z[4], burnt: this.burnt,
      glass: { windscreen: this.glass[0], rear: this.glass[1], left: this.glass[2], right: this.glass[3] },
      lamps: { hl: !!(L & 1), hr: !!(L & 2), tl: !!(L & 4), tr: !!(L & 8) }, tyres: [!!(T & 1), !!(T & 2), !!(T & 4), !!(T & 8)],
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
      if (!carParts(v.vis).includes(names[i])) continue
      v.vis.position.copy(v.pos); v.vis.quaternion.copy(v.quat)
      const m = detachCarPart(v.vis, names[i])
      if (!m) continue
      _w.copy(m.position).sub(v.pos).setY(0).normalize()
      _v.copy(v.vel).multiplyScalar(0.8).addScaledVector(_w, 2 + Math.random() * 2.5); _v.y = 2.5 + Math.random() * 2.5 + (this.burnt ? 5 : 0)
      this.game.vehicles.debris.add(m, _v)
      if (!this.quiet) this._sound('metal', { weight: 'heavy', volume: 0.8 })
    }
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
    this.holes?.clear()
    this.seq++
    this.v.rebase()
  }

  // ---- on the wire ----------------------------------------------------------------------
  pack() {
    const g = this.glass
    return [...this.z.map(x => Math.round(x * 50)), g[0] | g[1] << 2 | g[2] << 4 | g[3] << 6, this.lamps, this.tyres, this.gone, this.loose, this.burnt ? 1 : 0]
  }

  unpack(a, quiet = false) {
    const before = this.gone
    const g = this.glass.reduce((s, x) => s + x, 0), t = this.tyres
    for (let i = 0; i < 5; i++) this.z[i] = a[i] / 50
    for (let i = 0; i < 4; i++) this.glass[i] = a[5] >> (i * 2) & 3
    this.lamps = a[6]; this.tyres = a[7]; this.gone = a[8]; this.loose = a[9]; this.burnt = !!a[10]
    if (before & ~this.gone || (!this.any && (g || t || before))) { const s = [this.z, this.glass, this.lamps, this.tyres, this.gone, this.loose, this.burnt]; this.repair(); [this.z, this.glass, this.lamps, this.tyres, this.gone, this.loose, this.burnt] = s }
    this.quiet = quiet
    if (!quiet) { if (this.glass.reduce((s, x) => s + x, 0) > g) this._sound('glass', { size: 'large', volume: 0.7 }); if (this.tyres & ~t) this._sound('tyreBurst', {}) }
    this.dirty = true
    this._tyres()
  }

  dispose() { this.holes?.dispose() }
}
