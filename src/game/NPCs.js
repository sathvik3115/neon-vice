import * as THREE from 'three'
import { Actor } from './Actor.js'
import { WEAPONS } from './Weapons.js'
import { randomLook } from '../chars/Humanoid.js'
import { ARCHETYPES, dress, pickArchetype } from '../systems/peds/archetypes.js'
import { FACTIONS, dressGang } from '../systems/gangs/factions.js'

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

// What a guest needs to see of somebody's activity, packed into one number (order matters: add at the end only)
const EMOTES = [null, 'talk', 'wave', 'handsup', 'cower', 'phone', 'text', 'photo', 'smoke', 'drink', 'eat', 'lean', 'dance', 'argue', 'point', 'clap', 'shrug', 'read', 'watch', 'sweep', 'hail', 'bag']
const SITS = [null, 'bench', 'chair', 'ground', 'stool', 'lie']
// height of the seat surface; the rig's origin is on it while seated
export const SEAT_H = { bench: 0.5, chair: 0.5, stool: 0.78 }
const _x = new THREE.Vector3(1, 0, 0), _flat = new THREE.Quaternion().setFromAxisAngle(_x, -Math.PI / 2)
const _g = {}, _view = new THREE.Frustum(), _vm = new THREE.Matrix4(), _ball = new THREE.Sphere(new THREE.Vector3(), 2.6)
const lookFor = (kind, seed) => FACTIONS[kind] ? dressGang(kind, seed) : ARCHETYPES[kind] ? dress(kind, seed) : randomLook(seed, kind)

// The list of everybody who is not a player, with the shooting AI for gangs and police. The minds of pedestrians
// live in src/systems/peds.js, which registers itself as `crowd`. Clients only mirror their state.
// Deaths fall as ragdolls. The push is copied first: Humanoid.die() hands over a scratch vector that ragdoll() overwrites.
// Somebody who dies sitting slides to the ground: the seat itself would throw them up.
function limp(a, floor) {
  const vis = a.vis
  if (!vis.setGround) return
  let seat = null
  vis.setGround((x, z, y) => { const f = floor(x, z, y); return seat !== null && f > seat + 0.2 && f < seat + 1.2 ? seat : f })
  const fall = vis.ragdoll
  vis.ragdoll = (o = {}) => { seat = a.sit ? a.pos.y : null; fall.call(vis, { ...o, impulse: o.impulse && { x: o.impulse.x, y: o.impulse.y, z: o.impulse.z } }) }
}

export class NPCs {
  constructor(game) {
    this.game = game
    this.list = []
    this.byId = new Map()
    this.seq = 0
    this.spawnT = 0
    this.crowd = null
    // floor under a falling body
    this._floor = (x, z, y) => { const w = game.world; if (!w.ready(x, z, 2)) return game.nav.heightAt(x, z); return w.ground(x, z, y + 0.6, 6, _g)?.y ?? null }
    this.noise = { t: -99, x: 0, z: 0, by: null }
  }

  // kind: 'ped' | 'enemy' | 'cop'
  spawn(kind, x, y, z, opts = {}) {
    const id = opts.id || 'n' + (++this.seq)
    const lookKind = opts.lookKind || (kind === 'ped' ? pickArchetype(this.crowd?.district(x, z) || 'suburb', this.game.sky.hour) : kind === 'cop' ? 'cop' : 'gang_a')
    const seed = opts.seed ?? Math.floor(Math.random() * 1e6)
    const a = new Actor(this.game, { id, kind, look: opts.look || lookFor(lookKind, seed), team: opts.team || 0, name: opts.name || '' })
    a.lookKind = lookKind
    a.gang = FACTIONS[lookKind] ? lookKind : null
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
    limp(a, this._floor)
    a.vis.snap()
    this.list.push(a)
    this.byId.set(id, a)
    this.game.net?.sendNpcSpawn(a)
    return a
  }

  // client side mirror
  spawnRemote(s) {
    if (this.byId.has(s.id)) return this.byId.get(s.id)
    const a = new Actor(this.game, { id: s.id, kind: s.k, look: lookFor(s.lk, s.sd), team: s.tm || 0 })
    a.lookKind = s.lk; a.seed = s.sd
    a.gang = FACTIONS[s.lk] ? s.lk : null
    a.pos.fromArray(s.p)
    a.yaw = s.y
    a.hp = s.hp; a.weapon = s.w || null
    a.remote = true
    a.group = s.g || null
    a.bot = !!s.b
    if (s.e) this._unpack(a, s.e)
    limp(a, this._floor)
    a.vis.snap()
    this.list.push(a)
    this.byId.set(s.id, a)
    return a
  }

  remove(a, silent = false) {
    const i = this.list.indexOf(a)
    if (i >= 0) this.list.splice(i, 1)
    this.byId.delete(a.id)
    this.crowd?.forget(a)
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

  // something clattered: guards on their post go and have a look
  heard(x, z, r) {
    for (const a of this.list) {
      const ai = a.ai
      if (a.kind === 'ped' || !a.alive || ai?.state !== 'guard' || ai.aggressive || (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2 > r * r) continue
      if (!ai.look || this.game.time > ai.look.until - 6) ai.look = { x, z, until: this.game.time + 9 }
    }
  }

  hostileTo(npc, p) {
    if (!p.alive || p === npc) return false
    // gangs shoot at whoever they have a quarrel with (src/systems/gangs.js): a player, a person or a whole gang
    if (npc.gang) return !!npc.war && (npc.war.has(p.id) || (!!p.gang && npc.war.has(p.gang)))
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
    if (this._pathAt !== g.time) { this._pathAt = g.time; this._searched = 0 }
    if ((!ai.path && !(ai.pathT > 0)) || ai.pathT <= 0 || (end && Math.hypot(end.x - tx, end.z - tz) > 14)) {
      // one search a frame; whoever comes too late walks on as before and asks again next time
      if (this._searched) ai.pathT = 0
      else {
        this._searched = 1
        ai.path = g.nav.path(a.pos.x, a.pos.z, tx, tz)
        ai.pathI = 1
        ai.pathT = 2.5 + Math.random() * 1.5
      }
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
    if (a.gang && a.war) for (const o of this.list) {
      if (!o.alive || o.vehicle || !this.hostileTo(a, o)) continue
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
      if (ai.look && g.time < ai.look.until) {
        const lx = ai.look.x - a.pos.x, lz = ai.look.z - a.pos.z, ld = Math.hypot(lx, lz)
        this._face(a, Math.atan2(lx, lz), dt)
        if (ld > 2.4 && g.time > ai.look.until - 8.2 && Math.hypot(ai.look.x - ai.home.x, ai.look.z - ai.home.z) < 22) this._move(a, lx / ld, lz / ld, 2, dt)
        return
      }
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
      if (o === a || o.kind === 'ped' || !o.alive || o.ai.state !== 'guard' || (o.gang || null) !== (a.gang || null)) continue
      if ((a.group && o.group === a.group) || o.pos.distanceToSquared(a.pos) < 30 * 30) o.ai.alertT = 6
    }
  }

  // host: the dead and the far away leave; living pedestrians come and go in src/systems/peds.js
  populate(dt) {
    this.spawnT -= dt
    if (this.spawnT > 0) return
    this.spawnT = 0.35
    const players = this.game.playerList()
    for (const a of [...this.list]) {
      const dead = !a.alive && a.deadT > (a.kind === 'ped' ? 45 : 40)
      let far = true
      const lim = a.kind === 'ped' ? 210 : a.kind === 'cop' ? 170 : 1e9
      for (const p of players) if (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < lim) { far = false; break }
      if (dead || (far && !a.group && !a.bot)) this.remove(a)
    }
  }

  // knocked down (Game.knockDown): no brain; the game core moves them with the ragdoll, only the height is ours
  _lying(a, dt) {
    a.vel.set(0, 0, 0)
    if (a.kind === 'ped' && !a.brain) this.crowd?.floored(a)
    const y = this._floor(a.pos.x, a.pos.z, a.pos.y)
    if (y !== null) a.pos.y += (y - a.pos.y) * Math.min(1, dt * 10)
  }

  update(dt) {
    const g = this.game
    const cam = g.camera
    if (g.isHost) {
      for (const a of this.list) {
        if (a.alive) {
          if (a.ai.alertT > 0) a.ai.alertT -= dt
          if (a.downT) { this._lying(a, dt); continue }
          if (a.brain) a.brain(a, dt, this)
          else if (a.kind === 'ped') { if (this.crowd) this.crowd.tick(a, dt); else a.vel.set(0, 0, 0) }
          else this._fighter(a, dt)
        } else a.vel.set(0, 0, 0)
      }
      // keep them from standing inside each other
      for (let i = 0; i < this.list.length; i++) {
        const a = this.list[i]
        if (!a.alive || a.fixed || a.vehicle || a.downT) continue
        for (let j = i + 1; j < this.list.length; j++) {
          const b = this.list[j]
          if (!b.alive || b.fixed || b.vehicle || b.downT) continue
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz
          if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.6 - d) * 0.5 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k }
        }
      }
      this.populate(dt)
    } else {
      for (const a of this.list) a.interpolate(dt)
    }
    if (cam) _view.setFromProjectionMatrix(_vm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const a of this.list) {
      // people out of view are posed every fourth frame, the ones at the edge of the next detail level every other
      if (cam && a.alive && !a.vehicle && !a.downT && !a.vis.ragdollActive) {
        a._late = (a._late || 0) + dt
        _ball.center.set(a.pos.x, a.pos.y + 1, a.pos.z)
        const late = !_view.intersectsSphere(_ball) ? 3 : a.vis.lod === 2 ? 1 : 0
        if (late && (a._turn = (a._turn || 0) + 1) & late && a._late < 0.09) continue
      }
      const step = a._late || dt
      a._late = 0
      if (a.gaze) a.vis.lookAt?.(_a.set(a.gaze.pos.x, a.gaze.pos.y + 1.6, a.gaze.pos.z))
      else if (a._gazed) a.vis.lookAt?.(null)
      a._gazed = !!a.gaze
      a.updateVisual(step, cam)
      if (a.sit === 'lie' && a.alive && !a.vehicle) {
        // flat on the back, feet the way the actor faces; the actor stands at the middle of the body
        const r = a.vis.root
        r.quaternion.multiply(_flat)
        r.position.x += Math.sin(a.yaw) * 0.95; r.position.z += Math.cos(a.yaw) * 0.95; r.position.y += 0.13
      }
    }
  }

  // take or leave a seat: null, 'bench', 'chair', 'stool', 'ground' or 'lie'
  setSit(a, sit) {
    if ((a.sit || null) === sit) return
    a.sit = sit
    a.vis.setState({ sit: sit === 'lie' ? null : sit, seatHeight: SEAT_H[sit] ?? null })
  }

  setLimp(a, on) { if (!!a.limp !== on) { a.limp = on; a.vis.setState({ limp: on ? 0.7 : 0 }) } }

  _pack(a) { return Math.max(0, EMOTES.indexOf(a.emote || null)) | Math.max(0, SITS.indexOf(a.sit || null)) << 5 | (a.umbrella ? 256 : 0) | (a.limp ? 512 : 0) | (a.crouch ? 1024 : 0) }
  _unpack(a, e) {
    a.emote = EMOTES[e & 31] || null
    this.setSit(a, SITS[e >> 5 & 7] || null)
    a.umbrella = !!(e & 256)
    this.setLimp(a, !!(e & 512))
    a.crouch = !!(e & 1024)
  }

  // [id, x, y, z, yaw, hp, aiming, pitch, activity, who they look at]; [0] when nothing changed since last time
  state(a) {
    const s = [a.id, +a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2), +a.yaw.toFixed(2), Math.round(a.hp), a.aiming ? 1 : 0, +a.aimPitch.toFixed(2)]
    const e = this._pack(a), w = a.gaze?.id || 0
    if (e || w) s.push(e)
    if (w) s.push(w)
    const o = a._sent
    if (o && o.length === s.length && a._sentN++ < 20) { let same = true; for (let i = 1; i < s.length; i++) if (s[i] !== o[i]) { same = false; break } if (same) return [0] }
    a._sent = s
    a._sentN = 0
    return s
  }

  applyState(s) {
    const a = this.byId.get(s[0])
    if (!a) return
    if (!a.net) a.net = { p: new THREE.Vector3(), yaw: 0 }
    a.net.p.set(s[1], s[2], s[3]); a.net.yaw = s[4]
    if (a.alive && s[5] <= 0) a.kill()
    a.hp = s[5]
    a.aiming = !!s[6]
    a.aimPitch = s[7]
    this._unpack(a, s[8] || 0)
    a.gaze = s[9] ? this.game.actorById(s[9]) : null
  }

  spawnState(a) {
    return { id: a.id, k: a.kind, lk: a.lookKind, sd: a.seed, p: a.pos.toArray().map(v => +v.toFixed(2)), y: +a.yaw.toFixed(2), hp: a.hp, w: a.weapon, tm: a.team, g: a.group, b: a.bot ? 1 : 0, e: this._pack(a) || undefined }
  }
}
