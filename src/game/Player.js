import { bonnetSpot } from './move/bonnet.js'
import * as THREE from 'three'
import { Body } from './Body.js'
import { Inventory, WEAPONS, rayCapsule, rayBox, spreadDir } from './Weapons.js'
import { SURF } from '../world/World.js'
import { CHAR_SCALE } from './Scale.js'
import { Mover } from './move/Mover.js'
import { Entry } from './move/Entry.js'
import { Overlay } from './move/Overlay.js'

const _dir = new THREE.Vector3(), _start = new THREE.Vector3(), _end = new THREE.Vector3(), _muz = new THREE.Vector3()
const _c = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3()
const _eye = new THREE.Vector3()

// The locally controlled avatar: weapons, vehicles, pickups. Movement itself lives in move/Mover.js.
export class LocalPlayer {
  constructor(game, actor) {
    this.game = game
    this.actor = actor
    actor.isLocal = true
    this.body = new Body(0.34 * CHAR_SCALE, 1.78 * CHAR_SCALE)
    this.inv = new Inventory()
    this.cash = 0
    this.kills = 0
    this.deaths = 0
    this.aimHold = 0
    this.spread = 0
    this.respawnT = -1
    this.spectate = null
    this.eliminated = false
    this.carrying = null
    this.actor.vis.setGround?.((x, z, y) => this.mover._floor(x, z, y))   // deaths fall as ragdolls
    this.exitLock = 0
    this.frozen = false      // under arrest: the controls do nothing
    this.mover = new Mover(this)
    this.entry = new Entry(this, this.mover)
    this.overlay = new Overlay(game)
    this._camOpts = { vel: new THREE.Vector3(), eye: null, grounded: true, armed: false, pose: null, above: false }
    this._carOpts = { vel: new THREE.Vector3(), speed: 0, yaw: 0, quat: null, reverse: false, length: 5, height: 1.5, lookBack: false }
    this._cmd = { x: 0, z: 0, mag: 0, fwd: 0, side: 0, yaw: 0, pitch: 0, sprint: false, crouch: false, walk: false, jump: false, aiming: false, firing: false, firstPerson: false }
    this._off = [
      game.events.on('playerHurt', (e) => this._onHurt(e)),
      game.events.on('vehicleExploded', ({ vehicle }) => this._onBlast(vehicle)),
      game.events.on('vehicleImpact', (e) => this._onImpact(e)),
      game.events.on('matchStop', () => this.dispose()),
    ]
  }

  dispose() {
    for (const f of this._off.splice(0)) f()
    this.overlay.dispose()
    this.game.cam.release(0)
    this.game.cam.underwater = 0
    this.actor.vis.root.visible = true
  }

  get stamina() { return this.mover.stamina }
  get breath() { return this.mover.breath }

  teleport(x, y, z, yaw = 0) {
    const a = this.actor
    if (a.vehicle) a.vehicle.removeOccupant(a)
    this.body.pos.set(x, y, z)
    this.body.vel.set(0, 0, 0)
    this.body.grounded = false
    this.entry.phase = null
    this.mover.reset()
    a.pos.copy(this.body.pos)
    a.yaw = yaw
    this.game.cam.yaw = yaw - Math.PI
    this.game.cam.pitch = 0.16
    a.vis.snap()
  }

  giveLoadout(list) {
    this.inv = new Inventory()
    for (const id of list) this.inv.give(id)
    this.actor.weapon = WEAPONS[this.inv.current].model
  }

  update(dt, input) {
    const g = this.game, a = this.actor, cam = g.cam
    this.exitLock = Math.max(0, this.exitLock - dt)
    // cutscenes take the controls
    const cut = cam.cinematicActive
    if (cut || this.frozen) { input.moveX = input.moveY = 0; input.fire = input.aim = input.jump = input.crouch = false; input.pressed.clear() }
    if (!a.alive) this._dead(dt, input)
    else {
      if (input.pressed.has('camera')) cam.cycle(!!a.vehicle)
      if (input.pressed.has('enterExit')) this._enterExit()
      if (a.vehicle) this._drive(dt, input)
      else this._foot(dt, input)
      this._pickups()
    }
    // the lens is inside the character: do not draw it
    const hide = !cut && (cam.close && !a.vehicle || (a.vehicle && cam.carView === 'bonnet' && !input.lookBack))
    if (a.vis.root.visible === hide) a.vis.root.visible = !hide
    this.overlay.update(cam.underwater)
    const hud = g._hudState
    if (hud) { hud.stamina = this.mover.stamina; hud.breath = a.alive && (this.mover.underwater || (this.mover.swimming && this.mover.breath < 0.99)) ? this.mover.breath : null }
  }

  _dead(dt, input) {
    const g = this.game
    g.carControl.throttle = 0; g.carControl.steer = 0
    this.entry.phase = null
    this.mover.dead(dt)
    let target = this.actor.pos
    if (this.eliminated) {
      const mates = g.playerList().filter(p => p.alive && p !== this.actor && (!this.actor.team || p.team === this.actor.team))
      const any = mates.length ? mates : g.playerList().filter(p => p.alive && p !== this.actor)
      if (any.length) { if (!this.spectate || !this.spectate.alive) this.spectate = any[0]; target = this.spectate.pos }
    }
    const o = this._camOpts
    o.vel.set(0, 0, 0); o.eye = null; o.armed = false; o.grounded = true
    o.pose = target === this.actor.pos ? 'down' : null
    g.cam.update(dt, g.world, input, target, 'foot', o)
  }

  // big hits knock the player off balance or off their feet
  _onHurt({ amount, by, cause, died }) {
    const a = this.actor
    if (died || !a.alive || a.vehicle || this.entry.active) return
    if (cause === 'fall' || cause === 'drown') return
    if (cause === 'car') {
      _v.copy(by?.vehicle ? by.vehicle.vel : this.body.vel).clampLength(0, 14)
      if (amount > 45) { _v.multiplyScalar(0.8); _v.y = 3.2; this.mover.ragdoll(_v) } else this.mover.stagger(_v.normalize(), 0.5)
    } else if (cause !== 'explosion' && amount >= 24) {
      if (by?.pos) _v.subVectors(a.pos, by.pos).setY(0).normalize(); else _v.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw))
      this.mover.stagger(_v, 0.4)
    }
  }

  _onBlast(car) {
    const a = this.actor, d = car.pos.distanceTo(a.pos)
    _v.subVectors(car.pos, this.game.cam.camera.position).normalize()
    if (d < 45) this.game.cam.impulse(_v, 1.6 * (1 - d / 45))
    if (!a.alive || a.vehicle || d > 8.5) return
    this.entry.cancel()
    _v.subVectors(a.pos, car.pos).setY(0).normalize().multiplyScalar(11 * (1 - d / 11)); _v.y = 6.5 * (1 - d / 12)
    this.mover.ragdoll(_v)
  }

  _onImpact({ vehicle, point, normal, impact }) {
    const a = this.actor
    if (vehicle === a.vehicle) { this.game.cam.impulse(normal, Math.min(1, impact / 18)); return }
    const d = point.distanceTo(a.pos)
    if (d < 14) this.game.cam.impulse(_v.subVectors(point, a.pos).normalize(), Math.min(0.5, impact / 30) * (1 - d / 14))
  }

  _foot(dt, input) {
    const g = this.game, a = this.actor, b = this.body, cam = g.cam, inv = this.inv, m = this.mover
    const w = inv.def
    // weapon selection
    if (input.pressed.has('nextWeapon')) inv.cycle(1)
    if (input.pressed.has('prevWeapon')) inv.cycle(-1)
    for (let s = 1; s <= 5; s++) if (input.pressed.has('slot' + s)) inv.selectSlot(s - 1)
    const armed = m.armed
    a.weapon = m.swimming || m.scripted ? null : w.model

    const firing = armed && input.fire && inv.reloading <= 0
    if (firing || (armed && input.aim)) this.aimHold = w.melee ? 0.25 : 0.7
    else this.aimHold = Math.max(0, this.aimHold - dt)
    const aiming = armed && (input.aim || this.aimHold > 0) && !w.melee
    const mode = aiming && input.aim ? 'aim' : 'foot'
    cam.look(dt, input, mode)

    // what the player asks for, in world space
    const c = this._cmd, h = cam.viewYaw
    const fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx
    const wx = fx * input.moveY + rx * input.moveX, wz = fz * input.moveY + rz * input.moveX
    c.mag = Math.min(1, Math.hypot(wx, wz))
    if (c.mag > 0.01) { const l = Math.hypot(wx, wz); c.x = wx / l; c.z = wz / l } else { c.x = c.z = 0; c.mag = 0 }
    c.fwd = input.moveY; c.side = input.moveX
    c.yaw = h; c.pitch = cam.pitch
    c.sprint = input.sprint; c.crouch = input.crouch; c.walk = !!input.walk; c.jump = input.jump || input.pressed.has('jump')
    c.aiming = aiming; c.firing = firing || (armed && this.aimHold > 0 && w.melee); c.firstPerson = cam.firstPerson
    a.aiming = aiming
    a.aimPitch = -cam.pitch + 0.1
    if (this.entry.active) this.entry.update(dt, c); else m.update(dt, c)
    if (a.vehicle) { this._drive(dt, input); return }

    // the camera follows once the body has moved
    const o = this._camOpts, s = m.state
    o.vel.copy(b.vel).setY(0)
    if (s === 'over' || s === 'enter') o.vel.clampLength(0, 3)
    o.grounded = a.grounded
    o.armed = aiming && !input.aim
    if (s !== 'over') o.above = s === 'hang' && Math.cos(g.cam.viewYaw - a.yaw) < 0.2   // the camera stands on top of the wall
    o.pose = s === 'swim' ? (m.underwater ? 'dive' : 'swim') : s === 'hang' || (s === 'over' && o.above) ? 'hang' : s === 'climb' ? 'climb' : s === 'ragdoll' ? 'down' : a.crouch || s === 'slide' || s === 'roll' ? 'low' : null
    o.eye = null
    // rolling heads make poor cameras: tumbles are watched from outside
    if (cam.firstPerson && s !== 'ragdoll' && s !== 'roll' && s !== 'getup') {
      const v = a.vis
      v.boneWorld('head', _eye).sub(v.root.position)
      const f = 0.13
      this._eyeY = this._eyeY === undefined ? _eye.y : this._eyeY + (_eye.y - this._eyeY) * Math.min(1, dt * 14)
      o.eye = _eye.set(b.pos.x + _eye.x * 0.4 + fx * f, a.pos.y + this._eyeY + 0.03, b.pos.z + _eye.z * 0.4 + fz * f)
    }
    cam.update(dt, g.world, input, a.pos, mode, o)

    // weapons
    inv.cooldown = Math.max(0, inv.cooldown - dt)
    this.spread = Math.max(0, this.spread - dt * 1.8)
    if (inv.reloading > 0) {
      inv.reloading -= dt
      if (inv.reloading <= 0) inv.finishReload()
    } else if (armed) {
      if (input.pressed.has('reload') && inv.canReload()) this._reload()
      if (input.fire && inv.cooldown <= 0 && (w.auto || input.pressed.has('fireEdge') || !this._wasFire)) {
        if (w.melee) this._melee(w)
        else if (inv.ammo.clip > 0) this._shoot(w)
        else if (inv.canReload()) this._reload()
        else if (!this._wasFire) { g.audio?.play('empty'); inv.cooldown = 0.3 }
      }
    }
    this._wasFire = input.fire
  }

  _reload() {
    const dur = this.actor.playReload() || 1.4
    this.inv.reloading = dur
    this.game.audio?.play('reload')
  }

  _melee(w) {
    const g = this.game, a = this.actor
    this.inv.cooldown = w.rate
    a.vis.punch()
    g.audio?.play('punch')
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw)
    let best = null, bd = w.range
    for (const t of g.targets()) {
      if (t === a || !t.alive || t.vehicle) continue
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.45 && Math.abs(t.pos.y - a.pos.y) < 1.5) { bd = d; best = t }
    }
    if (best && g.canHurt(a, best)) {
      _dir.set(fx, 0, fz)
      g.hurt(best, w.dmg, { by: a, dir: _dir, zone: 'torso', weapon: 'fist' })
      g.fx.blood(best.chestPos(_c), _dir)
      g.ui.hud.hitmarker(!best.alive)
    }
  }

  _shoot(w) {
    const g = this.game, a = this.actor, cam = g.cam, inv = this.inv
    inv.cooldown = w.rate
    inv.ammo.clip--
    a.playFire()
    const moving = Math.hypot(a.vel.x, a.vel.z)
    const base = w.spread * (a.aiming && g.input.aim ? 0.55 : 1) * (a.crouch ? 0.7 : 1) + this.spread + moving * 0.0035
    this.spread = Math.min(0.06, this.spread + w.kick * 1.6)
    cam.pitch -= w.kick * (0.6 + Math.random() * 0.6)
    cam.yaw += (Math.random() - 0.5) * w.kick
    cam.shake = Math.max(cam.shake, w.kick * 1.4)
    a.vis.muzzleWorld(_muz)
    g.fx.muzzle(_muz)
    g.audio?.play(w.sound, { pos: _muz })
    // start the ray level with the player so nothing between camera and avatar is hit
    a.chestPos(_c)
    const t0 = Math.max(0, _c.sub(cam.aimOrigin).dot(cam.aimDir) - 0.1)
    let anyHit = false, kill = false
    const pellets = w.pellets || 1
    for (let i = 0; i < pellets; i++) {
      spreadDir(cam.aimDir, base, _dir)
      this._assist(_dir, t0, w.range)
      _start.copy(cam.aimOrigin).addScaledVector(_dir, t0)
      const res = g.traceShot(_start, _dir, w.range, a)
      _end.copy(_start).addScaledVector(_dir, res.dist)
      if (i < 3) g.fx.tracer(_muz, _end)
      if (res.actor) {
        g.fx.blood(_end, _dir)
        if (g.canHurt(a, res.actor)) {
          const falloff = THREE.MathUtils.clamp(1.15 - res.dist / w.range, 0.35, 1)
          g.hurt(res.actor, w.dmg * falloff, { by: a, dir: _dir, zone: res.zone, weapon: w.id })
          anyHit = true
          if (!res.actor.alive) kill = true
        }
      } else if (res.vehicle) {
        g.fx.spark(_end, _n.copy(_dir).negate())
        g.hurtVehicle(res.vehicle, w.dmg * 1.4, a)
        anyHit = true
      } else if (res.world) g.fx.impact(_end, res.normal, res.surf)
      else if (_end.y < 0.2 && _dir.y < 0) g.fx.splash(_end.set(_end.x, 0, _end.z))
    }
    if (anyHit) g.ui.hud.hitmarker(kill)
    g.onLocalShot(_muz, _end, w)
  }

  // gentle aim assist on touch screens: bend the shot towards a hostile close to the crosshair
  _assist(dir, t0, range) {
    const g = this.game
    if (!g.input.touch?.active) return
    let best = null, bc = 0.985
    for (const t of g.targets()) {
      if (t === this.actor || !t.alive || !g.canHurt(this.actor, t)) continue
      t.chestPos(_c)
      _v.subVectors(_c, g.cam.aimOrigin)
      const d = _v.length()
      if (d > range || d < t0) continue
      const c = _v.dot(dir) / d
      if (c > bc) { bc = c; best = _v.clone().multiplyScalar(1 / d) }
    }
    if (best) dir.lerp(best, 0.75).normalize()
  }

  _enterExit() {
    const g = this.game, a = this.actor, m = this.mover
    if (this.exitLock > 0) return
    if (this.entry.active) { if (this.entry.phase === 'walk') this.entry.cancel(); return }
    if (a.vehicle) { this.entry.leave(); return }
    if (m.state !== 'ground' && m.state !== 'slide') return
    const car = g.vehicles.nearest(a.pos, 3)
    if (car) this.entry.start(car)
  }

  teleportKeepCam(x, y, z, yaw) {
    this.body.pos.set(x, y, z)
    this.body.vel.set(0, 0, 0)
    this.body.grounded = false
    this.entry.phase = null
    this.mover.settle()
    this.actor.pos.copy(this.body.pos)
    this.actor.yaw = yaw
    this.actor.vis.snap()
  }

  _drive(dt, input) {
    const g = this.game, a = this.actor, car = a.vehicle
    const ctl = g.carControl
    if (a.seat === 0) {
      ctl.throttle = input.moveY
      ctl.steer = -input.moveX
      ctl.handbrake = input.jump
      if (input.pressed.has('horn')) { g.audio?.play('horn', { pos: car.pos }); g.sysSend('core', { k: 'horn', v: car.id }); g.events.emit('horn', { vehicle: car, by: a }) }
      if (car.beacon && input.pressed.has('lights')) car.sirenOn = !car.sirenOn
      if (input.pressed.has('radio')) g.audio?.radio?.next()
    }
    a.pos.copy(car.pos)
    a.vel.copy(car.vel)
    this.body.pos.copy(car.pos)
    a.yaw = car.yaw
    const o = this._carOpts
    o.vel.copy(car.vel); o.speed = Math.abs(car.speed); o.yaw = car.yaw; o.quat = car.quat; o.reverse = car.speed < -1
    o.length = car.def.length; o.height = car.def.height; o.lookBack = input.lookBack
    o.lens = g.cam.carView === 'bonnet' ? bonnetSpot(car) : null
    g.cam.update(dt, g.world, input, car.pos, 'car', o)
    if (car.wrecked || car.sunk) { this.exitLock = 0; this._enterExit() }
  }

  _pickups() {
    const g = this.game, a = this.actor
    if (a.vehicle) return
    for (const p of g.pickups.list) {
      if (!p.active) continue
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z
      if (dx * dx + dz * dz < 1.7 && Math.abs(p.pos.y - a.pos.y) < 2) g.pickups.tryCollect(p, a)
    }
  }
}

// which surface is the player on, for audio
export function surfName(s) { return s === SURF.grass ? 'grass' : s === SURF.sand ? 'sand' : s === SURF.dirt ? 'dirt' : 'hard' }
