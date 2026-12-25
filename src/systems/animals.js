// Stray cats and dogs, and dogs out with their owner. The host decides, guests get a short list a few times a second.
// Pigeons and gulls belong to ambientlife.js.
import * as THREE from 'three'
import { CAT, COATS, DOG, cat, catLeg, dog, dogLeg } from './animals/models.js'
import { G } from './peds/grid.js'
import { OPEN, angDiff, escape, floorAt } from './peds/move.js'

const MAX = 14, R = Math.random, STREET = 1 << G.pave | 1 << G.other | 1 << G.dirt | 1 << G.grass | 1 << G.crossing
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const WALKERS = { pensioner: 1, local: 0.6, shopper: 0.35, jogger: 0.8 }

export default class Animals {
  static id = 'animals'
  static order = 46

  constructor(game) { this.game = game; this.list = []; this.seq = 0; this.ms = 0 }

  start() {
    const g = this.game
    this.on = true
    this.spawnT = 2; this.sendT = 0; this.nearT = 0
    this.list.length = 0
    if (!this.mesh) this._make()
    this.offs = [g.events.on('noise', (n) => { if (g.isHost) this.scare(n.x, n.z, n.loudness === undefined ? 40 : n.loudness * 9) })]
  }

  stop() {
    this.on = false
    for (const f of this.offs || []) f()
    this.offs = null
    this.list.length = 0
    if (!this.mesh) return
    for (const k in this.mesh) { const m = this.mesh[k]; this.game.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    this.mat.dispose()
    this.mesh = null
  }

  _make() {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true })
    // white parts take the coat, the rest keeps its own colour
    this.mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif ( min( color.r, min( color.g, color.b ) ) > 0.995 ) vColor *= instanceColor.rgb;\n#endif') }
    this.mesh = {}
    const lead = new THREE.CylinderGeometry(0.008, 0.008, 1, 4).toNonIndexed()
    lead.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lead.attributes.position.count * 3).fill(0.08), 3))
    for (const [k, geo, n] of [['dog', dog(), MAX], ['dogLeg', dogLeg(), MAX * 4], ['cat', cat(), MAX], ['catLeg', catLeg(), MAX * 4], ['lead', lead, MAX]]) {
      const m = this.mesh[k] = new THREE.InstancedMesh(geo, this.mat, n)
      m.name = 'animals-' + k; m.frustumCulled = false; m.count = 0; m.castShadow = k !== 'lead'
      m.setColorAt(0, _c.set(0xffffff))
      this.game.renderer.instances.add(this.game.scene, m, { far: 85 })
    }
  }

  scare(x, z, r) {
    for (const a of this.list) {
      const d = Math.hypot(a.pos.x - x, a.pos.z - z)
      if (d < r && !a.owner) this._bolt(a, x, z, 3 + R() * 3)
      else if (d < r && a.type === 'dog') a.barkT = Math.min(a.barkT, 0.3 + R())
    }
  }

  _bolt(a, x, z, secs) { a.state = 'flee'; a.t = secs; a.fx = x; a.fz = z; a.hd = null; a.hdT = 0; a.path = null }

  _add(type, x, y, z, owner = null) {
    const seed = Math.floor(R() * 1000), size = type === 'dog' ? 0.72 + (seed % 10) * 0.055 : 0.9 + (seed % 10) * 0.03
    const a = { id: ++this.seq, type, seed, size, pos: new THREE.Vector3(x, y, z), yaw: R() * 6.28, speed: 0, state: 'sit', t: 1 + R() * 4, sit: 0, gait: 0, owner, path: null, at: 0, floor: y, groundT: 0, barkT: 4 + R() * 12, side: R() < 0.5 ? 1 : -1 }
    this.list.push(a)
    return a
  }

  // ---- host --------------------------------------------------------------------------------------
  _populate() {
    const g = this.game, C = this.crowd, k = { low: 0.5, high: 1.4 }[g.ui?.settings?.get?.('pedestrians')] ?? 1
    const want = Math.round({ low: 3, medium: 5, high: 7 }[g.quality.name] * k) || 4
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i], d = C.nearest(a.pos.x, a.pos.z), o = a.owner && g.npcs.byId.get(a.owner)
      if (a.owner && !o && d < 100) { a.owner = null; a.state = 'sit'; a.t = 2 }
      if (d > 105 || (a.owner && !o)) this.list.splice(i, 1)
    }
    const led = this.list.filter(a => a.owner).length
    if (led < (want > 4 ? 3 : 2)) {
      const o = C.walkers.find(p => WALKERS[p.ped?.kind] > R() && p.ped.mode === 'calm' && !p.ped.lead && !p.ped.mates && !p.sit && p.ped.dist > 16 && p.ped.dist < 80 && !this.list.some(a => a.owner === p.id) && !C.seen(p.pos.x, p.pos.y, p.pos.z))
      if (o) this._add('dog', o.pos.x + Math.cos(o.yaw) * 0.7, o.pos.y, o.pos.z - Math.sin(o.yaw) * 0.7, o.id)
    }
    if (this.list.length - led < want && g.player) {
      const p = C.players[Math.floor(R() * C.players.length)].pos, i = C.grid.pick(p.x, p.z, 18, 62, OPEN, 8)
      if (i < 0) return
      const x = C.grid.cx(i), z = C.grid.cz(i), y = floorAt(g, x, z, C.grid.height(i))
      if (y !== null && !C.seen(x, y, z) && !C.parked.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + 0.6) ** 2)) this._add(R() < 0.55 ? 'cat' : 'dog', x, y, z)
    }
  }

  _think(a, dt) {
    const g = this.game, C = this.crowd, isCat = a.type === 'cat'
    a.t -= dt
    // cars: always out of the way in time
    for (const v of C.fast) {
      const rx = a.pos.x - v.pos.x, rz = a.pos.z - v.pos.z
      if (rx * rx + rz * rz > 200) continue
      const sp = v.vel.length(), f = (rx * v.vel.x + rz * v.vel.z) / sp, s = (rx * v.vel.z - rz * v.vel.x) / sp
      if (f > 0 && f < sp * 1.3 + 2 && Math.abs(s) < 2.6) { this._bolt(a, a.pos.x - v.vel.z / sp * (s >= 0 ? 3 : -3), a.pos.z + v.vel.x / sp * (s >= 0 ? 3 : -3), 1.4); break }
    }
    const o = a.owner && g.npcs.byId.get(a.owner)
    if (o) {
      // at heel, a step ahead and to one side
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), os = Math.hypot(o.vel.x, o.vel.z)
      const x = o.pos.x + c * a.side * 0.75 + s * (os > 0.3 ? 0.7 : 0.25), z = o.pos.z - s * a.side * 0.75 + c * (os > 0.3 ? 0.7 : 0.25), d = Math.hypot(x - a.pos.x, z - a.pos.z)
      if (d > 0.35 || os > 0.3) this._go(a, x, z, Math.min(7, os + d * 1.6), dt)
      else a.speed = 0
      a.sit = os < 0.3 && d < 0.4 ? 1 : 0
      if (o.alive && o.ped?.mode === 'calm' && R() < dt * 0.02) C.say(o, 'dog')
      if ((a.barkT -= dt) <= 0) { a.barkT = 14 + R() * 25; this._voice(a) }
      return
    }
    // people: cats keep their distance, dogs only mind runners
    if (a.state !== 'flee') for (const p of C.walkers) {
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, d2 = dx * dx + dz * dz
      if (d2 > 36) continue
      const sp = Math.hypot(p.vel.x, p.vel.z), d = Math.sqrt(d2)
      if (d < (isCat ? 1.7 + sp * 0.75 : sp > 3.6 ? 3 : 0.5)) { this._bolt(a, p.pos.x, p.pos.z, isCat ? 2 + R() * 2 : 1.2 + R()); if (R() < 0.4) this._voice(a); return }
      if (!isCat && p.isPlayer && a.state !== 'greet' && !(a.metT > g.time) && sp < 2) { a.metT = g.time + 40; if (R() < 0.6) { a.state = 'greet'; a.friend = p; a.t = 9; this._voice(a) } }
    }
    if (a.state === 'flee') {
      a.sit = 0
      if ((a.hdT -= dt) <= 0) { a.hdT = 0.5; a.hd = escape(C, a, a.fx, a.fz, a.hd) }
      if (a.hd === null || a.t <= 0) { a.state = 'sit'; a.t = 2 + R() * 3; a.speed = 0; return }
      this._go(a, a.pos.x + Math.sin(a.hd) * 3, a.pos.z + Math.cos(a.hd) * 3, isCat ? 6.5 : 6, dt)
    } else if (a.state === 'greet') {
      const p = a.friend, d = Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z)
      if (a.t <= 0 || !p.alive || p.vehicle || d > 12) { a.state = 'sit'; a.t = 1; return }
      if (d > 1.5) { a.sit = 0; this._go(a, p.pos.x, p.pos.z, Math.min(3.4, d), dt) } else { a.speed = 0; a.sit = 1; a.yaw += angDiff(Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z), a.yaw) * Math.min(1, dt * 6) }
    } else if (a.state === 'walk') {
      const w = a.path?.[a.at]
      a.sit = 0
      if (!w || a.t < 0) { a.state = 'sit'; a.t = (isCat ? 8 : 4) + R() * 10; a.speed = 0; return }
      if (Math.hypot(w.x - a.pos.x, w.z - a.pos.z) < 0.5) { a.at++; return }
      if (!this._go(a, w.x, w.z, isCat ? 1.1 : 1.5, dt)) a.path = null
    } else {
      a.speed = 0
      a.sit = 1
      if (a.t <= 0 && C.maySearch()) { C.budget--; a.path = C.grid.stroll(a.pos.x, a.pos.z, R() * 6.28, 30, STREET, { road: 1.5, turn: 1, maxNodes: 900 }); a.at = 1; a.state = 'walk'; a.t = 25 }
    }
  }

  _go(a, x, z, speed, dt) {
    const C = this.crowd, dx = x - a.pos.x, dz = z - a.pos.z, d = Math.hypot(dx, dz)
    if (d < 0.03) { a.speed = 0; return true }
    const k = Math.min(1, speed * dt / d)
    let nx = a.pos.x + dx * k, nz = a.pos.z + dz * k
    // round standing cars
    for (const c of C.parked) {
      const ox = nx - c.x, oz = nz - c.z, r = c.r + 0.35 * a.size, o2 = ox * ox + oz * oz
      if (o2 > r * r || o2 < 1e-4) continue
      const o = Math.sqrt(o2), side = oz * dx - ox * dz > 0 ? 1 : -1
      nx += ox / o * (r - o) + oz / o * side * speed * dt * 0.7
      nz += oz / o * (r - o) - ox / o * side * speed * dt * 0.7
    }
    if (!C.grid.at(nx, nz) && C.grid.at(a.pos.x, a.pos.z)) { a.speed = 0; a.hdT = 0; return false }
    a.pos.x = nx; a.pos.z = nz
    a.speed = speed
    a.yaw += angDiff(Math.atan2(dx, dz), a.yaw) * Math.min(1, dt * 9)
    if ((a.groundT -= dt) <= 0) { a.groundT = 0.15; const y = floorAt(this.game, nx, nz, a.pos.y); if (y !== null) a.floor = y }
    a.pos.y += (a.floor - a.pos.y) * Math.min(1, dt * 14)
    return true
  }

  _voice(a) {
    const name = a.type
    if (this.crowd.nearest(a.pos.x, a.pos.z) > 60) return
    this.game.audio?.play(name, { pos: a.pos })
    if (this.game.net) this.game.sysSend('animals', { v: name, p: [+a.pos.x.toFixed(1), +a.pos.y.toFixed(1), +a.pos.z.toFixed(1)] })
  }

  // ---- network ---------------------------------------------------------------------------------------
  _pack() { return this.list.map(a => [a.id, a.type === 'dog' ? 1 : 0, a.seed, +a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2), +a.yaw.toFixed(2), +a.speed.toFixed(1), a.sit, a.owner || 0]) }
  _unpack(l) {
    const seen = new Set()
    for (const s of l) {
      let a = this.list.find(q => q.id === s[0])
      if (!a) { a = this._add(s[1] ? 'dog' : 'cat', s[3], s[4], s[5]); a.id = s[0]; a.seed = s[2]; a.size = s[1] ? 0.72 + (s[2] % 10) * 0.055 : 0.9 + (s[2] % 10) * 0.03; a.yaw = s[6] }
      a.net = s; a.owner = s[9] || null; a.sit = s[8]
      seen.add(a.id)
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (!seen.has(this.list[i].id)) this.list.splice(i, 1)
  }
  onNet(from, m) {
    if (this.game.isHost || !this.on) return
    if (m.v) this.game.audio?.play(m.v, { pos: { x: m.p[0], y: m.p[1], z: m.p[2] } })
    else if (m.l) this._unpack(m.l)
  }
  snapshot() { return this.list.length ? { l: this._pack() } : undefined }
  restore(d) { if (d?.l && this.on) this._unpack(d.l) }

  // ---- frame ---------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, t0 = performance.now()
    if (!this.on || !g.player) return
    this.crowd = g.npcs.crowd
    if (g.isHost) {
      if (!this.crowd?.grid?.ready || !this.crowd._players) return
      if ((this.spawnT -= dt) <= 0) { this.spawnT = 1.1; this._populate() }
      for (const a of this.list) this._think(a, dt)
      if (g.net && (this.sendT -= dt) <= 0) { this.sendT = 0.2; if (this.list.length || this.sent) g.sysSend('animals', { l: this._pack() }); this.sent = this.list.length }
    } else for (const a of this.list) {
      const s = a.net
      if (!s) continue
      const k = Math.min(1, dt * 7)
      a.pos.x += (s[3] - a.pos.x) * k; a.pos.y += (s[4] - a.pos.y) * k; a.pos.z += (s[5] - a.pos.z) * k
      a.yaw += angDiff(s[6], a.yaw) * k; a.speed = s[7]
    }
    this._draw(dt)
    this.ms += (performance.now() - t0 - this.ms) * 0.02
  }

  _draw(dt) {
    const g = this.game, n = { dog: 0, cat: 0, lead: 0 }
    for (const a of this.list) {
      const k = n[a.type]
      if (k >= MAX) continue
      n[a.type]++
      const S = a.type === 'dog' ? DOG : CAT, body = this.mesh[a.type], legs = this.mesh[a.type + 'Leg'], z = a.size
      a.gait += dt * (a.speed > 3 ? 13 : 5 + a.speed * 4.5) * (a.speed > 0.05 ? 1 : 0)
      a.down = (a.down ?? a.sit) + (a.sit - (a.down ?? a.sit)) * Math.min(1, dt * 6)
      const run = a.speed > 3 ? 1 : 0, bob = a.speed > 0.05 ? Math.abs(Math.sin(a.gait)) * (run ? 0.07 : 0.015) : 0
      // sitting: rump down, chest up
      _q.setFromEuler(_e.set(-0.62 * a.down + (run ? Math.sin(a.gait) * 0.1 : 0), a.yaw, 0))
      _p.copy(a.pos); _p.y += (bob - S.hip * 0.3 * a.down) * z
      _m.compose(_p, _q, _s.setScalar(z))
      body.setMatrixAt(k, _m)
      _c.set(COATS[a.type][a.seed % COATS[a.type].length])
      body.setColorAt(k, _c)
      for (let i = 0; i < 4; i++) {
        const [x, f] = S.legs[i], back = i > 1, ph = run ? (back ? 2.4 : 0) + (i & 1) * 0.4 : (i === 0 || i === 3 ? 0 : Math.PI)
        const swing = a.speed > 0.05 ? Math.sin(a.gait + ph) * (run ? 0.85 : 0.42) : 0
        // the front legs stay upright under a raised chest, the hind legs fold forward
        _q.setFromEuler(_e.set(swing + a.down * (back ? -0.95 : 0.62), 0, 0))
        _l.compose(_p.set(x, S.hip, f), _q, _s.setScalar(1)).premultiply(_m)
        legs.setMatrixAt(k * 4 + i, _l)
        legs.setColorAt(k * 4 + i, _c)
      }
      const o = a.owner && g.npcs.byId.get(a.owner)
      if (o && o.alive && !o.vehicle) {
        const s = Math.sin(o.yaw), c = Math.cos(o.yaw)
        _a.set(o.pos.x + c * a.side * 0.28 + s * 0.1, o.pos.y + 0.92, o.pos.z - s * a.side * 0.28 + c * 0.1)
        _b.set(0, DOG.collar[0], DOG.collar[1]).applyMatrix4(_m)
        const len = _a.distanceTo(_b)
        if (len < 4) { _p.copy(_a).add(_b).multiplyScalar(0.5); _b.sub(_a).multiplyScalar(1 / len); this.mesh.lead.setMatrixAt(n.lead++, _l.compose(_p, _q.setFromUnitVectors(UP, _b), _s.set(1, len, 1))) }
      }
    }
    for (const [k, c] of [['dog', n.dog], ['dogLeg', n.dog * 4], ['cat', n.cat], ['catLeg', n.cat * 4], ['lead', n.lead]]) { const m = this.mesh[k]; m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true } }
  }
}
