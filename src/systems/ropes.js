// Ropes and chains: the tow truck and its cable, loads on the building cranes, trade signs on their chains and the
// lines of moored boats. Every machine swings its own; only what is hooked to what is told to the others.
// Nothing is worked out or drawn for what is too far away or out of the picture. game.ropes: hook(truck, car), drop(truck).
import * as THREE from 'three'
import { addStrings, t } from '../ui/i18n.js'
import { Strand, rope, stretch, lay, pull } from '../game/Ropes.js'
import { KINDS, SIGNED, TIP, wrecker } from './ropes/models.js'

addStrings('en', { 'ropes.hook': 'Hook up the car behind', 'ropes.drop': 'Unhook the car', 'ropes.on': 'Hooked up. Drive gently.', 'ropes.snap': 'The cable snapped' })
addStrings('nl', { 'ropes.hook': 'Auto achter je aanhaken', 'ropes.drop': 'Auto loshaken', 'ropes.on': 'Aangehaakt. Rijd rustig.', 'ropes.snap': 'De kabel is geknapt' })

const [HEMP, WIRE, CHAIN] = [0xcdb58a, 0x3b3f45, 0x5c6168].map((c) => new THREE.Color(c).toArray())
const GAP = [0.9, 1.5]        // metres between tow truck and car: least, most
const REACH = 3.6             // how far behind the truck a car can be hooked
const TRUCK = 'hauler', PAINT = 0xf0b32e, AGAIN = 90
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _hit = {}, _far = {}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3()
const A = { mine: true }, B = { mine: true }

export default class Ropes {
  static id = 'ropes'
  static order = 72

  constructor(game) { this.game = game; game.ropes = this; this.on = false; this.ms = 0; this.shown = 0 }

  start() {
    this.stop()
    const g = this.game
    this.on = true; this.t = 0; this.scan = 0
    this.things = []          // { x, y, z, r, far, move(h, wind), draw(), hit(from, to, force), wake() }
    this.trucks = new Map()   // vehicle id -> { mesh, car, end, line }
    this.stands = new Map()   // garage id -> time from which it may have a truck again
    this.boats = new Map()    // vehicle id -> mooring
    this.signs = null; this.cranes = false
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.glow = { value: 0 }
    this.mat.onBeforeCompile = (s) => { s.uniforms.uGlow = this.glow; s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif ( min( color.r, min( color.g, color.b ) ) > 0.995 ) vColor *= instanceColor.rgb;\n#endif'); s.fragmentShader = 'uniform float uGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uGlow;') }
    this.mesh = {}
    for (const id in KINDS) {
      const [make, max] = KINDS[id], m = this.mesh[id] = new THREE.InstancedMesh(make(), this.mat, max)
      m.name = 'rope-' + id; m.count = 0; m.frustumCulled = false; m.receiveShadow = false
      m.setColorAt(0, _c.set(0xffffff))
      m.userData.was = 0
      g.renderer.instances.add(g.scene, m, { far: 420, cast: false })
    }
    this.offs = [
      g.events.on('shot', (e) => this.shot(e.from, e.to)), g.events.on('shotSeen', (e) => this.shot(e.from, e.to)),
    ]
    g.fx.onBoom = (p) => this.blast(p.x, p.y, p.z)
    this.item = g.interact.add({
      pos: (o) => (g.player?.vehicle ? o.copy(g.player.pos) : null), radius: 9, inVehicle: true, hold: 0.8, priority: 0.8,
      label: () => t(this.trucks.get(g.player.vehicle?.id)?.car ? 'ropes.drop' : 'ropes.hook'),
      canUse: (a) => { const v = a.vehicle, T = v && a.seat === 0 && this.trucks.get(v.id); return !!T && Math.abs(v.speed) < 2 && (!!T.car || !!this.behind(v)) },
      onUse: (a) => { const v = a.vehicle; if (this.trucks.get(v.id).car) this.drop(v); else { const c = this.behind(v); if (c && this.hook(v, c)) g.ui.hud.notify(t('ropes.on'), 'ok') } },
    })
  }

  stop() {
    if (!this.on) return
    this.on = false
    const g = this.game
    this.item.remove()
    for (const f of this.offs) f()
    g.fx.onBoom = null
    for (const T of this.trucks.values()) T.mesh?.removeFromParent()
    this.body?.dispose(); this.body = null
    for (const id in this.mesh) { const m = this.mesh[id]; g.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    this.mat.dispose()
    this.things = []; this.trucks.clear(); this.boats.clear()
  }

  // ---- drawing ----
  // a piece from one point to the next, as an instance of a shape that is a metre long
  piece(id, ax, ay, az, bx, by, bz, r, col) {
    const M = this.mesh[id], n = M.count
    if (n >= M.instanceMatrix.count) return
    const a = M.instanceMatrix.array, o = n * 16, dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-3, ux = dx / l, uy = dy / l, uz = dz / l
    // any direction across it
    let sx = uy, sy = -ux, sz = 0
    if (Math.abs(uz) > 0.8) { sx = 0; sy = uz; sz = -uy }
    const k = Math.hypot(sx, sy, sz); sx /= k; sy /= k; sz /= k
    a[o] = sx * r; a[o + 1] = sy * r; a[o + 2] = sz * r; a[o + 3] = 0
    a[o + 4] = dx; a[o + 5] = dy; a[o + 6] = dz; a[o + 7] = 0
    a[o + 8] = (sy * uz - sz * uy) * r; a[o + 9] = (sz * ux - sx * uz) * r; a[o + 10] = (sx * uy - sy * ux) * r; a[o + 11] = 0
    a[o + 12] = ax; a[o + 13] = ay; a[o + 14] = az; a[o + 15] = 1
    M.instanceColor.array.set(col, n * 3)
    M.count = n + 1
  }
  strand(id, s, r, col) { const p = s.p; for (let i = 0; i < s.a.length; i++) { const a = s.a[i] * 3, b = s.b[i] * 3; this.piece(id, p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], r, col) } }
  put(id, m) { const M = this.mesh[id]; if (M.count >= M.instanceMatrix.count) return; m.toArray(M.instanceMatrix.array, M.count * 16); M.instanceColor.array.fill(1, M.count * 3, M.count * 3 + 3); M.count++ }

  // ---- hits ----
  shot(from, to) { for (const T of this.things) if (T.live && T.hit) T.hit(from, to) }
  blast(x, y, z) { for (const T of this.things) if (T.live && T.blow) { const d = Math.hypot(T.x - x, T.y - y, T.z - z); if (d < 16) { const k = 9 * (1 - d / 16) / Math.max(1, d); T.blow((T.x - x) * k, 2 * (1 - d / 16), (T.z - z) * k) } } }

  // ---- every frame ----
  update(dt) {
    if (!this.on) return
    const t0 = performance.now(), g = this.game, cam = g.camera, q = g.quality.small || 1
    this.t += dt
    this.glow.value = g.sky.night * 0.16
    if ((this.scan -= dt) <= 0) { this.scan = 0.5; this._look() }
    this._tow(dt)
    this._moored(dt)
    const wind = g.weather?.wind, wx = wind?.x || 0, wz = wind?.z || 0
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const id in this.mesh) this.mesh[id].count = 0
    const n = Math.min(3, Math.max(1, Math.ceil(dt / 0.018))), h = Math.min(dt, 0.05) / n
    let shown = 0
    if (h > 0) for (const T of this.things) {
      if (T.place && !T.place()) { T.live = false; continue }
      const far = T.far * q, d = (T.x - cam.position.x) ** 2 + (T.y - cam.position.y) ** 2 + (T.z - cam.position.z) ** 2
      _s.center.set(T.x, T.y, T.z); _s.radius = T.r
      if (d > far * far || !_f.intersectsSphere(_s)) { T.live = false; continue }
      if (!T.live) { T.live = true; T.wake() }
      for (let i = 0; i < n; i++) T.move(h, wx, wz)
      T.draw()
      shown++
    }
    this.shown = shown
    for (const id in this.mesh) { const M = this.mesh[id]; if (M.count || M.userData.was) { M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true } M.userData.was = M.count }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  // twice a second: what is there to hang
  _look() {
    const g = this.game, cam = g.camera.position
    if (!this.cranes && g.roadworks?.sites?.list?.every((S) => S.root)) { this.cranes = true; for (const S of g.roadworks.sites.list) if (S.jib && S.load) this.things.push(tower(this, S)) }
    if (!this.signs && g.places?.doors) this.signs = g.places.doors.filter((p) => SIGNED.includes(p.type)).map((p) => ({ p, tried: false }))
    // one sign a time: finding its place on the wall takes a few rays
    const s = this.signs?.find((s) => !s.tried && (s.p.at[0] - cam.x) ** 2 + (s.p.at[2] - cam.z) ** 2 < 95 * 95 && g.world.ready(s.p.at[0], s.p.at[2], 12))
    if (s) { s.tried = true; const T = sign(this, s.p); if (T) this.things.push(T) }
    // cranes on wheels with their boom up
    for (const [id, p] of g.roadworks?.poses || []) {
      const v = g.vehicles.byId.get(id)
      if (v?.carId === 'heron' && !this.things.some((T) => T.v === v)) this.things.push(mobile(this, v, p))
    }
    // boats lying still in their berths
    for (const v of g.vehicles.list) if (v.kind === 'boat' && !v.driver && !this.boats.has(v.id) && v.vel.lengthSq() < 0.1 && (v.pos.x - cam.x) ** 2 + (v.pos.z - cam.z) ** 2 < 120 * 120 && g.world.ready(v.pos.x, v.pos.z, 12)) {
      const b = g.roads?.berths?.find((b) => Math.hypot(b.x - v.pos.x, b.z - v.pos.z) < 2.5)
      if (!b) continue
      const M = moor(this, v)
      this.boats.set(v.id, M)
      if (M.lines.length) this.things.push(M)
      break
    }
    for (const [id, M] of this.boats) if (!g.vehicles.byId.has(id)) { this.boats.delete(id); M.gone = true }
    for (let i = this.things.length - 1; i >= 0; i--) if (this.things[i].gone || (this.things[i].until < g.time && !this.things[i].live) || (this.things[i].v && !g.vehicles.byId.has(this.things[i].v.id))) this.things.splice(i, 1)
    if (g.isHost) this._park()
  }

  // ---- the tow truck ----
  // one stands in the parking bay nearest to each garage
  _park() {
    const g = this.game, P = g.traffic?.parking
    if (!P || !g.places?.doors || !g.carsReady) return
    for (const [id, T] of this.trucks) if (!g.vehicles.byId.has(id)) { if (T.at) this.stands.set(T.at, g.time + AGAIN); this.trucks.delete(id); if (T.line) T.line.gone = true; this.tell({ k: 'gone', t: id }) }
    for (const p of g.places.doors) {
      if (p.type !== 'garage' || this.stands.get(p.id) > g.time) continue
      let d = 1e9
      for (const a of g.playerList()) d = Math.min(d, Math.hypot(a.pos.x - p.at[0], a.pos.z - p.at[2]))
      if (d > 130) continue
      const b = g.roads.parkingSpot(p.at[0], p.at[2], (b) => P.free(b), 60)?.bay
      if (!b || (this.t > 4 && g.traffic.seen(b.x, b.y + 1, b.z))) continue
      const v = g.vehicles.spawn(TRUCK, b.x, b.y, b.z, b.yaw, { color: PAINT })
      if (v.carId !== TRUCK) { g.vehicles.remove(v); return }
      v.bay = b; v.fuel = 0.85; P.held.set(b.id, v)
      g.net?.sendVehicleSpawn(v)
      this.stands.set(p.id, Infinity)
      this.fit(v, p.id)
      return
    }
  }
  // make a tow truck of a Hauler, on every machine
  fit(v, at = null) { const T = this.trucks.get(v.id) || { mesh: null, car: null, end: 1, line: null }; T.at = at; this.trucks.set(v.id, T); if (this.game.isHost) this.tell({ k: 'truck', t: v.id }); return T }

  // the car that could be hooked: the nearest end of a car behind the truck
  behind(v) {
    const g = this.game, bx = v.pos.x - Math.sin(v.yaw) * v.halfLen, bz = v.pos.z - Math.cos(v.yaw) * v.halfLen
    let best = null, bd = REACH
    for (const c of g.vehicles.list) {
      if (c === v || c.kind !== 'car' || c.sunk || c.occupants.some(Boolean) || c.def.mass > 3600 || Math.abs(c.pos.y - v.pos.y) > 1.5 || this.towedBy(c)) continue
      for (const e of [1, -1]) {
        const x = c.pos.x + Math.sin(c.yaw) * c.halfLen * e, z = c.pos.z + Math.cos(c.yaw) * c.halfLen * e, d = Math.hypot(x - bx, z - bz)
        if (d < bd && (x - v.pos.x) * Math.sin(v.yaw) + (z - v.pos.z) * Math.cos(v.yaw) < -v.halfLen + 0.4) { bd = d; best = c; this._end = e }
      }
    }
    return best
  }
  towedBy(c) { for (const [id, T] of this.trucks) if (T.car === c.id) return id; return null }

  hook(v, c, end = this._end ?? 1, told = false) {
    const g = this.game, T = this.trucks.get(v.id)
    if (!T) return false
    T.car = c.id; T.end = end
    if (T.line) T.line.gone = true
    this.things.push(T.line = towline(this, v, c, T))
    g.audio?.play('metal', { pos: v.pos, size: 0.4 })
    if (!told) { c.owner = v.owner; c.ai = null; g.vehicles._wake(c); this.tell({ k: 'hook', t: v.id, c: c.id, e: end }) }
    return true
  }
  drop(v, told = false, snap = false) {
    const g = this.game, T = this.trucks.get(v.id), c = T && g.vehicles.byId.get(T.car)
    if (!T?.car) return
    T.car = null; v.pulls = 0
    if (T.line) { T.line.gone = true; T.line = null }
    g.audio?.play('metal', { pos: v.pos, size: snap ? 1 : 0.3 })
    if (c) c.idle = 0
    if (snap && v.driver === g.player) g.ui.hud.notify(t('ropes.snap'), 'warn')
    if (!told) this.tell({ k: 'drop', t: v.id, s: snap ? 1 : 0 })
  }

  _tow(dt) {
    const g = this.game, V = g.vehicles
    for (const [id, T] of this.trucks) {
      const v = V.byId.get(id)
      if (!v) continue
      if (!T.mesh) { this.body ||= wrecker(); T.mesh = new THREE.Mesh(this.body, g.streetlife?.mat || this.mat); T.mesh.name = 'wrecker'; T.mesh.castShadow = false }
      if (T.mesh.parent !== v.vis) v.vis.add(T.mesh)
      T.mesh.visible = (v._lod ?? 0) < 2
      if (!T.car) continue
      const c = V.byId.get(T.car), mine = V.isMine(v)
      if (!c || c.sunk || v.sunk) { if (mine) this.drop(v); continue }
      if (!mine) continue
      if (c.driver?.isPlayer && c.driver !== v.driver) { this.drop(v); continue }
      // whoever drives the truck works out the car as well
      if (c.owner !== v.owner) c.owner = v.owner
      c.release = false; c.idle = 0; c.left = 0
      if (!c.active || c.rail) V._wake(c)
      v.pulls = Math.min(1, c.def.mass / 2200)
      if (dt <= 0) continue
      for (const [o, b] of [[A, v], [B, c]]) { o.pos = b.pos; o.vel = b.vel; o.yaw = b.yaw; o.yawRate = b.yawRate; o.mass = b.def.mass; o.length = b.def.length }
      const over = pull(A, -v.halfLen, B, c.halfLen * T.end, GAP[1], GAP[0], dt)
      v.yaw = A.yaw; v.yawRate = Math.max(-3.2, Math.min(3.2, A.yawRate)); c.yaw = B.yaw; c.yawRate = Math.max(-3.2, Math.min(3.2, B.yawRate))
      if (over > 2.6 || Math.abs(c.pos.y - v.pos.y) > 4) this.drop(v, false, true)
    }
  }

  // ---- moored boats stay where they are tied ----
  _moored(dt) {
    const V = this.game.vehicles
    for (const M of this.boats.values()) {
      const v = M.v
      if (v.driver) { M.off(); this.boats.delete(v.id); continue }
      if (!M.tied || !v.active || !V.isMine(v)) continue
      const x = v.pos.x - M.at[0], z = v.pos.z - M.at[1], d = Math.hypot(x, z)
      if (d < 0.8) continue
      const nx = x / d, nz = z / d, out = v.vel.x * nx + v.vel.z * nz, k = (d - 0.8) * Math.min(1, dt * 3)
      if (out > 0) { v.vel.x -= nx * out; v.vel.z -= nz * out }
      v.pos.x -= nx * k; v.pos.z -= nz * k
    }
  }

  // ---- other machines ----
  tell(m) { this.game.sysSend('ropes', m) }
  onNet(from, m) {
    if (!this.on) return
    const g = this.game, v = g.vehicles.byId.get(m.t)
    if (m.k === 'gone') { const T = this.trucks.get(m.t); if (T?.line) T.line.gone = true; this.trucks.delete(m.t); return }
    if (m.k === 'truck') { if (!this.trucks.has(m.t)) this.trucks.set(m.t, { mesh: null, car: null, end: 1, line: null }); return }
    if (!v || !this.trucks.has(m.t)) return
    if (m.k === 'hook') { const c = g.vehicles.byId.get(m.c); if (c) { if (g.isHost) c.owner = from; this.hook(v, c, m.e, true) } } else if (m.k === 'drop') this.drop(v, true, !!m.s)
  }
  snapshot() { return this.on ? [...this.trucks].map(([id, T]) => [id, T.car, T.end]) : [] }
  restore(l) {
    if (!this.on) return
    for (const [t, c, e] of l || []) { this.onNet(null, { k: 'truck', t }); const T = this.trucks.get(t); if (c) { const v = this.game.vehicles.byId.get(t), o = this.game.vehicles.byId.get(c); if (v && o && !T.car) this.hook(v, o, e, true) } }
  }
  stats() { return { ms: +this.ms.toFixed(3), things: this.things.length, shown: this.shown, trucks: this.trucks.size, boats: this.boats.size, pieces: Object.fromEntries(Object.entries(this.mesh || {}).filter(([, m]) => m.count).map(([k, m]) => [k, m.count])) } }
}

// where a segment passes a point: the distance, and the direction of the segment in _d
function passes(from, to, x, y, z) {
  _d.subVectors(to, from)
  const l = _d.length() || 1
  _d.multiplyScalar(1 / l)
  const k = Math.max(0, Math.min(l, (x - from.x) * _d.x + (y - from.y) * _d.y + (z - from.z) * _d.z))
  return Math.hypot(from.x + _d.x * k - x, from.y + _d.y * k - y, from.z + _d.z * k - z)
}
// matrix with its Y along a to b and its Z as near as can be to z
function stand(ax, ay, az, bx, by, bz, zx, zy, zz) {
  _y.set(bx - ax, by - ay, bz - az).normalize()
  _x.crossVectors(_y, _z.set(zx, zy, zz)).normalize(); _z.crossVectors(_x, _y)
  return _m.makeBasis(_x, _y, _z)
}

// ---- a tower crane: cable, hook, two slings and a girder. Points: trolley, hook, both ends of the girder
function tower(R, S) {
  const s = new Strand(4), L = S.load, half = 2.35, up = 1.5
  s.w[0] = 0; s.w[1] = 1 / 3; s.w[2] = s.w[3] = 1 / 6; s.drag = 0.035; s.passes = 10
  s.link(0, 1, L.drop).link(1, 2, Math.hypot(half, up)).link(1, 3, Math.hypot(half, up)).link(2, 3, half * 2, true)
  const top = () => { _p.set(0, L.y, L.z); S.jib.localToWorld(_p) }
  return {
    S, s, x: S.def.x, y: S.y + 20, z: S.def.z, r: 26, far: 330, kind: 'tower',
    place() { if (this.live) { const p = s.p; this.x = p[3]; this.y = (p[1] + p[4]) / 2; this.z = p[5]; this.r = (p[1] - p[4]) / 2 + 3.5 } else { this.x = S.def.x; this.y = S.y + 20; this.z = S.def.z; this.r = 26 } return S.root.visible },
    wake() { S.jib.updateWorldMatrix(true, false); top(); const a = S.th + (S.turn || 0) + 0.35, x = Math.sin(a) * half, z = Math.cos(a) * half; s.set(0, _p.x, _p.y, _p.z); s.set(1, _p.x, _p.y - s.len[0], _p.z); s.set(2, _p.x + x, _p.y - s.len[0] - up, _p.z + z); s.set(3, _p.x - x, _p.y - s.len[0] - up, _p.z - z); s.still() },
    move(h, wx, wz) {
      const now = R.game.sky.hour
      // the winch runs through the working day
      const want = L.drop + (now > 7 && now < 17.5 ? Math.sin(now * 7) * 2.6 : -3)
      s.len[0] += Math.max(-0.5 * h, Math.min(0.5 * h, want - s.len[0]))
      top(); s.set(0, _p.x, _p.y, _p.z)
      s.step(h, wx * 1.6, wz * 1.6)
    },
    draw() {
      const p = s.p
      for (const k of [-0.18, 0.18]) R.piece('cable', p[0] + k, p[1], p[2], p[3] + k * 0.8, p[4] + 0.3, p[5], 0.022, WIRE)
      _m.identity().setPosition(p[3], p[4], p[5]); R.put('block', _m)
      for (const i of [6, 9]) R.piece('cable', p[3], p[4] - 0.45, p[5], p[i], p[i + 1] + 0.22, p[i + 2], 0.02, WIRE)
      _z.set(p[6] - p[9], p[7] - p[10], p[8] - p[11]).normalize(); _x.set(0, 1, 0).cross(_z).normalize(); _y.crossVectors(_z, _x)
      _m.makeBasis(_x, _y, _z).setPosition((p[6] + p[9]) / 2, (p[7] + p[10]) / 2, (p[8] + p[11]) / 2); R.put('girder', _m)
    },
    hit(a, b) { for (const i of [1, 2, 3]) if (passes(a, b, s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]) < (i === 1 ? 0.6 : 1.3)) { s.push(i, _d.x * 0.9, 0, _d.z * 0.9); break } },
    blow(x, y, z) { for (let i = 1; i < 4; i++) s.push(i, x * 0.4, y, z * 0.4) },
  }
}

// ---- a crane on wheels with its boom up: cable and a hook block
function mobile(R, v, pose) {
  const s = rope(4, 3)
  s.w[3] = 0.12; s.drag = 0.12; s.passes = 14
  const top = () => { const N = v.vis.userData.nodes.tele; _p.set(0, -0.12, 3.25); N.localToWorld(_p) }
  return {
    v, s, x: 0, y: 0, z: 0, r: 7, far: 150, kind: 'mobile',
    place() { const N = v.vis.userData.nodes; if (!N?.tele || Math.abs(pose.now?.up || 0) < 0.3) return false; this.x = v.pos.x; this.y = v.pos.y + 6; this.z = v.pos.z; return true },
    wake() { v.vis.userData.nodes.tele.updateWorldMatrix(true, false); top(); stretch(s, Math.max(0.8, Math.min(6, (_p.y - v.pos.y) - 2.6))); for (let i = 0; i < 4; i++) s.set(i, _p.x, _p.y - i * s.length / 3, _p.z); s.still() },
    move(h, wx, wz) { top(); s.set(0, _p.x, _p.y, _p.z); s.step(h, wx, wz) },
    draw() { R.strand('cable', s, 0.025, WIRE); const p = s.p; _m.identity().makeScale(0.8, 0.8, 0.8).setPosition(p[9], p[10] - 0.2, p[11]); R.put('block', _m) },
    hit(a, b) { if (passes(a, b, s.p[9], s.p[10], s.p[11]) < 0.5) s.push(3, _d.x * 3, _d.y * 3, _d.z * 3) },
    blow(x, y, z) { s.push(3, x, y, z) },
  }
}

// ---- the cable of the tow truck
function towline(R, v, c, T) {
  const s = rope(5, 2)
  s.drag = 1.5
  const ends = () => { _p.set(...TIP).applyQuaternion(v.vis.quaternion).add(v.vis.position); _q.set(0, 0.5, (c.halfLen - 0.12) * T.end).applyQuaternion(c.vis.quaternion).add(c.vis.position) }
  const hold = () => { ends(); const d = _p.distanceTo(_q); if (Math.abs(d * 1.015 - s.length) > 0.02) stretch(s, d * 1.015); s.set(0, _p.x, _p.y, _p.z); s.set(4, _q.x, _q.y, _q.z) }
  return {
    v, s, x: 0, y: 0, z: 0, r: 4, far: 130, kind: 'tow',
    place() { this.x = v.pos.x; this.y = v.pos.y + 1; this.z = v.pos.z; return true },
    wake() { hold(); lay(s) }, move(h, wx, wz) { hold(); s.step(h, wx, wz) },
    draw() { R.strand('cable', s, 0.022, WIRE); const p = s.p; stand(p[12], p[13], p[14], p[9], p[10], p[11], Math.sin(c.yaw) * -T.end, 0, Math.cos(c.yaw) * -T.end).setPosition(p[12], p[13], p[14]); R.put('hook', _m) },
    hit(a, b) { for (let i = 1; i < 4; i++) if (passes(a, b, s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]) < 0.2) s.push(i, _d.x * 4, 2, _d.z * 4) },
  }
}

// ---- a trade sign beside a door: an arm out of the wall, two chains, a board
function sign(R, p) {
  const g = R.game, [X, Y, Z, yaw] = p.at, nx = Math.sin(yaw), nz = Math.cos(yaw), sx = nz, sz = -nx, W = g.world, H = 3.55
  let at = null
  for (const off of [1, -1, 1.7, -1.7, 2.6, -2.6]) {
    const o = off + Math.sign(off) * (p.w || 2) / 2, x = X + sx * o, z = Z + sz * o
    _q.set(-nx, 0, -nz); _p.set(x + nx * 3, Y + H, z + nz * 3)
    const a = W.raycast(_p, _q, 5, _hit)
    if (!a || a.distance < 1.6 || Math.abs(a.normal.x * nx + a.normal.z * nz) < 0.8) continue
    const wx = a.point.x, wz = a.point.z, d = a.distance
    _p.y = Y + H - 1.2
    const b = W.raycast(_p, _q, 5, _far)
    if (!b || Math.abs(b.distance - d) > 0.5) continue
    // room to walk under it and nothing in the way of the board
    const f = W.ground(wx + nx * 0.75, wz + nz * 0.75, Y + H - 0.1, 6, _far)
    if (!f || Y + H - f.y < 3.1 || Y + H - f.y > 4.6) continue
    at = { x: wx, y: Y + H, z: wz }
    break
  }
  if (!at) return null
  const s = new Strand(6), hang = 0.2, w = 0.8, h = 0.72, A0 = 0.32
  s.w[0] = s.w[1] = 0; s.drag = 1.5; s.passes = 8
  s.link(0, 2, hang).link(1, 3, hang).link(2, 3, w, true).link(3, 5, h, true).link(5, 4, w, true).link(4, 2, h, true).link(2, 5, Math.hypot(w, h), true).link(3, 4, Math.hypot(w, h), true)
  const armM = new THREE.Matrix4().makeBasis(new THREE.Vector3(nx, 0, nz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-nz, 0, nx)).setPosition(at.x, at.y, at.z)
  const id = 'sign-' + p.type, phase = X * 0.7 + Z
  const pt = (i, a, y) => s.set(i, at.x + nx * a, at.y + y, at.z + nz * a)
  return {
    s, x: at.x + nx * 0.7, y: at.y - 0.6, z: at.z + nz * 0.7, r: 1.3, far: 75, kind: id, p,
    wake() { pt(0, A0, -0.03); pt(1, A0 + w, -0.03); pt(2, A0, -0.03 - hang); pt(3, A0 + w, -0.03 - hang); pt(4, A0, -0.03 - hang - h); pt(5, A0 + w, -0.03 - hang - h); s.still() },
    move(dt, wx, wz) {
      // the wind takes the face of the board, in gusts
      const f = (wx * sx + wz * sz) * (0.55 + 0.45 * Math.sin(g.time * 1.9 + phase)) + Math.hypot(wx, wz) * 0.5 * Math.sin(g.time * 3.6 + phase * 2), a = Math.max(-9, Math.min(9, f * Math.abs(f) * 0.05 + f * 0.12)) * dt
      for (let i = 2; i < 6; i++) s.push(i, sx * a, 0, sz * a)
      s.step(dt, 0, 0)
    },
    draw() {
      const q = s.p
      R.put('arm', armM)
      R.piece('chain', q[0], q[1], q[2], q[6], q[7], q[8], 0.016, CHAIN); R.piece('chain', q[3], q[4], q[5], q[9], q[10], q[11], 0.016, CHAIN)
      _x.set(q[9] - q[6], q[10] - q[7], q[11] - q[8]).normalize(); _y.set(q[6] - q[12], q[7] - q[13], q[8] - q[14]).normalize(); _z.crossVectors(_x, _y).normalize(); _y.crossVectors(_z, _x)
      _m.makeBasis(_x, _y, _z).setPosition((q[6] + q[9] + q[12] + q[15]) / 4, (q[7] + q[10] + q[13] + q[16]) / 4 - 0.02, (q[8] + q[11] + q[14] + q[17]) / 4); R.put(id, _m)
    },
    hit(a, b) {
      const q = s.p, cx = (q[6] + q[15]) / 2, cy = (q[7] + q[16]) / 2, cz = (q[8] + q[17]) / 2
      if (passes(a, b, cx, cy, cz) > 0.45) return
      for (let i = 2; i < 6; i++) s.push(i, _d.x * (i > 3 ? 2.8 : 1.2), 0.2, _d.z * (i > 3 ? 2.8 : 1.2))
      g.audio?.play('metal', { pos: { x: cx, y: cy, z: cz }, size: 0.3 })
    },
    blow(x, y, z) { for (let i = 2; i < 6; i++) s.push(i, x * 1.4, y, z * 1.4) },
  }
}

// ---- a moored boat: a line from the bow and one from the stern to the nearest quay
function moor(R, v) {
  const g = R.game, W = g.world, M = { v, at: [v.pos.x, v.pos.z], tied: true, lines: [], kind: 'moor', x: v.pos.x, y: 1, z: v.pos.z, r: v.halfLen + 6, far: 110 }
  const w = v.def.bodyWidth / 2, deck = (v.def.deck ?? 0.6) + (v.def.mass > 4000 ? 0.62 : 0.35), spot = new THREE.Vector3()
  // nothing between the cleat and the post
  const clear = (q, z) => { _p.set(q.s * w * 0.6, deck, z).applyAxisAngle(_y.set(0, 1, 0), v.yaw).add(v.pos); _q.set(q.x - _p.x, q.y + 0.42 - _p.y, q.z - _p.z); const l = _q.length(), a = W.raycast(_p, _q.multiplyScalar(1 / l), l, _far); return !a || a.distance > l - 0.3 }
  const quay = (z, sides) => {
    for (let o = 0.5; o < 5.5; o += 0.5) for (const s of sides) {
      spot.set(s * (w + o), 0, z).applyAxisAngle(_y.set(0, 1, 0), v.yaw).add(v.pos)
      const f = W.ground(spot.x, spot.z, 4.5, 4.4, _hit)
      if (!f || f.y < 0.25 || f.y > 3.6 || f.normal.y < 0.8) continue
      // back to the edge, then just in from it
      const l = [], y = f.y, at = (o) => { spot.set(s * (w + o), 0, z).applyAxisAngle(_y, v.yaw).add(v.pos); const e = W.ground(spot.x, spot.z, 4.5, 4.4, _hit); return e && Math.abs(e.y - y) < 0.15 }
      let e = o
      while (e > o - 0.5 && at(e - 0.1)) e -= 0.1
      for (const k of [e + 0.22, e, o]) if (at(k)) l.push({ x: spot.x, y, z: spot.z, s })
      const q = l.find((q) => clear(q, z * 0.8))
      if (q) return q
    }
    return null
  }
  const bow = quay(v.halfLen * 0.95, [1, -1]) || quay(v.halfLen * 0.5, [1, -1]), stern = quay(-v.halfLen * 0.95, bow ? [bow.s, -bow.s] : [1, -1]) || quay(-v.halfLen * 0.5, bow ? [bow.s, -bow.s] : [1, -1])
  for (const [q, z, k] of [[bow, v.halfLen * 0.62, 0.55], [stern, -v.halfLen * 0.86, 0.8]]) {
    if (!q) continue
    const s = rope(8, 1), cleat = [q.s * w * k, deck, z]
    s.drag = 0.8; s.floor = -0.12
    M.lines.push({ s, cleat, q })
  }
  const hold = (l) => { _p.set(...l.cleat).applyQuaternion(v.vis.quaternion).add(v.vis.position); l.s.set(7, _p.x, _p.y, _p.z) }
  const len = (l) => { const p = l.s.p; return Math.hypot(p[0] - p[21], p[1] - p[22], p[2] - p[23]) }
  M.wake = () => { for (const l of M.lines) { l.s.set(0, l.q.x, l.q.y + 0.38, l.q.z); if (M.tied) { hold(l); if (l.s.length === 1) stretch(l.s, len(l) * 1.06 + 0.12); lay(l.s) } } }
  M.move = (h, wx, wz) => { for (const l of M.lines) { if (M.tied) hold(l); l.s.step(h, wx * 0.5, wz * 0.5) } }
  M.draw = () => { for (const l of M.lines) { R.strand('cable', l.s, 0.03, HEMP); _m.identity().setPosition(l.q.x, l.q.y, l.q.z); R.put('bollard', _m) } }
  // somebody sails away: the lines fall off the boat and hang from the quay
  M.off = () => { M.tied = false; M.v = null; for (const l of M.lines) l.s.w[7] = 1; M.until = g.time + 90 }
  return M
}
