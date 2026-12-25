// An airliner every three game hours: one leaves the airport over the sea and turns past the beaches, the next comes in.
import * as THREE from 'three'
import { build, box, cyl, hull, farMaterial } from './shared.js'

const EVERY = 3, X = -1324
// seconds, x, metres above the runway, z
const PATHS = [
  [[0, X, 0, 560], [5, X, 0, 610], [10, X, 0, 760], [15, X, 0, 1010], [19, X, 3, 1290], [23, X, 34, 1620], [28, X + 80, 88, 2030], [34, X + 460, 140, 2390], [41, -260, 180, 2420], [48, 380, 200, 2080], [55, 840, 210, 1480], [62, 1060, 225, 800], [70, 1130, 245, 0], [79, 1080, 285, -900], [88, 960, 340, -1850], [98, 760, 420, -2900]],
  [[0, 1240, 420, -2700], [11, 1290, 370, -1700], [22, 1310, 320, -700], [33, 1290, 275, 300], [43, 1160, 240, 1200], [52, 740, 205, 1950], [61, 20, 170, 2420], [69, -700, 135, 2620], [76, -1180, 100, 2540], [82, X, 66, 2140], [88, X, 26, 1700], [92, X, 0, 1420], [96, X, 0, 1200], [101, X, 0, 1000], [107, X, 0, 850], [115, X, 0, 760], [125, X, 0, 720]],
]
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ')

function model() {
  const W = 0xeeeeea, S = 0xff5a3c, T = 0x13949c, G = 0xffdf9f
  const ring = (z, r, y) => [z, r, y, r]
  const body = [ring(-19, 0.35, 1.9), ring(-14, 1.25, 1), ring(-8, 1.9, 0), ring(12, 1.9, 0), ring(16, 1.55, -0.15), ring(18.6, 0.85, -0.4), ring(19.8, 0.15, -0.6)]
  const tube = new THREE.LatheGeometry(body.map(([z, r]) => new THREE.Vector2(r, z)), 12).rotateX(Math.PI / 2)
  const pos = tube.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    let k = 0
    while (k < body.length - 2 && body[k + 1][0] < z) k++
    const [z0, , y0] = body[k], [z1, , y1] = body[k + 1]
    pos.setY(i, pos.getY(i) + y0 + (y1 - y0) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0))))
  }
  const slab = (pts, t) => { // a flat wing from its outline
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)))
    return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2)
  }
  const wing = (m) => slab([[1.2 * m, 5], [16.5 * m, -4.6], [16.5 * m, -6.6], [1.2 * m, -2.4]], 0.4), tail = (m) => slab([[0.4 * m, -14.6], [6.2 * m, -17.8], [6.2 * m, -19], [0.4 * m, -18]], 0.22)
  const parts = [
    [tube, W], [box(3.86, 0.34, 25), S, 0, 0, 0.05, 1.5], [box(3.84, 0.14, 25), T, 0, 0, -0.35, 1.5],
    [wing(1), 0xc4c8cc, 0, 0, -0.9, 0, 0, 0, 0.09], [wing(-1), 0xc4c8cc, 0, 0, -0.9, 0, 0, 0, -0.09], [tail(1), 0xc4c8cc, 0, 0, 1.9], [tail(-1), 0xc4c8cc, 0, 0, 1.9],
    [slab([[1.4, -13], [8, -18.2], [8, -20.2], [1.4, -18.4]], 0.3), S, 0, 0.15, 0, 0, 0, 0, Math.PI / 2],
    [box(2.5, 0.6, 0.5), 0x16222c, 0, 0, 0.75, 17.2, -0.5],
    [box(0.4, 0.4, 0.4), 0xff2a1a, 3, 16.6, 0.65, -5.4], [box(0.4, 0.4, 0.4), 0x28ff70, 3, -16.6, 0.65, -5.4], [box(0.5, 0.5, 0.5), 0xffffff, -9, 0, 2.2, -19.6], [box(0.5, 0.4, 0.5), 0xff3020, -9, 0, -2.1, 0],
    [box(0.5, 0.5, 0.3), 0xfff4d8, 6, 2.2, -1, 5], [box(0.5, 0.5, 0.3), 0xfff4d8, 6, -2.2, -1, 5],
  ]
  for (const m of [1, -1]) parts.push([cyl(1, 0.8, 3.6, 10), 0xe2e2de, 0, 5.6 * m, -1.9, 1.4, -Math.PI / 2], [cyl(0.8, 0.8, 0.1, 10), 0x111417, 0, 5.6 * m, -1.9, 3.22, Math.PI / 2])
  for (let i = 0; i < 17; i++) parts.push([box(3.86, 0.32, 0.42), i % 5 ? G : 0x2a3640, i % 5 ? 0.9 : 0, 0, 0.55, -9 + i * 1.3])
  return build(parts)
}

const gear = () => build([[-1.9, 1], [1.9, 1], [0, 14]].flatMap(([x, z]) => [[box(0.18, 2.2, 0.18), 0x8a8f94, 0, x, -2.4, z - 1.6], [cyl(0.55, 0.55, 0.7, 10), 0x15161a, 0, x, -3.4, z - 1.6, 0, 0, Math.PI / 2]]))

export class Plane {
  constructor(game) {
    this.game = game
    this.mat = farMaterial()
    this.root = new THREE.Group()
    this.body = new THREE.Mesh(model(), this.mat)
    this.gear = new THREE.Mesh(gear(), this.mat)
    this.root.add(this.body, this.gear)
    this.root.scale.setScalar(1.25)
    this.root.visible = false
    this.body.frustumCulled = this.gear.frustumCulled = false
    this.ground = (game.nav.heightAt(X, 900) ?? 9) + 3.95 * 1.25
    this.flown = -1
    game.scene.add(this.root)
  }

  _at(path, t, out) {
    let i = 0
    while (i < path.length - 2 && path[i + 1][0] <= t) i++
    const p1 = path[i], p2 = path[i + 1], p0 = path[Math.max(0, i - 1)], p3 = path[Math.min(path.length - 1, i + 2)]
    const h = p2[0] - p1[0], u = Math.min(1, Math.max(0, (t - p1[0]) / h)), u2 = u * u, u3 = u2 * u
    const ax = (k) => {
      const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0] || 1)) * h, m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0] || 1)) * h
      return (2 * u3 - 3 * u2 + 1) * p1[k] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * m2
    }
    return out.set(ax(1), this.ground + Math.max(0, ax(2)), ax(3))
  }

  update() {
    const g = this.game, h = g.sky.hour, n = Math.floor(h / EVERY), t = (h - n * EVERY) * 60, path = PATHS[n % 2]
    // nothing flies in a thunderstorm or thick fog, unless it is already in the air
    if (t < 1.5) this.closed = g.sky.wx.storm > 0.5 || g.sky.wx.mist > 0.6
    const on = t < path[path.length - 1][0] && !this.closed
    this.root.visible = on
    if (!on) return
    const p = this._at(path, t, _a)
    this._at(path, t + 0.6, _b).sub(p)
    const len = Math.hypot(_b.x, _b.z)
    if (len > 0.05) this.yaw = Math.atan2(_b.x, _b.z)
    this.root.position.copy(p)
    this._at(path, Math.max(0, t - 1.2), _b).sub(p)
    const before = Math.atan2(-_b.x, -_b.z)
    let turn = p.y > this.ground + 6 ? this.yaw - before : 0
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    const climb = len > 1 ? Math.atan2(this._at(path, t + 0.6, _b).y - p.y, len) : 0
    const flare = n % 2 ? (t > 84 && t < 92 ? 0.05 : 0) : (t > 16.5 && t < 26 ? 0.1 : 0)
    this.pitch = (this.pitch ?? 0) + (-(climb * 0.75 + flare) - (this.pitch ?? 0)) * 0.05
    this.bank = (this.bank ?? 0) + (THREE.MathUtils.clamp(-turn * 2.4, -0.5, 0.5) - (this.bank ?? 0)) * 0.04
    this.root.rotation.copy(_e.set(this.pitch, this.yaw, this.bank))
    this.gear.visible = p.y < this.ground + 95
    // one long sound for the whole pass, started when it comes near enough to hear
    const d = p.distanceTo(g.camera.position)
    if (d < 620 && this.flown !== n) { this.flown = n; g.audio?.play('jet', { pos: p.clone(), volume: 1 }) } else if (d > 1500 && this.flown === n) this.flown = -1
  }

  dispose() {
    this.game.scene.remove(this.root)
    this.body.geometry.dispose()
    this.gear.geometry.dispose()
    this.mat.dispose()
  }
}
