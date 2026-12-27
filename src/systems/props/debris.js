// Shards, splinters and chunks: pools of light pieces that fly, land and stay lying until nobody has looked at them for a
// while. No part of the solver; pools whose pieces all lie still cost nothing. Together they never hold more than CAP.
import * as THREE from 'three'

const CAP = { low: 60, medium: 120, high: 200 }, LIE = 20       // seconds out of sight
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _hit = {}
const R = Math.random, P = new Float64Array(11)

class Pool {
  constructor(scene, geo, mat, cap) {
    this.cap = cap; this.live = 0
    this.mesh = new THREE.InstancedMesh(geo, mat, cap)
    this.mesh.frustumCulled = false; this.mesh.visible = false
    this.mesh.setColorAt(0, _c.set(0xffffff))
    scene.add(this.mesh)
    this.d = new Float32Array(cap * 18)
    this.next = 0
  }
  // pos, vel, turn, spin, size, floor, life, 0
  // the numbers come through P: handed over one by one each would be an object of its own
  put(color) {
    let i = this.live
    if (i >= this.cap || this.all.live >= this.all.cap) { if (!this.live) return; i = this.next % this.live; this.next = i + 1 } else this.live++
    this.moving = true; this.last = i
    const d = this.d, o = i * 18
    for (let k = 0; k < 6; k++) d[o + k] = P[k]
    for (let k = 6; k < 9; k++) { d[o + k] = R() * 6.28; d[o + k + 3] = (R() - 0.5) * 14; d[o + k + 6] = P[k] }
    d[o + 15] = P[9] + 0.012; d[o + 16] = P[10]; d[o + 17] = 0
    this.mesh.setColorAt(i, _c.set(color)); this.mesh.instanceColor.needsUpdate = true
  }
  // d[16]: seconds left, d[17]: 0 flying, above it the time it has lain
  update(dt, wind, cam) {
    const { d, mesh } = this
    if (!this.live) { if (mesh.visible) mesh.visible = false; return }
    this.lookT = (this.lookT || 0) - dt
    const look = this.lookT <= 0
    if (look) this.lookT = 0.5
    if (!this.moving && !look) return
    let busy = false
    const e = cam.matrixWorld.elements
    for (let i = 0; i < this.live; i++) {
      const o = i * 18, flying = !d[o + 17]
      if (flying || d[o + 16] < 0.8) d[o + 16] -= dt
      else if (look) {
        // being seen keeps it, for a minute and a half at most
        const x = d[o] - e[12], y = d[o + 1] - e[13], z = d[o + 2] - e[14], seen = x * x + z * z < 2500 && -(x * e[8] + y * e[9] + z * e[10]) > 0
        d[o + 17] += 0.5
        if (seen) d[o + 16] = LIE; else d[o + 16] = Math.max(0.79, d[o + 16] - 0.5)
        if (d[o + 17] > 90) d[o + 16] = 0.79
      }
      if (d[o + 16] <= 0) {
        const l = --this.live
        if (l !== i) { d.copyWithin(o, l * 18, l * 18 + 18); mesh.getColorAt(l, _c); mesh.setColorAt(i, _c); mesh.instanceColor.needsUpdate = true }
        i--; busy = true
        continue
      }
      if (flying) {
        const drag = d[o + 12] * d[o + 14] < 0.012 ? 0.8 : 0.25       // small flat pieces are slowed by the air
        d[o + 4] -= 9.81 * dt; d[o + 3] -= (d[o + 3] - (wind?.x || 0) * 0.3) * drag * dt; d[o + 5] -= (d[o + 5] - (wind?.z || 0) * 0.3) * drag * dt
        for (let k = 0; k < 3; k++) { d[o + k] += d[o + 3 + k] * dt; d[o + 6 + k] += d[o + 9 + k] * dt }
        const rest = d[o + 15] + d[o + 13] * 0.5
        if (d[o + 1] < rest && d[o + 4] < 0) {
          d[o + 1] = rest
          if (d[o + 4] < -1.4) { d[o + 4] *= -0.28; d[o + 3] *= 0.55; d[o + 5] *= 0.55; d[o + 9] *= 0.5; d[o + 11] *= 0.5 } else { d[o + 17] = 0.5; d[o + 6] = R() * 0.08; d[o + 8] = R() * 0.08; d[o + 16] = LIE }
        } else if (d[o + 16] < 1) d[o + 16] = 1       // nothing vanishes in the air
        busy = true
      } else if (d[o + 16] < 0.8) busy = true
      const f = Math.min(1, d[o + 16] / 0.8)
      _m.compose(_p.set(d[o], d[o + 1], d[o + 2]), _q.setFromEuler(_e.set(d[o + 6], d[o + 7], d[o + 8])), _s.set(d[o + 12] * f, d[o + 13] * f, d[o + 14] * f))
      _m.toArray(mesh.instanceMatrix.array, i * 16)
    }
    this.moving = busy
    mesh.count = this.live; mesh.visible = this.live > 0
    mesh.instanceMatrix.needsUpdate = true
  }
  dispose(scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose() }
}

export class Debris {
  constructor(game) {
    this.game = game
    const cap = this.cap = CAP[game.quality.name] || 120
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.4, 0.5, 0, -0.25, -0.1, 0, 0.55]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    this.glass = new Pool(game.scene, g, new THREE.MeshLambertMaterial({ color: 0xdff6fa, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, emissive: 0x2a3a3e }), cap)
    this.bits = new Pool(game.scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), cap)
    this.bits.mesh.castShadow = false
    this.glass.all = this.bits.all = this
  }
  floor(x, y, z) { const g = this.game.world.ground(x, z, y + 0.3, 14, _hit); return g ? g.y : -9 }

  // a sheet w by h standing at (x, y, z) with its face along (nx, nz), pushed by (vx, vy, vz)
  sheet(x, y, z, w, h, nx, nz, vx, vy, vz) {
    const floor = this.floor(x, y, z), n = Math.round(Math.min(46, 12 + w * h * 16) * this.cap / 170)
    for (let i = 0; i < n; i++) {
      const a = (R() - 0.5) * w, b = (R() - 0.5) * h, k = 0.25 + R() * 0.75, s = 0.06 + R() * R() * 0.2
      P[0] = x + nz * a; P[1] = y + b; P[2] = z - nx * a; P[3] = vx * k + (R() - 0.5) * 1.6; P[4] = vy * k + (R() - 0.3) * 1.5; P[5] = vz * k + (R() - 0.5) * 1.6; P[6] = s; P[7] = 1; P[8] = s * (0.7 + R() * 0.8); P[9] = floor; P[10] = 5 + R() * 4; this.glass.put(0xffffff)
    }
  }
  crumbs(x, y, z, n, size, vx, vy, vz, color) {
    const floor = this.floor(x, y, z)
    for (let i = 0; i < n; i++) { const s = size * (0.5 + R()); P[0] = x; P[1] = y; P[2] = z; P[3] = vx * 0.4 + (R() - 0.5) * 4; P[4] = vy * 0.4 + R() * 2.5; P[5] = vz * 0.4 + (R() - 0.5) * 4; P[6] = s; P[7] = 1; P[8] = s; P[9] = floor; P[10] = 4 + R() * 4; this.glass.put(color) }
  }
  // splinters: n pieces of about `long` metres out of a box of half size (hx, hy, hz)
  splinter(x, y, z, hx, hy, hz, n, long, vx, vy, vz, colors, force = 3) {
    const floor = this.floor(x, y, z)
    n = Math.max(3, Math.round(n * Math.min(1.3, this.cap / 120)))
    for (let i = 0; i < n; i++) {
      const a = R() * 2 - 1, b = R() * 2 - 1, c = R() * 2 - 1, l = long * (0.35 + R() * 0.75)
      P[0] = x + a * hx; P[1] = y + b * hy; P[2] = z + c * hz; P[3] = vx * 0.6 + a * force; P[4] = vy * 0.5 + 1 + R() * force * 0.7; P[5] = vz * 0.6 + c * force; P[6] = l; P[7] = 0.018 + R() * 0.012; P[8] = 0.045 + R() * 0.06; P[9] = floor; P[10] = 6 + R() * 5; this.bits.put(colors[i % colors.length])
    }
  }
  // wood breaks along the grain: long pieces that lie the way the longest side of the thing ran
  along(b, n, long, vx, vy, vz, colors, force = 3) {
    const floor = this.floor(b.x, b.y, b.z), k = b.hx > b.hy && b.hx > b.hz ? 0 : b.hy > b.hz ? 1 : 2, Q = b.R, yaw = Math.atan2(Q[k], Q[6 + k]), up = Math.asin(Math.max(-1, Math.min(1, Q[3 + k])))
    n = Math.max(3, Math.round(n * Math.min(1.3, this.cap / 120)))
    for (let i = 0; i < n; i++) {
      const u = (R() * 2 - 1) * b.hx, v = (R() * 2 - 1) * b.hy, w = (R() * 2 - 1) * b.hz, x = Q[0] * u + Q[1] * v + Q[2] * w, y = Q[3] * u + Q[4] * v + Q[5] * w, z = Q[6] * u + Q[7] * v + Q[8] * w, l = 1 / (Math.hypot(x, y, z) || 1)
      P[0] = b.x + x; P[1] = b.y + y; P[2] = b.z + z; P[3] = vx * 0.6 + x * l * force * R(); P[4] = vy * 0.5 + 0.8 + R() * force * 0.6; P[5] = vz * 0.6 + z * l * force * R()
      P[6] = long * (0.3 + R() * 0.7); P[7] = 0.014 + R() * 0.016; P[8] = 0.02 + R() * R() * 0.09; P[9] = floor; P[10] = 8
      this.bits.put(colors[i % colors.length])
      const o = this.bits.last * 18, d = this.bits.d
      d[o + 6] = (R() - 0.5) * 0.4; d[o + 7] = yaw - Math.PI / 2 + (R() - 0.5) * 0.5; d[o + 8] = up + (R() - 0.5) * 0.4
      for (let q = 9; q < 12; q++) d[o + q] *= 0.6
    }
  }
  // lumps of stone or plastic, a few large ones and crumbs
  chunks(b, n, size, vx, vy, vz, colors, flat = 0.75) {
    const floor = this.floor(b.x, b.y, b.z)
    for (let i = 0; i < n; i++) {
      const s = size * (0.25 + R() * R() * 1.1)
      P[0] = b.x + (R() * 2 - 1) * b.ax * 0.8; P[1] = b.y + (R() * 2 - 1) * b.ay * 0.8; P[2] = b.z + (R() * 2 - 1) * b.az * 0.8; P[3] = vx * 0.5 + (R() - 0.5) * 3; P[4] = vy * 0.5 + R() * 2; P[5] = vz * 0.5 + (R() - 0.5) * 3
      P[6] = s; P[7] = s * flat * (0.6 + R() * 0.5); P[8] = s * (0.6 + R() * 0.6); P[9] = floor; P[10] = 8
      this.bits.put(colors[i % colors.length])
    }
  }
  update(dt) { const g = this.game, w = g.weather?.wind; this.glass.update(dt, w, g.camera); this.bits.update(dt, w, g.camera) }
  get live() { return this.glass.live + this.bits.live }
  dispose() { this.glass.dispose(this.game.scene); this.bits.dispose(this.game.scene) }
}

// a broken hydrant: a column of water with spray round it, for a while
const WATER = 26
export class Fountains {
  constructor(game) { this.game = game; this.list = []; this.mat = null }
  _kit() {
    this.mat ||= new THREE.MeshBasicMaterial({ color: 0xd8f2ff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })
    this.geo ||= new THREE.CylinderGeometry(0.34, 0.09, 1, 9, 1, true).translate(0, 0.5, 0)
  }
  warm() { this._kit(); return [new THREE.Mesh(this.geo, this.mat)] }
  add(x, y, z) {
    if (this.list.some(f => (f.x - x) ** 2 + (f.z - z) ** 2 < 1)) return
    this._kit()
    const m = new THREE.Mesh(this.geo, this.mat), core = new THREE.Mesh(this.geo, this.mat)
    core.scale.set(0.5, 1.12, 0.5); m.add(core); m.position.set(x, y, z)
    this.game.scene.add(m)
    this.list.push({ x, y, z, t: 0, m, acc: 0, pos: new THREE.Vector3(x, y, z), sound: this.game.audio?.play('spray', { pos: new THREE.Vector3(x, y, z), loop: true, volume: 1 }) })
  }
  update(dt, lift) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]
      f.t += dt
      if (f.t > WATER) { this._end(f); this.list.splice(i, 1); continue }
      const k = Math.min(1, f.t * 3) * Math.min(1, (WATER - f.t) / 5), h = 4.6 * k * (0.94 + 0.06 * Math.sin(f.t * 23))
      f.m.scale.set(0.8 + 0.25 * Math.sin(f.t * 17), Math.max(0.05, h), 0.8 + 0.25 * Math.cos(f.t * 19))
      f.h = h
      if (this.game.camera.position.distanceToSquared(f.pos) < 3600) {
        f.acc += dt * (this.game.quality.name === 'low' ? 45 : 95) * k
        while (f.acc > 1) {
          f.acc--
          const a = R() * 6.28, s = 0.5 + R() * 1.7
          this.game.fx.particle(f.x, f.y + 0.3 + R() * h * 0.8, f.z, Math.sin(a) * s, 2.5 + R() * 4.2 * k, Math.cos(a) * s, 0.9 + R() * 0.5, 0.1 + R() * 0.16, 0xd4efff, 0.55, 11, 0.25)
        }
      }
      lift?.(f, k)
    }
  }
  _end(f) { f.sound?.stop?.(); this.game.scene.remove(f.m) }
  stop() { for (const f of this.list) this._end(f); this.list.length = 0; this.geo?.dispose(); this.mat?.dispose(); this.geo = this.mat = null }
}
