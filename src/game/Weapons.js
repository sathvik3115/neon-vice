import * as THREE from 'three'

// kick: view climb per shot; bloom: spread added per shot, up to bloomMax; thru: thickness (m) of thin things a bullet passes.
// `model` is what the character rig holds, `skin` another shape in the same grip (src/systems/combat/skins.js).
// `like`: handled and heard as that weapon. `zoom`: degrees the view narrows while aiming.
// `price` and `ammoPrice` (one magazine or piece) in dollars, for shops.
export const WEAPONS = {
  fist: { id: 'fist', slot: 0, model: null, melee: true, dmg: 16, rate: 0.42, range: 1.9, clip: 0, auto: true, price: 0 },
  knife: { id: 'knife', slot: 0, model: 'bat', skin: 'knife', melee: true, dmg: 30, rate: 0.4, range: 1.9, clip: 0, auto: true, price: 90 },
  bat: { id: 'bat', slot: 0, model: 'bat', melee: true, dmg: 34, rate: 0.55, range: 2.3, clip: 0, auto: true, price: 60 },
  pistol: { id: 'pistol', slot: 1, model: 'pistol', dmg: 26, rate: 0.24, clip: 15, spread: 0.010, bloom: 0.012, bloomMax: 0.05, range: 130, auto: false, kick: 0.012, thru: 0.12, sound: 'pistol', ammo: 60, price: 250, ammoPrice: 20, driveBy: true },
  smg: { id: 'smg', slot: 2, model: 'smg', dmg: 16, rate: 0.082, clip: 32, spread: 0.022, bloom: 0.006, bloomMax: 0.065, range: 95, auto: true, kick: 0.0062, thru: 0.1, sound: 'smg', ammo: 128, price: 900, ammoPrice: 45, driveBy: true },
  shotgun: { id: 'shotgun', slot: 3, model: 'shotgun', dmg: 14, pellets: 8, rate: 0.9, clip: 6, spread: 0.075, bloom: 0.02, bloomMax: 0.04, range: 48, auto: false, kick: 0.04, thru: 0.05, shells: true, sound: 'shotgun', ammo: 24, price: 1200, ammoPrice: 40 },
  rifle: { id: 'rifle', slot: 4, model: 'rifle', dmg: 29, rate: 0.105, clip: 30, spread: 0.010, bloom: 0.008, bloomMax: 0.06, range: 220, auto: true, kick: 0.0085, thru: 0.3, sound: 'rifle', ammo: 120, price: 2800, ammoPrice: 90 },
  grenade: { id: 'grenade', slot: 5, model: 'bat', skin: 'grenade', thrown: true, dmg: 120, rate: 0.9, clip: 8, range: 40, auto: false, ammo: 3, price: 300, ammoPrice: 300 },
  molotov: { id: 'molotov', slot: 5, model: 'bat', skin: 'molotov', thrown: true, dmg: 14, rate: 0.9, clip: 8, range: 35, auto: false, ammo: 3, price: 150, ammoPrice: 150 },
  revolver: { id: 'revolver', like: 'pistol', slot: 1, model: 'pistol', skin: 'revolver', dmg: 46, rate: 0.42, clip: 6, spread: 0.008, bloom: 0.03, bloomMax: 0.07, range: 140, auto: false, kick: 0.026, thru: 0.18, sound: 'pistol', ammo: 36, price: 650, ammoPrice: 25, driveBy: true },
  heavy: { id: 'heavy', like: 'pistol', slot: 1, model: 'pistol', skin: 'heavy', dmg: 39, rate: 0.31, clip: 8, spread: 0.012, bloom: 0.022, bloomMax: 0.065, range: 130, auto: false, kick: 0.02, thru: 0.16, sound: 'pistol', ammo: 48, price: 1100, ammoPrice: 35, driveBy: true },
  sawnoff: { id: 'sawnoff', like: 'shotgun', slot: 3, model: 'pistol', skin: 'sawnoff', dmg: 13, pellets: 10, rate: 0.34, clip: 2, spread: 0.13, bloom: 0.03, bloomMax: 0.05, range: 26, auto: false, kick: 0.05, thru: 0.04, shells: true, sound: 'shotgun', ammo: 20, price: 700, ammoPrice: 20 },
  sniper: { id: 'sniper', like: 'rifle', slot: 4, model: 'rifle', skin: 'sniper', dmg: 115, rate: 1.35, clip: 5, spread: 0.0015, bloom: 0.04, bloomMax: 0.06, range: 450, auto: false, kick: 0.045, thru: 0.45, zoom: 24, sound: 'rifle', ammo: 20, price: 5200, ammoPrice: 120 },
  machete: { id: 'machete', like: 'knife', slot: 0, model: 'bat', skin: 'machete', melee: true, dmg: 38, rate: 0.45, range: 2.1, clip: 0, auto: true, price: 180 },
  sword: { id: 'sword', like: 'knife', slot: 0, model: 'bat', skin: 'sword', melee: true, dmg: 48, rate: 0.5, range: 2.5, clip: 0, auto: true, price: 1500 },
  axe: { id: 'axe', like: 'bat', slot: 0, model: 'bat', skin: 'axe', melee: true, dmg: 46, rate: 0.6, range: 2.2, clip: 0, auto: true, price: 140 },
  hammer: { id: 'hammer', like: 'bat', slot: 0, model: 'bat', skin: 'hammer', melee: true, dmg: 32, rate: 0.5, range: 1.95, clip: 0, auto: true, price: 35 },
  spade: { id: 'spade', like: 'bat', slot: 0, model: 'bat', skin: 'spade', melee: true, dmg: 36, rate: 0.6, range: 2.4, clip: 0, auto: true, price: 40 },
  baton: { id: 'baton', like: 'bat', slot: 0, model: 'bat', skin: 'baton', melee: true, dmg: 28, rate: 0.45, range: 2.1, clip: 0, auto: true, price: 75 },
  pan: { id: 'pan', like: 'bat', slot: 0, model: 'bat', skin: 'pan', melee: true, dmg: 24, rate: 0.5, range: 1.95, clip: 0, auto: true, price: 15, find: true }, // not in the shops: somebody left it somewhere
}
// on the wire by place: add at the end only
export const WEAPON_ORDER = ['fist', 'knife', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'grenade', 'molotov', 'revolver', 'heavy', 'sawnoff', 'sniper', 'machete', 'sword', 'axe', 'hammer', 'spade', 'baton', 'pan']
// the weapon whose blows, sounds and places another one shares
export const likeOf = (id) => WEAPONS[id]?.like || id

export class Inventory {
  constructor() {
    this.items = { fist: { clip: 0, reserve: 0 } }
    this.current = 'fist'
    this.last = null        // for drawing again after holstering
    this.cooldown = 0
    this.reloading = 0
  }
  has(id) { return !!this.items[id] }
  // ammo: rounds, or pieces for things to throw (at most `clip` can be carried)
  give(id, ammo) {
    const w = WEAPONS[id]
    if (!w || id === 'fist') return
    const it = this.items[id]
    if (w.melee) { this.items[id] = { clip: 0, reserve: 0 }; return }
    if (w.thrown) { if (it) it.clip = Math.min(w.clip, it.clip + (ammo ?? w.ammo)); else this.items[id] = { clip: Math.min(w.clip, ammo ?? w.ammo), reserve: 0 }; return }
    if (it) { it.reserve += ammo ?? w.ammo; return }
    const n = ammo ?? w.ammo
    this.items[id] = { clip: Math.min(w.clip, n), reserve: Math.max(0, n - w.clip) }
    if (WEAPONS[this.current].melee) this.current = id
  }
  addAmmo(frac = 1) {
    for (const id in this.items) {
      const w = WEAPONS[id]
      if (!w || w.melee) continue
      if (w.thrown) this.items[id].clip = Math.min(w.clip, this.items[id].clip + 1); else this.items[id].reserve += Math.round(w.ammo * frac)
    }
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
    if (!this.def.thrown) this.last = this.current
    this.current = id
    this.reloading = 0
    this.cooldown = Math.max(this.cooldown, 0.25)
    return true
  }
  // several weapons can share a slot: pressing its key again takes the next one
  selectSlot(slot) {
    const have = WEAPON_ORDER.filter(k => WEAPONS[k].slot === slot && this.items[k])
    return have.length ? this.select(have[(have.indexOf(this.current) + 1) % have.length]) : false
  }
  canReload() { const w = this.def, a = this.ammo; return !w.melee && !w.thrown && this.reloading <= 0 && a.clip < w.clip && a.reserve > 0 }
  finishReload(most = Infinity) {
    const w = this.def, a = this.ammo
    const n = Math.min(w.clip - a.clip, a.reserve, most)
    a.clip += n; a.reserve -= n
  }
  // one thrown; an empty hand goes back to the weapon before
  spend(id) {
    const it = this.items[id]
    if (!it || !WEAPONS[id].thrown || it.clip < 1) return false
    if (--it.clip > 0) return true
    delete this.items[id]
    if (this.current === id) { this.current = this.items[this.last] ? this.last : 'fist'; this.cooldown = 0.5 }
    return true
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
