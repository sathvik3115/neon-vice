// Lightning that hits something: a palm that burns for a while, or the wires of a block that go dark.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'
import { Happening, R, smooth } from './base.js'

const BLOCK = 175, DARK = 95
const _p = new THREE.Vector3()

// place the bolt itself, for everybody
function hit(g, x, z) { const b = [Math.round(x), Math.round(z), 0.9]; g.sysSend('weather', { b }); g.weather._bolt(b) }

export class Strike extends Happening {
  static plan(sys, near) {
    const g = sys.game, l = (sys.data?.palms || []).filter((p) => { const d = Math.hypot(p[0] - near.x, p[2] - near.z); return d > 14 && d < 110 })
    if (l.length) { const p = l[Math.floor(R() * l.length)]; return { at: { x: p[0], y: g.nav.heightAt(p[0], p[2]) ?? p[1], z: p[2] }, up: p[3], lean: [p[5], p[6]] } }
    const q = g.nav.findNear?.(near.x, near.z, 20, 70)
    return q ? { at: { x: +q.x.toFixed(1), y: q.y, z: +q.z.toFixed(1) }, up: 0, lean: [0, 0] } : null
  }
  host() {
    if (!this.lit) { this.lit = true; const a = this.data.at; hit(this.game, a.x, a.z); this.game.combat?.fires?.add(a.x + 0.5, a.y, a.z + 0.5, 1.7, 46) }
    if (this.t > 60) this.over = true
  }
  // the trunk burns too
  frame(dt) {
    const g = this.game, a = this.data.at, k = Math.min(1, this.t / 4) * (1 - smooth(40, 58, this.t))
    if (!this.data.up || k <= 0 || !(Math.hypot(g.camera.position.x - a.x, g.camera.position.z - a.z) < 190)) return
    if (g.weather.rain > 0.5 && this.t > 30) return
    let n = dt * (g.quality.name === 'low' ? 14 : 34) * k
    for (n = Math.floor(n + R()); n > 0; n--) { const u = R(), h = 0.6 + u * this.data.up, x = a.x + this.data.lean[0] * u + (R() - 0.5) * 0.9, z = a.z + this.data.lean[1] * u + (R() - 0.5) * 0.9; g.fx.particle(x, a.y + h, z, (R() - 0.5) * 0.5, 1.6 + R() * 1.6, (R() - 0.5) * 0.5, 0.5 + R() * 0.4, 0.5 + R() * 0.5, R() < 0.35 ? 0xffc247 : 0xff6a12, 0.85, -1, 0.3) }
    if (R() < dt * 7 * k) g.fx.particle(a.x + this.data.lean[0], a.y + this.data.up + 1, a.z + this.data.lean[1], g.weather.wind.x * 0.1, 2.2, g.weather.wind.z * 0.1, 3, 1.3, 0x1f1d1b, 0.5, -0.4, 1.4)
  }
}

export class Blackout extends Happening {
  static plan(sys, near) { const a = R() * 6.283, d = 30 + R() * 45; return { at: { x: Math.round(near.x + Math.sin(a) * d), y: near.y ?? 4, z: Math.round(near.z + Math.cos(a) * d) } } }
  show() { const a = this.data.at; WORLD_FX.uNvDark.value.set(a.x, a.z, BLOCK, 0); if (this.t < 3) { _p.set(a.x, a.y + 8, a.z); this.game.fx.burst(_p, 36, 9, 0.8, 0.12, 0xcfe4ff, { up: 3, gravity: 9 }); this.game.audio?.play('spark', { pos: _p, volume: 1 }) } }
  host() { if (!this.lit) { this.lit = true; const a = this.data.at; hit(this.game, a.x, a.z) } if (this.phase !== 'back' && this.t > DARK) this.sys.turn(this, 'back'); if (this.phase === 'back' && this.pt > 3.2) this.over = true }
  // it goes with a stutter and comes back with one
  frame() {
    const f = this.phase === 'back' ? this.pt : this.t, on = f < 1.6 && Math.sin(f * 31) * Math.sin(f * 13) > 0.05
    WORLD_FX.uNvDark.value.w = this.phase === 'back' ? (f > 2.6 || on ? 0 : 1) : on ? 0.25 : 1
  }
  end() { WORLD_FX.uNvDark.value.w = 0 }
}
// is the power off at this place
export const darkAt = (x, z) => { const d = WORLD_FX.uNvDark.value; return d.w > 0.5 && Math.hypot(x - d.x, z - d.y) < d.z }
