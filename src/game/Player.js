import { bonnetSpot } from './move/bonnet.js'
import * as THREE from 'three'
import { Body } from './Body.js'
import { Inventory, WEAPONS } from './Weapons.js'
import { SURF } from '../world/World.js'
import { CHAR_SCALE } from './Scale.js'
import { Mover } from './move/Mover.js'
import { Entry } from './move/Entry.js'
import { Overlay } from './move/Overlay.js'
import { Melee } from '../systems/combat/melee.js'
import { Gun } from '../systems/combat/gun.js'
import { Cover } from '../systems/combat/cover.js'
import { Thrower } from '../systems/combat/throwing.js'

const _c = new THREE.Vector3(), _v = new THREE.Vector3()
const _eye = new THREE.Vector3()

// The locally controlled avatar: controls, vehicles, pickups. Movement lives in move/Mover.js, fighting in
// src/systems/combat/{melee,gun,cover,throwing}.js.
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
    this.handsFull = false   // carrying something: no shooting, no fighting, no running. Set and cleared by whoever fills them; a number (0 to 1) says how fast one still walks, 1 for things that do not hinder
    this.jumpMute = false    // Space was used for something else: wait until it is let go
    this.mover = new Mover(this)
    this.entry = new Entry(this, this.mover)
    this.overlay = new Overlay(game)
    this.melee = new Melee(this)
    this.gun = new Gun(this)
    this.cover = new Cover(this)
    this.thrower = new Thrower(this)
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
    this.melee.dispose()
    this.thrower.dispose()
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
    this.cover.leave(); this.melee.cancel()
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
    const hide = !cut && !!(cam.close && !a.vehicle || (a.vehicle && cam.carView === 'bonnet' && !input.lookBack))
    if (a.vis.root.visible === hide) a.vis.root.visible = !hide
    this.overlay.update(cam.underwater)
    const hud = g._hudState
    if (hud) { hud.stamina = this.mover.stamina; hud.breath = a.alive && (this.mover.underwater || (this.mover.swimming && this.mover.breath < 0.99)) ? this.mover.breath : null }
  }

  _dead(dt, input) {
    const g = this.game
    g.carControl.throttle = 0; g.carControl.steer = 0
    this.entry.phase = null
    this.cover.leave(); this.melee.cancel(); this.gun.drop(); this.thrower.update(dt, input, false, false, false)
    this.actor.driveBy = false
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
    if (cause === 'fall' || cause === 'drown' || cause === 'fire' || WEAPONS[cause]?.melee) return
    if (cause === 'car') {
      // harm() starts at a change of speed of 3 m/s, which nobody stays upright through; the vehicle does the rest
      _v.copy(by?.vehicle ? by.vehicle.vel : this.body.vel).setY(0)
      const v = Math.min(_v.length(), 3 + amount / 3.2)
      _v.setLength(Math.max(0.5, v * 0.12)).setY(0.2); this.mover.ragdoll(_v)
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
    this.game.input.driving = this.game.input.flying = false
    const g = this.game, a = this.actor, b = this.body, cam = g.cam, inv = this.inv, m = this.mover, gun = this.gun, melee = this.melee, cover = this.cover
    a.driveBy = false
    if (this.handsFull) { input.fire = input.aim = false; input.pressed.delete('reload'); cover.leave() }
    // weapon selection
    const was = inv.current
    if (!this.handsFull) {
      if (input.pressed.has('nextWeapon')) inv.cycle(1)
      if (input.pressed.has('prevWeapon')) inv.cycle(-1)
      for (let s = 1; s <= 6; s++) if (input.pressed.has('slot' + s)) inv.selectSlot(s - 1)
    }
    if (inv.current !== was) gun.away = false
    if (input.pressed.has('horn')) gun.holster()
    if (input.pressed.has('radio')) cover.toggle()
    const w = inv.def, armed = m.armed && !this.handsFull

    // hands: throw, then blows, then guns
    const throwing = this.thrower.update(dt, input, armed && !melee.busy, g.input.down.has('lights'), input.fire && gun.ready)
    const model = gun.hold(dt, throwing ? this.thrower.kind : null, armed)
    a.weapon = m.swimming || m.scripted || this.handsFull ? null : model
    const isGun = !w.melee && !w.thrown && !gun.away && !throwing

    const firing = armed && isGun && input.fire && !gun.load
    if (firing || (armed && input.aim && isGun)) this.aimHold = 0.7
    else this.aimHold = isGun ? Math.max(0, this.aimHold - dt) : 0
    const aiming = armed && isGun && !melee.busy && (input.aim || this.aimHold > 0)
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
    c.slow = this.handsFull ? (this.handsFull === true ? 0.62 : this.handsFull < 1 ? this.handsFull : 0) : 0
    if (this.handsFull && c.slow < 0.75 && c.slow) c.jump = c.crouch = false // pulling something heavy
    if (this.jumpMute) { this.jumpMute = c.jump; c.jump = false }
    const jump = c.jump
    c.aiming = aiming; c.firing = firing || throwing; c.firstPerson = cam.firstPerson
    const fight = melee.update(dt, input, c, gun.away || throwing ? WEAPONS.fist : w, armed && !throwing && !gun.swap && !(gun.away && input.fire && !w.melee))
    if (fight && melee.move) cover.leave()
    const hidden = cover.update(dt, input, c, armed && isGun && !fight)
    if (jump && !c.jump) this.jumpMute = true
    a.aiming = c.aiming && !fight && isGun
    a.aimPitch = -cam.pitch + 0.1
    if (this.entry.active) this.entry.update(dt, c); else m.update(dt, c)
    cover.settle(dt)
    if (a.vehicle) { cover.leave(); melee.cancel(); this._drive(dt, input); return }

    // the camera follows once the body has moved
    const o = this._camOpts, s = m.state
    o.vel.copy(b.vel).setY(0)
    if (s === 'over' || s === 'enter') o.vel.clampLength(0, 3)
    o.grounded = a.grounded
    o.armed = aiming && !input.aim
    o.zoom = isGun && !gun.away && !gun.swap ? w.zoom || 0 : 0
    if (s !== 'over') o.above = s === 'hang' && Math.cos(g.cam.viewYaw - a.yaw) < 0.2   // the camera stands on top of the wall
    o.pose = s === 'swim' ? (m.underwater ? 'dive' : 'swim') : s === 'hang' || (s === 'over' && o.above) ? 'hang' : s === 'climb' ? 'climb' : s === 'ragdoll' ? 'down' : hidden ? null : a.crouch || s === 'slide' || s === 'roll' ? 'low' : null
    o.shoulder = hidden ? (cover.edge && !cover.low ? cover.edge : 0) : 0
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

    // round a corner nothing is fired before the shoulder is out
    if (hidden && input.aim && cover.lean < 0.75) inv.cooldown = Math.max(inv.cooldown, 0.02)
    gun.update(dt, input, armed && !fight && !throwing, hidden && cover.blind ? cover.gun : null)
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
    g.input.driving = a.seat === 0; g.input.flying = g.input.driving && (car.kind === 'heli' || car.kind === 'plane')
    const ctl = g.carControl
    if (a.seat === 0) {
      ctl.throttle = input.moveY
      ctl.steer = -input.moveX
      ctl.handbrake = input.jump
      if (input.pressed.has('horn')) { g.audio?.play('horn', { pos: car.pos }); g.sysSend('core', { k: 'horn', v: car.id }); g.events.emit('horn', { vehicle: car, by: a }) }
      if (car.beacon && input.pressed.has('lights')) car.sirenOn = !car.sirenOn
      if (input.pressed.has('radio')) g.audio?.radio?.next()
    }
    for (let s = 1; s <= 5; s++) if (input.pressed.has('slot' + s)) this.inv.selectSlot(s - 1)
    this._ridden = car; this._input = input
    this.thrower.update(dt, input, false, false, false)
    if (car.wrecked || car.sunk) { this.exitLock = 0; this._enterExit() }
  }

  // after the vehicles have moved: camera and gun go with the place the car is drawn in, not the one of the last picture
  follow(dt) {
    const g = this.game, a = this.actor, car = a.vehicle, input = this._input
    if (!car || this._ridden !== car) return
    this._ridden = null
    a.pos.copy(car.pos)
    a.vel.copy(car.vel)
    this.body.pos.copy(car.pos)
    a.yaw = car.yaw
    const o = this._carOpts
    o.vel.copy(car.vel); o.speed = Math.abs(car.speed); o.yaw = car.rb.R[4] > 0.35 || car.speed ** 2 < 4 ? car.yaw : undefined; o.quat = car.quat; o.reverse = car.speed < -1
    o.length = car.def.length; o.height = car.def.height; o.lookBack = input.lookBack
    o.lens = g.cam.carView === 'bonnet' ? bonnetSpot(car) : null
    o.turn = car.kind === 'boat' || !car.motion.car ? 0 : car.angVel.y; o.slide = car.motion.car?.beta || 0
    g.cam.update(dt, g.world, input, car.pos, 'car', o)
    this.gun.drive(dt, input)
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
