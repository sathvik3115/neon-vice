// The local player against a wall or a car: the key snaps to it, the stick slides along it, aiming leans out over the top
// or round the corner, firing without aiming holds only the gun out.
import * as THREE from 'three'
import { carBetween } from './ballistics.js'
import { t } from '../../ui/i18n.js'

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _hit = {}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const GAP = 0.42

// what stands in this direction at a height above the feet: { d, nx, nz, car } or null
export function probe(g, x, y, z, dx, dz, len, out = {}) {
  _o.set(x, y, z); _d.set(dx, 0, dz)
  const h = g.world.raycast(_o, _d, len, _hit), car = carBetween(g, _o, _d, h ? h.distance : len)
  if (car) {
    if (Math.abs(car.speed || 0) > 0.6) return null
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), px = x - car.pos.x, pz = z - car.pos.z, lx = px * c - pz * s, lz = px * s + pz * c
    out.d = car._rayD; out.car = car
    if (Math.abs(lz) - car.halfLen > Math.abs(lx) - car.def.bodyWidth / 2) { out.nx = Math.sign(lz) * s; out.nz = Math.sign(lz) * c } else { out.nx = Math.sign(lx) * c; out.nz = -Math.sign(lx) * s }
    return out
  }
  if (!h || Math.abs(h.normal.y) > 0.4) return null
  const l = Math.hypot(h.normal.x, h.normal.z) || 1
  out.d = h.distance; out.car = null; out.nx = h.normal.x / l; out.nz = h.normal.z / l
  return out
}

export class Cover {
  constructor(local) {
    this.local = local; this.game = local.game
    this.on = false; this.nx = 0; this.nz = 1; this.low = false; this.edge = 0; this.lean = 0; this.awayT = 0; this.lostT = 0; this.checkT = 0
    this.at = { x: 0, z: 0 }; this.p = {}; this.q = {}; this.gun = new THREE.Vector3(); this.blind = false; this.out = false
  }

  toggle() { if (this.on) this.leave(); else this._enter() }
  leave() { if (!this.on) return; this.on = false; this.blind = this.out = false; this.lean = 0; this.local.actor.inCover = false }

  _enter() {
    const g = this.game, l = this.local, a = l.actor, b = l.body, h0 = l._cmd.mag > 0.3 ? Math.atan2(l._cmd.x, l._cmd.z) : g.cam.viewYaw
    if (l.mover.state !== 'ground' || !b.grounded || l.entry.active || l.handsFull || l.melee.busy) return false
    let best = null, bs = 1e9
    for (let i = 0; i < 12; i++) {
      const h = h0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, r = probe(g, a.pos.x, b.pos.y + 0.62, a.pos.z, Math.sin(h), Math.cos(h), 1.9, this.q)
      if (!r) continue
      const s = r.d + Math.ceil(i / 2) * 0.12
      if (s < bs) { bs = s; best = { ...r } }
    }
    if (!best) return false
    this.on = true; this.nx = best.nx; this.nz = best.nz; this.lean = 0; this.awayT = this.lostT = 0; this.checkT = 0; this.edge = 0
    this.at.x = a.pos.x; this.at.z = a.pos.z
    this._look()
    a.inCover = true
    g.audio?.play('kick', { pos: a.pos, volume: 0.3 })
    if (!this.told) { this.told = true; g.ui.hud.notify(t('combat.cover.in'), 'info') }
    return true
  }

  // how tall is it here?
  _look() {
    const g = this.game, b = this.local.body
    this.low = !probe(g, b.pos.x, b.pos.y + 1.38, b.pos.z, -this.nx, -this.nz, 1.5, this.q) || (!!this.q.car && this.q.car.def.height < 1.75)
  }

  _open(side, far) {
    const b = this.local.body, x = b.pos.x + this.nz * side * far, z = b.pos.z - this.nx * side * far
    return !probe(this.game, x, b.pos.y + (this.low ? 0.62 : 1.3), z, -this.nx, -this.nz, 1.25, this.q)
  }

  // before the mover: turns what the player asks for into what cover allows. Returns true while in cover
  update(dt, input, cmd, hasGun) {
    if (!this.on) return false
    const l = this.local, a = l.actor, b = l.body, m = l.mover, g = this.game
    if (m.state !== 'ground' || !b.grounded || l.entry.active || m.staggerT > 0) { this.leave(); return false }
    if (cmd.jump) { cmd.jump = false; m.jumpBuf = 0; this.leave(); return false }
    const tx = this.nz, tz = -this.nx, along = (cmd.x * tx + cmd.z * tz) * cmd.mag, off = (cmd.x * this.nx + cmd.z * this.nz) * cmd.mag
    const aim = hasGun && input.aim, want = aim ? 1 : 0
    this.blind = hasGun && input.fire && !input.aim
    if (!aim && !this.out) {
      this.awayT = off > 0.55 || (cmd.sprint && off > 0.1) ? this.awayT + dt : 0
      if (this.awayT > 0.2) { this.leave(); return false }
      const r = probe(g, b.pos.x, b.pos.y + 0.62, b.pos.z, -this.nx, -this.nz, 1.5, this.p)
      if (r) {
        this.lostT = 0
        // round pillars and along bends
        const dot = r.nx * this.nx + r.nz * this.nz
        if (dot > 0.3) { const k = Math.min(1, dt * 10); this.nx += (r.nx - this.nx) * k; this.nz += (r.nz - this.nz) * k; const n = Math.hypot(this.nx, this.nz) || 1; this.nx /= n; this.nz /= n }
      } else if ((this.lostT += dt) > 0.25) { this.leave(); return false }
      if ((this.checkT -= dt) <= 0) { this.checkT = 0.12; this._look() }
      const s = Math.abs(along) > 0.15 ? Math.sign(along) : 0
      if (s) this.edge = this._open(s, 0.5) ? s : 0
      cmd.x = tx * Math.sign(along); cmd.z = tz * Math.sign(along); cmd.mag = s && this.edge !== s ? Math.abs(along) : 0
      cmd.sprint = false; cmd.crouch = this.low; cmd.slow = this.low ? 0 : 0.6
      cmd.aiming = this.blind; cmd.firing = true
      if (!this.blind) cmd.yaw = cmd.mag > 0.1 ? Math.atan2(cmd.x, cmd.z) : Math.atan2(this.nx, this.nz)
      this.at.x = b.pos.x; this.at.z = b.pos.z
      if (this.blind) {
        if (this.low) this.gun.set(b.pos.x - this.nx * 0.55, b.pos.y + 1.5, b.pos.z - this.nz * 0.55)
        else { const e = this._side(); if (!e) this.blind = false; else this.gun.set(b.pos.x + tx * e * 0.75, b.pos.y + 1.45, b.pos.z + tz * e * 0.75) }
      }
      return true
    }
    // leaning out, or on the way back
    if (!this.out) { this.out = true; this.edge = this.low ? 0 : this._side(); if (!this.low && !this.edge) { this.leave(); return false } }
    this.lean = clamp(this.lean + (want ? dt : -dt) * 5.5, 0, 1)
    cmd.crouch = this.low && this.lean < 0.35; cmd.sprint = false; cmd.mag = 0
    const e = this.edge * 0.72 * this.lean, x = this.at.x + tx * e, z = this.at.z + tz * e
    b.vel.x = clamp((x - b.pos.x) * 11, -3.6, 3.6); b.vel.z = clamp((z - b.pos.z) * 11, -3.6, 3.6)
    // the lean is over once the body is back behind the corner
    this.backT = want || this.lean > 0 ? 0 : (this.backT || 0) + dt
    if (!want && this.lean <= 0 && (Math.hypot(x - b.pos.x, z - b.pos.z) < 0.14 || this.backT > 0.6)) { this.out = false; this.lostT = 0 }
    return true
  }

  // the corner to lean round: the one closer to where the player looks
  _side() {
    const v = this.game.cam.viewYaw, s = Math.sin(v) * this.nz - Math.cos(v) * this.nx >= 0 ? 1 : -1
    if (this.edge && this._open(this.edge, 0.8)) return this.edge
    return this._open(s, 0.8) ? s : this._open(-s, 0.8) ? -s : 0
  }

  // after the mover: keep the back against it
  settle(dt) {
    if (!this.on || this.out) return
    const b = this.local.body, d = this.p.d
    if (this.lostT || !(d < 1.5)) return
    const k = clamp((d - GAP) * Math.min(1, dt * 11), -0.12, 0.12)
    b.pos.x -= this.nx * k; b.pos.z -= this.nz * k
  }
}
