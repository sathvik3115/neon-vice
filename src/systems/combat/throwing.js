// Grenades and molotovs in the air, and the arc the local player sees before letting go. Every machine flies its own copy
// from the same start; the host says where and when it goes off.
import * as THREE from 'three'
import { carBetween } from './ballistics.js'
import { leverOf, meshOf } from './skins.js'
import { t } from '../../ui/i18n.js'

const G = 13, FUSE = 2.7, R = Math.random
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), _hit = {}, _m = new THREE.Matrix4()
const r2 = (n) => Math.round(n * 100) / 100

// One step of flight for { p, v }: bounces off the city and vehicles. Returns 0, 1 (touched something) or 2 (touched the floor)
function fly(g, o, dt, bounce, from) {
  o.v.y -= G * dt
  const len = o.v.length() * dt
  if (len < 1e-5) return 0
  _d.copy(o.v).normalize()
  const h = g.world.raycast(o.p, _d, len + 0.06, _hit), car = carBetween(g, o.p, _d, h ? h.distance : len + 0.06, from)
  if (car) {
    // away from the side it struck
    _n.subVectors(o.p, car.pos); const s = Math.sin(car.yaw), c = Math.cos(car.yaw), x = _n.x * c - _n.z * s, z = _n.x * s + _n.z * c
    if (_n.y > car.def.height * 0.8) _n.set(0, 1, 0); else if (Math.abs(x) / car.def.width > Math.abs(z) / (car.halfLen * 2)) _n.set(Math.sign(x) * c, 0, -Math.sign(x) * s); else _n.set(Math.sign(z) * s, 0, Math.sign(z) * c)
    o.p.addScaledVector(_d, Math.max(0, car._rayD - 0.08))
  } else if (h) { _n.copy(h.normal); o.p.addScaledVector(_d, Math.max(0, h.distance - 0.06)) } else { o.p.addScaledVector(_d, len); return o.p.y < -0.4 ? 1 : 0 }
  const vn = o.v.dot(_n)
  o.v.addScaledVector(_n, -vn * (1 + bounce))
  if (_n.y > 0.6) { o.v.x *= 0.3; o.v.z *= 0.3; if (Math.abs(vn) < 1.4) o.v.y = 0 } else o.v.multiplyScalar(0.55)
  o.n = _n
  return _n.y > 0.6 ? 2 : 1
}

// speed that carries from a to b in the time a throw takes; false when it is too far
export function aimThrow(a, b, out, limit = 19) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dz), T = Math.min(1.9, 0.55 + d * 0.042)
  out.set(dx / T, dy / T + G * T / 2, dz / T)
  return Math.hypot(out.x, out.z) <= limit
}

export class Grenades {
  constructor(C) { this.C = C; this.game = C.game; this.list = []; this.seq = 0 }

  // host or the thrower's machine: v is the velocity, by an actor
  launch(kind, p, v, by) {
    const m = { k: 'th', i: (this.game.net?.id || 'me') + ':' + ++this.seq, w: kind, p: [r2(p.x), r2(p.y), r2(p.z)], v: [r2(v.x), r2(v.y), r2(v.z)], b: by?.id ?? null }
    this.C.tell(m)
    this.game.audio?.play('whoosh', { pos: p })
    return this.fly(m)
  }
  fly(m) {
    if (this.list.some(o => o.i === m.i) || this.list.length > 24) return null
    const o = { i: m.i, kind: m.w, p: new THREE.Vector3(...m.p), v: new THREE.Vector3(...m.v), by: this.game.actorById(m.b), t: 0, mesh: meshOf(m.w === 'molotov' ? 'molotov' : 'grenade:bare'), still: false, done: false }
    o.mesh.position.copy(o.p)
    this.game.scene.add(o.mesh)
    if (m.w !== 'molotov') { o.lever = leverOf('grenade'); if (o.lever) { o.lever.position.copy(o.p); o.lv = new THREE.Vector3(o.v.x * 0.45 + (R() - 0.5) * 2, o.v.y * 0.5 + 2, o.v.z * 0.45 + (R() - 0.5) * 2); this.game.scene.add(o.lever) } }
    this.list.push(o)
    return o
  }

  update(dt) {
    const g = this.game
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]
      o.t += dt
      if (o.lever) { o.lv.y -= G * dt; o.lever.position.addScaledVector(o.lv, dt); o.lever.rotation.x += dt * 19; o.lever.rotation.y += dt * 11; if (o.t > 0.9) { o.lever.removeFromParent(); o.lever = null } }
      if (o.done) { if (o.t > o.done) this._drop(i); continue }
      const mol = o.kind === 'molotov'
      let left = Math.min(dt, 0.06), hit = 0
      while (left > 0 && !hit) { const s = Math.min(0.02, left); left -= s; if (!o.still) hit = fly(g, o, s, mol ? 0 : 0.28, o.by?.vehicle) }
      if (hit && !mol) { if (Math.abs(o.v.y) + Math.hypot(o.v.x, o.v.z) > 1.2) g.audio?.play('metal:light', { pos: o.p, volume: 0.5 }); else if (hit === 2) o.still = true }
      o.mesh.position.copy(o.p)
      if (!o.still) { o.mesh.rotation.x += dt * 9; o.mesh.rotation.z += dt * 4 }
      if (mol && R() < dt * 60) g.fx.particle(o.p.x, o.p.y + 0.15, o.p.z, 0, 0.5, 0, 0.3, 0.2, 0xff9a2a, 0.9, -0.5, 0.1)
      // it blinks faster and faster, so there is time to run
      if (!mol) { const f = o.t > 1.7 ? 14 : 5; if (Math.floor(o.t * f) !== Math.floor((o.t - dt) * f)) { g.fx.particle(o.p.x, o.p.y + 0.09, o.p.z, 0, 0, 0, 0.09, 0.16, 0xff3020, 1); if (o.t > 0.5) g.audio?.play('indicatorOn', { pos: o.p, volume: 0.7 }) } }
      if (mol ? hit : o.t >= FUSE) {
        if (g.isHost) { const m = { k: 'gx', i: o.i, w: o.kind, p: [r2(o.p.x), r2(o.p.y), r2(o.p.z)], f: hit === 2 ? 1 : 0 }; this.C.tell(m); this._burst(o, m) }
        o.mesh.visible = false; o.done = o.t + 2.5
      }
    }
  }

  // told by the host
  gone(m) {
    const i = this.list.findIndex(o => o.i === m.i), o = this.list[i]
    if (o) { o.mesh.visible = false; o.done ||= o.t + 2.5 }
    this._burst(o || { by: null }, m)
  }
  _burst(o, m) {
    const g = this.game
    _p.set(...m.p)
    if (m.w === 'molotov') {
      g.audio?.play('glass:small', { pos: _p }); g.audio?.play('whoosh', { pos: _p, pitch: 0.6 })
      g.fx.burst(_p, 22, 5, 0.6, 0.6, 0xff8a24, { up: 2.4, grow: 1 })
      if (g.isHost) { const f = g.world.ground(_p.x, _p.z, _p.y + 0.4, 6, _hit); if (f && f.y > -0.3) this.C.fires.add(_p.x, f.y, _p.z, 2.7, 13, o.by) }
      return
    }
    const a = g.player, d = a ? a.pos.distanceTo(_p) : 1e9
    if (g.isHost) { const at = { x: _p.x, y: _p.y + 0.15, z: _p.z }; g.props?.explode ? g.props.explode(at, 1.35, o.by) : g.fx.explosion(_p) }
    if (d < 45) g.cam.impulse(_v.subVectors(_p, g.camera.position).normalize(), 1.2 * (1 - d / 45))
    if (a?.alive && !a.vehicle && d < 6 && !g.debug.god) { g.local.entry.cancel(); g.local.cover.leave(); _v.subVectors(a.pos, _p).setY(0).normalize().multiplyScalar(9 * (1 - d / 8)); _v.y = 5 * (1 - d / 9); g.local.mover.ragdoll(_v) }
  }

  // one that will land or lies near somebody (for the minds)
  near(pos, r) { for (const o of this.list) if (!o.done && o.p.distanceToSquared(pos) < r * r && o.t > 0.35) return o; return null }
  _drop(i) { this.list[i].mesh.removeFromParent(); this.list[i].lever?.removeFromParent(); this.list.splice(i, 1) }
  clear() { while (this.list.length) this._drop(0); this.arc?.dispose(); this.arc = null }
}

// ---- the local player: hold to see the arc, let go to throw
const DOTS = 22
export class Thrower {
  constructor(local) { this.local = local; this.game = local.game; this.on = false; this.kind = null; this.key = false; this.t = 0; this.pre = null; this.o = { p: new THREE.Vector3(), v: new THREE.Vector3(), n: null }; this.p0 = new THREE.Vector3(); this.v0 = new THREE.Vector3() }

  get have() { const i = this.local.inv, c = i.def.thrown ? i.current : this.last; return c && i.has(c) ? c : i.has('grenade') ? 'grenade' : i.has('molotov') ? 'molotov' : null }

  // key: the throw key is down; fire: the trigger, when something to throw is in the hand. Returns true while it is busy.
  update(dt, input, free, key, fire) {
    const g = this.game, inv = this.local.inv
    const want = free && (key || (fire && inv.def.thrown))
    this.t = Math.max(0, this.t - dt)
    if (!this.on) {
      this._show(false)
      if (this.t > 0) return this.t > 0.25
      if (!want) { this.dead = false; return false }
      if (this.dead) return false
      this.kind = this.have
      if (!this.kind) { this.dead = true; if (key) g.ui.hud.notify(t('combat.nothrow'), 'warn'); return false }
      this.on = true; this.held = 0
      if (!this.told) { this.told = true; g.ui.hud.notify(t('combat.throw'), 'info') }
    }
    this.held += dt
    if (!free || input.aim) { this.on = false; this.dead = true; this._show(false); return false }
    this._aim()
    if (want) { if (this.held > 0.16) this._arc(); return true }
    this.on = false
    this._show(false)
    this._throw()
    return true
  }

  _aim() {
    const a = this.local.actor, cam = this.game.cam, y = cam.viewYaw
    // out of the right hand, past low cover
    this.p0.set(a.pos.x - Math.cos(y) * 0.32 + Math.sin(y) * 0.35, a.pos.y + (a.crouch ? 1.35 : 1.75), a.pos.z + Math.sin(y) * 0.32 + Math.cos(y) * 0.35)
    const up = Math.max(-0.5, Math.min(1.15, cam.aimDir.y + 0.42)), s = 15.5, h = Math.hypot(cam.aimDir.x, cam.aimDir.z) || 1, k = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, up * up)))
    this.v0.set(cam.aimDir.x / h * k * s, up * s, cam.aimDir.z / h * k * s)
    this.v0.x += a.vel.x * 0.5; this.v0.z += a.vel.z * 0.5
  }

  _throw() {
    const l = this.local, g = this.game
    if (!l.inv.spend(this.kind)) return
    this.last = this.kind
    l.actor.vis.act && l.mover.play(7)
    g.combat.grenades.launch(this.kind, this.p0, this.v0, l.actor)
    if (g.isHost) g.npcs.makeNoise(l.actor.pos.x, l.actor.pos.z, l.actor)
    this.t = 0.6
  }

  _arc() {
    const g = this.game, o = this.o
    if (!this.pre) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, fog: false })
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5), mat, DOTS), ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), mat)
      dots.frustumCulled = ring.frustumCulled = false; dots.raycast = ring.raycast = () => {}
      this.pre = { dots, ring, mat }
      g.scene.add(dots, ring)
      g.combat.grenades.arc = this
    }
    o.p.copy(this.p0); o.v.copy(this.v0)
    let n = 0, hit = 0
    while (n < DOTS && !hit) { hit = fly(g, o, 0.07, 0, null); this.pre.dots.setMatrixAt(n++, _m.makeTranslation(o.p.x, o.p.y, o.p.z)) }
    this.pre.dots.count = n; this.pre.dots.instanceMatrix.needsUpdate = true
    const r = this.kind === 'molotov' ? 2.7 : 4.5
    this.pre.ring.visible = !!hit
    this.pre.ring.position.copy(o.p).addScaledVector(_n, 0.05); this.pre.ring.scale.setScalar(hit === 2 ? r : 0.4)
    this.pre.ring.quaternion.setFromUnitVectors(_v.set(0, 1, 0), hit ? _n : _v)
    this._show(true)
  }
  _show(on) { if (this.pre && this.pre.dots.visible !== on) this.pre.dots.visible = on; if (this.pre && !on) this.pre.ring.visible = false }
  dispose() { if (!this.pre) return; for (const m of [this.pre.dots, this.pre.ring]) { m.removeFromParent(); m.geometry.dispose() } this.pre.mat.dispose(); this.pre = null }
}
