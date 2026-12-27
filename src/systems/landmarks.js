// Big things that belong to one place: the yacht off Ocean Beach, aircraft and tanks that stand, and the vehicles that wait
// at the airport, in the yards and at sea. Standing things are drawn by everybody and cost nothing until somebody
// comes near; the host parks the vehicles. A model that does not arrive is simply not there.
import * as THREE from 'three'
import { ensureVehicle, vehicleReady, createCarVisual, disposeCarVisual, setCarLod, setCarLights, allVehiclesReady, getCarDef } from '../vehicles/CarModels.js'

const PI = Math.PI, _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1)
// id, place, direction; far: from how far away it shows; sea: floats; up: on a pillar of that height; solid: has a shape to walk on
const THINGS = [
  { id: 'yacht', x: 1345, z: 610, yaw: 0.12, far: 1100, sea: true, solid: true },
  { id: 'surveyor', x: -1055, z: 850, yaw: 2.5, far: 620 },
  { id: 'talonjet', x: -1330, z: 204, yaw: -0.7, far: 520, up: 4.2 },
  { id: 'talonjet', x: -1185, z: 200, yaw: 1.9, far: 520, up: 0.85 },
  { id: 'armadillo', x: -1386, z: 200, yaw: 0.35, far: 320 },
  { id: 'armadillo', x: -1375, z: 200, yaw: 0.35, far: 320 },
]
// what waits where, and how often it is there
const PARKED = [
  ['kestrelair', -1175, 792, 0.4, 1], ['kestrelair', -1158, 800, 0.4, 0.8], ['kestrelair', -1290, 1010, 0, 0.6],
  ['colossus', -899, -300, 0, 1], ['camel', -890.8, -331.8, 0.1, 1], ['scraper', -866.6, -301.4, 1.57, 0.8], ['grader', -894, -354, 3.17, 0.9], ['shovel', -880, -372, -0.5, 1], ['terrier', -862, -350, 1.2, 1], ['mole', -858, -384, 2.2, 0.9], ['barrel', -872, -384, 1, 0.7], ['burrow', -880.8, -403.8, 3.37, 0.8], ['ramhorn', -862, -322, 3, 0.7],
  ['flatbed', -700, 1120, 1.2, 1], ['backhoe', -650, 1090, 0.6, 0.8],
  ['tractor', -1268, 884, 0, 1], ['hayrick', -1268, 875.5, 0, 1], ['tractor', -1392, 1180, 2.2, 0.6],
  ['cutter', -985, 1235, 1.9, 1, 1], ['patrol', 40, 1190, 0, 1, 1],
]

export default class Landmarks {
  static id = 'landmarks'
  static order = 61

  constructor(game) { this.game = game; game.landmarks = this; this.list = THINGS.map((d, i) => ({ d, i, state: 0 })); this.spots = PARKED.map(([id, x, z, yaw, often, sea], i) => ({ id, x, z, yaw, often, sea, i, at: -1e9 })) }

  start() {
    this.stop(); this.on = true; this.wait = 0
    this.salt = Math.random()
    allVehiclesReady().then(() => { this.ready = true })
  }

  stop() { this.on = false; for (const o of this.list) this._drop(o); for (const s of this.spots) { s.v = null; s.at = -1e9 } }

  update(dt) {
    if (!this.on || !this.ready || (this.wait -= dt) > 0) return
    this.wait = 0.3
    const g = this.game, c = g.camera.position, night = g.sky?.night ?? 0
    for (const o of this.list) {
      const d = Math.hypot(o.d.x - c.x, o.d.z - c.z)
      if (o.state === 0 && d < o.d.far) this._bring(o)
      else if (o.state === 2) {
        if (d > o.d.far * 1.12) { this._drop(o); continue }
        if (!o.stands) this._stand(o)
        if (!o.vis.visible) continue
        const lod = d < 95 * g.zoom ** -0.5 ? 0 : d < 260 ? 1 : 2
        if (lod !== o.lod) { setCarLod(o.vis, lod); o.lod = lod }
        const lit = night > 0.35
        if (lit !== o.lit) { o.lit = lit; setCarLights(o.vis, { head: lit }) }
        if (!o.col && d < 190) this._solid(o)
        else if (o.col && d > 240) { for (const k of o.col) g.world.removeCollider(k); o.col = null }
      }
    }
    if (g.isHost) this._park()
  }

  async _bring(o) {
    o.state = 1
    const run = o.run = {}, id = o.d.id
    try {
      if (!(await ensureVehicle(id)) || o.run !== run) { if (o.run === run) o.state = 3; return }
      if (o.d.solid && !o.shape) { const r = await fetch(`${import.meta.env.BASE_URL}cars/${id}-solid.bin`); if (r.ok) o.shape = new Int16Array(await r.arrayBuffer()) }
      if (o.run !== run) return
      o.vis = createCarVisual(id, { color: getCarDef(id).colors[0], seed: 3 + o.i })
      o.vis.visible = false; o.lod = -1; o.lit = null; o.state = 2; o.stands = false
      this.game.scene.add(o.vis)
    } catch (e) { if (o.run === run) o.state = 3 }   // this match goes without it
  }

  // on the ground, once the ground is there; the sea is always there
  _stand(o) {
    const g = this.game, d = o.d, k = o.vis.userData.rt?.model.scale.y || 1
    let y = d.sea ? -(getCarDef(d.id).waterline ?? 0) : null
    if (y === null) { if (!g.world.ready(d.x, d.z, 12)) return; const h = g.world.ground(d.x, d.z, 60, 120, {}); if (!h) return; y = h.y }
    o.k = k; o.y = y + (d.up || 0); o.ground = y
    o.vis.position.set(d.x, o.y, d.z); o.vis.rotation.y = d.yaw
    o.vis.visible = true; o.stands = true
    if (d.up) {
      const post = o.post = new THREE.Mesh(d.up > 2 ? new THREE.BoxGeometry(1, d.up + 0.7, 2.6) : new THREE.BoxGeometry(1.6, d.up + 0.45, 5), new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }))
      post.position.set(d.x, y + (d.up + 0.5) / 2, d.z); post.rotation.y = d.yaw; post.castShadow = post.receiveShadow = true
      g.scene.add(post)
    }
  }

  _solid(o) {
    const g = this.game, d = o.d, at = _m.compose(_p.set(d.x, o.y, d.z), _q.setFromAxisAngle(UP, d.yaw), ONE), k = o.k
    o.col = []
    if (o.shape) {
      const p = new Float32Array(o.shape.length); for (let i = 0; i < p.length; i++) p[i] = o.shape[i] / 100 * k
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setIndex([...Array(p.length / 3).keys()]); geo.computeVertexNormals()
      o.col.push(g.world.addCollider(geo.applyMatrix4(at), { surf: 3 }))
      return
    }
    const def = getCarDef(d.id), blocks = def.blocks || [[def.bodyWidth / k * 0.8, 1.6, def.length / k * 0.86, 0, 1, 0]]
    for (const [w, h, l, x, y, z] of blocks) o.col.push(g.world.addCollider(new THREE.BoxGeometry(w * k, h * k, l * k).translate(x * k, y * k, z * k).applyMatrix4(at), { surf: 2 }))
    if (o.post) { o.post.updateMatrix(); o.col.push(g.world.addCollider(o.post.geometry.clone().applyMatrix4(o.post.matrix), { surf: 2 })) }
  }

  _drop(o) {
    o.run = null; o.state = 0; o.stands = false
    if (o.col) { for (const k of o.col) this.game.world.removeCollider(k); o.col = null }
    if (o.vis) { o.vis.removeFromParent(); disposeCarVisual(o.vis); o.vis = null }
    if (o.post) { o.post.removeFromParent(); o.post.geometry.dispose(); o.post.material.dispose(); o.post = null }
  }

  // one vehicle a turn, near a player and where nobody is looking; what was taken comes back after a while
  _park() {
    const g = this.game, players = g.playerList()
    for (const s of this.spots) {
      if (s.v) {
        const there = g.vehicles.byId.has(s.v.id), home = Math.hypot(s.v.pos.x - s.x, s.v.pos.z - s.z) < 14
        if (there && home) {
          // ships are seen from afar: they stay longer than the game keeps other empty vehicles, and are cleared here
          if (s.v.keep && !s.v.occupants.some(Boolean) && players.every((p) => Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 430)) { g.net?.sendVehicleRemove(s.v); g.vehicles.remove(s.v); s.v = null; s.at = -1 }
          continue
        }
        if (there) s.v.keep = false
        s.v = null; s.at = home ? -1 : g.time    // tidied away because everybody was far: it may stand there again at once
      }
      if ((s.at > 0 && g.time - s.at < 240) || ((s.i * 0.618 + this.salt) % 1) > s.often) continue
      let d = 1e9
      for (const p of players) d = Math.min(d, Math.hypot(p.pos.x - s.x, p.pos.z - s.z))
      const reach = s.sea ? 380 : 170
      if (d > reach || d < 45 && s.at > 0) continue
      let y = -1
      if (!s.sea) { if (!g.world.ready(s.x, s.z, 10)) continue; const h = g.world.ground(s.x, s.z, 40, 80, {}); if (!h) { s.at = g.time; continue } y = h.y + 0.05 }
      if (g.vehicles.list.some((v) => Math.abs(v.pos.x - s.x) + Math.abs(v.pos.z - s.z) < 7)) { s.at = g.time - 200; continue }
      if (s.at > 0 && g.traffic?.seen(s.x, y + 1.5, s.z)) continue
      if (!vehicleReady(s.id)) { if (!s.asked) { s.asked = true; ensureVehicle(s.id).then((ok) => { s.asked = false; if (!ok) s.at = 1e12 }) } continue }   // without its model it stays away
      const v = s.v = g.vehicles.spawn(s.id, s.x, y, s.z, s.yaw)
      v.fuel = 0.7; v.keep = !!s.sea
      g.net?.sendVehicleSpawn(v)
      return
    }
  }

  stats() { return { things: this.list.map((o) => [o.d.id, o.state, o.lod ?? null, !!o.col]), parked: this.spots.filter((s) => s.v).map((s) => s.id) } }
}
