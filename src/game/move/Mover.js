// Everything the local player does on foot, in the water and on walls. Owns the body's velocity and the pose keys.
import * as THREE from 'three'
import { SURF } from '../../world/World.js'
import { capsuleFree } from '../../world/Collision.js'
import { ragdollWorld } from '../../chars/Ragdoll.js'
import { boxes } from '../../physics/people.js'
import { findLedge, findBank, edgeAt, findLadder, findCar } from './Probe.js'
import { carFloor } from './cars.js'

export const SPEED = { walk: 1.9, jog: 4.6, sprint: 7.4, crouch: 1.9, aim: 2.7, limp: 0.62 }
const STAND = 1.94, CROUCH = 1.3, LOW = 1.0
const FLOAT_Y = -1.45          // feet below the surface while swimming
const HANG_Y = 2.15            // hands above the feet while hanging
const REACH = 2.62             // highest edge that can be reached from the ground
const FENCE = 3.5              // tallest fence that can be climbed
const DEEP = -16

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = (t) => t * t * (3 - 2 * t)
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d))
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3()
const _hit = {}
const NO_POSE = { swim: 0, climb: null, climbSpeed: 0, hang: false, slide: false, limp: 0, stamina: 1 }

export class Mover {
  constructor(local) {
    this.local = local
    this.game = local.game
    this.body = local.body
    this.actor = local.actor
    this.pose = { ...NO_POSE }
    this.shot = { seq: 0, type: 0, arg: 0 }   // last one-shot, for other players
    ragdollWorld(this.game.world, (x, y, z, reach, out) => boxes(this.game.vehicles.list, x, y, z, reach, out))
    this.body.extraGround = (x, z, top, bottom) => carFloor(this.game.vehicles.list, x, z, top, bottom)   // bonnets and roofs carry somebody
    this.reset()
  }

  reset() {
    this.state = 'ground'
    this.t = 0
    this.wedge = { x: 1e9, y: 0, z: 0, t: 0, sx: 0, sz: 0, n: 0, trail: Array.from({ length: 8 }, () => [0, 0, 0, 0]) }
    this.move = null
    this.stamina = 1
    this.spent = false
    this.breath = 1
    this.rest = 0
    this.recover = 0; this.recoverK = 1
    this.skid = 0
    this.crouched = false
    this.jumpBuf = 0
    this.coyote = 0
    this.bumpT = 0
    this.staggerT = 0
    this.wasJump = false; this.wasCrouch = false
    this.grabT = 0
    this.stepT = 0
    this.ripple = 0
    this.pushT = 0
    this.fallFrom = this.body.pos.y
    this.body.height = STAND
    this.body.lift = 0
    this.body.swimming = false
    Object.assign(this.pose, NO_POSE)
    this.actor.vis.setState(this.pose)
  }

  // back to plain standing, keeping stamina and breath
  settle() {
    this.go('ground')
    this.move = null
    this.crouched = false
    this.skid = this.recover = this.staggerT = 0
    this.body.lift = 0
    this.body.airTime = 0
    this.body.swimming = false
    this.body.height = STAND
    Object.assign(this.pose, NO_POSE)
    this.actor.vis.setState(this.pose)
  }

  // hands are free for weapons
  get armed() { return this.state === 'ground' && this.staggerT <= 0 }
  // the state machine is moving the body by itself
  get scripted() { return this.state !== 'ground' && this.state !== 'swim' && this.state !== 'slide' }
  get swimming() { return this.state === 'swim' }
  get underwater() { return this.state === 'swim' && this.pose.swim === 2 }

  has(key) { return key in this.actor.vis.state || typeof this.actor.vis[key] === 'function' }

  // plays a one-shot on the rig and tells the other players; returns its length
  play(type, arg, fallback) {
    const v = this.actor.vis
    this.shot.seq = (this.shot.seq + 1) & 63
    this.shot.type = type
    this.shot.arg = typeof arg === 'number' ? arg : 0
    const n = SHOTS[type]
    if (n === 'stagger') { this.shot.arg = arg ? Math.atan2(arg.x, arg.z) : 0 }
    if (n === 'dodge') { v.dodge(_w.set(Math.sin(arg), 0, Math.cos(arg))); return fallback }
    if (typeof v[n] !== 'function') { if (n === 'stagger') v.hit(arg || undefined); return fallback }
    return v[n](arg) || fallback
  }

  sound(name, o) { this.game.audio?.play(name, o) }

  noise(loudness, kind) {
    if (loudness > 0.03) this.game.events.emit('noise', { x: this.actor.pos.x, z: this.actor.pos.z, by: this.actor, loudness, kind })
  }

  go(state) { this.state = state; this.t = 0 }

  // ---- frame ---------------------------------------------------------------
  // cmd: { x, z (world direction, unit), mag (0..1), fwd, side (raw stick), yaw (view), pitch, sprint, crouch, walk, jump, aiming, firing }
  update(dt, cmd) {
    const b = this.body, a = this.actor
    this.t += dt
    cmd.jumpEdge = cmd.jump && !this.wasJump
    cmd.crouchEdge = cmd.crouch && !this.wasCrouch
    this.wasJump = cmd.jump; this.wasCrouch = cmd.crouch
    this.grabT = Math.max(0, this.grabT - dt)
    this.bumpT = Math.max(0, this.bumpT - dt)
    this.staggerT = Math.max(0, this.staggerT - dt)
    if (this.game.world.ready(b.pos.x, b.pos.z, 28)) this['_' + this.state](dt, cmd)
    const sprinting = this.state === 'ground' && this.sprinting
    if (sprinting || (this.state === 'swim' && this.sprinting)) { this.stamina = Math.max(0, this.stamina - dt / 16); this.rest = 0.9; if (!this.stamina) this.spent = true } else {
      this.rest -= dt
      if (this.rest <= 0) this.stamina = Math.min(1, this.stamina + dt / (cmd.mag > 0.1 ? 14 : 8))
      if (this.stamina > 0.25) this.spent = false
    }
    if (!this.underwater) this.breath = Math.min(1, this.breath + dt / 2.5)
    // show it
    a.pos.set(b.pos.x, b.viewY(), b.pos.z)
    a.vel.copy(b.vel)
    const airOk = this.state !== 'ground' && this.state !== 'slide'
    a.grounded = this.state === 'ground' || this.state === 'slide' ? b.grounded || (this.coyote > 0 && b.vel.y <= 0) : airOk && this._posed()
    a.crouch = this.crouched && this.state !== 'swim'
    const p = this.pose
    p.stamina = this.stamina
    p.limp = a.hp < a.maxHp * 0.25 && this.state === 'ground' ? clamp(1 - a.hp / (a.maxHp * 0.25), 0.35, 1) : 0
    a.vis.setState(p)
  }

  // does the rig have its own pose for the current state? Otherwise it is shown as airborne.
  _posed() {
    const s = this.state
    return this.has(s === 'enter' ? 'reach' : s === 'getup' ? 'getUp' : s === 'over' ? this.move?.pose || 'vault' : s)
  }

  // ---- on the ground and in the air ----------------------------------------
  _ground(dt, cmd) {
    const g = this.game, b = this.body, a = this.actor, w = g.world
    const pos = b.pos, vel = b.vel
    this.pose.slide = false
    // water?
    const depth = -pos.y
    if (depth > (b.grounded ? 1.4 : 1.2)) { this._enterWater(); return }
    const wet = b.grounded && depth > 0.05 ? clamp(depth / 1.4, 0, 1) : 0

    // crouch, and stay down where there is no room to stand
    const want = cmd.crouch && b.grounded
    if (want || (b.ceiling && b.grounded && !this.crouched && !b.fits(w, STAND))) this.crouched = true
    else if (this.crouched && (!b.grounded || b.fits(w, STAND))) this.crouched = false
    b.height = this.crouched ? CROUCH : STAND

    let s = Math.hypot(vel.x, vel.z)
    if (cmd.crouchEdge && b.grounded && s > 5.6) { this._startSlide(s); return }

    // speed wanted
    const hurt = this.pose.limp
    let mag = cmd.mag
    const canSprint = cmd.sprint && !cmd.aiming && !cmd.slow && !this.crouched && mag > 0.6 && !this.spent && !hurt && wet < 0.45
    this.sprinting = canSprint && s > 4.8
    let speed = mag < 0.55 ? (mag / 0.55) * SPEED.walk : SPEED.walk + ((mag - 0.55) / 0.45) * (SPEED.jog - SPEED.walk)
    if (canSprint) speed = SPEED.sprint
    if (cmd.aiming) speed = Math.min(speed, SPEED.aim)
    if (cmd.walk || this.crouched) speed = Math.min(speed, SPEED.crouch * mag)
    if (hurt) speed *= 1 - (1 - SPEED.limp) * hurt
    if (cmd.slow) speed *= cmd.slow
    if (b.surf === SURF.sand && b.grounded) speed *= 0.84
    speed *= 1 - wet * 0.62
    const n = b.normal
    if (b.grounded && n.y < 0.985 && s > 0.3) {
      const grade = -(n.x * vel.x + n.z * vel.z) / (n.y * s)
      speed *= grade > 0 ? 1 - Math.min(0.55, grade * 0.6) : 1 + Math.min(0.08, -grade * 0.12)
    }
    // stairs are flat steps to the normal: what counts is how fast the feet climb
    if (b.grounded && s > 0.4) { const k = Math.min(1, dt * 4); this.rise = (this.rise || 0) * (1 - k) + clamp(pos.y - (this.lastY ?? pos.y), -0.5, 0.5) * k; this.way = (this.way || s * dt) * (1 - k) + s * dt * k; this.climb = this.rise / Math.max(0.003, this.way); if (n.y >= 0.985 && this.climb > 0.2) speed *= 1 - Math.min(0.42, this.climb * 0.55) } else this.climb = this.rise = 0
    this.lastY = pos.y
    if (this.recover > 0) { this.recover -= dt; speed *= this.recoverK }
    if (this.staggerT > 0) speed *= 0.25

    if (b.grounded) { this.coyote = 0.12; this.jumped = false } else this.coyote = Math.max(0, this.coyote - dt)

    if (b.grounded) this._steer(dt, cmd, mag, speed, s)
    else if (mag > 0.05) {
      // a little control in the air, never faster than the run-up
      const k = 7 * dt * mag, cap = Math.max(s, 3.2)
      vel.x += cmd.x * k; vel.z += cmd.z * k
      s = Math.hypot(vel.x, vel.z)
      if (s > cap) { vel.x *= cap / s; vel.z *= cap / s }
    }
    // no balancing on the edge of a fence
    if (b.thin && b.grounded) {
      const e = w.ground(pos.x + n.x, pos.z + n.z, pos.y - 0.1, 0.5, _hit)
      if (!e) { const h = mag > 0.1 ? Math.atan2(cmd.x, cmd.z) : a.yaw; vel.x += Math.sin(h) * 6 * dt; vel.z += Math.cos(h) * 6 * dt }
    }

    // jump, vault, mantle, climb
    if (cmd.jumpEdge) this.jumpBuf = 0.14; else this.jumpBuf = Math.max(0, this.jumpBuf - dt)
    if (this.jumpBuf > 0 && this.coyote > 0 && this.recover < 0.12 && this.staggerT <= 0) {
      this.jumpBuf = 0
      if (this._obstacle(cmd, s)) return
      if (this.crouched && !b.fits(w, STAND)) return
      this.crouched = false
      b.height = STAND
      b.grounded = false
      this.coyote = 0
      this.jumped = true
      vel.y = (this.pose.limp ? 5.2 : 6.6) * (1 - wet * 0.5)
      const h = mag > 0.1 ? Math.atan2(cmd.x, cmd.z) : a.yaw
      const push = mag > 0.1 ? 0.7 : 0
      vel.x += Math.sin(h) * push; vel.z += Math.cos(h) * push
      this.stamina = Math.max(0, this.stamina - 0.04)
      this.sound('step', { surf: b.surf, volume: 0.6 })
      this.noise(0.25, 'jump')
    }
    const wasG = b.grounded
    const landed = b.step(w, dt)
    if (!b.grounded && vel.y < -4 && this._under()) return
    if (landed) this._land(landed, cmd)
    if (this.state !== 'ground') return

    // ran or was carried off something high
    if (wasG && !b.grounded && this.crouched && cmd.mag > 0.1 && s < 2.4 && this._hangFromEdge()) return
    if (!b.grounded) {
      if (this.grabT <= 0 && (cmd.jump || (mag > 0.3 && (this.jumped || vel.y < -4))) && vel.y < 3.5 && this._grab(cmd)) return
      if (b.airTime > 0.9 && vel.y < -19) { this.ragdoll(null); return }
    }
    // straight into a wall at speed
    if (b.wallHit > 5.4 && b.grounded && !this.bumpT) {
      this.bumpT = 1.2
      const back = _d.copy(b.wall)
      this.stagger(back, 0.4)
      this.sound('thud', { volume: 0.4 })
      this.noise(0.4, 'bump')
      vel.x = back.x * 1.2; vel.z = back.z * 1.2
    }
    if (b.grounded && mag > 0.5 && this._ladderFoot(dt, cmd)) return
    this._unwedge(dt, cmd, mag)
    this._shove(dt)
    this._face(dt, cmd, mag, s)
    this._steps(dt, wet)
  }

  // Last resort in odd corners of the map: pushing several ways for a while without getting anywhere
  // puts the player back on the last roomy spot they walked over.
  _unwedge(dt, cmd, mag) {
    const b = this.body, p = b.pos, w = this.wedge
    if (Math.hypot(p.x - w.x, p.z - w.z) > 0.5 || Math.abs(p.y - w.y) > 1.5) {
      w.x = p.x; w.y = p.y; w.z = p.z; w.t = w.sx = w.sz = 0
      if (b.grounded && !this.crouched) { const c = w.trail[w.n = (w.n + 1) % w.trail.length]; c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = 1 }
      return
    }
    if (mag < 0.3 || !b.grounded) return
    w.t += dt; w.sx += cmd.x * dt; w.sz += cmd.z * dt
    if (w.t < 3.5) return
    const oneWay = Math.hypot(w.sx, w.sz) > w.t * 0.7
    w.t = w.sx = w.sz = 0
    if (!oneWay) this._backOut()
  }

  // falling with the street overhead that one walked on a moment ago: gone through a crack, back to where one stood
  _under() {
    const p = this.body.pos, w = this.wedge, c = w.trail[w.n]
    if (!(c[1] > 1) || p.y > c[1] - 1.7 || (c[0] - p.x) ** 2 + (c[2] - p.z) ** 2 > 400) return false
    const h = this.game.world.ground(p.x, p.z, c[1] + 0.9, 1.8, _hit)
    if (!h || p.y > h.y - 2.1) return false
    p.set(c[0], c[1] + 0.05, c[2]); this.body.vel.set(0, 0, 0); this.body.fell = p.y
    return true
  }

  // to the last roomy spot; false when there is none near
  _backOut() {
    const b = this.body, p = b.pos, w = this.wedge
    for (let i = 0; i < w.trail.length; i++) {
      const c = w.trail[(w.n - i + w.trail.length) % w.trail.length]
      if (!c[3]) continue
      const d = Math.hypot(c[0] - p.x, c[2] - p.z)
      c[3] = 0
      if (d < 0.6 || d > 8 || !b.fits(this.game.world, STAND, c[0], c[1], c[2])) continue
      p.set(c[0], c[1] + 0.02, c[2])
      b.vel.set(0, 0, 0)
      this.crouched = false
      return true
    }
    return false
  }

  // a little dust from the soles
  _scuff() {
    const b = this.body, p = b.pos, soft = b.surf === SURF.sand || b.surf === SURF.grass
    this.game.fx.particle?.(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.06, p.z + (Math.random() - 0.5) * 0.3, b.vel.x * 0.25, 0.3, b.vel.z * 0.25, 0.45, soft ? 0.16 : 0.1, soft ? 0xcabf9f : 0x9a958c, soft ? 0.3 : 0.16, -0.1, 0.5)
  }

  // momentum: speed and direction of travel change at their own rates
  _steer(dt, cmd, mag, speed, s) {
    const vel = this.body.vel
    if (this.skid > 0) {
      this.skid -= dt
      const k = Math.max(0, s - 24 * dt) / (s || 1)
      vel.x *= k; vel.z *= k
      if (Math.random() < dt * 30) this._scuff()
      if (s * k < 1.2 || this.skid <= 0) {
        this.skid = 0
        if (mag > 0.1) { vel.x = cmd.x * 2.4; vel.z = cmd.z * 2.4 }
      }
      return
    }
    if (mag < 0.05) {
      const k = Math.max(0, s - (s > 5 ? 10 : 14) * dt) / (s || 1) // eighty kilograms do not stop on the spot
      vel.x *= k; vel.z *= k
      return
    }
    // against a wall the path cannot swing round, so push straight for where the stick points
    if (cmd.aiming || s < 0.6 || this.body.wallHit > 0) {
      const tx = cmd.x * speed, tz = cmd.z * speed
      const dx = tx - vel.x, dz = tz - vel.z, l = Math.hypot(dx, dz)
      const k = l > 1e-4 ? Math.min(1, (cmd.aiming ? 24 : 14) * dt / l) : 1
      vel.x += dx * k; vel.z += dz * k
      return
    }
    const h = Math.atan2(vel.x, vel.z), wh = Math.atan2(cmd.x, cmd.z), d = angDiff(wh, h)
    if (Math.abs(d) > 2.2 && s > 5.6) {
      this.skid = 0.34
      this.sound('step', { surf: this.body.surf, volume: 0.9 })
      this.noise(0.4, 'skid')
      return
    }
    const rate = clamp(17 - s * 1.65, 5, 16) * dt
    const nh = h + clamp(d, -rate, rate)
    const target = speed * (1 - 0.4 * Math.min(1, Math.abs(d) / 1.6))
    const acc = s > target ? (s > 5 ? 10 : 14) : s < SPEED.jog * 0.95 ? 13 : 5.2
    const ns = approach(s, target, acc * dt)
    vel.x = Math.sin(nh) * ns; vel.z = Math.cos(nh) * ns
  }

  _face(dt, cmd, mag, s) {
    const a = this.actor, vel = this.body.vel
    if (cmd.aiming || cmd.firing || cmd.firstPerson) a.yaw += angDiff(cmd.yaw, a.yaw) * Math.min(1, dt * (cmd.firstPerson ? 30 : 18))
    else if (this.skid > 0) return
    else if (s > 0.8) a.yaw += angDiff(Math.atan2(vel.x, vel.z), a.yaw) * Math.min(1, dt * 15)
    else if (mag > 0.05) a.yaw += angDiff(Math.atan2(cmd.x, cmd.z), a.yaw) * Math.min(1, dt * 13)
  }

  _steps(dt, wet) {
    const b = this.body, s = Math.hypot(b.vel.x, b.vel.z)
    if (!b.grounded || s < 0.7) return
    this.stepT -= dt * (0.45 + s / 6)
    if (this.stepT > 0) return
    this.stepT = 0.4
    const quiet = this.crouched ? 0.3 : 1
    this.sound('step', { surf: wet > 0.1 ? SURF.water : b.surf, volume: (0.3 + Math.min(0.45, s * 0.06)) * quiet })
    this.noise(this.crouched ? 0.04 : s < 2.4 ? 0.12 : s < 5.4 ? 0.32 : 0.6, 'step')
    if (wet > 0.12 && s > 1.5) this.game.fx.splash(_v.set(b.pos.x, 0.02, b.pos.z))
  }

  _land(v, cmd) {
    const b = this.body, g = this.game, a = this.actor
    if (v < 2.5) return
    const h = v * v / 48
    this.sound('land', { volume: v > 13 ? 1 : clamp(v / 14, 0.25, 0.8) })
    this.noise(clamp(v / 18, 0.1, 1), 'land')
    const s = Math.hypot(b.vel.x, b.vel.z)
    const roll = v > 12 && v < 18.5 && s > 2.5 && cmd.mag > 0.3
    const dmg = v > 13.5 ? (v - 13.5) * (v - 13.5) * 0.62 + (v - 13.5) * 3 : 0
    if (dmg > 0) g.hurtLocal(dmg * (roll ? 0.45 : 1), null, null, 'torso', 'fall')
    if (!a.alive) return
    if (v >= 18.5) { this.ragdoll(null, v); return }
    if (roll) { this.roll(Math.max(4.5, s)); return }
    if (v > 6) {
      this.recover = clamp((h - 0.7) * 0.13, 0.06, 0.6)
      this.recoverK = clamp(1 - h * 0.22, 0.15, 0.8)
      const k = v > 12 ? 0.25 : 0.75
      b.vel.x *= k; b.vel.z *= k
      g.cam.dip?.(clamp(v * 0.012, 0, 0.2))
    }
  }

  // walking into people moves them, running through them hurts their pride
  _shove(dt) {
    const g = this.game, b = this.body, a = this.actor
    for (const n of g.npcs.list) {
      if (!n.alive || n.vehicle) continue
      const dx = n.pos.x - b.pos.x, dz = n.pos.z - b.pos.z, d = Math.hypot(dx, dz)
      if (!(d <= 0.72 && d >= 1e-3) || Math.abs(n.pos.y - b.pos.y) > 1.2) continue
      const nx = dx / d, nz = dz / d
      const into = b.vel.x * nx + b.vel.z * nz
      if (into > 3.2 && !(n._shoveT > g.time)) {
        n._shoveT = g.time + 1.1
        _d.set(nx, 0, nz)
        _w.copy(_d).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -n.yaw)
        if (n.vis.stagger) n.vis.stagger(_w); else n.vis.hit(_w)
        this.sound('thud', { pos: n.pos, volume: 0.35 })
        b.vel.x *= 0.72; b.vel.z *= 0.72
        g.events.emit('shove', { npc: n, by: a, speed: into })
      }
      const push = 0.74 - d
      if (g.isHost) {
        const k = push + (n._shoveT > g.time + 0.75 ? into * dt * 1.1 : 0)
        _w.set(b.pos.x, b.pos.y + 0.9, b.pos.z)
        if (!g.world.raycast(_w, _d.set(nx, 0, nz), d + k + 0.4, _hit)) {
          const gr = g.world.ground(n.pos.x + nx * k, n.pos.z + nz * k, n.pos.y + 0.8, 1.6, _hit)
          if (gr) { n.pos.x += nx * k; n.pos.z += nz * k; continue }
        }
      }
      b.pos.x -= nx * push * 0.5; b.pos.z -= nz * push * 0.5
    }
  }

  // ---- parkour -------------------------------------------------------------
  // direction the player means: the stick, or where the character looks
  _aimDir(cmd) {
    if (cmd.mag > 0.15) return _d.set(cmd.x, 0, cmd.z)
    return _d.set(Math.sin(this.actor.yaw), 0, Math.cos(this.actor.yaw))
  }

  // jump pressed on the ground: is there something to vault, climb or mantle?
  _obstacle(cmd, s) {
    const g = this.game, p = this.body.pos
    const dir = this._aimDir(cmd), dx = dir.x, dz = dir.z
    const car = findCar(g, p.x, p.y, p.z, dx, dz, 0.7 + s * 0.09)
    if (car && this._overCar(car, s)) return true
    const l = findLedge(g.world, p.x, p.y, p.z, dx, dz, { max: FENCE, reach: 0.95 + s * 0.13 })
    if (!l) return this._ladderAt(dx, dz)
    // a jump into the water or off a roof over the railing is fine, but only on purpose
    const canCross = l.thin && (l.drop < 4.5 || l.drop === Infinity || cmd.sprint)
    if (l.height <= 1.2) {
      if (canCross && l.across < 1.3) return this._vault(l, s)
      if (l.solid && l.room) return this._mantle(l)
      return false
    }
    if (l.height <= REACH && l.solid && l.room) return this._mantle(l)
    if (canCross && l.across < 0.7) return this._climbFence(l)
    return this._ladderAt(dx, dz)
  }

  // a scripted path; keys: [u, forward 0..1, height 0..1 between start and peak or end]
  _script(kind, dur, path, end) {
    const b = this.body
    this.move = { kind, dur, path, end, x0: b.pos.x, y0: b.viewY(), z0: b.pos.z, yaw0: this.actor.yaw }
    b.lift = 0
    b.grounded = false
    this.go('over')
  }

  _over(dt, cmd) {
    const m = this.move, b = this.body, a = this.actor
    const u = Math.min(1, this.t / m.dur)
    const x = b.pos.x, y = b.pos.y, z = b.pos.z
    m.path(u, b.pos, m)
    b.vel.set((b.pos.x - x) / dt, (b.pos.y - y) / dt, (b.pos.z - z) / dt)
    if (b.vel.lengthSq() > 200) b.vel.setLength(14)
    if (m.yaw !== undefined) a.yaw = m.yaw0 + angDiff(m.yaw, m.yaw0) * Math.min(1, u * 4)
    if (u < 1) return
    this.move = null
    this.go('ground')
    b.vel.set(0, 0, 0)
    b.airTime = 0
    m.end?.(cmd)
  }

  _vault(l, s) {
    const b = this.body
    const y1 = Math.max(l.ly, l.top - 1.5), top = l.top, nx = l.nx, nz = l.nz, ex = l.ex, ez = l.ez, lx = l.lx, lz = l.lz
    const dist = Math.hypot(lx - b.pos.x, lz - b.pos.z)
    let dur = this.play(1, l.height, 0.62)
    if (s > 3) dur = Math.max(0.42, Math.min(dur, dist / s * 1.15))
    const up = Math.hypot(ex - b.pos.x, ez - b.pos.z) / (dist || 1)
    const keep = Math.max(2.2, s * 0.85)
    this.sound('vault', { volume: 0.6 }); this.noise(0.3, 'vault')
    this._script('vault', dur, (u, p, m) => {
      p.x = m.x0 + (lx - m.x0) * u; p.z = m.z0 + (lz - m.z0) * u
      const c = clamp(up, 0.25, 0.7)
      p.y = u < c ? m.y0 + (top - 0.1 - m.y0) * Math.sin((u / c) * Math.PI / 2) : top - 0.1 + (y1 - top + 0.1) * ((u - c) / (1 - c)) ** 2
    }, (cmd) => {
      const f = cmd.mag > 0.1 || s > 3 ? keep : 1
      b.vel.set(-nx * f, y1 > l.ly + 0.1 ? -2 : 0, -nz * f)
      if (Math.hypot(lx - ex, lz - ez) > 0.01) { b.vel.x = (lx - ex) / Math.hypot(lx - ex, lz - ez) * f; b.vel.z = (lz - ez) / Math.hypot(lx - ex, lz - ez) * f }
    })
    this.move.pose = 'vault'
    this.move.yaw = Math.atan2(-nx, -nz)
    return true
  }

  _mantle(l) {
    const b = this.body, h = Math.max(0.3, l.top - b.pos.y)
    const nx = l.nx, nz = l.nz, top = l.top, low = l.room === 'crouch'
    const wx = l.fx ?? l.ex + nx * 0.44, wz = l.fz ?? l.ez + nz * 0.44, peak = Math.max(top, l.peak ?? top), tx = l.ex - nx * 0.46, tz = l.ez - nz * 0.46
    let dur = this.play(2, h, 0.32 + h * 0.3)
    dur = clamp(dur, 0.35, 1.35)
    this.sound('vault', { volume: 0.5 }); this.noise(0.3, 'mantle')
    this._script('mantle', dur, (u, p, m) => {
      const k = ease(clamp(u / 0.18, 0, 1)), f = ease(clamp((u - 0.55) / 0.45, 0, 1))
      p.x = m.x0 + (wx - m.x0) * k + (tx - wx) * f
      p.z = m.z0 + (wz - m.z0) * k + (tz - wz) * f
      p.y = m.y0 + (peak - m.y0) * ease(clamp((u - 0.06) / 0.64, 0, 1)) + (top - peak) * ease(clamp((u - 0.75) / 0.25, 0, 1))
    }, (cmd) => {
      b.grounded = true
      b.normal.set(0, 1, 0)
      if (low) { this.crouched = true; b.height = CROUCH }
      if (cmd.mag > 0.2) b.vel.set(cmd.x * 2, 0, cmd.z * 2)
    })
    this.move.pose = 'mantle'
    this.move.yaw = Math.atan2(-nx, -nz)
    return true
  }

  // up one side, over the top, drop down the other
  _climbFence(l) {
    const b = this.body, nx = l.nx, nz = l.nz, top = l.top
    const wx = l.ex + nx * 0.42, wz = l.ez + nz * 0.42, lx = l.lx, lz = l.lz, ly = l.ly
    const hang = top - 1.05, rise = Math.max(0, hang - b.pos.y)
    const yaw = Math.atan2(-nx, -nz)
    this._script('fence', 0.16 + rise / 2.3, (u, p, m) => {
      const k = ease(clamp(u * m.dur / 0.16, 0, 1)), v = clamp((u * m.dur - 0.1) / Math.max(0.05, m.dur - 0.1), 0, 1)
      p.x = m.x0 + (wx - m.x0) * k; p.z = m.z0 + (wz - m.z0) * k
      p.y = m.y0 + (Math.max(hang, m.y0) - m.y0) * v
      this.pose.climb = 'fence'; this.pose.climbSpeed = 2.3
    }, () => {
      this.pose.climb = null; this.pose.climbSpeed = 0
      const y1 = Math.max(ly, top - 1.75)
      const dur = clamp(this.play(1, 1, 0.6), 0.5, 0.8)
      this._script('vault', dur, (u, p, m) => {
        const f = ease(clamp((u - 0.2) / 0.6, 0, 1))
        p.x = m.x0 + (lx - m.x0) * f; p.z = m.z0 + (lz - m.z0) * f
        p.y = u < 0.5 ? m.y0 + (top - 0.08 - m.y0) * Math.sin(u * Math.PI) : top - 0.08 + (y1 - top + 0.08) * ((u - 0.5) * 2) ** 2
      }, () => { b.vel.set(-nx * 0.8, -3, -nz * 0.8); this.grabT = 0.6 })
      this.move.pose = 'vault'
      this.move.yaw = yaw
    })
    this.move.pose = 'climb'
    this.move.yaw = yaw
    this.move.cancel = true
    this.noise(0.35, 'climb')
    return true
  }

  _overCar(car, s) {
    const b = this.body, p = b.pos, w = this.game.world
    const x = car.x, y0 = p.y, z = car.z, h = car.height, base = car.car.pos.y
    if (car.zone === 'roof') {
      const y = base + h
      if (y - p.y > REACH || !capsuleFree(w, x, y, z, b.radius, STAND)) return false
      const l = Math.hypot(x - p.x, z - p.z) || 1, nx = (p.x - x) / l, nz = (p.z - z) / l
      const dur = clamp(this.play(2, y - p.y, 0.8), 0.4, 1)
      this._script('mantle', dur, (u, q, m) => {
        const f = ease(clamp((u - 0.45) / 0.55, 0, 1))
        q.x = m.x0 + (x - m.x0) * f; q.z = m.z0 + (z - m.z0) * f
        q.y = m.y0 + (y - m.y0) * ease(clamp(u / 0.62, 0, 1))
      }, () => { b.grounded = true })
      this.move.pose = 'mantle'
      this.move.yaw = Math.atan2(-nx, -nz)
      this.sound('thud', { pos: p, volume: 0.3 })
      return true
    }
    const gr = w.ground(x, z, base + 1.2, 2.4, _hit)
    if (!gr || !capsuleFree(w, x, gr.y, z, b.radius, STAND)) return false
    _v.set(p.x, base + 1.2, p.z); _w.set(x - p.x, 0, z - p.z)
    const len = _w.length(); _w.multiplyScalar(1 / len)
    const y1 = gr.y
    if (w.raycast(_v, _w, len, _hit)) return false
    const dur = clamp(Math.max(this.play(1, h, 0.7), s > 3 ? len / s : 0.7), 0.55, 0.85), top = base + h, dx = _w.x, dz = _w.z
    this._script('vault', dur, (u, q, m) => {
      q.x = m.x0 + (x - m.x0) * u; q.z = m.z0 + (z - m.z0) * u
      q.y = u < 0.28 ? y0 + (top - y0) * Math.sin(u / 0.28 * Math.PI / 2) : u < 0.68 ? top : top + (y1 - top) * ((u - 0.68) / 0.32) ** 2
    }, () => { const f = Math.max(2, s * 0.8); b.vel.set(dx * f, 0, dz * f) })
    this.move.pose = 'vault'
    this.move.yaw = Math.atan2(dx, dz)
    this.sound('thud', { pos: p, volume: 0.35 }); this.noise(0.4, 'vault')
    return true
  }

  // ---- hanging from an edge
  _grab(cmd) {
    const b = this.body, p = b.pos, vy = b.vel.y
    if (vy < -15) return false
    const dir = this._aimDir(cmd)
    const l = findLedge(this.game.world, p.x, p.y, p.z, dir.x, dir.z, { min: 1.1, max: 2.5, reach: 0.75 })
    if (!l || !l.solid || l.height < 1.1) return false
    if (l.room && l.height < 1.75) return this._mantle(l)
    return l.height >= 1.75 && this._startHang(l)
  }

  _startHang(l) {
    const b = this.body, x = l.ex + l.nx * 0.4, z = l.ez + l.nz * 0.4
    if (!capsuleFree(this.game.world, x + l.nx * 0.04, l.top - HANG_Y, z + l.nz * 0.04, b.radius, STAND)) return false
    this.hang = { nx: l.nx, nz: l.nz, top: l.top, x, z }
    b.vel.set(0, 0, 0)
    b.grounded = false
    this.crouched = false
    this.sound('land', { volume: 0.3 })
    this.go('hang')
    return true
  }

  // crouch-walked over an edge: turn round and hang from it
  _hangFromEdge() {
    const b = this.body, p = b.pos, w = this.game.world
    const v = b.vel, s = Math.hypot(v.x, v.z)
    if (s < 0.2) return false
    const dx = v.x / s, dz = v.z / s
    if (w.ground(p.x + dx * 0.4, p.z + dz * 0.4, p.y + 0.2, 2.5, _hit)) return false
    // look back at the wall from just outside it
    for (const out of [0.35, 0.6, 0.85]) {
      const l = findLedge(w, p.x + dx * out, p.y - HANG_Y, p.z + dz * out, -dx, -dz, { min: 1.5, max: 2.7, reach: 1.3 })
      if (!l || !l.solid) continue
      if (this._startHang(l)) return true
    }
    return false
  }

  _hang(dt, cmd) {
    const h = this.hang, b = this.body, a = this.actor, p = b.pos, w = this.game.world
    this.pose.hang = true
    b.lift *= Math.exp(-dt * 12)
    const yaw = Math.atan2(-h.nx, -h.nz)
    a.yaw += angDiff(yaw, a.yaw) * Math.min(1, dt * 14)
    const k = 1 - Math.exp(-dt * 16)
    const ox = p.x, oz = p.z
    p.x += (h.x - p.x) * k; p.z += (h.z - p.z) * k; p.y += (h.top - HANG_Y - p.y) * k
    b.vel.set(0, 0, 0)
    this.stamina = Math.max(0, this.stamina - dt / 30); this.rest = 0.5
    // what the stick means, relative to the wall
    const into = -(cmd.x * h.nx + cmd.z * h.nz) * cmd.mag
    const lx = -h.nz, lz = h.nx
    const along = (cmd.x * lx + cmd.z * lz) * cmd.mag
    if (this.t > 0.25) {
      if (cmd.crouchEdge || !this.stamina || (into < -0.6 && cmd.jumpEdge)) {
        const away = cmd.jumpEdge ? 3 : 0.6
        this._letGo(h.nx * away, cmd.jumpEdge ? 3 : 0, h.nz * away)
        return
      }
      if (cmd.jumpEdge || (into > 0.6 && this.t > 0.45)) {
        const l = findLedge(w, p.x, p.y, p.z, -h.nx, -h.nz, { min: 1.4, max: 2.7, reach: 0.9 })
        if (l && l.solid && l.room) { this.pose.hang = false; this._mantle(l); return }
        if (cmd.jumpEdge) { this._letGo(h.nx, 2, h.nz); return }
      }
    }
    if (Math.abs(along) > 0.4) {
      const st = Math.sign(along) * 1.1 * dt, nx = h.x + lx * st, nz = h.z + lz * st
      const side = Math.sign(along) * 0.3
      const e = edgeAt(w, nx + lx * side, nz + lz * side, h.top, h.nx, h.nz)
      if (Math.abs(e - h.top) < 0.12 && capsuleFree(w, nx + h.nx * 0.08, h.top - HANG_Y, nz + h.nz * 0.08, b.radius, STAND)) {
        h.x = nx; h.z = nz; h.top += (e - h.top) * 0.2
        b.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt)
      }
    }
  }

  _letGo(vx, vy, vz) {
    this.pose.hang = false; this.pose.climb = null; this.pose.climbSpeed = 0
    this.grabT = 0.7
    this.body.airTime = 0
    this.body.vel.set(vx, vy, vz)
    this.go('ground')
  }

  // ---- ladders
  _ladderAt(dx, dz) {
    const p = this.body.pos, l = findLadder(this.game.world, p.x, p.y, p.z, 1.2)
    if (!l || p.y > l.hi - 1 || -(l.nx * dx + l.nz * dz) < 0.3) return false
    return this._startLadder(l, 0)
  }

  // pushing against the foot, or stepping off the top backwards
  _ladderFoot(dt, cmd) {
    const p = this.body.pos, l = findLadder(this.game.world, p.x, p.y, p.z, 1.1)
    if (!l) { this.pushT = 0; return false }
    const into = -(l.nx * cmd.x + l.nz * cmd.z)
    const up = p.y < l.hi - 1.2 && into > 0.6, down = Math.abs(p.y - l.hi) < 0.7 && into < -0.6
    this.pushT = up || down ? this.pushT + dt : 0
    if (this.pushT < 0.18) return false
    this.pushT = 0
    return this._startLadder(l, down ? -1 : 0)
  }

  _startLadder(l, from) {
    this.ladder = { ...l }
    this.body.vel.set(0, 0, 0)
    this.body.grounded = false
    this.crouched = false
    if (from < 0) this.body.pos.y = l.hi - 1.1
    this.go('climb')
    return true
  }

  _climb(dt, cmd) {
    const l = this.ladder, b = this.body, p = b.pos, a = this.actor
    const k = 1 - Math.exp(-dt * 14)
    p.x += (l.x + l.nx * 0.42 - p.x) * k; p.z += (l.z + l.nz * 0.42 - p.z) * k
    a.yaw += angDiff(Math.atan2(-l.nx, -l.nz), a.yaw) * Math.min(1, dt * 14)
    const into = clamp(-(cmd.x * l.nx + cmd.z * l.nz) * cmd.mag, -1, 1)
    const dir = Math.abs(cmd.fwd) > 0.2 ? cmd.fwd : into
    let v = Math.abs(dir) > 0.2 ? (dir > 0 ? 2.1 : -2.6) : 0
    if (v < 0 && cmd.sprint) v = -5.5
    if (v > 0 && cmd.sprint && !this.spent) v = 2.9
    p.y += v * dt
    b.vel.set(0, v, 0)
    this.pose.climb = 'ladder'; this.pose.climbSpeed = v
    this.stepT -= Math.abs(v) * dt
    if (this.stepT <= 0) { this.stepT = 0.62; this.sound('ladder', { volume: 0.4 }) }
    if (this.t > 0.2 && (cmd.jumpEdge || cmd.crouchEdge)) { this._letGo(l.nx * (cmd.jumpEdge ? 3.2 : 0.8), cmd.jumpEdge ? 2.5 : 0, l.nz * (cmd.jumpEdge ? 3.2 : 0.8)); return }
    if (p.y > l.hi - 1.05 && v > 0) {
      // the landing at the top may start a step away
      const f = [0.55, 0.85, 1.15].find((e) => this.game.world.ground(l.x - l.nx * e, l.z - l.nz * e, l.hi + 1, 1.6, _hit)), top = _hit.y
      if (f) { this.pose.climb = null; this.pose.climbSpeed = 0; const e = f - 0.4; this._mantle({ nx: l.nx, nz: l.nz, ex: l.x - l.nx * e, ez: l.z - l.nz * e, top, room: 'stand' }) }
      else p.y = l.hi - 1.05
      return
    }
    if (v < 0) {
      const gr = this.game.world.ground(p.x, p.z, p.y + 0.5, 0.55, _hit)
      if (gr) { p.y = gr.y; b.grounded = true; this._letGo(0, 0, 0); b.grounded = true }
    }
  }

  // ---- slide, roll, stagger, ragdoll ----------------------------------------
  _startSlide(s) {
    const b = this.body, h = Math.atan2(b.vel.x, b.vel.z)
    this.slideV = Math.max(s, 7) * 1.06
    this.slideH = h
    this.stamina = Math.max(0, this.stamina - 0.06)
    this.crouched = true
    this.sound('step', { surf: b.surf, volume: 0.9 }); this.noise(0.45, 'slide')
    this.go('slide')
  }

  _slide(dt, cmd) {
    const b = this.body, w = this.game.world, a = this.actor
    this.pose.slide = true
    b.height = LOW
    const n = b.normal, sx = Math.sin(this.slideH), sz = Math.cos(this.slideH)
    const downhill = (n.x * sx + n.z * sz) / n.y
    this.slideV -= (5 - downhill * 14 + (b.surf === SURF.sand || b.surf === SURF.grass ? 1.5 : 0)) * dt
    if (cmd.mag > 0.2) this.slideH += clamp(angDiff(Math.atan2(cmd.x, cmd.z), this.slideH), -1, 1) * (this.t > 1.2 ? 9 : 1.1) * dt
    b.vel.x = sx * this.slideV; b.vel.z = sz * this.slideV
    const landed = b.step(w, dt)
    if (landed) this._land(landed, cmd)
    if (this.state !== 'slide') { this.pose.slide = false; return }
    a.yaw += angDiff(this.slideH, a.yaw) * Math.min(1, dt * 12)
    if (Math.random() < dt * 18) this._scuff()
    const stuck = b.wallHit > 2
    if (stuck) this.slideV = Math.min(this.slideV, 1)
    // keep going while there is no room to get up
    const low = !b.fits(w, CROUCH)
    if (low) { this.slideV = Math.max(this.slideV, 1.6); if (stuck && this.t > 2 && cmd.mag < 0.2) this.slideH += Math.PI; if (this.t > 5 && this._backOut()) return this.settle() }
    if ((this.t > 0.95 || this.slideV < 2.6 || cmd.jumpEdge || !b.grounded || (!cmd.crouch && this.t > 0.45)) && !low) {
      this.pose.slide = false
      this.go('ground')
    }
  }

  roll(speed) {
    const b = this.body
    const h = Math.hypot(b.vel.x, b.vel.z) > 0.5 ? Math.atan2(b.vel.x, b.vel.z) : this.actor.yaw
    this.rollV = clamp(speed, 3.5, 7); this.rollH = h
    this.rollT = clamp(this.play(3, undefined, 0.7), 0.4, 1)
    this.crouched = true
    this.go('roll')
  }

  _roll(dt, cmd) {
    const b = this.body
    b.height = LOW + 0.1
    b.vel.x = Math.sin(this.rollH) * this.rollV; b.vel.z = Math.cos(this.rollH) * this.rollV
    this.rollV = Math.max(2.5, this.rollV - 3.5 * dt)
    this.actor.yaw += angDiff(this.rollH, this.actor.yaw) * Math.min(1, dt * 18)
    const landed = b.step(this.game.world, dt)
    if (landed > 6) this._land(landed, cmd)
    if (this.state === 'roll' && this.t >= this.rollT) this.go('ground')
  }

  // knocked off balance; dir is the world direction of the push
  stagger(dir, seconds = 0.45) {
    if (this.state !== 'ground' || this.staggerT > 0.1) return
    const local = dir ? _w.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.actor.yaw) : null
    this.staggerT = Math.min(seconds, this.play(4, local, seconds))
  }

  // impulse: change of speed; landed: how fast the ground was met; point: where a blow landed
  ragdoll(impulse, landed = 0, point = null) {
    if (this.state === 'ragdoll') return
    const b = this.body, v = this.actor.vis
    if (impulse) { b.vel.add(impulse); if (impulse.y > 0.5) b.grounded = false }
    this.crouched = false
    b.height = LOW
    Object.assign(this.pose, NO_POSE)
    this.move = null
    this.rag = !!v.ragdoll
    this.go('ragdoll')
    v.setState(this.pose)
    _v.copy(b.vel); _v.y -= Math.min(6, landed * 0.3)
    v.ragdoll?.({ impulse: _v.clone(), point: point && point.clone(), ground: (x, z, y) => this._floor(x, z, y) })
  }

  _floor(x, z, y) {
    // y is a little above the limb; a bench or a wall top beside it is no floor
    const g = this.game.world.ground(x, z, y - 0.15, 30, _hit)
    return g ? Math.max(g.y, -1.2) : -1.2
  }

  _ragdoll(dt) {
    const b = this.body, v = this.actor.vis, w = this.game.world
    if (b.pos.y < -1.2) { this._endRagdoll(true); this._enterWater(); return }
    if (this.rag && v.ragdollRoot) {
      // the body simulation shadows the ragdoll, so it can never end up behind a wall
      v.ragdollRoot(_v)
      if (Number.isFinite(_v.x)) {
        const ox = _v.x - b.pos.x, oz = _v.z - b.pos.z, d = Math.hypot(ox, oz)
        const k = Math.min(d / dt, 25) / (d || 1)
        b.vel.x = ox * k; b.vel.z = oz * k
      }
    } else if (b.grounded) {
      const s = Math.hypot(b.vel.x, b.vel.z), k = Math.max(0, s - 9 * dt) / (s || 1)
      b.vel.x *= k; b.vel.z *= k
    }
    const landed = b.step(w, dt)
    if (this.rag) this._holdRagdoll()
    if (landed > 5) {
      this.sound('bodyFall', { volume: 1 })
      if (landed > 13.5) this.game.hurtLocal((landed - 13.5) ** 2 * 0.62 + (landed - 13.5) * 3, null, null, 'torso', 'fall')
    }
    if (!this.actor.alive || !b.grounded) { this.lie = 0; return }
    this.lie = (this.lie || 0) + dt
    const still = this.rag ? v.ragdollSettled : Math.hypot(b.vel.x, b.vel.z) < 0.3
    if (((still && this.lie > 0.5) || this.lie > 3.5) && (this.lie > 9 || !(this.rag && v.rag?.offCar?.()))) this._endRagdoll(false)
  }

  // the ragdoll only knows floors: where a wall stopped the body, it stops too
  _holdRagdoll() {
    const v = this.actor.vis, b = this.body
    if (!v.ragdollRoot) return
    v.ragdollRoot(_v)
    let nx = _v.x - b.pos.x, nz = _v.z - b.pos.z
    const d = Math.hypot(nx, nz)
    if (!(d > 0.12) || !b.wallHit) return
    nx /= d; nz /= d
    const X = v.rag?.X, V = v.rag?.V
    if (v.ragdollPush) v.ragdollPush(-nx * (d - 0.1), -nz * (d - 0.1), nx, nz)
    else if (X && V) for (let i = 0; i < X.length; i += 3) {
      X[i] -= nx * (d - 0.1); X[i + 2] -= nz * (d - 0.1)
      const vn = V[i] * nx + V[i + 2] * nz
      if (vn > 0) { V[i] -= nx * vn * 1.15; V[i + 2] -= nz * vn * 1.15 }
    }
  }

  _endRagdoll(quick) {
    const v = this.actor.vis, b = this.body
    b.vel.set(0, 0, 0)
    const yaw = this.rag ? v.ragdollYaw?.() : undefined
    this.getupT = quick ? 0 : clamp(this.play(5, undefined, 0.7), 0.3, 1.8)
    if (Number.isFinite(yaw)) this.actor.yaw = yaw
    if (quick && this.rag) { v.getUp?.(); v.snap() }
    b.height = CROUCH
    this.crouched = !this.rag
    this.go('getup')
  }

  _getup(dt) {
    this.body.vel.set(0, 0, 0)
    this.body.step(this.game.world, dt)
    if (this.t >= this.getupT) this.go('ground')
  }

  // ---- water ---------------------------------------------------------------
  _enterWater() {
    const b = this.body, g = this.game
    const v = -b.vel.y
    if (v > 3) {
      g.fx.splash(_v.set(b.pos.x, 0.05, b.pos.z))
      if (v > 9) { g.fx.splash(_v.set(b.pos.x + 0.5, 0.1, b.pos.z)); g.fx.splash(_v.set(b.pos.x - 0.4, 0.1, b.pos.z + 0.4)) }
      this.sound('splash', { pos: _v, volume: clamp(v / 14, 0.3, 1) })
      this.noise(clamp(v / 16, 0.2, 0.9), 'splash')
      // belly flop from the top of a bridge
      if (v > 27) g.hurtLocal((v - 27) * 3, null, null, 'torso', 'fall')
    }
    this.crouched = false
    b.height = 1.5
    b.lift = 0
    b.grounded = false
    b.vel.x *= 0.5; b.vel.z *= 0.5
    b.vel.y *= 0.45
    this.sunk = v > 5 ? 0.6 : 0
    Object.assign(this.pose, NO_POSE)
    this.pose.swim = 1
    this.go('swim')
  }

  _swim(dt, cmd) {
    const b = this.body, p = b.pos, v = b.vel, a = this.actor, g = this.game, w = g.world
    b.swimming = true
    const under = this.pose.swim === 2
    this.sunk = Math.max(0, (this.sunk || 0) - dt)
    if (cmd.mag < 0.1 || this.spent) this.sprinting = false
    else this.sprinting = cmd.sprint
    const fast = this.sprinting
    // out of the water: a ledge in front, or the bottom under the feet
    if (cmd.jumpEdge || (cmd.mag > 0.4 && this.t > 0.3)) {
      this.probeT = (this.probeT || 0) - dt
      if ((cmd.jumpEdge || this.probeT <= 0) && p.y > FLOAT_Y - 0.9) {
        this.probeT = 0.2
        const dir = this._aimDir(cmd)
        // feel for the edge from the surface: it may be up to 2.2 m above the water
        const l = findLedge(w, p.x, FLOAT_Y, p.z, dir.x, dir.z, { min: 1.0, max: 1.45 + (cmd.jumpEdge ? 2.2 : 0.9), reach: 1.0 })
        if (l && l.solid && l.room && l.top > -0.35) { this._leaveWater(); this._mantle(l); g.fx.splash(_v.set(p.x, 0.05, p.z)); this.sound('splash', { pos: _v, volume: 0.3 }); return }
        // higher: climb it when jump is pressed or after leaning on it for a moment
        if (cmd.jumpEdge || this.lean > 0.5) {
          const up = findBank(w, p.x, p.z, dir.x, dir.z)
          if (up) { this.lean = 0; this._climbOut({ ...up }); return }
        }
      }
    }
    if (under) {
      const sp = fast ? 3.6 : 2.5
      const cp = Math.cos(cmd.pitch), up = -Math.sin(cmd.pitch) * cmd.fwd
      const flat = Math.abs(cmd.fwd) > 0.1 ? Math.max(0.25, cp) : 1
      const wx = cmd.x * cmd.mag * sp * flat, wz = cmd.z * cmd.mag * sp * flat
      const wy = clamp(up * sp + (cmd.jump ? 2.4 : 0) - (cmd.crouch ? 1.6 : 0) + 0.12, -3.6, 3.6)
      const k = 1 - Math.exp(-dt * 3.2)
      v.x += (wx - v.x) * k; v.z += (wz - v.z) * k; v.y += (wy - v.y) * k
      this.breath = Math.max(0, this.breath - dt / (fast ? 18 : 27))
      if (!this.breath) { this.drownT = (this.drownT || 0) + dt; if (this.drownT > 0.8) { this.drownT = 0; g.hurtLocal(11, null, null, 'torso', 'drown') } } else this.drownT = 0.4
      if (!a.alive) return
      if (Math.random() < dt * 5) g.fx.particle?.(p.x + (Math.random() - 0.5) * 0.3, p.y + 1.6, p.z + (Math.random() - 0.5) * 0.3, 0, 1.1, 0, 0.9, 0.035, 0xd8f4ff, 0.5, -0.5, 0.02)
      if (p.y > FLOAT_Y - 0.12 && v.y > -0.4 && !cmd.crouch) {
        this.pose.swim = 1
        g.fx.splash(_v.set(p.x, 0.05, p.z)); this.sound('surface', { pos: _v, volume: 0.5 })
        if (this.breath < 0.35) this.sound('gasp', { volume: 0.7 })
      }
    } else {
      const sp = fast ? 3.4 : 2.3
      const k = 1 - Math.exp(-dt * 3)
      v.x += (cmd.x * cmd.mag * sp - v.x) * k; v.z += (cmd.z * cmd.mag * sp - v.z) * k
      if (this.sunk > 0) v.y *= Math.exp(-dt * 3)
      else {
        const bob = Math.sin(g.time * 1.7) * 0.05
        v.y += (clamp((FLOAT_Y + bob - p.y) * 5, -2.5, 3.2) - v.y) * (1 - Math.exp(-dt * 6))
      }
      if (cmd.crouch && this.t > 0.3) { this.pose.swim = 2; v.y = -2.6; this.breath = Math.min(this.breath, 1); this.sound('dive', { pos: p, volume: 0.5 }) }
      const s = Math.hypot(v.x, v.z)
      this.ripple -= dt * (0.6 + s)
      if (this.ripple <= 0) { this.ripple = 1.5; if (s > 0.8) { g.fx.splash(_v.set(p.x + v.x * 0.2, 0.02, p.z + v.z * 0.2)); this.sound('swim', { volume: 0.35 }); this.noise(fast ? 0.35 : 0.15, 'swim') } }
    }
    this.lean = cmd.mag > 0.4 && (b.wallHit > 0.02 || Math.hypot(v.x, v.z) < 1) && this.t > 0.5 && p.y > FLOAT_Y - 0.5 ? (this.lean || 0) + dt : 0
    b.height = under ? 1.2 : 1.6
    b.step(w, dt, { float: true })
    if (p.y < DEEP) p.y = DEEP
    if (under) p.y = Math.min(p.y, FLOAT_Y + 0.05)
    const s = Math.hypot(v.x, v.z)
    if (cmd.mag > 0.1 && s > 0.3) a.yaw += angDiff(Math.atan2(v.x, v.z), a.yaw) * Math.min(1, dt * 5)
    // feet find the bottom
    if (!under && this.sunk <= 0) {
      const gr = w.ground(p.x, p.z, p.y + 1.3, 1.5, _hit)
      if (gr && gr.y > -1.22) {
        this._leaveWater()
        p.y = Math.max(p.y, Math.min(gr.y, p.y + 0.5))
        b.grounded = true
        b.lift = clamp(p.y - gr.y, -0.4, 0.4)
        p.y = gr.y
        b.surf = gr.surf
      }
    }
  }

  // up a sea wall or a steep bank, hand over hand
  _climbOut(l) {
    const b = this.body, nx = l.nx, nz = l.nz, top = l.top, tx = l.tx, tz = l.tz, room = l.room, yaw = Math.atan2(-nx, -nz)
    const pts = [b.pos.x, b.pos.y, b.pos.z, l.fx, Math.max(b.pos.y, -1.2), l.fz, ...l.path]
    if (l.wall) pts.push(l.fx, Math.max(b.pos.y, l.peak - 1.15), l.fz); else pts.push(tx, top, tz)
    const at = [0]
    for (let i = 3; i < pts.length; i += 3) at.push(at.at(-1) + Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1]))
    const len = at.at(-1) || 0.01
    this._leaveWater()
    this.game.fx.splash(_v.set(b.pos.x, 0.05, b.pos.z)); this.sound('splash', { pos: _v, volume: 0.35 })
    this.noise(0.3, 'climb')
    this._script('climb', Math.max(0.3, len / 2.1), (u, p) => {
      const d = u * len
      let i = 1
      while (i < at.length - 1 && at[i] < d) i++
      const k = clamp((d - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1), j = i * 3
      p.set(pts[j - 3] + (pts[j] - pts[j - 3]) * k, pts[j - 2] + (pts[j + 1] - pts[j - 2]) * k, pts[j - 1] + (pts[j + 2] - pts[j - 1]) * k)
      this.pose.climb = 'fence'; this.pose.climbSpeed = 2.1
      this.stamina = Math.max(0, this.stamina - 0.0012); this.rest = 0.6
    }, () => {
      this.pose.climb = null; this.pose.climbSpeed = 0
      if (l.wall) this._mantle({ nx, nz, ex: tx + nx * 0.46, ez: tz + nz * 0.46, top, room, peak: l.peak, fx: l.fx, fz: l.fz })
      else { b.grounded = true; b.normal.set(0, 1, 0); if (room === 'crouch') { this.crouched = true; b.height = CROUCH } }
    })
    this.move.pose = 'climb'
    this.move.yaw = yaw
  }

  _leaveWater() {
    this.pose.swim = 0
    this.body.swimming = false
    this.body.height = STAND
    this.breath = Math.max(this.breath, 0.3)
    this.go('ground')
  }

  // entry and exit of vehicles are run by Entry.js
  _enter() {}

  // after death the body still obeys gravity
  dead(dt) {
    const b = this.body, w = this.game.world
    if (!w.ready(b.pos.x, b.pos.z, 28)) return
    b.height = LOW
    if (b.pos.y < -0.6 && !w.ground(b.pos.x, b.pos.z, b.pos.y + 0.6, 0.9, _hit)) {
      b.vel.multiplyScalar(Math.exp(-dt * 2)); b.vel.y += (clamp((-0.35 - b.pos.y) * 2, -1, 1) - b.vel.y) * Math.min(1, dt * 3)
      b.step(w, dt, { float: true })
    } else {
      if (b.grounded) { const s = Math.hypot(b.vel.x, b.vel.z), k = Math.max(0, s - 10 * dt) / (s || 1); b.vel.x *= k; b.vel.z *= k }
      b.step(w, dt)
    }
    this.actor.pos.set(b.pos.x, b.viewY(), b.pos.z)
    this.actor.vel.copy(b.vel)
  }
}

// at most 16, see netState.js
export const SHOTS = [null, 'vault', 'mantle', 'roll', 'stagger', 'getUp', 'reach', 'punch', 'kick', 'dodge', 'reload']
