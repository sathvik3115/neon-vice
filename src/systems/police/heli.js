// Air One: follows and circles, looks down streets the cars cannot see, lights the target at night, and carries a
// shooter from four stars on. The light is drawn by every machine for itself.
import * as THREE from 'three'
import { WEAPONS } from '../../game/Weapons.js'
import { LEVELS, difficulty } from './levels.js'
import { dist, newCop } from './officer.js'

const R = Math.random
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hit = {}

export class Heli {
  constructor(S, p) {
    const g = S.game
    this.S = S; this.game = g; this.target = p
    const a = R() * 6.28, k = g.wanted.info(p.id).known, x = k.x + Math.sin(a) * 290, z = k.z + Math.cos(a) * 290
    const v = this.v = g.vehicles.spawn('airone', x, Math.max(60, p.pos.y + 55), z, a + Math.PI)
    v.rail = true; v.settled = true; v.active = true; v.landed = false; v.rotor = 1; v.hp = 1500
    v.beacon = true
    v.ai = { state: 'drive', who: null, pass: 0, speed: 0, npc: null, gap: 1e9, lane: null, path: [], wait: 0, res: null, v, _release() {} }
    this.a = a; this.visT = 0; this.gunT = 2; this.burst = 0; this.sayT = 6; this.lit = 0
    this.pitch = 0; this.roll = 0
    g.net?.sendVehicleSpawn(v)
    this.pilot = this._man(0)
    this.gunner = null; this.manT = 0
  }

  _man(s) {
    const S = this.S, v = this.v, p = this.target
    const n = S.officer('cop', v.pos.x, v.pos.y, v.pos.z, { guns: ['rifle'], hp: 110, armor: 0, target: p })
    n.cop = newCop({ mode: 'air', target: p, gun: 'rifle' })
    S.seat(n, v, s)
    return n
  }

  get gone() { return !this.game.vehicles.byId.has(this.v.id) }

  remove() {
    const g = this.game, v = this.v
    for (const n of [...v.occupants]) if (n && !n.isPlayer) { v.removeOccupant(n); g.npcs.remove(n) }
    if (!this.gone) { g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
    this.done = true
  }

  // shot down: the blades stop and it falls
  fall() {
    const v = this.v
    this.falling = true
    v.rail = false; v.onWorld = false; v.ai = null; v.controller = null
    v.active = true
    for (const n of [...v.occupants]) if (n && !n.isPlayer) { const at = v.occupants.indexOf(n); v.removeOccupant(n); this.game.npcs.remove(n); if (at < 0) continue }
    v.dmg.ignite(9)
  }

  update(dt) {
    const g = this.game, v = this.v, p = this.target
    if (!this.gunner && p && !this.gone && !v.wrecked && (this.manT += dt) > 0.4) this.gunner = this._man(2)
    if (this.gone) { this.done = true; return }
    if (this.falling) { if (v.wrecked || v.sunk) this.done = true; return }
    if (v.dmg.fire || v.wrecked || v.hp < 160 || !this.pilot?.alive) { this.fall(); return }
    const stars = p.wanted || 0, L = LEVELS[Math.max(3, stars)], on = stars >= 3 && p.alive
    const k = g.wanted.info(p.id), known = g.time - k.seenT < 2.5
    // where to be
    const cx = known ? p.pos.x : k.known.x, cz = known ? p.pos.z : k.known.z, sp = p.vehicle && known ? Math.hypot(p.vel.x, p.vel.z) || Math.abs(p.vehicle.speed) : 0
    this.a += dt * 13 / 30
    let r = known ? 27 : Math.min(60, k.r * 0.5), tx, tz
    if (sp > 9) { const h = p.vehicle.yaw; tx = cx - Math.sin(h) * 20 + p.vehicle.vel.x; tz = cz - Math.cos(h) * 20 + p.vehicle.vel.z; this.a = Math.atan2(v.pos.x - cx, v.pos.z - cz) } else { tx = cx + Math.sin(this.a) * r; tz = cz + Math.cos(this.a) * r }
    if (!on) { const h = this.away ??= R() * 6.28; tx = v.pos.x + Math.sin(h) * 80; tz = v.pos.z + Math.cos(h) * 80; if (g.playerList().every(q => dist(q.pos, v.pos) > 270)) { this.remove(); return } } else this.away = undefined
    const dx = tx - v.pos.x, dz = tz - v.pos.z, d = Math.hypot(dx, dz) || 1, want = Math.min(on ? 50 : 38, d * 0.9)
    const ax = clamp(dx / d * want - v.vel.x, -9 * dt, 9 * dt), az = clamp(dz / d * want - v.vel.z, -9 * dt, 9 * dt)
    // above the roofs, here and a second ahead
    const roof = Math.max(g.nav.heightAt(v.pos.x, v.pos.z) ?? 0, g.nav.heightAt(v.pos.x + v.vel.x * 1.6, v.pos.z + v.vel.z * 1.6) ?? 0, g.nav.heightAt(v.pos.x + v.vel.x * 0.8, v.pos.z + v.vel.z * 0.8) ?? 0)
    const door = on ? g.interiors?.placeAt?.(p.pos) : null, py = door ? door.at[1] : p.pos.y
    const ty = Math.max((on ? py : 0) + 32, roof + 16) + (on ? 0 : 25)
    v.vel.x += ax; v.vel.z += az
    v.vel.y += clamp(clamp((ty - v.pos.y) * 0.8, -8, 15) - v.vel.y, -12 * dt, 14 * dt)
    v.pos.addScaledVector(v.vel, dt)
    // the shooter sits on the left: that side to the target when circling, nose along the way when chasing
    const hs = Math.hypot(v.vel.x, v.vel.z), circling = known && sp <= 9 && dist(v.pos, { x: cx, z: cz }) < 55
    const yaw = circling ? Math.atan2(cx - v.pos.x, cz - v.pos.z) - 1.35 : hs > 3 ? Math.atan2(v.vel.x, v.vel.z) : v.yaw
    const turn = clamp(wrap(yaw - v.yaw) * 1.8, -1.5, 1.5)
    v.yaw = wrap(v.yaw + turn * dt)
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), vf = v.vel.x * fx + v.vel.z * fz, vl = v.vel.x * fz - v.vel.z * fx
    this.pitch += (clamp(vf * 0.008 + (ax * fx + az * fz) / Math.max(dt, 1e-3) * 0.014, -0.3, 0.35) - this.pitch) * Math.min(1, dt * 1.6)
    this.roll += (clamp(-vl * 0.014 - turn * hs * 0.008, -0.38, 0.38) - this.roll) * Math.min(1, dt * 1.6)
    v.quat.setFromEuler(_e.set(this.pitch, v.yaw, this.roll))
    v.speed = vf
    v.grounded = false
    v.alt = v.pos.y - py
    if (!on) { this.aim(null); return }
    // eyes
    const far = dist(v.pos, p.pos)
    if ((this.visT -= dt) <= 0) {
      this.visT = 0.3
      const mask = k.disguise ? 45 : 140
      _a.copy(v.pos).y -= 0.4
      p.chestPos(_b)
      if (p.vehicle) _b.y += 0.6
      this.vis = far < mask && !door && !this.S.blocked(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z)
      if (this.vis) g.wanted.spotted(p)
    }
    if (this.vis && (this.sayT -= dt) <= 0) { this.sayT = 14 + R() * 10; this.S.voice.say('sky', v.pos, 0, 2) }
    this.aim(p, known, k)
    // shooter
    const n = this.gunner
    if (!L.heliGun || !n?.alive || !this.vis || far > 75) { this.gunT = Math.max(this.gunT, 1.2); return }
    if ((this.gunT -= dt) > 0) return
    if (this.burst <= 0) { this.burst = 3 + Math.floor(R() * 3); if (R() < 0.5) this.S.voice.say('freeze', p.pos, 1) }
    this.gunT = --this.burst <= 0 ? 1.8 + R() * 1.6 : 0.13
    const D = difficulty(g), move = p.vehicle ? 0.5 : Math.hypot(p.vel.x, p.vel.z) > 4 ? 0.45 : 0.85
    this.S.shoot(n, p, WEAPONS.rifle, R() < 0.24 * L.acc * D.acc * move)
  }

  // tell everybody where the lamp points
  aim(p, known, k) {
    if ((this.lit -= 1) > 0) return
    this.lit = 25
    const m = p ? { k: 'spot', v: this.v.id, t: known ? p.id : null, x: +k.known.x.toFixed(1), y: +k.known.y.toFixed(1), z: +k.known.z.toFixed(1) } : { k: 'spot', v: this.v.id, off: 1 }
    if (p || !this.dark) { this.S.beams.set(m); this.game.sysSend('police', m) }
    this.dark = !p
  }
}

// the lamp under the nose: a faint cone and a pool of light, no real light source (those make the engine rebuild shaders)
export class Beams {
  constructor(game) { this.game = game; this.map = new Map() }

  set(m) {
    let b = this.map.get(m.v)
    if (m.off) { if (b) b.off = true; return }
    if (!b) this.map.set(m.v, b = { x: m.x, y: m.y, z: m.z, wob: R() * 9 })
    b.off = false; b.t = m.t; b.gx = m.x; b.gy = m.y; b.gz = m.z
  }

  _make(b) {
    const s = 24, pos = [], col = [], idx = []
    for (let i = 0; i <= s; i++) { const a = i / s * 6.2832; pos.push(Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0, Math.sin(a), Math.cos(a), 1); col.push(0.55, 0.58, 0.6, 0.03, 0.03, 0.035); if (i < s) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx)
    const o = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }
    b.cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...o, vertexColors: true, opacity: 0.3, side: THREE.DoubleSide }))
    const cv = document.createElement('canvas'); cv.width = cv.height = 128
    const c = cv.getContext('2d'), gr = c.createRadialGradient(64, 64, 6, 64, 64, 64)
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.72, 'rgba(235,243,255,.75)'); gr.addColorStop(1, 'rgba(210,230,255,0)')
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128)
    b.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...o, map: new THREE.CanvasTexture(cv), opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    for (const m of [b.cone, b.pool]) { m.frustumCulled = false; m.renderOrder = 5; this.game.scene.add(m) }
  }

  _drop(id, b) { for (const m of [b.cone, b.pool]) if (m) { this.game.scene.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose() } this.map.delete(id) }

  update(dt) {
    if (!this.map.size) return
    const g = this.game, night = clamp((g.sky?.night ?? 0) * 1.6 - 0.35, 0, 1)
    for (const [id, b] of this.map) {
      const v = g.vehicles.byId.get(id)
      if (!v || v.wrecked) { this._drop(id, b); continue }
      const show = night > 0.03 && !b.off && v.driver
      if (!show) { if (b.cone) b.cone.visible = b.pool.visible = false; continue }
      if (!b.cone) this._make(b)
      b.cone.visible = b.pool.visible = true
      const who = b.t ? g.actorById(b.t) : null
      b.wob += dt
      const sweep = who ? 0.7 : 9, tx = (who ? who.pos.x : b.gx) + Math.sin(b.wob * 0.7) * sweep, tz = (who ? who.pos.z : b.gz) + Math.cos(b.wob * 0.53) * sweep, ty = who ? who.pos.y : b.gy
      const e = Math.min(1, dt * (who ? 3.4 : 1.1))
      b.x += (tx - b.x) * e; b.z += (tz - b.z) * e; b.y += (ty - b.y) * e
      if ((b.gT = (b.gT || 0) - dt) <= 0) { b.gT = 0.12; const h = g.world.ready(b.x, b.z, 4) && g.world.ground(b.x, b.z, b.y + 14, 40, _hit); b.fy = h ? h.y : b.y }
      const l = v.def.spotlight || [0, 0.5, 1.5]
      _a.set(l[0], l[1], l[2]).applyQuaternion(v.quat).add(v.pos)
      _b.set(b.x, b.fy ?? b.y, b.z).sub(_a)
      const len = _b.length(), rad = clamp(len * 0.085, 2.4, 6)
      b.cone.position.copy(_a)
      b.cone.quaternion.copy(_q.setFromUnitVectors(_e2, _b.multiplyScalar(1 / len)))
      b.cone.scale.set(rad, rad, len)
      b.cone.material.opacity = 0.2 * night
      b.pool.position.set(b.x, (b.fy ?? b.y) + 0.07, b.z)
      b.pool.scale.set(rad * 1.15, 1, rad * 1.15)
      b.pool.material.opacity = 0.62 * night
    }
  }

  clear() { for (const [id, b] of [...this.map]) this._drop(id, b) }
}
const _e2 = new THREE.Vector3(0, 0, 1)
