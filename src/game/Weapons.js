import * as THREE from 'three'

export const WEAPONS = {
  fist: { id: 'fist', slot: 0, model: null, melee: true, dmg: 16, rate: 0.42, range: 1.9, clip: 0, auto: true },
  pistol: { id: 'pistol', slot: 1, model: 'pistol', dmg: 26, rate: 0.24, clip: 15, spread: 0.010, range: 130, auto: false, kick: 0.012, sound: 'pistol', ammo: 60 },
  smg: { id: 'smg', slot: 2, model: 'smg', dmg: 16, rate: 0.082, clip: 32, spread: 0.026, range: 95, auto: true, kick: 0.007, sound: 'smg', ammo: 128 },
  shotgun: { id: 'shotgun', slot: 3, model: 'shotgun', dmg: 14, pellets: 8, rate: 0.9, clip: 6, spread: 0.075, range: 48, auto: false, kick: 0.035, sound: 'shotgun', ammo: 24 },
  rifle: { id: 'rifle', slot: 4, model: 'rifle', dmg: 29, rate: 0.105, clip: 30, spread: 0.012, range: 220, auto: true, kick: 0.009, sound: 'rifle', ammo: 120 },
}
export const WEAPON_ORDER = ['fist', 'pistol', 'smg', 'shotgun', 'rifle']

export class Inventory {
  constructor() {
    this.items = { fist: { clip: 0, reserve: 0 } }
    this.current = 'fist'
    this.cooldown = 0
    this.reloading = 0
  }
  has(id) { return !!this.items[id] }
  give(id, ammo) {
    const w = WEAPONS[id]
    if (!w || w.melee) return
    if (!this.items[id]) { this.items[id] = { clip: w.clip, reserve: (ammo ?? w.ammo) - w.clip }; if (this.current === 'fist') this.current = id } else this.items[id].reserve += ammo ?? w.ammo
  }
  addAmmo(frac = 1) {
    for (const id in this.items) if (id !== 'fist') this.items[id].reserve += Math.round(WEAPONS[id].ammo * frac)
  }
  get def() { return WEAPONS[this.current] }
  get ammo() { return this.items[this.current] }
  cycle(dir) {
    const have = WEAPON_ORDER.filter(id => this.items[id])
    const i = have.indexOf(this.current)
    this.select(have[(i + dir + have.length) % have.length])
  }
  select(id) {
    if (!this.items[id] || id === this.current) return false
    this.current = id
    this.reloading = 0
    this.cooldown = Math.max(this.cooldown, 0.25)
    return true
  }
  selectSlot(slot) { const id = WEAPON_ORDER.find(k => WEAPONS[k].slot === slot); return id ? this.select(id) : false }
  canReload() { const w = this.def, a = this.ammo; return !w.melee && this.reloading <= 0 && a.clip < w.clip && a.reserve > 0 }
  finishReload() {
    const w = this.def, a = this.ammo
    const n = Math.min(w.clip - a.clip, a.reserve)
    a.clip += n; a.reserve -= n
  }
  serialize() { return { items: this.items, current: this.current } }
}

const _oc = new THREE.Vector3(), _ab = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3()

// Distance along a ray (origin o, unit dir d) to a capsule (a, b, r); -1 when missed.
export function rayCapsule(o, d, a, b, r, maxT) {
  _ab.subVectors(b, a)
  _oc.subVectors(o, a)
  const dd = 1, ee = _ab.lengthSq(), de = d.dot(_ab), od = _oc.dot(d), oe = _oc.dot(_ab)
  const den = dd * ee - de * de
  let s, t
  if (den < 1e-8 || ee < 1e-8) { s = 0; t = -od } else {
    s = THREE.MathUtils.clamp((oe - od * de) / den, 0, 1)
    t = s * de - od
  }
  if (t < 0 || t > maxT) return -1
  _p.copy(o).addScaledVector(d, t)
  _q.copy(a).addScaledVector(_ab, s)
  const dist = _p.distanceTo(_q)
  if (dist > r) return -1
  return Math.max(0, t - Math.sqrt(Math.max(0, r * r - dist * dist)))
}

// Ray against an oriented box (car body); returns distance or -1.
const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _iq = new THREE.Quaternion()
export function rayBox(o, d, center, quat, hx, hy, hz, maxT) {
  _iq.copy(quat).invert()
  _lo.subVectors(o, center).applyQuaternion(_iq)
  _ld.copy(d).applyQuaternion(_iq)
  let tmin = 0, tmax = maxT
  const h = [hx, hy, hz], lo = [_lo.x, _lo.y, _lo.z], ld = [_ld.x, _ld.y, _ld.z]
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-6) { if (Math.abs(lo[i]) > h[i]) return -1; continue }
    let t1 = (-h[i] - lo[i]) / ld[i], t2 = (h[i] - lo[i]) / ld[i]
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2)
    if (tmin > tmax) return -1
  }
  return tmin
}

// unit vector inside a cone around dir
const _u = new THREE.Vector3(), _w = new THREE.Vector3()
export function spreadDir(dir, spread, out) {
  if (spread <= 0) return out.copy(dir)
  _u.set(-dir.z, 0, dir.x)
  if (_u.lengthSq() < 1e-6) _u.set(1, 0, 0)
  _u.normalize()
  _w.crossVectors(dir, _u)
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread
  return out.copy(dir).addScaledVector(_u, Math.cos(a) * r).addScaledVector(_w, Math.sin(a) * r).normalize()
}
