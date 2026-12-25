// Flames on buildings and the water cannon of the fire engine, drawn on every machine. The host decides what goes out.
import * as THREE from 'three'

const R = Math.random, SPEED = 27, GRAV = 10
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _hit = {}

export class Fires {
  constructor(game) { this.game = game; this.list = new Map(); this.jets = new Map(); this.sendT = 0 }

  light(id, x, y, z, nx = 0, nz = 0) { if (!this.list.has(id)) this.list.set(id, { id, pos: new THREE.Vector3(x, y, z), nx, nz, heat: 1, n: 0, snd: null }) }
  out(id) { const f = this.list.get(id); if (!f) return; f.snd?.stop?.(); this.list.delete(id); for (let i = 0; i < 24; i++) this.game.fx.particle(f.pos.x + f.nx + R() - 0.5, f.pos.y + R(), f.pos.z + f.nz + R() - 0.5, (R() - 0.5) * 0.8, 1 + R(), (R() - 0.5) * 0.8, 1.8 + R(), 0.9, 0xe8edf2, 0.5, -0.4, 1.2) }
  clear() { for (const f of this.list.values()) f.snd?.stop?.(); this.list.clear(); for (const j of this.jets.values()) j.snd?.stop?.(); this.jets.clear() }

  nozzle(v, out) { return out.set(0, v.def.height + 0.25, v.halfLen * 0.35).applyQuaternion(v.quat).add(v.pos) }

  // dir: unit vector the water leaves in, or null when shut
  jet(id, dir) {
    const j = this.jets.get(id)
    if (!dir) { if (j) { j.snd?.stop?.(); this.jets.delete(id) } return }
    if (j) j.dir.fromArray(dir); else this.jets.set(id, { dir: new THREE.Vector3().fromArray(dir), n: 0, reach: 3, look: 0, snd: null })
  }

  // how near the water of vehicle v comes to a point
  miss(v, p) {
    const j = this.jets.get(v.id)
    if (!j) return 1e9
    this.nozzle(v, _o)
    let best = 1e9
    for (let t = 0.1; t < 3.2; t += 0.08) {
      const x = _o.x + j.dir.x * SPEED * t, y = _o.y + j.dir.y * SPEED * t - GRAV / 2 * t * t, z = _o.z + j.dir.z * SPEED * t, d = Math.hypot(x - p.x, y - p.y, z - p.z)
      if (d < best) best = d
      if (y < v.pos.y - 3) break
    }
    return best
  }

  // the driver aims with the camera; a little lift so that the crosshair is about where it lands
  aim(out) {
    const c = this.game.cam, d = c.aimDir
    out.copy(d).setY(0).normalize()
    const up = Math.min(0.95, Math.max(-0.25, Math.asin(Math.max(-1, Math.min(1, d.y))) + 0.2))
    return out.multiplyScalar(Math.cos(up)).setY(Math.sin(up))
  }

  update(dt) {
    const g = this.game, cam = g.camera.position, fx = g.fx
    for (const f of this.list.values()) {
      const d2 = f.pos.distanceToSquared(cam)
      if (d2 > 220 * 220) { if (f.snd) { f.snd.stop?.(); f.snd = null } continue }
      f.n += dt * (d2 < 90 * 90 ? 26 : 11) * (0.35 + f.heat * 0.65)
      while (f.n > 1) {
        f.n--
        const a = (R() - 0.5) * 2.6, x = f.pos.x + f.nz * a + f.nx * 0.35, z = f.pos.z - f.nx * a + f.nz * 0.35, s = 0.5 + f.heat * 0.9
        if (R() < 0.72) fx.particle(x, f.pos.y + R() * 0.8, z, f.nx * 0.5 + (R() - 0.5) * 0.5, 1.8 + R() * 1.8, f.nz * 0.5 + (R() - 0.5) * 0.5, 0.5 + R() * 0.5, s, R() < 0.5 ? 0xff7a1c : 0xffc23a, 0.85, -1.5, -0.5)
        else fx.particle(x, f.pos.y + 1.4, z, f.nx * 0.6, 2.2 + R(), f.nz * 0.6, 2.2 + R(), s * 1.1, 0x2a2725, 0.4, -0.3, 1.5)
      }
      if (d2 < 70 * 70) { if (!f.snd?.playing) f.snd = g.audio?.play('fire', { loop: true, pos: f.pos, volume: 0.9 }) || f.snd } else if (f.snd) { f.snd.stop?.(); f.snd = null }
    }
    for (const [id, j] of this.jets) {
      const v = g.vehicles.byId.get(id)
      if (!v || v.wrecked) { this.jet(id, null); continue }
      this.nozzle(v, _o)
      // where the arc ends, ten times a second
      if ((j.look -= dt) <= 0) {
        j.look = 0.1; j.reach = 3
        let px = _o.x, py = _o.y, pz = _o.z
        for (let t = 0.2; t <= 3; t += 0.2) {
          const x = _o.x + j.dir.x * SPEED * t, y = _o.y + j.dir.y * SPEED * t - GRAV / 2 * t * t, z = _o.z + j.dir.z * SPEED * t
          _d.set(x - px, y - py, z - pz); const l = _d.length(); _d.multiplyScalar(1 / l)
          const h = t > 0.3 && g.world.raycast(_p.set(px, py, pz), _d, l, _hit)
          if (h) { j.reach = t - 0.2 + 0.2 * h.distance / l; break }
          px = x; py = y; pz = z
        }
      }
      j.n += dt * 95
      while (j.n > 1) { j.n--; const s = 1.1; fx.particle(_o.x, _o.y, _o.z, j.dir.x * SPEED + v.vel.x + (R() - 0.5) * s, j.dir.y * SPEED + (R() - 0.5) * s, j.dir.z * SPEED + v.vel.z + (R() - 0.5) * s, j.reach, 0.2 + R() * 0.14, 0xd9efff, 0.7, GRAV, 0.5) }
      const t = j.reach
      if (t < 2.9) fx.particle(_o.x + j.dir.x * SPEED * t, _o.y + j.dir.y * SPEED * t - GRAV / 2 * t * t, _o.z + j.dir.z * SPEED * t, (R() - 0.5) * 3, 1.5 + R() * 2, (R() - 0.5) * 3, 0.5 + R() * 0.4, 0.4, 0xeaf4fb, 0.5, 7, 1)
      if (!j.snd?.playing) j.snd = g.audio?.play('spray', { loop: true, pos: v.pos, volume: 0.9 }) || j.snd
    }
  }
}
