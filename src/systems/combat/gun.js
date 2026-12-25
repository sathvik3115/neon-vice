// The local player's guns: drawing and putting away, reloading with a moment from which it can be broken off, recoil that
// climbs and settles, spread that grows with fire, bullets that go through thin things, and shooting out of a vehicle.
import * as THREE from 'three'
import { WEAPONS, spreadDir } from '../../game/Weapons.js'
import { thickness } from './ballistics.js'

const _dir = new THREE.Vector3(), _start = new THREE.Vector3(), _end = new THREE.Vector3(), _muz = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _s = new THREE.Vector3(), _nn = new THREE.Vector3(), _first = new THREE.Vector3()
const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const SWAP = 0.15, READY = 0.36, INSERT = 0.62

export class Gun {
  constructor(local) {
    this.local = local; this.game = local.game
    this.hand = 'fist'         // the weapon that is really in the hand
    this.swap = null           // { to, t }
    this.away = false          // holstered
    this.bloom = 0; this.climb = 0; this.quietT = 9
    this.load = null           // { t, dur, in, shells }
    this.wasFire = false
    this.hit = { actor: null, zone: null, vehicle: null, world: false }
  }

  get shown() { return WEAPONS[this.hand].model }
  get ready() { return !this.swap && WEAPONS[this.hand] === this.local.inv.def }

  // which weapon is in the hand, with the gesture to the hip and back. `force`: something to throw
  hold(dt, force = null, can = true) {
    const want = force || (this.away ? 'fist' : this.local.inv.current)
    if (this.swap) {
      const s = this.swap
      s.t += dt
      if (s.to !== want) { s.to = want; if (s.t > SWAP) s.t = 0.02 }
      if (s.t >= SWAP && this.hand !== s.to) { this.hand = s.to; if (WEAPONS[s.to].model && !WEAPONS[s.to].melee) this.game.audio?.play('empty', { volume: 0.5 }) }
      if (s.t >= READY) this.swap = null
    } else if (want !== this.hand && can) { this.drop(); this.swap = { to: want, t: 0 }; this.local.mover.play(6, 1) } else if (want !== this.hand) this.hand = want
    const w = WEAPONS[this.hand], a = this.local.actor
    a.skin = w.skin || null
    return w.model
  }

  holster() { if (this.local.inv.current !== 'fist') { this.away = !this.away; this.drop() } }

  // the magazine goes back in the pocket
  drop() {
    if (!this.load) return
    this.load = null; this.local.inv.reloading = 0
    const act = this.local.actor.vis.act
    if (act?.type === 'reload') act.type = null
  }

  reload() {
    const l = this.local, w = l.inv.def
    if (this.load || !l.inv.canReload()) return
    const shells = !!w.shells
    const dur = l.actor.vehicle ? 1.7 : shells ? 0.52 : l.mover.play(10, 0, 1.4)
    if (shells && !l.actor.vehicle) l.mover.play(10, 0.52, 0.52)
    this.load = { t: 0, dur, in: false, shells: shells && !l.actor.vehicle }
    l.inv.reloading = dur
    this.game.audio?.play('reload')
  }

  _loading(dt, input) {
    const q = this.load, l = this.local, inv = l.inv
    if (!q) return
    q.t += dt
    inv.reloading = Math.max(0.01, q.dur - q.t)
    // before the magazine is in, running or a blow undoes the work; after that nothing is lost
    if (!q.in && input.sprint && !l.actor.vehicle && Math.hypot(input.moveX, input.moveY) > 0.5) { this.drop(); return }
    if (!q.in && q.t > q.dur * INSERT) { q.in = true; inv.finishReload(q.shells ? 1 : Infinity) }
    if (q.in && input.fire && !this.wasFire && inv.ammo.clip > 0) { this.drop(); return }
    if (q.t < q.dur) return
    this.drop()
    if (q.shells && inv.canReload() && !input.fire) this.reload()
  }

  // after movement and camera. Returns nothing; `blind` is the cover system's muzzle when shooting without looking
  update(dt, input, armed, blind = null) {
    const g = this.game, l = this.local, inv = l.inv, w = inv.def, cam = g.cam
    inv.cooldown = Math.max(0, inv.cooldown - dt)
    this.quietT += dt
    const settle = this.quietT < w.rate + 0.06 ? 0.035 : 0.17
    this.bloom = Math.max(0, this.bloom - dt * settle)
    l.spread = this.bloom
    // the muzzle comes back down unless the player already pulled it down
    if (this.climb > 0) { if (input.lookDY > 0) this.climb = Math.max(0, this.climb - input.lookDY * cam.sens); if (this.quietT > w.rate + 0.05) { const k = this.climb * Math.min(1, dt * 7); cam.pitch += k; this.climb -= k; if (this.climb < 5e-4) this.climb = 0 } }
    this._loading(dt, input)
    if (armed && this.away && input.fire && !this.wasFire) { this.away = false; inv.cooldown = Math.max(inv.cooldown, READY) }
    if (armed && !w.melee && !w.thrown && !this.load && (this.ready || l.actor.vehicle)) {
      if (input.pressed.has('reload')) this.reload()
      else if (input.fire && inv.cooldown <= 0 && (w.auto || !this.wasFire)) {
        if (inv.ammo.clip > 0) this.shoot(w, blind)
        else if (inv.canReload()) this.reload()
        else if (!this.wasFire) { g.audio?.play('empty'); inv.cooldown = 0.3 }
      }
    }
    this.wasFire = input.fire
  }

  get skill() { return clamp(this.game.skills?.get?.('shooting') ?? 0, 0, 1) }

  shoot(w, blind) {
    const g = this.game, l = this.local, a = l.actor, cam = g.cam, inv = l.inv, car = a.vehicle
    inv.cooldown = w.rate
    inv.ammo.clip--
    this.quietT = 0
    a.playFire()
    const ads = g.input._snap.aim && !car, moving = car ? Math.abs(car.speed) * 0.12 : Math.hypot(a.vel.x, a.vel.z), low = a.crouch ? 0.7 : 1, able = 1 - 0.35 * this.skill
    const spread = (w.spread * (ads ? 0.5 : 1) * low + this.bloom + moving * 0.0035 + (a.grounded || car ? 0 : 0.03) + (blind ? 0.055 : 0) + (car ? 0.012 : 0)) * able
    this.bloom = Math.min(w.bloomMax, this.bloom + w.bloom * (ads ? 0.75 : 1) * low * able)
    const up = w.kick * (0.6 + R() * 0.6) * (a.crouch ? 0.75 : 1) * able
    cam.pitch -= up; this.climb = Math.min(0.12, this.climb + up * 0.6)
    cam.yaw += (R() - 0.5) * w.kick
    cam.shake = Math.max(cam.shake, w.kick * 1.4)
    a.vis.muzzleWorld(_muz)
    if (!(_muz.distanceToSquared(a.pos) < 12)) a.chestPos(_muz)
    g.fx.muzzle(_muz)
    g.audio?.play(w.sound, { pos: _muz })
    g.combat.marks?.eject(a, _muz, !!w.pellets)
    // level with the player, so nothing between the camera and the player is hit
    a.chestPos(_c)
    const t0 = Math.max(0, _c.sub(cam.aimOrigin).dot(cam.aimDir) - 0.1), pellets = w.pellets || 1
    let hurt = false, killed = false, head = false
    for (let i = 0; i < pellets; i++) {
      if (blind) { _dir.copy(cam.aimOrigin).addScaledVector(cam.aimDir, 32).sub(blind).normalize(); spreadDir(_dir.clone(), spread, _dir) } else spreadDir(cam.aimDir, spread, _dir)
      l._assist(_dir, t0, w.range)
      if (blind) _start.copy(blind); else _start.copy(cam.aimOrigin).addScaledVector(_dir, t0)
      const r = this._bullet(w, _start, _dir, w.range, w.dmg, i === 0)
      hurt ||= r.hurt; killed ||= r.killed; head ||= r.head
      if (i < 3) g.fx.tracer(_muz, _end)
      if (i === 0) _first.copy(_end)
    }
    if (hurt) g.ui.hud.hitmarker(killed)
    if (killed && head) g.combat.feedback.headshot()
    if (g.isHost) g.npcs.makeNoise(_muz.x, _muz.z, a)
    g.net?.send({ t: 'shot', f: [+_muz.x.toFixed(2), +_muz.y.toFixed(2), +_muz.z.toFixed(2)], e: [+_first.x.toFixed(2), +_first.y.toFixed(2), +_first.z.toFixed(2)], w: w.id })
  }

  // one bullet until it stops; leaves its end in _end
  _bullet(w, start, dir, range, dmg, first) {
    const g = this.game, a = this.local.actor, C = g.combat, out = this.res || (this.res = {})
    out.hurt = out.killed = out.head = false
    _s.copy(start)
    let left = range, gone = 0
    for (let pass = 0; pass < 3; pass++) {
      const r = g.traceShot(_s, dir, left, a), h = this.hit
      _end.copy(_s).addScaledVector(dir, r.dist)
      h.actor = r.actor; h.zone = r.zone; h.vehicle = r.vehicle; h.world = r.world
      gone += r.dist; left -= r.dist
      const fall = clamp(1.15 - gone / w.range, 0.35, 1)
      let kind = 0, on = 0
      _nn.copy(r.normal)
      if (r.actor) {
        kind = 3
        g.fx.blood(_end, dir)
        if (g.canHurt(a, r.actor)) {
          const was = r.actor, zone = r.zone, armour = was.isPlayer
          g.hurt(was, dmg * fall * (zone === 'arms' && armour ? 0.65 : 1), { by: a, dir: dir.clone(), zone: zone === 'arms' && armour ? 'torso' : zone, weapon: w.id })
          out.hurt = true
          if (!was.alive) { out.killed = true; if (zone === 'head') out.head = true }
        }
        if (w.thru >= 0.3) on = 0.5
      } else if (r.vehicle) {
        kind = 2
        g.fx.spark(_end, _n.copy(dir).negate())
        g.hurtVehicle(r.vehicle, dmg * 1.4, a)
        out.hurt = true
      } else if (r.world) {
        kind = 1
        const thin = thickness(r, _end, dir, w.thru || 0)
        C.wallHit(_end, _nn, r.surf, w)
        if (thin <= (w.thru || 0)) on = thin + 0.04
      } else if (_end.y < 0.2 && dir.y < 0) g.fx.splash(_v.set(_end.x, 0, _end.z))
      C.shot(a, pass ? _s : _muz, _end, dir, w, h, kind, _nn, first && !pass)
      if (!on || left < 1) break
      _s.copy(_end).addScaledVector(dir, on); gone += on; left -= on; dmg *= 0.6
    }
    return out
  }

  // ---- out of a vehicle
  drive(dt, input) {
    const g = this.game, l = this.local, a = l.actor, car = a.vehicle, inv = l.inv, cam = g.cam
    if (WEAPONS[inv.current].driveBy) this.dg = inv.current
    else if (!inv.has(this.dg) || !WEAPONS[this.dg]?.driveBy) this.dg = inv.has('smg') ? 'smg' : inv.has('pistol') ? 'pistol' : null
    const on = !!this.dg && !l.handsFull && (input.aim || (input.fire && a.driveBy) || (input.fire && !this.wasFire)) && car.kind !== 'heli'
    if (on !== !!a.driveBy) { a.driveBy = on; if (on) { inv.cooldown = Math.max(inv.cooldown, 0.22) } }
    if (!on) { this.wasFire = input.fire; this._loading(dt, input); return }
    if (inv.current !== this.dg) { this.drop(); inv.select(this.dg) }
    this.hand = this.dg; this.swap = null; this.away = false
    a.driveGun = this.dg
    const rel = cam.viewYaw - car.yaw
    a.driveYaw = Math.atan2(Math.sin(rel), Math.cos(rel))
    a.aimPitch = -cam.pitch + 0.06
    cam.idle = 0
    this.update(dt, input, true)
  }
}
