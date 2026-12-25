// Weather that colours a whole part of a day: the heat wave, a morning in the fog, the evening of the hurricane.
import * as THREE from 'three'
import { Build } from '../streetlife/build.js'
import { Scene } from '../events/kit.js'
import { Happening, R, flat, smooth } from './base.js'

const within = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
const BEACH = (p) => p.x > 640 && p.z > 560 && p.z < 1400
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)

// the usual crowd is full already, so the hot day brings bathers of its own: one towel or lounger at a time, out of sight
const BATHERS = { low: 5, medium: 9 }
class Bathers extends Scene {
  constructor(game, id) { super({ game, told() {} }, 'bathers', id); this.wait = 0; this.on = [] }
  update(dt, open) {
    const g = this.game, C = this.crowd
    if ((this.wait -= dt) > 0 || !C?.grid?.ready) return
    this.wait = 0.35
    const l = g.playerList(), close = (p, r) => l.some((q) => flat(q.pos, p) < r)
    for (let i = this.on.length - 1; i >= 0; i--) {
      const { a, s } = this.on[i], ok = this.calm(a) && !s.gone
      if (ok && close(a.pos, 125)) { if (a.ped?.task?.id !== 'scene' && !(s.by && s.by !== a.id)) this._rest(a, s); continue }
      this.on.splice(i, 1); this.people.splice(this.people.indexOf(a), 1); this.free(a)
      if (ok && !C.seen(a.pos.x, a.pos.y + 1, a.pos.z)) g.npcs.remove(a)
    }
    if (!open || this.on.length >= (BATHERS[g.quality.name] ?? 14)) return
    const S = g.streetlife?.slots || []
    for (let k = 0; k < 24 && S.length; k++) {
      const s = S[Math.floor(R() * S.length)]
      if ((s.use !== 'sun' && s.use !== 'sand') || s.by || s.gone || !close(s, 95) || close(s, 14) || C.seen(s.x, s.y + 1, s.z) || C.taken(s.x, s.z, 0.8)) continue
      const a = this.person(R() < 0.8 ? 'beachgoer' : 'tourist', s.fx, s.fz, s.yaw, s.y)
      this.on.push({ a, s }); this._rest(a, s)
      return
    }
  }
  _rest(a, s) { s.by = a.id; this.act(a, { x: s.x, z: s.z, y: s.y, yaw: s.yaw, sit: s.sit, slot: s, acts: [[null, 60 + R() * 60]] }) }
  leave() { for (const a of this.people) this.free(a); this.people.length = this.on.length = 0 }
}

export class Heat extends Happening {
  static plan(_, __, given, o) { return { until: o?.until ?? 20, cal: !!o?.cal } }
  show() { this.air = 0 }
  host(dt) {
    const g = this.game, W = g.weather, h = g.sky.hour
    if (!this.set) { this.set = true; W.set('clear', { seconds: 30 }); this.askT = 6 }
    const noon = within(h, 11, 16.5)
    g.seasons?.crowd('heat', BEACH(g.player.pos) ? 1.55 : noon ? 0.5 : 0.85)
    ;(this.beach ??= new Bathers(g, this.id)).update(dt, within(h, 10, 18.5))
    // an old radiator gives up
    if ((this.askT -= dt) <= 0) {
      this.askT = 14 + R() * 16
      const l = (g.traffic?.agents || []).filter((a) => a.npc && a.state === 'drive' && !a.lane.turn && a.v.kind !== 'bike' && a.v.pos.distanceTo(g.player.pos) < 90)
      if (l.length && g.weather.heat > 0.5) this.sys.stalls.add(l[Math.floor(R() * l.length)], 'heat', 20 + R() * 12)
    }
    if (!within(h, 7, this.data.until)) this.over = true
  }
  // the air shivers over the hot road in front of the camera
  frame(dt) {
    const g = this.game, h = g.sky.hour, want = smooth(8, 11.5, h) * (1 - smooth(17, 20, h))
    g.weather.heat += Math.sign(want - g.weather.heat) * Math.min(Math.abs(want - g.weather.heat), dt * 0.08)
    if (g.weather.heat < 0.4 || g.quality.name === 'low' || (this.air += dt) < 0.12 || g.interiors?.current) return
    this.air = 0
    const c = g.camera.position, a = g.cam.yaw + Math.PI + (R() - 0.5) * 1.1, d = 22 + R() * 45, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = g.nav.heightAt(x, z)
    if (y !== null && Math.abs(y - c.y) < 8) g.fx.particle(x, y + 0.1, z, 0, 0.5, 0, 2.2, 2.6, 0xfff2d0, 0.055 * g.weather.heat, -0.05, 0.8)
  }
  end() { const g = this.game; this.beach?.leave(); g.weather.heat = 0; g.seasons?.crowd('heat', 1); if (g.isHost && this.set) g.weather.release() }
}

export class Mist extends Happening {
  static plan(_, __, given, o) { return { until: o?.until ?? 9 } }
  host() {
    const g = this.game
    if (!this.set) { this.set = true; g.weather.set('fog', { seconds: 45 }); this.sys.pace.set(this.id, () => 0.62); g.seasons?.crowd('fog', 0.75) }
    if (!within(g.sky.hour, 3, this.data.until)) this.over = true
  }
  end() { this.sys.pace.set(this.id, null); this.game.seasons?.crowd('fog', 1); if (this.game.isHost && this.set) { this.game.weather.set('cloudy', { seconds: 60, hold: false }) } }
}

const OPEN = new Set(['bank', 'bar', 'cafe', 'clothes', 'diner', 'garage', 'gunshop', 'gym', 'nightclub', 'office', 'supermarket'])
export class Hurricane extends Happening {
  static plan(_, __, given, o) { return { until: o?.until ?? 22, cal: !!o?.cal } }
  show() {
    const g = this.game, l = (g.interiors?.list || []).filter((p) => OPEN.has(p.type))
    this.leaf = 0
    // boards nailed over doors and windows
    const b = new Build()
    for (let i = 0; i < 6; i++) b.box(3.9 - (i % 3) * 0.12, 0.36, 0.05, [0xb08a5a, 0x9c7748, 0xbd9a68][i % 3], (i % 2) * 0.08, 0.3 + i * 0.43, 0, 0, 0, (i % 2 ? 1 : -1) * 0.018)
    for (const x of [-1.5, 1.5]) b.box(0.14, 2.7, 0.05, 0x8a673c, x, 1.4, 0.05, 0, 0, x * 0.02)
    b.box(3, 0.16, 0.05, 0x8a673c, 0, 1.4, 0.06, 0, 0, 0.62)
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.mesh = new THREE.InstancedMesh(b.done(), this.mat, l.length)
    l.forEach((p, i) => { const [x, y, z, yaw] = p.at; this.mesh.setMatrixAt(i, _m.compose(_p.set(x + Math.sin(yaw) * 0.22, y, z + Math.cos(yaw) * 0.22), _q.setFromAxisAngle(UP, yaw), _s)) })
    this.mesh.name = 'shutters'; this.mesh.castShadow = true
    g.renderer.instances.add(g.scene, this.mesh, { far: 260 })
    this.shops = l.map((p) => p.id)
  }
  // story: the boards come off a door the running mission goes through
  _boards() {
    const S = this.game.story, off = this.shops.filter((id) => S?.needs(id)).join()
    if (!this.mesh || off === (this.off || '')) return
    this.off = off
    this.shops.forEach((id, i) => { const [x, y, z, yaw] = this.game.interiors.byId.get(id).at, k = S?.needs(id) ? 0.001 : 1; this.mesh.setMatrixAt(i, _m.compose(_p.set(x + Math.sin(yaw) * 0.22, y, z + Math.cos(yaw) * 0.22), _q.setFromAxisAngle(UP, yaw), _s.set(k, k, k))) })
    _s.set(1, 1, 1); this.mesh.instanceMatrix.needsUpdate = true
  }
  host() {
    const g = this.game, h = g.sky.hour
    if (!this.set) { this.set = true; g.weather.set('hurricane', { seconds: 40 }); this.sys.pace.set(this.id, () => 0.7); g.seasons?.crowd('hurricane', 0.12) }
    if (!within(h, 12, this.data.until)) this.over = true
  }
  frame(dt) {
    const g = this.game
    // closed here too: every machine keeps its own doors
    if ((this.shutT = (this.shutT || 0) - dt) <= 0) { this.shutT = 5; for (const id of this.shops) if (g.interiors?.current?.id !== id) g.economy?.close(id, 8); this._boards() }
    if (g.interiors?.current || !(g.weather.now.storm > 0.6) || g.story?.cinema.active /* story: nothing flies past the lens */) return
    // leaves, paper and whatever else was not tied down
    this.leaf += dt * (g.quality.name === 'low' ? 9 : 24)
    const c = g.camera.position, w = g.weather.wind, sp = Math.hypot(w.x, w.z) || 1
    while (this.leaf > 1) {
      this.leaf--
      const back = 10 + R() * 12, side = (R() - 0.5) * 26, ux = w.x / sp, uz = w.z / sp
      g.fx.particle(c.x - ux * back + uz * side, c.y - 1.4 + R() * 4, c.z - uz * back - ux * side, w.x * (0.7 + R() * 0.5), (R() - 0.35) * 3, w.z * (0.7 + R() * 0.5), 1.4, 0.13 + R() * 0.12, [0x4f7a33, 0x6b7f3a, 0xd9d4c4, 0x7a5a35][Math.floor(R() * 4)], 1, 1.2)
    }
  }
  end() {
    const g = this.game
    if (this.mesh) { g.renderer.instances.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh = null }
    this.sys.pace.set(this.id, null); g.seasons?.crowd('hurricane', 1)
    if (g.isHost && this.set) g.weather.set('rain', { seconds: 50, hold: false })
  }
}
