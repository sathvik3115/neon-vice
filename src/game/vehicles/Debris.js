// Panels and doors that have come off, for as long as nobody else looks after them: they fly, bounce, slide and vanish.
import * as THREE from 'three'
import { disposeCarPart } from '../../vehicles/CarModels.js'
import { contacts } from '../../physics/contacts.js'

const _q = new THREE.Quaternion(), _hit = {}
const MAX = 14, LIFE = 22

export class Debris {
  constructor(game) { this.game = game; this.list = [] }

  // opts: { mass, mat, round, car }: what the solver has to know of it (systems/props.js takes it as a thing)
  add(mesh, vel, opts = {}) {
    const g = this.game, takers = g.events.map.get('debris')
    if (takers?.size) { g.events.emit('debris', { mesh, pos: mesh.position, vel, size: mesh.userData.size, dispose: () => disposeCarPart(mesh), ...opts }); return }
    if (this.list.length >= MAX) disposeCarPart(this.list.shift().mesh)
    const s = mesh.userData.size
    this.list.push({ mesh, vel: vel.clone(), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 3 + Math.random() * 5, t: 0, half: Math.min(s.x, s.y, s.z) / 2 + 0.03, flat: s.x < Math.min(s.y, s.z) ? 'x' : s.y < s.z ? 'y' : 'z' })
  }

  update(dt) {
    const g = this.game
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i], m = d.mesh, v = d.vel
      d.t += dt
      if (d.t > LIFE || m.position.y < -4) { disposeCarPart(m); this.list.splice(i, 1); continue }
      if (d.rest) continue
      v.y -= 9.81 * dt
      m.position.addScaledVector(v, dt)
      const gr = g.world.ground(m.position.x, m.position.z, m.position.y + 1, 3, _hit), y = gr ? gr.y : -99
      if (m.position.y < y + d.half + 0.12 && v.y <= 0) {
        if (v.y < -2.5) { contacts.emit({ kind: 'hit', matA: 'sheet', matB: 'asphalt', pos: m.position, speed: -v.y, impulse: -v.y * 12, sizeA: Math.max(m.userData.size.x, m.userData.size.z) }); v.y *= -0.32; d.spin *= 0.6 } else {
          v.y = 0
          m.position.y = y + d.half
          this._lie(d, dt)
          if (v.lengthSq() > 9 && Math.random() < dt * 14) g.fx.spark(m.position, _up)
        }
        v.x *= Math.exp(-1.6 * dt); v.z *= Math.exp(-1.6 * dt)
        if (v.lengthSq() < 0.05 && d.t > 3) d.rest = true
      }
      if (d.spin > 0.05 && v.y !== 0) m.quaternion.premultiply(_q.setFromAxisAngle(d.axis, d.spin * dt))
    }
  }

  // turn the thin side towards the ground
  _lie(d, dt) {
    _a.set(0, 0, 0); _a[d.flat] = 1
    _a.applyQuaternion(d.mesh.quaternion)
    if (_a.y < 0) _a.negate()
    d.mesh.quaternion.premultiply(_q.setFromUnitVectors(_a, _up).slerp(_id, Math.exp(-dt * 9)))
    d.spin *= Math.exp(-dt * 8)
  }

  clear() { for (const d of this.list.splice(0)) disposeCarPart(d.mesh) }
}
const _a = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _id = new THREE.Quaternion()
