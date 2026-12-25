// Building sites, road works, city crews and the lorries that go with them. The host decides what stands where; guests
// are told and build the same things from the same data. `game.roadworks` is what other systems may ask.
import * as THREE from 'three'
import { walkGrid } from './peds/grid.js'
import { Lamps } from './roadworks/lamps.js'
import { Sites } from './roadworks/sites.js'
import { Works } from './roadworks/works.js'
import { Fleet } from './roadworks/fleet.js'
import { redress, wardrobe } from './roadworks/crew.js'
import './roadworks/strings.js'

const _p = new THREE.Vector3()

export default class RoadWorks {
  static id = 'roadworks'
  static order = 42

  constructor(game) {
    this.game = game
    game.roadworks = this
    this.glow = { value: 0 }
    const glow = (s) => { s.uniforms.uGlow = this.glow; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uGlow;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * uGlow;') }
    this.solidMat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.solidMat.onBeforeCompile = glow
    this.earthMat = new THREE.MeshLambertMaterial({ color: 0x9c8260 }); this.earthMat.onBeforeCompile = glow
    this.lamps = new Lamps(game)
    this.sites = new Sites(this)
    this.works = new Works(this)
    this.fleet = new Fleet(this)
    this.poses = new Map()
    this.ms = 0
  }

  async init() {
    this.game.save?.register('roadworks', { get: () => this.works.keep(), set: (d) => this.works.resume(d) })
    const g = walkGrid(this.game)
    await Promise.all([g.building, wardrobe()])
    this.sites.prepare(g)
    this.grid = g
    if (this.on) this.sites.start()   // the match may begin before the walkers' map is done
  }

  start() {
    this.stop()
    this.on = true
    this.lamps.start()
    this.sites.start(); this.works.start(); this.fleet.start()
  }

  stop() {
    if (!this.on) return
    this.on = false
    this.fleet.stop(); this.works.stop(); this.sites.stop(); this.lamps.stop()
    this.poses.clear()
  }

  // ---- shared by the parts -------------------------------------------------------------------
  seen(x, y, z) { return !!this.game.traffic?.seen(x, y, z) }
  send(m) { if (this.game.isHost) this.game.sysSend('roadworks', m) }
  nearest(x, z) { let d = 1e9; for (const p of this.game.playerList()) d = Math.min(d, Math.hypot(p.pos.x - x, p.pos.z - z)); return d }
  dismiss(v) { const g = this.game; if (!g.vehicles.byId.has(v.id)) return; this.pose(v, null); if (v.ai) { g.traffic.remove(v.ai); return } g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }

  // how a machine holds its boom: { up: radians, out: metres, turn: radians }, or null for at rest. Everybody sees it.
  pose(v, pose, told = false) {
    if (pose) this.poses.set(v.id, { ...pose, now: this.poses.get(v.id)?.now || { up: 0, out: 0, turn: 0 } }); else if (this.poses.has(v.id)) this.poses.get(v.id).end = true
    if (!told && this.game.isHost) this.game.sysSend('roadworks', { k: 'pose', v: v.id, p: pose })
  }
  _poses(dt) {
    for (const [id, p] of this.poses) {
      const v = this.game.vehicles.byId.get(id)
      if (!v) { if (this.game.isHost) this.send({ k: 'pose', v: id, p: null }); if (this.game.isHost || p.end) this.poses.delete(id); continue }
      const N = v.vis?.userData.nodes, D = v.def
      if (!N?.boom || !N.tele) continue
      const up = p.end ? 0 : p.up, out = p.end ? 0 : p.out || 0, turn = p.end ? 0 : p.turn || 0, n = p.now
      // nobody saw it start: it simply stands there; otherwise it moves at a machine's pace
      const k = p.fresh === undefined && (p.fresh = this.far(v)) ? 1 : Math.min(1, dt * 0.8)
      if (Math.abs(n.up - up) + Math.abs(n.out - out) + Math.abs(n.turn - turn) < 0.002) { if (p.end) this.poses.delete(id); if (p.vis === v.vis && n.set) continue; n.set = true } else n.set = false
      p.vis = v.vis
      n.up += (up - n.up) * k; n.out += (out - n.out) * k; n.turn += (turn - n.turn) * k
      N.boom.rotation.order = 'YXZ'; N.boom.rotation.set(n.up, n.turn, 0)
      const z = N.tele.userData.z0 ??= N.tele.position.z
      N.tele.position.z = z + n.out
      if (N.basket) N.basket.rotation.x = -n.up
    }
  }

  far(v) { const c = this.game.camera.position; return Math.hypot(v.pos.x - c.x, v.pos.z - c.z) > 60 || !this.seen(v.pos.x, v.pos.y + 2, v.pos.z) }

  // drums and brushes turn while they work
  _spin(dt) {
    const c = this.game.camera.position
    for (const v of this.game.vehicles.list) {
      if (v.carId !== 'tumbler' && v.carId !== 'whisk') continue
      if (!(Math.abs(v.pos.x - c.x) + Math.abs(v.pos.z - c.z) < 130) || v.wrecked || !v.vis) continue
      const N = v.vis.userData.nodes
      if (N.drum && (v.occupants.some(Boolean) || v.signal)) N.drum.rotation.z += dt * 1.3
      if (N.brush_l && Math.abs(v.speed) > 0.4) { N.brush_l.rotation.y -= dt * 7; if (N.brush_r) N.brush_r.rotation.y += dt * 7 }
    }
  }

  onNet(from, m) {
    const g = this.game
    if (g.isHost) return
    if (this.works.hear(m)) return
    if (m.k === 'pose') { const v = g.vehicles.byId.get(m.v); this.pose(v || { id: m.v }, m.p, true) }
  }

  update(dt) {
    if (!this.on) return
    const t0 = performance.now(), g = this.game
    this.glow.value = g.sky.night * 0.2
    this.sites.update(dt)
    this.works.update(dt)
    this.fleet.update(dt)
    this._poses(dt)
    this._spin(dt)
    this.lamps.update(dt)
    if (!g.isHost && (this.dressT = (this.dressT || 0) - dt) <= 0) { this.dressT = 0.4; for (const n of g.npcs.list) if (!n._dressed && n.lookKind) { redress(g, n); if (n._dressed) break } }
    const ms = performance.now() - t0
    this.last = ms; this.ms += (ms - this.ms) * 0.02
  }

  // for somebody who joins later
  snapshot() { return { works: this.works.snapshot(), poses: [...this.poses].filter(([, p]) => !p.end).map(([id, p]) => [id, { up: p.up, out: p.out, turn: p.turn }]) } }
  restore(s) {
    if (!s) return
    for (const w of s.works?.list || []) { const W = this.works.open(w, true); if (W) { W.phase = w.p; W.c.phase = w.p } }
    for (const [id, p] of s.poses || []) this.pose({ id }, p, true)
  }

  stats() { return { ms: +this.ms.toFixed(3), works: [...this.works.list.values()].map(W => [W.id, W.kind, W.mode, Math.round(W.dist ?? -1), W.phase]), fleet: this.fleet.stats(), sites: (this.sites.list || []).map(S => ({ id: S.def.id, crew: S.crew.length, machines: S.spots?.filter(p => p.v).length })) } }
}
