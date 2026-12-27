// Stray cats and dogs, and dogs out with their owner. The host decides, guests get a short list a few times a second.
// Pigeons and gulls belong to ambientlife.js.
import * as THREE from 'three'
import { CAT, COATS, DOG, cat, catLeg, dog, dogLeg } from './animals/models.js'
import { CATS, DOGS, dogOf, look, strayIn } from './animals/breeds.js'
import { Zoo, body, material } from './animals/pack.js'
import { Pose } from './animals/pose.js'
import { G, districtAt } from './peds/grid.js'
import { OPEN, angDiff, escape, floorAt } from './peds/move.js'

const MAX = 14, R = Math.random, STREET = 1 << G.pave | 1 << G.other | 1 << G.dirt | 1 << G.grass | 1 << G.crossing
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const WALKERS = { pensioner: 1, local: 0.6, shopper: 0.35, jogger: 0.8 }

export default class Animals {
  static id = 'animals'
  static order = 46

  constructor(game) { this.game = game; this.list = []; this.seq = 0; this.ms = 0; this.zoo = new Zoo() }

  // one body of the kind the packs have, for the shaders to be made behind the loading screen
  warm() {
    const g = new THREE.BufferGeometry(), t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true
    for (const [k, n, T] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['uv', 2, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]]) g.setAttribute(k, new THREE.BufferAttribute(new T(n * 3), n))
    const m = body({ id: 'warm', near: g, at: [[0, 0, 0]], inv: [new THREE.Matrix4()] }, material(t)); m.castShadow = true; m.frustumCulled = false
    return [m]
  }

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
    for (const a of this.list) this._undress(a)
    this.list.length = 0
    this.zoo.dispose()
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

  _add(type, x, y, z, owner = null, breed = 0, parent = 0) {
    const seed = Math.floor(R() * 1000), size = type === 'dog' ? 0.72 + (seed % 10) * 0.055 : 0.9 + (seed % 10) * 0.03
    const a = { breed, parent, rest: 1, pose: new Pose(seed), mesh: null, lastYaw: 0, turn: 0, id: ++this.seq, type, seed, size, pos: new THREE.Vector3(x, y, z), yaw: R() * 6.28, speed: 0, state: 'sit', t: 1 + R() * 4, sit: 0, gait: 0, owner, path: null, at: 0, floor: y, groundT: 0, barkT: 4 + R() * 12, side: R() < 0.5 ? 1 : -1 }
    this.list.push(a)
    return a
  }
  _undress(a) { if (a.mesh) { a.mesh.removeFromParent(); a.mesh.skeleton.dispose(); a.mesh.material.dispose(); a.mesh = null; a.set = null } }
  _remove(i) { this._undress(this.list[i]); this.list.splice(i, 1) }
  // now and then a dog of a breed whose young are in the packs has one or two of them along
  _litter(a) {
    if (!DOGS[a.breed]?.pup || R() < 0.45 || this.list.length > MAX - 3) return
    for (let i = 0, n = R() < 0.4 ? 2 : 1; i < n; i++) { const p = this._add('dog', a.pos.x + (R() - 0.5) * 0.8, a.pos.y, a.pos.z + (R() - 0.5) * 0.8, null, a.breed, a.id); p.side = i ? -1 : 1; p.hx = p.side * 0.5; p.hz = -0.5 }
  }

  // ---- host --------------------------------------------------------------------------------------
  _populate() {
    const g = this.game, C = this.crowd, k = { low: 0.5, high: 1.4 }[g.ui?.settings?.get?.('pedestrians')] ?? 1
    const want = Math.round({ low: 3, medium: 5, high: 7 }[g.quality.name] * k) || 4
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i], d = C.nearest(a.pos.x, a.pos.z), o = a.owner && g.npcs.byId.get(a.owner)
      if (a.owner && !o && d < 100) { a.owner = null; a.state = 'sit'; a.t = 2 }
      if (d > 105 || (a.owner && !o)) this._remove(i)
    }
    const led = this.list.filter(a => a.owner).length
    if (led < (want > 4 ? 3 : 2)) {
      const o = C.walkers.find(p => WALKERS[p.ped?.kind] > R() && p.ped.mode === 'calm' && !p.ped.lead && !p.ped.mates && !p.sit && p.ped.dist > 16 && p.ped.dist < 80 && !this.list.some(a => a.owner === p.id) && !C.seen(p.pos.x, p.pos.y, p.pos.z))
      if (o) this._litter(this._add('dog', o.pos.x + Math.cos(o.yaw) * 0.7, o.pos.y, o.pos.z - Math.sin(o.yaw) * 0.7, o.id, dogOf(o.ped.kind, districtAt(g.nav, o.pos.x, o.pos.z), R())))
    }
    if (this.list.length - led - this.list.filter(young).length < want && g.player) {
      const p = C.players[Math.floor(R() * C.players.length)].pos, i = C.grid.pick(p.x, p.z, 18, 62, OPEN, 8)
      if (i < 0) return
      const x = C.grid.cx(i), z = C.grid.cz(i), y = floorAt(g, x, z, C.grid.height(i))
      if (y !== null && !C.seen(x, y, z) && !C.parked.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + 0.6) ** 2)) { if (R() < 0.55) this._add('cat', x, y, z, null, Math.floor(R() * CATS)); else this._litter(this._add('dog', x, y, z, null, strayIn(districtAt(g.nav, x, z), R()))) }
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
    const dam = a.parent && this.list.find((q) => q.id === a.parent)
    if (dam) {
      // a pup keeps near the grown one, romps about while that one rests
      if ((a.t <= 0 && dam.speed < 0.1) || a.hx === undefined) { a.t = 1 + R() * 5; const w = R() * 6.28, d = 0.5 + R() * 1.1; a.hx = Math.cos(w) * d; a.hz = Math.sin(w) * d; a.rest = [0, 1, 1, 2, 3][Math.floor(R() * 5)] }
      const s = Math.sin(dam.yaw), c = Math.cos(dam.yaw), run = dam.speed > 0.1, hx = run ? a.side * 0.35 : a.hx, hz = run ? -0.75 : a.hz, x = dam.pos.x + c * hx + s * hz, z = dam.pos.z - s * hx + c * hz, d = Math.hypot(x - a.pos.x, z - a.pos.z)
      if (d > (a.speed > 0 ? 0.12 : 0.4)) { a.sit = 0; this._go(a, x, z, Math.min(7, dam.speed + d * 1.9), dt) } else { a.speed = 0; a.sit = a.rest }
      return
    }
    const o = a.owner && g.npcs.byId.get(a.owner)
    if (o) {
      // at heel, a step ahead and to one side
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), os = Math.hypot(o.vel.x, o.vel.z)
      const x = o.pos.x + c * a.side * 0.75 + s * (os > 0.3 ? 0.7 : 0.25), z = o.pos.z - s * a.side * 0.75 + c * (os > 0.3 ? 0.7 : 0.25), d = Math.hypot(x - a.pos.x, z - a.pos.z)
      if (d > 0.35 || os > 0.3) this._go(a, x, z, Math.min(7, os + d * 1.6), dt)
      else a.speed = 0
      if (os < 0.3 && d < 0.4) { if (!a.sit) a.sit = [1, 1, 1, 2, 3][Math.floor(R() * 5)] } else a.sit = 0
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
      if (Math.hypot(w.x - a.pos.x, w.z - a.pos.z) < 0.5) { a.at++; a.nose = !isCat && R() < 0.4 ? 3 : 0; return }
      a.sit = a.nose || 0 // follows a scent for a while
      if (!this._go(a, w.x, w.z, isCat ? 1.1 : 1.5, dt)) a.path = null
    } else {
      a.speed = 0
      if (!a.sit || a.nose) { a.nose = 0; const q = R(); a.sit = isCat ? (q < 0.5 ? 1 : 2) : q < 0.45 ? 1 : q < 0.7 ? 2 : 3 }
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
    a.pose.bark = name === 'dog' ? 0.85 : 0.3
    this.game.audio?.play(name, { pos: a.pos })
    if (this.game.net) this.game.sysSend('animals', { v: name, p: [+a.pos.x.toFixed(1), +a.pos.y.toFixed(1), +a.pos.z.toFixed(1)] })
  }

  // ---- network ---------------------------------------------------------------------------------------
  _pack() { return this.list.map(a => [a.id, a.type === 'dog' ? 1 : 0, a.seed, +a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2), +a.yaw.toFixed(2), +a.speed.toFixed(1), a.sit, a.owner || 0, a.breed, a.parent || 0]) }
  _unpack(l) {
    const seen = new Set()
    for (const s of l) {
      let a = this.list.find(q => q.id === s[0])
      if (!a) { a = this._add(s[1] ? 'dog' : 'cat', s[3], s[4], s[5], null, s[10] || 0, s[11] || 0); a.id = s[0]; a.seed = s[2]; a.size = s[1] ? 0.72 + (s[2] % 10) * 0.055 : 0.9 + (s[2] % 10) * 0.03; a.yaw = s[6] }
      a.net = s; a.owner = s[9] || null; a.sit = s[8]
      seen.add(a.id)
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (!seen.has(this.list[i].id)) this._remove(i)
  }
  onNet(from, m) {
    if (this.game.isHost || !this.on) return
    if (m.v) {
      this.game.audio?.play(m.v, { pos: { x: m.p[0], y: m.p[1], z: m.p[2] } })
      for (const a of this.list) if (a.type === m.v && Math.hypot(a.pos.x - m.p[0], a.pos.z - m.p[2]) < 1.5) a.pose.bark = m.v === 'dog' ? 0.85 : 0.3
    }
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
    const g = this.game, n = { dog: 0, cat: 0, lead: 0 }, cam = g.camera.position
    if ((this.sweepT = (this.sweepT || 0) + dt) > 1) { this.zoo.sweep(this.sweepT); this.sweepT = 0 }
    for (const a of this.list) {
      const drawn = this._body(a, dt, cam)
      if (drawn !== false) { if (drawn && a.mesh.visible) this._lead(a, n, _b.setFromMatrixPosition(a.mesh.skeleton.bones[3].matrixWorld)); continue }
      const k = n[a.type]
      if (k >= MAX) continue
      n[a.type]++
      const S = a.type === 'dog' ? DOG : CAT, body = this.mesh[a.type], legs = this.mesh[a.type + 'Leg'], z = a.size
      a.gait += dt * (a.speed > 3 ? 13 : 5 + a.speed * 4.5) * (a.speed > 0.05 ? 1 : 0)
      const sit = a.sit === 1 || a.sit === 2 ? 1 : 0
      a.down = (a.down ?? sit) + (sit - (a.down ?? sit)) * Math.min(1, dt * 6)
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
      if (a.type === 'dog') this._lead(a, n, _b.set(0, DOG.collar[0], DOG.collar[1]).applyMatrix4(_m))
    }
    for (const [k, c] of [['dog', n.dog], ['dogLeg', n.dog * 4], ['cat', n.cat], ['catLeg', n.cat * 4], ['lead', n.lead]]) { const m = this.mesh[k]; m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true } }
  }

  // the line from the owner's hand to the collar
  _lead(a, n, collar) {
    const o = a.owner && this.game.npcs.byId.get(a.owner)
    if (!o || !o.alive || o.vehicle) return
    const s = Math.sin(o.yaw), c = Math.cos(o.yaw)
    _a.set(o.pos.x + c * a.side * 0.28 + s * 0.1, o.pos.y + 0.92, o.pos.z - s * a.side * 0.28 + c * 0.1)
    const len = _a.distanceTo(collar)
    if (len < 4) { _p.copy(_a).add(collar).multiplyScalar(0.5); _b.copy(collar).sub(_a).multiplyScalar(1 / len); this.mesh.lead.setMatrixAt(n.lead++, _l.compose(_p, _q.setFromUnitVectors(UP, _b), _s.set(1, len, 1))) }
  }

  // the animal of the packs. false: its files will not come and the simple one is drawn; null: they are on their way
  _body(a, dt, cam) {
    const L = a.looks ||= look(a), set = this.zoo.want(L.id, L.coat)
    if (!set) { if (a.mesh) this._undress(a); return set }
    if (a.set !== set) {
      this._undress(a); a.set = set
      const mat = set.mat.clone(); mat.color.set(L.tint)
      a.mesh = body(set.shape, mat); a.mesh.scale.setScalar(L.k); this.game.scene.add(a.mesh)
    }
    const m = a.mesh, d = Math.hypot(a.pos.x - cam.x, a.pos.y - cam.y, a.pos.z - cam.z)
    if (!(m.visible = d < 85)) return true
    a.late = (a.late || 0) + dt
    m.position.copy(a.pos); m.rotation.y = a.yaw
    if (d > 30 && a.late < 0.045) return true // far away every second or third picture will do
    const near = d < 13, geo = near ? set.shape.near : set.shape.far
    if (m.geometry !== geo) m.geometry = geo
    m.castShadow = d < 32
    const t = Math.min(0.1, a.late); a.late = 0
    a.turn += (angDiff(a.yaw, a.lastYaw) / Math.max(t, 0.008) - a.turn) * Math.min(1, t * 8); a.lastYaw = a.yaw
    _st.speed = a.speed; _st.rest = a.sit; _st.turn = a.turn; _st.scared = a.state === 'flee' || (a.net && a.speed > 5) ? 1 : 0; _st.eyes = null; _st.happy = a.owner ? 0.35 : a.parent ? 0.6 : 0
    // eyes for the player who comes near
    const p = this.game.player
    if (p && d < 14 && !_st.scared) {
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, q = Math.hypot(dx, dz), w = angDiff(Math.atan2(dx, dz), a.yaw)
      if (q < 5 && Math.abs(w) < 1.7) { _eyes[0] = w; _eyes[1] = Math.atan2(p.pos.y + 1.5 - a.pos.y - 0.4, q) * 0.7; _st.eyes = _eyes; if (a.type === 'dog' && q < 3.2) _st.happy = 1 }
    }
    a.pose.set(m.skeleton.bones, set.shape, _st, L.k, t)
    return true
  }
}
const _st = { speed: 0, rest: 0, turn: 0, happy: 0, scared: 0, eyes: null }, _eyes = [0, 0], young = (a) => !!a.parent
