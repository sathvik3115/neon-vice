// The places where the combat system steps into the game core without editing it. Each wrapper keeps the old signature:
// when the core takes one over, the wrapper can go. They work only while a match runs (C.on).
import * as THREE from 'three'
import { trace, newHit, carBetween } from './ballistics.js'
import { dress } from './skins.js'
import { t } from '../../ui/i18n.js'
import { WEAPONS } from '../../game/Weapons.js'

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3(), _w = {}
const R = Math.random
const Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion()

export function install(g, C) {
  // ---- where a ray ends: with arms, people in cars and no dead spots
  const res = newHit()
  g.traceShot = (start, dir, range, shooter) => trace(g, start, dir, range, shooter, res, shooter?.vehicle || null)

  // ---- a person who is not the local player shoots at somebody. `hit` is what the shooter's skill says; walls, cars
  // and crouching behind something decide the rest.
  g.npcShoot = (n, target, hit, w) => {
    n.playFire()
    n.vis.muzzleWorld(_a)
    const eye = n.vehicle ? 1.15 : n.crouch ? 1.05 : 1.45
    if (!(_a.distanceToSquared(n.pos) < 9)) _a.set(n.pos.x + Math.sin(n.yaw) * 0.5, n.pos.y + eye, n.pos.z + Math.cos(n.yaw) * 0.5)
    target.chestPos(_b)
    if (target.crouch && !target.vehicle) _b.y = target.pos.y + 0.74
    if (hit && n.armHurt && R() < 0.5) hit = false
    let head = false
    if (hit && !target.vehicle && R() < 0.07) { head = true; _b.y += target.crouch ? 0.32 : 0.42 }
    if (!hit) _b.set(_b.x + (R() - 0.5) * 2.4, _b.y + (R() - 0.3) * 1.6, _b.z + (R() - 0.5) * 2.4)
    _f.set(n.pos.x, n.pos.y + eye, n.pos.z)
    _d.subVectors(_b, _f)
    let len = _d.length() || 1
    _d.multiplyScalar(1 / len)
    const far = hit ? len : len + 30
    let wall = g.world.raycast(_f, _d, far, _w), dist = wall ? wall.distance : far, car = carBetween(g, _f, _d, Math.min(dist, far), n.vehicle, target.vehicle)
    // shots leave through the cars officers and gangsters shelter behind
    if (car && car._rayD < 1.8 && !n.vehicle) car = null
    if (car) { dist = car._rayD; wall = null }
    if (hit && dist < len - 0.45) hit = false
    const kind = hit ? 3 : car ? 2 : wall ? 1 : 0
    if (!hit) _b.copy(_f).addScaledVector(_d, dist)
    g.fx.muzzle(_a); g.fx.tracer(_a, _b)
    g.audio?.play(w.sound, { pos: _a, volume: 0.8 })
    g.net?.broadcast({ t: 'nshot', id: n.id, e: [+_b.x.toFixed(2), +_b.y.toFixed(2), +_b.z.toFixed(2)], w: w.id })
    g.npcs.makeNoise(n.pos.x, n.pos.z, n)
    if (!w.pellets || R() < 0.5) C.marks?.eject(n, _a, !!w.pellets)
    if (kind === 1) C.wallHit(_b, wall.normal, wall.surf, w)
    else if (kind === 2) { g.fx.spark(_b, _d.clone().negate()); C.hurtCar(car, w.dmg * 0.6, n) }
    C.shot(n, _a, _b, _d, WEAPONS[w.id] || w, { actor: hit ? target : null, zone: hit ? (head ? 'head' : 'torso') : null, vehicle: car || null, world: kind === 1 }, kind, wall?.normal)
    if (!hit) { if (target === g.player && g.player.alive) C.feedback.whizz(_f, _d, dist); return }
    const zone = head ? 'head' : R() < 0.25 ? 'legs' : R() < 0.2 ? 'arms' : 'torso'
    let dmg = w.dmg * (w.pellets ? 3.2 : 1) * 0.5
    if (target.vehicle) { C.hurtCar(target.vehicle, dmg, n); dmg *= 0.35 }
    const dir = _d.clone()
    if (target === g.player) g.hurtLocal(dmg, n, dir, zone, w.id)
    else if (target.isPlayer) g.net?.send({ t: 'hit', to: target.id, d: dmg, z: zone, dir: dir.toArray(), by: n.id, w: w.id })
    else g._hurtNpc(target, dmg, n, dir, zone, w.id)
  }

  // ---- limbs: a leg makes them limp, an arm spoils the aim; blocking takes the sting out of a blow
  const hurtNpc = g._hurtNpc.bind(g)
  g._hurtNpc = (n, amount, by, dir, zone, weapon) => {
    if (!C.on || !n.alive) return hurtNpc(n, amount, by, dir, zone, weapon)
    const w = WEAPONS[weapon]
    if (zone === 'arms') amount *= 0.65
    if (w?.melee && C.brains.guards(n, by, w)) { C.act(n, 'clank'); amount *= 0.2; zone = 'arms' }
    n.lastZone = zone; n.lastWeapon = weapon
    if (w && !w.melee && !w.thrown && amount > 4) {
      if (zone === 'legs') { n.legHurt = g.time + 25; g.npcs.setLimp(n, true) } else if (zone === 'arms') n.armHurt = g.time + 20
    }
    if (n.mind) C.brains.hurt(n, by, amount, zone, weapon)
    if (weapon !== 'takedown') return hurtNpc(n, amount, by, dir, zone, weapon)
    // nobody of the group hears a takedown
    const alert = g.npcs._alertGroup, own = Object.hasOwn(g.npcs, '_alertGroup')
    g.npcs._alertGroup = () => {}
    try { hurtNpc(n, amount, by, dir, zone, weapon) } finally { if (own) g.npcs._alertGroup = alert; else delete g.npcs._alertGroup }
  }

  // ---- the local player's guard and dodge
  const hurtLocal = g.hurtLocal.bind(g)
  g.hurtLocal = (amount, by, dir, zone, cause) => {
    const m = g.local?.melee
    if (C.on && m && by) amount = m.soak(amount, by, dir, cause)
    if (zone === 'arms') { amount *= 0.65; zone = 'torso' }
    if (amount > 0) hurtLocal(amount, by, dir, zone, cause)
  }

  // ---- the core's HUD writes English names and a reserve for everything
  const s = g._hudState.weapon
  if (s) {
    let reserve = null
    Object.defineProperty(s, 'name', { get: () => t('combat.w.' + s.id), set() {}, configurable: true })
    Object.defineProperty(s, 'reserve', { get: () => (WEAPONS[s.id]?.thrown ? null : reserve), set(v) { reserve = v }, configurable: true })
  }
}

// ---- a player's body: the shape in the hand, and the gun out of the window while driving
export function wearSkins(a) {
  if (a._combatVis) return
  a._combatVis = true
  const update = a.updateVisual
  const pose = (own, v) => (st) => {
    const w = a.vehicle && WEAPONS[a.driveGun || 'pistol']
    if (st.weapon === null && a.vehicle) {
      st.weapon = w.model; st.aiming = true; st.aimPitch = a.aimPitch
      v.root.quaternion.multiply(_q.setFromAxisAngle(Y, Math.max(-1.7, Math.min(1.7, a.driveYaw || 0))))
    }
    return own.call(v, st)
  }
  a.updateVisual = function (dt, cam) {
    const v = this.vis
    if (this.driveBy && this.vehicle && this.alive) {
      const had = Object.hasOwn(v, 'setState'), own = v.setState
      v.setState = pose(own, v)
      try { update.call(this, dt, cam) } finally { if (had) v.setState = own; else delete v.setState }
    } else update.call(this, dt, cam)
    dress(this)
  }
}
