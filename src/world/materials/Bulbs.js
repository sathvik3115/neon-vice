// The lamps nearest to the eye as points of light: street lamps, neon signs, traffic signals, and the lamps of cars.
// Wet streets and the sea throw back every one of them as a streak of its own; everything further away comes from the
// baked light maps.
import * as THREE from 'three'
import { WORLD_FX, SURFACE } from '../World.js'
import { SIGNS } from './signs.js'

export const BULBS = 16
const FAR = 120, CELL = 60
const WARM = [1, 0.58, 0.24], COLD = [0.86, 0.92, 1], HEAD = [1, 0.93, 0.8], RED = [1, 0.05, 0.03], AMBER = [1, 0.42, 0.05], GREEN = [0.1, 1, 0.42], SIGNAL = { red: RED, amber: AMBER, green: GREEN }
const _v = new THREE.Vector3(), _f = new THREE.Vector3()

export class Bulbs {
  constructor(game) {
    this.game = game
    this.grid = null
    this.pool = Array.from({ length: 160 }, () => ({ x: 0, y: 0, z: 0, c: WARM, p: 0, d: 0 }))
    this.still = []; this.list = []
    this.t = 0
  }

  // lamps and signs do not move: sorted into squares of the map once
  _sort(lamps) {
    this.grid = new Map()
    const put = (o) => { const k = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(o) }
    for (const l of lamps) { const cold = { street: 0, globe: 0.35, high: 0.75, wall: 0.1, spot: 0.8, pole: 0.05, post: 0 }[l.type] ?? 0, p = { high: 1.5, street: 1, post: 1, globe: 0.55, pole: 0.6 }[l.type] ?? 0.3; put({ lamp: l, x: l.x, y: l.y, z: l.z, c: WARM.map((v, i) => v + (COLD[i] - v) * cold), p }) }
    for (const [x, y, z, c, p] of SIGNS) put({ x, y, z, c: [1, 2, 3].map((i) => (parseInt(c[i], 16) / 15) ** 1.8), p: p * 0.55 })
  }

  update(dt) {
    const g = this.game, u = WORLD_FX.uNvBulbs.value, tint = WORLD_FX.uNvBulbC.value, eye = g.camera.position, on = g.sky.lights
    if (on < 0.01 || g.sky.indoor) { this._none(u); return }
    if (!this.grid) { if (!g.citylights?.lamps.length) { this._none(u); return } this._sort(g.citylights.lamps) }
    g.camera.getWorldDirection(_f)
    if ((this.t -= dt) <= 0) {
      this.t = 0.3
      this.still.length = 0
      const cx = Math.floor(eye.x / CELL), cz = Math.floor(eye.z / CELL)
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const o of this.grid.get((cx + i) + ',' + (cz + j)) || []) if ((o.x - eye.x) ** 2 + (o.z - eye.z) ** 2 < (FAR + 15) ** 2 && !o.lamp?.off) this.still.push(o) // off: run down (nv-peds)
    }
    const list = this.list
    let n = 0
    list.length = 0
    // behind the back counts as three times as far
    const add = (x, y, z, c, p) => {
      if (n >= this.pool.length) return
      const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz), k = d * (dx * _f.x + dz * _f.z < -6 ? 3 : 1)
      if (k > FAR || Math.abs(y - eye.y) > 60) return
      const o = this.pool[n++]
      o.x = x; o.y = y; o.z = z; o.c = c; o.p = p; o.d = k / Math.sqrt(0.5 + p * 0.5)
      list.push(o)
    }
    for (const o of this.still) add(o.x, o.y, o.z, o.c, o.p * on)
    for (const o of g.systems.get('roads')?.signals?.near || []) if (o.st) add(o.h.x, o.h.y, o.h.z, SIGNAL[o.st], 0.5)
    for (const v of g.vehicles?.list || []) {
      const D = v.vis?.userData, s = D?.rt?.lamps
      if (!s || v.wrecked || !v.vis.visible || !(s.head || s.brake)) continue
      if (s.head && D.headlights.length) { _v.copy(D.headlights[0]); if (D.headlights[1]) _v.add(D.headlights[1]).multiplyScalar(0.5); _v.applyQuaternion(v.quat).add(v.pos); if (!this._behind(v, eye, 1)) add(_v.x, _v.y, _v.z, HEAD, 0.9) }
      if (D.taillights.length && !this._behind(v, eye, -1)) for (const t of D.taillights) { _v.copy(t).applyQuaternion(v.quat).add(v.pos); add(_v.x, _v.y, _v.z, RED, s.brake ? 0.6 : 0.25) }
    }
    list.sort((a, b) => a.d - b.d)
    // the last ones fade, so that none of them jumps in or out
    const most = SURFACE.level > 1 ? BULBS : BULBS / 2, end = list.length > most ? list[most].d : FAR
    for (let i = 0; i < BULBS; i++) {
      const o = i < most ? list[i] : null
      if (!o) { u[i].w = 0; continue }
      u[i].set(o.x, o.y, o.z, Math.max(1e-4, o.p * Math.min(1, Math.max(0, end - o.d) / (end * 0.2))))
      tint[i].setRGB(o.c[0], o.c[1], o.c[2])
    }
  }

  // the shaders run through all of them
  _none(u) { for (const b of u) b.w = 0 }

  // is the eye on the other side of the car than these lamps?
  _behind(v, eye, way) { _v2.set(0, 0, way).applyQuaternion(v.quat); return _v2.x * (eye.x - v.pos.x) + _v2.z * (eye.z - v.pos.z) < 0 }
}
const _v2 = new THREE.Vector3()
