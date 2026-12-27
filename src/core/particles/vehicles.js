// What vehicles stir up: exhaust, tyre smoke, dust, spray, sparks, bow waves and the wash of a helicopter. It looks only at
// how a vehicle moves, so it works the same for the player, for traffic and for cars another machine drives.
import * as THREE from 'three'
import { SURF } from '../../world/World.js'
import { ROOFS } from '../../systems/weather/Rain.js'
import { KIND } from './kinds.js'

const R = Math.random
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3()
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const SAND = 0xcbbf9f, GRASS = 0x8b7a54, DIRT = 0x94795a
const HARD = (s) => s === SURF.road || s === SURF.tarmac || s === SURF.pave || s === SURF.other

export class WheelsAndSmoke {
  constructor(game, P) {
    this.game = game; this.P = P
    this.seen = new WeakMap()
    game.events.on('vehicleImpact', (e) => this.hit(e))
  }

  update(dt) {
    const P = this.P, g = this.game
    if (!P.on || dt <= 0) return
    const wet = g.weather?.wetness || 0, cold = g.sky.night > 0.5 || wet > 0.4 ? 1 : 0
    const rain = (g.weather?.rain || 0) > 0.05
    ROOFS.n = 0
    for (const v of g.vehicles.list) {
      if (!v.near || v.sunk) continue
      if (rain && ROOFS.n < ROOFS.list.length && (v.kind === 'car' || v.kind === 'truck' || v.kind === 'bus') && v.pos.distanceToSquared(P.eye) < 400) this._roof(v)
      const w = P.worth(v.pos.x, v.pos.y, v.pos.z, 75)
      if (!w) continue
      let S = this.seen.get(v)
      if (!S) this.seen.set(v, S = { ex: 0, tyre: 0, dust: 0, wash: 0, sp: 0, acc: 0, bow: 0 })
      const sp = Math.abs(v.speed)
      S.acc += (clamp((sp - S.sp) / dt / 5, -1, 1) - S.acc) * Math.min(1, dt * 4); S.sp = sp
      if (v.kind === 'boat') { if (sp > 7 && !v.wrecked) this._boat(v, S, sp, w, dt); continue }
      if (v.kind === 'heli') { if (v.rotor > 0.6) this._heli(v, S, w, dt); continue }
      if (v.driver && !v.wrecked && !v.hotwire && !(v.fuel <= 0) && w > 0.35) this._exhaust(v, S, sp, w * (v.driver.isPlayer ? 1 : 0.55), cold, dt)
      // wheelspin is not sent: full throttle at walking pace tells as much
      if (v.net && v.throttle > 0.9 && sp < 8 && v.driver && !g.vehicles.isMine(v)) v.burn = 0.8 * (1 - sp / 10); else if (v.net && !g.vehicles.isMine(v)) v.burn = 0
      if (!v.grounded || (sp < 1.5 && !v.burn)) continue
      const surf = v.driver?.isPlayer && v.surf ? v.surf : g.nav.surfAt(v.pos.x, v.pos.z)
      if (HARD(surf)) this._road(v, S, sp, w, wet, dt)
      else if (surf !== 255 && surf !== SURF.water) this._loose(v, S, sp, w, wet, surf, dt)
    }
  }

  // where rain drums on a car
  _roof(v) {
    const d = v.def, i = ROOFS.n++, big = d.heavy ? 1 : 0
    ROOFS.list[i].set(v.pos.x, v.pos.y + d.height * 0.985, v.pos.z, v.yaw)
    ROOFS.size[i].set(d.bodyWidth * 0.46, v.halfLen * 0.94, big ? 0 : d.height * 0.34, 0.08)
  }

  _wheel(v, i, up = 0.08) { const f = v.def.feet[i]; return _p.set(f[0], up, f[2]).applyQuaternion(v.quat).add(v.pos) }

  _exhaust(v, S, sp, w, cold, dt) {
    const work = v.driver.isPlayer ? Math.max(clamp(v.throttle || 0), v.burn) * (1 - sp / 45) : clamp(S.acc)
    const big = v.def.heavy ? 1 : 0
    S.ex += dt * w * ((sp < 4 ? 2 + cold * 5 : 0) + work * (big ? 26 : 16))
    if (S.ex < 1) return
    S.ex = Math.min(S.ex - 1, 1)
    const side = v.kind === 'bike' ? 0.16 : v.def.bodyWidth * 0.3
    const e = v.def.exhaust, s = v._ms || 1 // the end of the pipe, where the model says so
    if (e) _p.set(e[0] * s, e[1] * s, e[2] * s); else _p.set(side, big ? 0.55 : 0.3, -v.halfLen * 0.98)
    _p.applyQuaternion(v.quat).add(v.pos)
    _f.set(0, 0.12, -1).applyQuaternion(v.quat)
    const k = big ? 1.7 : 1, dark = big && work > 0.5
    if (this.P.hazy && work > 0.45 && (big || v.def.topSpeed > 60) && R() < 0.5) this.P.emit('hot', _p, { dir: _f, spread: 0.1, speed: 1.4, up: 0.4, vel: v.vel, carry: 0.85, size: 0.6 * k, grow: 0.9, life: 0.7, alpha: 3.5 * work, rank: 1, floor: -1000 })
    this.P.emit(dark ? 'soot' : 'steam', _p, { dir: _f, spread: 0.2, speed: 1.3 + work * 1.5, vel: v.vel, carry: 0.75, size: 0.16 * k, grow: (0.55 + work * 0.35) * k, life: 1 + cold * 0.5, weight: -0.35, color: dark ? 0x3a3734 : cold ? 0xd4d8dc : 0xaeb0b0, alpha: dark ? 0.32 : 0.1 + cold * 0.12 + work * 0.07, rank: v.driver.isPlayer ? 1 : 0 })
  }

  _road(v, S, sp, w, wet, dt) {
    const P = this.P, slide = Math.max(v.slip - 3.5, v.burn * 6)
    if (slide > 0 && (sp > 4 || v.burn) && wet < 0.7) {
      S.tyre += dt * w * Math.min(1, 0.35 + slide / 7) * 46 * (1 - wet) * P.amount
      while (S.tyre > 1) {
        S.tyre--
        this._wheel(v, R() < 0.5 ? 2 : 3)
        P.emit('smoke', _p, { speed: 0.5, up: 0.55, vel: v.vel, carry: 0.36, size: 0.5, grow: 2.4, life: 2, weight: -0.14, color: 0xd6d4d0, alpha: 0.34, box: 0.2, floor: v.pos.y - 0.05 })
      }
    }
    if (wet > 0.22 && sp > 6) {
      const rain = this.game.weather.rain
      S.tyre += dt * w * wet * Math.min(sp, 30) * (2.2 + 2.4 * rain) * P.amount
      while (S.tyre > 1) {
        S.tyre--
        const i = R() < 0.7 ? 2 + (R() < 0.5 ? 1 : 0) : R() < 0.5 ? 0 : 1
        this._wheel(v, i, 0.12)
        _f.set((R() - 0.5) * 0.9, 0.35 + R() * 0.5, -1).applyQuaternion(v.quat)
        if (R() < 0.62) P.emit('spray', _p, { dir: _f, spread: 0.2, speed: 1.5 + sp * 0.12, vel: v.vel, carry: 0.62, size: 0.34 + sp * 0.014, grow: 2.2, life: 0.65, weight: 5, color: 0xf2f6f8, alpha: 0.25 + wet * 0.3, floor: v.pos.y - 0.05 })
        // the cloud of fine water that hangs behind a fast car
        else P.emit('steam', _p, { speed: 0.6, up: 0.7, vel: v.vel, carry: 0.6, size: 0.9, grow: 2.6, life: 1.5, weight: 0, color: 0xe8eef0, alpha: 0.08 + 0.22 * wet * Math.min(1, sp / 22), floor: v.pos.y - 0.05 })
      }
    }
  }

  _loose(v, S, sp, w, wet, surf, dt) {
    const P = this.P, slide = clamp((v.slip - 2) / 6 + v.burn), dry = 1 - wet * 0.75, col = surf === SURF.sand ? SAND : surf === SURF.grass ? GRASS : DIRT
    S.dust += dt * w * (clamp((sp - 3) / 12) * 26 + slide * 26) * (surf === SURF.grass ? 0.5 : 1) * P.amount
    while (S.dust > 1) {
      S.dust--
      this._wheel(v, 2 + (R() < 0.5 ? 1 : 0))
      if (R() < dry) P.emit('dust', _p, { speed: 0.7, up: 0.8, vel: v.vel, carry: 0.45, size: 0.7, grow: 2.5, life: 2.4, weight: 0.02, color: col, alpha: 0.62, box: 0.25, floor: v.pos.y - 0.05 })
      if (R() < 0.35 + slide * 0.5) {
        _f.set((R() - 0.5) * 0.7, 0.7, -1).applyQuaternion(v.quat)
        P.emit('chip', _p, { n: 2, dir: _f, spread: 0.3, speed: 2.5 + slide * 4 + sp * 0.12, vel: v.vel, carry: 0.3, size: surf === SURF.sand ? 0.04 : 0.065, life: 1.1, weight: 9.8, color: surf === SURF.sand ? 0xb9a878 : 0x57462f, shade: 0.4, floor: v.pos.y })
      }
    }
  }

  _boat(v, S, sp, w, dt) {
    const P = this.P, fast = clamp((sp - 7) / 14)
    S.bow += dt * w * (10 + fast * 26) * P.amount
    while (S.bow > 1) {
      S.bow--
      if (R() < 0.6) {
        // sheets thrown to both sides of the bow
        const s = R() < 0.5 ? 1 : -1
        _p.set(s * v.def.bodyWidth * 0.4, v.def.waterline + 0.1, v.halfLen * (0.5 - 0.45 * v.plane)).applyQuaternion(v.quat).add(v.pos); _p.y = Math.max(0.08, _p.y)
        _f.set(s, 0.75, 0.15).applyQuaternion(v.quat)
        P.emit('spray', _p, { dir: _f, spread: 0.2, speed: 2 + sp * 0.16, vel: v.vel, carry: 0.6, size: 0.5 + fast * 0.4, grow: 1.7, life: 0.9, weight: 7, color: 0xffffff, gain: 1.1, alpha: 0.6, floor: 0 })
      } else {
        // the plume behind the propeller
        _p.set((R() - 0.5) * 0.6, v.def.waterline, -v.halfLen).applyQuaternion(v.quat).add(v.pos); _p.y = 0.1
        _f.set(0, 0.9, -0.5).applyQuaternion(v.quat)
        P.emit('spray', _p, { dir: _f, spread: 0.25, speed: 1.5 + sp * 0.2, vel: v.vel, carry: 0.55, size: 0.6, grow: 2, life: 0.95, weight: 7.5, color: 0xffffff, gain: 1.1, alpha: 0.6, floor: 0 })
        if (fast > 0.3) P.emit('steam', _p, { up: 0.8, speed: 0.6, vel: v.vel, carry: 0.4, size: 0.9, grow: 1.9, life: 1.4, color: 0xdfe9ec, alpha: 0.12, floor: 0 })
      }
    }
  }

  // a ring that runs outwards over whatever lies below
  _heli(v, S, w, dt) {
    if (this.P.hazy && R() < dt * 9 * w) { _p.set(0, v.def.height * 0.72, -1.4).applyQuaternion(v.quat).add(v.pos); _f.set(0, 0.1, -1).applyQuaternion(v.quat); this.P.emit('hot', _p, { dir: _f, spread: 0.15, speed: 5, vel: v.vel, carry: 0.9, size: 1, grow: 1.6, life: 0.8, alpha: 4.5, rank: 1, floor: -1000 }) }
    const P = this.P, g = this.game, h = v.pos.y - (v.washY ?? v.pos.y)
    if (h > 16 || h < -2) return
    const k = 1 - Math.max(0, h) / 17, surf = v.overSea ? 255 : g.nav.surfAt(v.pos.x, v.pos.z), y = (v.washY ?? v.pos.y) + 0.12
    S.wash += dt * w * k * (HARD(surf) ? 45 : 135) * P.amount
    while (S.wash > 1) {
      S.wash--
      const a = R() * 6.2832, d = 2 + R() * 4, s = Math.sin(a), c = Math.cos(a), out = (7 + R() * 6) * (0.5 + k * 0.5)
      const x = v.pos.x + s * d, z = v.pos.z + c * d
      if (surf === 255) {
        P.tint(0xffffff, 1.1)
        if (R() < 0.5) P.put(KIND.foam, x, y - 0.06, z, s * out * 0.8, 0, c * out * 0.8, 1.5, 1.2, 2.6, 0, 1.2, 0.5 * k, y - 0.1, 1)
        else P.put(KIND.spray, x, y, z, s * out, 2 + R() * 2.5 * k, c * out, 1.2, 1, 2.8, 4, 1.1, 0.6 * k, y - 0.1, 1)
      } else {
        const col = surf === SURF.sand ? SAND : surf === SURF.grass ? GRASS : surf === SURF.dirt ? DIRT : 0xb4aea2
        P.tint(col); P.put(KIND.dust, x, y + 0.2, z, s * out, 0.5 + R() * 1.4, c * out, 2, 1.1, 2.7, -0.12, 1.2, (HARD(surf) ? 0.2 : 0.5) * k, y - 0.12, 1)
        if (surf === SURF.grass && R() < 0.3) { P.tint(R() < 0.5 ? 0x6f7f35 : 0x8f8247); P.put(KIND.leaf, x, y + 0.1, z, s * out, 1.5 + R() * 2, c * out, 2, 0.09, 0, 1.5, 1, 1, y - 0.1, 0) }
      }
    }
  }

  // metal on something hard: a shower along the way it goes, and what breaks off
  hit({ vehicle: v, point, normal, impact }) {
    const P = this.P, w = P.eye ? P.worth(point.x, point.y, point.z, 90) : 0
    if (!w || !P.on || v.kind === 'boat') return
    _v.copy(v.vel); const along = _v.dot(normal); _v.addScaledVector(normal, -along)
    const slip = _v.length(), floor = P.ground(v.pos.x, v.pos.y + 0.3, v.pos.z)
    if (slip > 4) P.emit('spark', point, { n: Math.min(22, 5 + slip * 0.8) * w, dir: _n.copy(_v).divideScalar(slip).addScaledVector(normal, 0.35), spread: 0.35, speed: 4 + slip * 0.55, up: 0.8, size: 0.028, life: 0.75, weight: 9.8, color: 0xffb95c, gain: 7, floor, box: 0.25 })
    if (impact > 6) {
      const k = Math.min(1, (impact - 4) / 14)
      P.emit('spark', point, { n: 8 + 16 * k, dir: normal, spread: 1, speed: 6 + impact * 0.3, up: 1.4, size: 0.03, life: 0.8, weight: 9.8, color: 0xffbe62, gain: 7, floor, box: 0.4 })
      P.emit('chip', point, { n: 4 + 12 * k, dir: normal, spread: 1, speed: 3 + impact * 0.22, up: 2, vel: v.vel, carry: 0.3, size: 0.06, life: 2.4, weight: 9.8, color: 0x9aa4aa, shade: 0.7, floor, box: 0.5 })
      P.emit('dust', point, { n: 2 + 4 * k, dir: normal, spread: 0.8, speed: 1.6, size: 0.5, grow: 1.5, life: 1.3, color: 0xb4aea2, alpha: 0.3 * (0.5 + k), floor, box: 0.5 })
    }
  }
}
