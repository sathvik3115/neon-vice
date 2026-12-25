import * as THREE from 'three'
import { Actor } from './Actor.js'
import { MASK } from '../world/Nav.js'
import { WEAPONS } from './Weapons.js'
import { randomLook } from '../chars/Humanoid.js'

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3()
const _hit = {}
const TAU = Math.PI * 2
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

const COMBAT = {
  pistol: { min: 9, max: 20, acc: 0.42, burst: [1, 2], pause: [0.7, 1.4] },
  smg: { min: 7, max: 17, acc: 0.3, burst: [3, 6], pause: [0.8, 1.6] },
  shotgun: { min: 4, max: 10, acc: 0.55, burst: [1, 1], pause: [1.1, 1.8] },
  rifle: { min: 14, max: 32, acc: 0.38, burst: [3, 5], pause: [0.9, 1.7] },
}

// Host-side brains for pedestrians, gang members and police. Clients only mirror their state.
export class NPCs {
  constructor(game) {
    this.game = game
    this.list = []
    this.byId = new Map()
    this.seq = 0
    this.spawnT = 0
    this.noise = { t: -99, x: 0, z: 0, by: null }
  }

  // kind: 'ped' | 'enemy' | 'cop'
  spawn(kind, x, y, z, opts = {}) {
    const id = opts.id || 'n' + (++this.seq)
    const lookKind = opts.lookKind || (kind === 'ped' ? (Math.random() < 0.35 ? 'tourist' : 'civilian') : kind === 'cop' ? 'cop' : 'gang_a')
    const seed = opts.seed ?? Math.floor(Math.random() * 1e6)
    const a = new Actor(this.game, { id, kind, look: randomLook(seed, lookKind), team: opts.team || 0, name: opts.name || '' })
    a.lookKind = lookKind
    a.seed = seed
    a.pos.set(x, y, z)
    a.yaw = opts.yaw ?? Math.random() * TAU
    a.hp = a.maxHp = opts.hp ?? (kind === 'ped' ? 60 : kind === 'cop' ? 110 : 100)
    a.weapon = kind === 'ped' ? null : (opts.weapon || 'pistol')
    a.group = opts.group || null
    a.bot = !!opts.bot
    a.ai = {
      state: kind === 'ped' ? 'wander' : 'guard', heading: a.yaw, speed: 1.3 + Math.random() * 0.5, t: Math.random() * 3,
      home: new THREE.Vector3(x, y, z), leash: opts.leash ?? 28, target: null, seen: 0, lastSeen: new THREE.Vector3(),
      strafe: 0, strafeT: 0, burst: 0, shotT: 0, pauseT: 0.6 + Math.random(), probeT: Math.random() * 0.3, alertT: 0,
      acc: opts.acc ?? 1, sight: opts.sight ?? 48, fleeT: 0, stuck: 0, aggressive: !!opts.aggressive,
    }
    a.vis.snap()
    this.list.push(a)
    this.byId.set(id, a)
    this.game.net?.sendNpcSpawn(a)
    return a
  }

  // client side mirror
  spawnRemote(s) {
    if (this.byId.has(s.id)) return this.byId.get(s.id)
    const a = new Actor(this.game, { id: s.id, kind: s.k, look: randomLook(s.sd, s.lk), team: s.tm || 0 })
    a.lookKind = s.lk; a.seed = s.sd
    a.pos.fromArray(s.p)
    a.yaw = s.y
    a.hp = s.hp; a.weapon = s.w || null
    a.remote = true
    a.group = s.g || null
    a.bot = !!s.b
    a.vis.snap()
    this.list.push(a)
    this.byId.set(s.id, a)
    return a
  }

  remove(a, silent = false) {
    const i = this.list.indexOf(a)
    if (i >= 0) this.list.splice(i, 1)
    this.byId.delete(a.id)
    if (!silent) this.game.net?.sendNpcRemove(a)
    a.dispose()
  }

  clear() { for (const a of [...this.list]) this.remove(a, true) }

  // public steering helpers for custom brains (npc.brain = (npc, dt, npcs) => {})
  move(a, dx, dz, speed, dt) { return this._move(a, dx, dz, speed, dt) }
  approach(a, x, z, speed, dt) { return this._approach(a, x, z, speed, dt) }
  face(a, yaw, dt, rate) { return this._face(a, yaw, dt, rate) }
  sees(a, target) { return this._sees(a, target) }

  // gunfire and crashes that civilians and guards react to
  makeNoise(x, z, by) { this.noise.t = this.game.time; this.noise.x = x; this.noise.z = z; this.noise.by = by; this.game.events.emit('noise', { x, z, by }) }

  hostileTo(npc, p) {
    if (!p.alive) return false
    if (npc.kind === 'cop') return (p.wanted || 0) > 0
    if (npc.team) return p.team !== npc.team
    return true
  }

  _move(a, dx, dz, speed, dt) {
    const g = this.game, ai = a.ai
    const nx = a.pos.x + dx * speed * dt, nz = a.pos.z + dz * speed * dt
    let ty = null
    if (g.world.ready(nx, nz, 6)) {
      // real geometry: the ground must be a small step from here
      const gr = g.world.ground(nx, nz, a.pos.y + 1.1, 2.6, _hit)
      if (gr && gr.y > -0.5 && Math.abs(gr.y - a.pos.y) < 0.75) ty = gr.y
    } else {
      const h = g.nav.heightAt(nx, nz)
      if (h !== null && Math.abs(h - a.pos.y) < 1.2 && h > -0.4) ty = h
    }
    ai.probeT -= dt
    if (ty !== null && ai.probeT <= 0 && speed > 0.1) {
      ai.probeT = 0.2
      _d.set(dx, 0, dz)
      _a.set(a.pos.x, a.pos.y + 0.55, a.pos.z)
      if (g.world.raycast(_a, _d, 0.8, _hit)) ty = null
      else { _a.y = a.pos.y + 1.25; if (g.world.raycast(_a, _d, 0.8, _hit)) ty = null }
    }
    if (ty === null) { ai.stuck += dt; a.vel.set(0, 0, 0); return false }
    ai.stuck = 0
    a.pos.x = nx; a.pos.z = nz
    a.pos.y += (ty - a.pos.y) * Math.min(1, dt * 14)
    a.vel.set(dx * speed, 0, dz * speed)
    return true
  }

  // walk towards a far point along a path around buildings; returns the heading used
  _approach(a, tx, tz, speed, dt) {
    const g = this.game, ai = a.ai
    ai.pathT = (ai.pathT || 0) - dt
    const end = ai.path && ai.path[ai.path.length - 1]
    if (!ai.path || ai.pathT <= 0 || (end && Math.hypot(end.x - tx, end.z - tz) > 14)) {
      ai.path = g.nav.path(a.pos.x, a.pos.z, tx, tz)
      ai.pathI = 1
      ai.pathT = 2.5 + Math.random() * 1.5
    }
    let wx = tx, wz = tz
    if (ai.path && ai.pathI < ai.path.length) {
      const w = ai.path[ai.pathI]
      if (Math.hypot(w.x - a.pos.x, w.z - a.pos.z) < 3.2) ai.pathI++
      const n = ai.path[Math.min(ai.pathI, ai.path.length - 1)]
      wx = n.x; wz = n.z
    }
    const h = Math.atan2(wx - a.pos.x, wz - a.pos.z)
    if (!this._move(a, Math.sin(h), Math.cos(h), speed, dt) && ai.stuck > 0.4) {
      const h2 = h + (Math.random() < 0.5 ? 1.3 : -1.3)
      this._move(a, Math.sin(h2), Math.cos(h2), speed, dt)
      ai.blockT = (ai.blockT || 0) + dt
      if (ai.blockT > 0.9) {
        // something the map did not know about is in the way: mark it and route round
        ai.blockT = 0
        g.nav.block(a.pos.x + Math.sin(h) * 3.5, a.pos.z + Math.cos(h) * 3.5)
        ai.pathT = 0
      }
    } else ai.blockT = 0
    return h
  }

  _face(a, yaw, dt, rate = 8) { a.yaw += angDiff(yaw, a.yaw) * Math.min(1, dt * rate) }

  _ped(a, dt) {
    const g = this.game, ai = a.ai
    // threats
    if (g.time - this.noise.t < 0.3 && ai.fleeT <= 0) {
      const d = Math.hypot(this.noise.x - a.pos.x, this.noise.z - a.pos.z)
      if (d < 45) { ai.fleeT = 6 + Math.random() * 6; ai.heading = Math.atan2(a.pos.x - this.noise.x, a.pos.z - this.noise.z) + (Math.random() - 0.5); a.emote = null }
    }
    if (ai.fleeT > 0) {
      ai.fleeT -= dt
      const s = Math.sin(ai.heading), c = Math.cos(ai.heading)
      if (!this._move(a, s, c, 5.6, dt)) {
        ai.heading += (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random())
        if (ai.stuck > 1.2) a.emote = 'cower'
      } else a.emote = null
      this._face(a, ai.heading, dt)
      if (ai.fleeT <= 0) a.emote = null
      return
    }
    ai.t -= dt
    if (ai.state === 'idle') {
      a.vel.set(0, 0, 0)
      if (ai.t <= 0) { ai.state = 'wander'; ai.t = 4 + Math.random() * 10; a.emote = null }
      return
    }
    if (ai.t <= 0) {
      if (Math.random() < 0.18) { ai.state = 'idle'; ai.t = 2 + Math.random() * 5; a.emote = Math.random() < 0.3 ? 'talk' : null; return }
      ai.heading += (Math.random() - 0.5) * 1.2
      ai.t = 3 + Math.random() * 7
    }
    // look ahead: stay on pavements where there are some, avoid roads and edges
    const s = Math.sin(ai.heading), c = Math.cos(ai.heading)
    const ax = a.pos.x + s * 2.6, az = a.pos.z + c * 2.6
    const surf = 1 << g.nav.surfAt(ax, az)
    const here = 1 << g.nav.surfAt(a.pos.x, a.pos.z)
    const bad = !(surf & MASK.walk) || ((here & MASK.pave) && (surf & MASK.drive) && Math.random() < 0.9)
    if (bad || !this._move(a, s, c, ai.speed, dt)) {
      let best = ai.heading + Math.PI, bs = -1
      for (let i = 0; i < 8; i++) {
        const h = ai.heading + (i - 3.5) * 0.5
        const m = 1 << g.nav.surfAt(a.pos.x + Math.sin(h) * 3, a.pos.z + Math.cos(h) * 3)
        const sc = (m & MASK.pave ? 3 : m & MASK.walk ? 1.5 : 0) + Math.random()
        if (sc > bs) { bs = sc; best = h }
      }
      ai.heading = best
      a.vel.set(0, 0, 0)
    }
    this._face(a, ai.heading, dt, 5)
  }

  _pickTarget(a) {
    const g = this.game, ai = a.ai
    let best = null, bd = 1e9
    for (const p of g.playerList()) {
      if (!this.hostileTo(a, p)) continue
      const d = a.pos.distanceTo(p.pos)
      if (d < bd) { bd = d; best = p }
    }
    // team bots also fight the other crew's bots
    if (a.team) for (const o of this.list) {
      if (o === a || !o.alive || !o.team || o.team === a.team) continue
      const d = a.pos.distanceTo(o.pos)
      if (d < bd) { bd = d; best = o }
    }
    ai.targetDist = bd
    return best
  }

  _sees(a, t) {
    a.headPos(_a)
    t.chestPos(_b)
    _d.subVectors(_b, _a)
    const len = _d.length()
    if (len < 0.3) return true
    _d.multiplyScalar(1 / len)
    return !this.game.world.raycast(_a, _d, len - 0.4, _hit)
  }

  _fighter(a, dt) {
    const g = this.game, ai = a.ai
    const cfg = COMBAT[a.weapon] || COMBAT.pistol
    ai.t -= dt
    const tgt = this._pickTarget(a)
    const dist = ai.targetDist
    if (ai.state === 'guard') {
      a.aiming = false
      a.vel.set(0, 0, 0)
      const heard = g.time - this.noise.t < 0.4 && Math.hypot(this.noise.x - a.pos.x, this.noise.z - a.pos.z) < 70
      if (tgt && ((dist < ai.sight && (ai.t <= 0 || heard || ai.alertT > 0)) || ai.aggressive)) {
        if (ai.t <= 0) ai.t = 0.35
        if (ai.aggressive || this._sees(a, tgt) || (heard && dist < 60)) { ai.state = 'combat'; ai.target = tgt; ai.seen = g.time; ai.lastSeen.copy(tgt.pos); this._alertGroup(a) }
      }
      if (ai.t <= 0) ai.t = 0.5 + Math.random() * 0.4
      // drift back to post
      const hd = Math.hypot(ai.home.x - a.pos.x, ai.home.z - a.pos.z)
      if (hd > 2.5) { const h = hd > 14 ? this._approach(a, ai.home.x, ai.home.z, 2.6, dt) : Math.atan2(ai.home.x - a.pos.x, ai.home.z - a.pos.z); this._face(a, h, dt); if (hd <= 14) this._move(a, Math.sin(h), Math.cos(h), 2.2, dt) }
      return
    }
    // combat
    if (!tgt || (!ai.aggressive && g.time - ai.seen > 9)) { ai.state = 'guard'; ai.target = null; a.aiming = false; return }
    ai.target = tgt
    ai.visT = (ai.visT || 0) - dt
    if (ai.visT <= 0) { ai.visT = 0.25; ai.vis = this._sees(a, tgt); if (ai.vis) { ai.seen = g.time; ai.lastSeen.copy(tgt.pos) } }
    const know = ai.vis || ai.aggressive
    const tx = know ? tgt.pos.x : ai.lastSeen.x, tz = know ? tgt.pos.z : ai.lastSeen.z
    const yawTo = Math.atan2(tx - a.pos.x, tz - a.pos.z)
    if (!ai.vis || dist > cfg.max * 1.3) {
      // out of sight or far away: close the distance along a path
      const h = this._approach(a, tx, tz, ai.vis ? 3.6 : 4.8, dt)
      this._face(a, ai.vis ? yawTo : h, dt, 9)
      a.aiming = false
      if (!ai.vis) return
    } else this._face(a, yawTo, dt, 9)
    a.aiming = ai.vis && dist < cfg.max * 1.6
    a.aimPitch = ai.vis ? Math.atan2((tgt.pos.y + 1.2) - (a.pos.y + 1.4), Math.max(1, dist)) : 0
    // movement
    ai.strafeT -= dt
    if (ai.strafeT <= 0) { ai.strafeT = 0.8 + Math.random() * 1.8; ai.strafe = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? 1 : -1 }
    let mx = 0, mz = 0, sp = 0
    const fx = Math.sin(yawTo), fz = Math.cos(yawTo)
    if (dist > cfg.max * 1.3) sp = 0
    else if (dist > cfg.max) { mx = fx; mz = fz; sp = 3.4 }
    else if (dist < cfg.min) { mx = -fx; mz = -fz; sp = 2.4 }
    else if (ai.strafe) { mx = fz * ai.strafe; mz = -fx * ai.strafe; sp = 2.2 }
    if (!ai.aggressive && Math.hypot(a.pos.x + mx - ai.home.x, a.pos.z + mz - ai.home.z) > ai.leash && Math.hypot(a.pos.x - ai.home.x, a.pos.z - ai.home.z) > ai.leash - 1) sp = 0
    if (sp > 0) { if (!this._move(a, mx, mz, sp, dt)) { ai.strafe = -ai.strafe; if (ai.stuck > 0.6) { const h = yawTo + (Math.random() < 0.5 ? 1.2 : -1.2); this._move(a, Math.sin(h), Math.cos(h), sp, dt) } } }
    else a.vel.set(0, 0, 0)
    // shooting
    ai.shotT -= dt
    if (ai.pauseT > 0) { ai.pauseT -= dt; return }
    if (!ai.vis || dist > cfg.max * 1.9 || Math.abs(angDiff(yawTo, a.yaw)) > 0.35) return
    if (ai.shotT <= 0) {
      const w = WEAPONS[a.weapon] || WEAPONS.pistol
      ai.shotT = Math.max(w.rate, 0.11)
      if (ai.burst <= 0) ai.burst = cfg.burst[0] + Math.floor(Math.random() * (cfg.burst[1] - cfg.burst[0] + 1))
      ai.burst--
      if (ai.burst <= 0) ai.pauseT = cfg.pause[0] + Math.random() * (cfg.pause[1] - cfg.pause[0])
      const tv = tgt.vel ? Math.hypot(tgt.vel.x, tgt.vel.z) : 0
      let chance = cfg.acc * ai.acc * THREE.MathUtils.clamp(1.25 - dist / (cfg.max * 1.9), 0.15, 1) * (tv > 4 ? 0.55 : tv > 1 ? 0.8 : 1) * (tgt.vehicle ? 0.5 : 1) * (tgt.crouch ? 0.8 : 1)
      g.npcShoot(a, tgt, Math.random() < chance, w)
    }
  }

  _alertGroup(a) {
    for (const o of this.list) {
      if (o === a || o.kind === 'ped' || !o.alive || o.ai.state !== 'guard') continue
      if ((a.group && o.group === a.group) || o.pos.distanceToSquared(a.pos) < 30 * 30) o.ai.alertT = 6
    }
  }

  // host: ambient pedestrians around every player
  populate(dt) {
    this.spawnT -= dt
    if (this.spawnT > 0) return
    this.spawnT = 0.35
    const g = this.game
    const players = g.playerList()
    let peds = 0
    for (const a of this.list) if (a.kind === 'ped') peds++
    const want = g.quality.peds * Math.min(2, Math.max(1, players.length * 0.7)) * (g.pedDensity ?? 1)
    if (peds < want) {
      const p = players[Math.floor(Math.random() * players.length)]
      if (p) {
        const k = p.vehicle ? 1.6 : 1
        const c = g.nav.findNear(p.pos.x, p.pos.z, 30 * k, 85 * k, MASK.pave, Math.random, 14) || g.nav.findNear(p.pos.x, p.pos.z, 30 * k, 85 * k, MASK.walk & ~(1 << 4), Math.random, 6)
        if (c && c.y > 0.2 && c.y < 60 && !players.some(q => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 24)) this.spawn('ped', c.x, c.y, c.z)
      }
    }
    for (const a of [...this.list]) {
      const dead = !a.alive && a.deadT > (a.kind === 'ped' ? 25 : 40)
      let far = true
      const lim = a.kind === 'ped' ? 140 : a.kind === 'cop' ? 170 : 1e9
      for (const p of players) if (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < lim) { far = false; break }
      if (dead || (far && !a.group && !a.bot)) this.remove(a)
    }
  }

  update(dt) {
    const g = this.game
    const cam = g.camera
    if (g.isHost) {
      for (const a of this.list) {
        if (a.alive) {
          if (a.ai.alertT > 0) a.ai.alertT -= dt
          if (a.brain) a.brain(a, dt, this)
          else if (a.kind === 'ped') this._ped(a, dt)
          else this._fighter(a, dt)
        } else a.vel.set(0, 0, 0)
      }
      // keep them from standing inside each other
      for (let i = 0; i < this.list.length; i++) {
        const a = this.list[i]
        if (!a.alive) continue
        for (let j = i + 1; j < this.list.length; j++) {
          const b = this.list[j]
          if (!b.alive) continue
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz
          if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.6 - d) * 0.5 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k }
        }
      }
      this.populate(dt)
    } else {
      for (const a of this.list) a.interpolate(dt)
    }
    for (const a of this.list) a.updateVisual(dt, cam)
  }

  state(a) {
    return [a.id, +a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2), +a.yaw.toFixed(2), Math.round(a.hp), (a.aiming ? 1 : 0) | (a.emote === 'cower' ? 2 : 0) | (a.emote === 'talk' ? 4 : 0), +a.aimPitch.toFixed(2)]
  }

  applyState(s) {
    const a = this.byId.get(s[0])
    if (!a) return
    if (!a.net) a.net = { p: new THREE.Vector3(), yaw: 0 }
    a.net.p.set(s[1], s[2], s[3]); a.net.yaw = s[4]
    if (a.alive && s[5] <= 0) a.kill()
    a.hp = s[5]
    a.aiming = !!(s[6] & 1)
    a.emote = s[6] & 2 ? 'cower' : s[6] & 4 ? 'talk' : null
    a.aimPitch = s[7]
  }

  spawnState(a) {
    return { id: a.id, k: a.kind, lk: a.lookKind, sd: a.seed, p: a.pos.toArray(), y: a.yaw, hp: a.hp, w: a.weapon, tm: a.team, g: a.group, b: a.bot ? 1 : 0 }
  }
}
