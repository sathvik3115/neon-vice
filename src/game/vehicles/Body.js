// What a vehicle shows and sounds like besides its motion: doors and lids, lamps, blinkers, siren, smoke and fire.
import * as THREE from 'three'
import { setCarLights, setCarPart } from '../../vehicles/CarModels.js'
import { SMOKE, OVERHEAT } from './Damage.js'
import { SURF } from '../../world/World.js'

const _p = new THREE.Vector3(), _v = new THREE.Vector3()
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const LEFT = 1, RIGHT = 2, HAZARD = 3

export class Body {
  constructor(v) {
    this.v = v; this.game = v.game
    this.names = v.def.partNames
    this.want = this.names.map(() => 0)      // 0 shut, 1 open
    this.open = this.names.map(() => 0)
    this.shutAt = this.names.map(() => 0)    // closes by itself at this time
    this.swing = 0; this.swingV = 0
    this.lightKey = -1
    this.smokeT = 0; this.hornT = 0; this.beepT = 0
    this.wasFast = false
  }

  // ---- doors and lids -------------------------------------------------------------------
  door(name, amount, seconds = 0) {
    const i = this.names.indexOf(name)
    if (i < 0 || this.v.dmg.gone & (1 << i)) return false
    this.want[i] = amount
    this.shutAt[i] = seconds ? this.game.time + seconds : 0
    return true
  }
  isOpen(name) { return this.want[this.names.indexOf(name)] > 0 }
  has(name) { const i = this.names.indexOf(name); return i >= 0 && !(this.v.dmg.gone & (1 << i)) }
  get bits() { let b = 0; for (let i = 0; i < this.want.length; i++) if (this.want[i] > 0 && !this.shutAt[i]) b |= 1 << i; return b }
  set bits(b) { for (let i = 0; i < this.want.length; i++) { const on = !!(b & (1 << i)); if (on) { this.want[i] ||= 1; this.shutAt[i] = 0 } else if (!this.shutAt[i]) this.want[i] = 0 } }

  _doors(dt) {
    const v = this.v, t = this.game.time, loose = v.dmg.loose
    let busy = loose !== 0
    for (let i = 0; i < this.names.length && !busy; i++) busy = this.want[i] !== this.open[i] || this.shutAt[i] > 0
    if (!busy) return
    // whatever hangs loose swings with the car
    this.swingV += (-this.swing * 26 - this.swingV * 2.2 + (v._sus.ay + Math.abs(v._sus.ax) * 0.5) * 0.9) * Math.min(dt, 0.033)
    this.swing = clamp(this.swing + this.swingV * dt, -0.6, 0.6)
    for (let i = 0; i < this.names.length; i++) {
      if (v.dmg.gone & (1 << i)) continue
      if (this.shutAt[i] && t > this.shutAt[i]) { this.shutAt[i] = 0; this.want[i] = 0 }
      const n = this.names[i], lid = n === 'bonnet' || n === 'boot', hang = loose & (1 << i)
      let to = this.want[i]
      if (hang) {
        const sp = Math.abs(v.speed)
        to = Math.max(to, lid ? clamp(0.1 + (n === 'bonnet' ? sp * 0.012 : 0.05) + Math.abs(this.swing) * 0.5 + Math.sin(t * 17 + i) * Math.min(0.05, sp * 0.004), 0.05, 0.75) : clamp(0.16 + Math.abs(this.swing) * 1.2 - sp * 0.004, 0.05, 0.95))
      } else if (to > 0 && !lid) to = clamp(to - Math.max(0, v.speed) * 0.03 + this.swing * 0.5, 0.08, 1)
      const o = this.open[i], step = dt * (hang ? 6 : lid ? 2.6 : 4.6)
      const now = Math.abs(to - o) < step ? to : o + Math.sign(to - o) * step
      if (now === o) continue
      this.open[i] = now
      if (v.near) setCarPart(v.vis, n, now)
      else if (now === to) setCarPart(v.vis, n, now)
      if (!now && v.near) this.game.audio?.play('door', { pos: v.pos, volume: 0.45 })
    }
  }

  // ---- lamps ----------------------------------------------------------------------------
  _lamps(manned) {
    const v = this.v, g = this.game, now = performance.now()
    const dark = g.sky.night > 0.3 || (g.weather?.rain ?? 0) > 0.25 || (g.weather?.wetness ?? 0) > 0.6
    const on = manned && !v.wrecked && !v.hotwire && !v.sunk
    const alarm = v.alarm > 0
    const beat = Math.floor(now / 380) % 2 === 0
    const side = v.wrecked ? 0 : alarm ? HAZARD : v.signal
    let k = 0
    if ((on && (dark || v.lightsOn)) || (alarm && beat)) k |= 1
    if (v.brake && !v.wrecked) k |= 2
    if (on && v.speed < -0.4 && !v.brake) k |= 4
    if (beat && side & LEFT) k |= 8
    if (beat && side & RIGHT) k |= 16
    if (v.beacon && v.sirenOn && !v.wrecked) k |= (1 + Math.floor(now / 180) % 2) << 5
    // amber lamps of machines at work
    else if (v.def.group === 'works' && (v.signal === 3 || v.amber) && !v.wrecked && Math.floor(now / 170) % 4 < 2) k |= 1 << 5
    if (k === this.lightKey) return
    this.lightKey = k
    setCarLights(v.vis, { head: !!(k & 1), brake: !!(k & 2), reverse: !!(k & 4), left: !!(k & 8), right: !!(k & 16), beacon: k >> 5 })
  }

  // ---- smoke, fire, dust, small sounds --------------------------------------------------
  _air(dt) {
    const v = this.v, g = this.game, fx = g.fx, d = v.dmg
    if (v.sunk) { this._fire(false); return }
    const hot = v.hp < SMOKE || d.fire > 0 || v.wrecked
    if (hot && (this.smokeT -= dt) <= 0) {
      const bad = v.hp < OVERHEAT || v.wrecked || d.fire > 0
      this.smokeT = v.wrecked ? 0.12 : d.fire ? 0.07 : bad ? 0.13 : 0.24
      d.smokePoint(_p)
      if (!v.wrecked || v.wreckT < 26) fx.smoke(_p, bad, v.wrecked ? 1.1 : d.fire ? 1 : bad ? 0.75 : 0.5)
      if (d.fire > 0 || (v.wrecked && v.wreckT < 18 && Math.random() < 0.6)) {
        for (let i = 0; i < 2; i++) {
          _v.set((Math.random() - 0.5) * v.def.bodyWidth * 0.55, 0, (Math.random() - 0.5) * 0.7).applyQuaternion(v.quat)
          fx.particle(_p.x + _v.x, _p.y - 0.12, _p.z + _v.z, v.vel.x * 0.6, 1.8 + Math.random() * 1.4, v.vel.z * 0.6, 0.3 + Math.random() * 0.25, 0.32 + Math.random() * 0.3, Math.random() < 0.5 ? 0xffb43c : 0xff6a1a, 0.95, -1, 0.4)
        }
      }
    }
    this._fire(v.near && (d.fire > 0 || (v.wrecked && v.wreckT < 18)))
    if (v.kind !== 'boat' && v.kind !== 'heli' && v.near && v.grounded) {
      if (v.slip > 4 && (Math.abs(v.speed) > 4 || v.burn) && Math.random() < 0.5) {
        const f = v.def.feet[Math.random() < 0.5 ? 2 : 3]
        _p.set(f[0], 0.1, f[2]).applyQuaternion(v.quat).add(v.pos)
        fx.dust(_p, v.vel.x, v.vel.z, v.surf === SURF.sand ? 0xd8cfae : v.surf === SURF.grass ? 0x8a7a55 : 0xbdbdbd)
      }
      // bare rims throw sparks
      if (d.flat && Math.abs(v.speed) > 9 && Math.random() < dt * 9) {
        const n = v.kind === 'bike' ? 2 : 4
        for (let i = 0; i < n; i++) if (d.tyres & (1 << i)) { const w = v.def.feet[n === 2 ? i * 2 : i]; fx.spark(_p.set(w[0], 0.06, w[2]).applyQuaternion(v.quat).add(v.pos), UP); break }
      }
    }
    if (!v.near) return
    if (v.def.heavy) {
      const sp = Math.abs(v.speed)
      if (sp > 4) this.wasFast = true
      else if (this.wasFast && sp < 0.5 && v.brake) { this.wasFast = false; g.audio?.play('airBrake', { pos: v.pos, volume: 0.6 }) }
      if (v.speed < -0.5 && v.driver && (this.beepT -= dt) <= 0) { this.beepT = 0.95; g.audio?.play('reverseBeep', { pos: v.pos, volume: 0.5 }) }
    }
  }

  _fire(on) {
    if (on) { if (!this.flame?.playing) this.flame = this.game.audio?.play('fire', { loop: true, pos: this.v.pos.clone(), volume: 0.8 }) || null; else this.flame.set?.({ pos: this.v.pos }) } else if (this.flame) { this.flame.stop?.(); this.flame = null }
  }

  // two short blows a second until somebody drives off or it gives up
  _alarm(dt) {
    const v = this.v
    v.alarm -= dt
    if (v.alarm <= 0 || v.wrecked) { v.alarm = 0; return }
    if ((this.hornT -= dt) <= 0) { this.hornT = 0.62; if (v.pos.distanceToSquared(this.game.camera.position) < 110 * 110) this.game.audio?.play('horn', { pos: v.pos, volume: 0.55, kind: v.def.kind }) }
  }

  update(dt) {
    const v = this.v
    if (v.wrecked) v.wreckT += dt
    if (v.alarm > 0) this._alarm(dt)
    this._doors(dt)
    this._lamps(!!(v.driver || v.ai || v.aiCar))
    this._air(dt)
  }

  dispose() { this._fire(false) }
}
const UP = new THREE.Vector3(0, 1, 0)
