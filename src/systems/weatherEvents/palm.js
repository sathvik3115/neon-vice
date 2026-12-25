// A palm that did not survive the wind lies across both halves of a road. Two people stop the traffic, a crew comes with
// a van, saws the trunk up from the crown down and drives off again.
import * as THREE from 'three'
import { Build } from '../streetlife/build.js'
import { Scene } from '../events/kit.js'
import { Happening, R, flat } from './base.js'

const LONG = 13, PARTS = 6, WAIT = 26, SAW = 34
const _p = new THREE.Vector3(), _o = {}
let shape = null

// lies along +X with the root at the origin; parts in the order they are cut
function palm() {
  if (shape) return shape
  const at = [0], all = []
  const add = (b) => { const g = b.done(); all.push(g); at.push(at[at.length - 1] + g.attributes.position.count) }
  const crown = new Build()
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * Math.PI * 2, up = Math.sin(a), side = Math.cos(a), len = 2.6 + (i % 3) * 0.5, c = i % 2 ? 0x3f6f2c : 0x557f36
    let p = [LONG, 0.45, 0]
    for (let k = 1; k <= 4; k++) { const u = k / 4, q = [LONG + 0.4 + len * (0.35 + 0.4 * (i % 2)) * u, Math.max(0.05, 0.45 + (0.9 * up * u - 1.3 * u * u) * 1.1 + 0.1), side * len * u], w = 0.42 * (1 - u * 0.75); crown.tri([p[0], p[1], p[2] - w], [p[0] + 0.1, p[1], p[2] + w], q, c); crown.tri([q[0], q[1] - 0.1, q[2] - w * 0.8], [q[0], q[1] - 0.1, q[2] + w * 0.8], p, c); p = q }
  }
  crown.ball(0.34, 0x6b5a32, LONG, 0.42, 0, 1.2, 0.8, 1, 6)
  add(crown)
  for (let k = PARTS - 2; k >= 0; k--) {
    const b = new Build(), l = LONG / (PARTS - 1)
    for (let j = 0; j < 3; j++) { const x = (k + (j + 0.5) / 3) * l, r = 0.29 - x * 0.007; b.cyl(r, r + 0.035, l / 3, j % 2 ? 0x8b7a5a : 0x7a6a4c, x, 0.3 + Math.sin(x * 0.24) * 0.1, 0, 9, 0, 0, Math.PI / 2) }
    if (!k) for (let j = 0; j < 9; j++) { const a = j / 9 * 6.283; b.cyl(0.02, 0.09, 1, 0x5a4630, -0.35, 0.3 + Math.sin(a) * 0.3, Math.cos(a) * 0.35, 4, Math.cos(a) * 0.7, 0, 1.2 + Math.sin(a) * 0.5) }
    add(b)
  }
  const g = new THREE.BufferGeometry(), n = at[at.length - 1]
  for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3]]) { const a = new Float32Array(n * s); all.forEach((q, i) => a.set(q.attributes[k].array, at[i] * s)); g.setAttribute(k, new THREE.BufferAttribute(a, s)) }
  g.computeBoundingSphere()
  return (shape = { g, at })
}

class Crew extends Scene {
  constructor(game, ev) { super({ game, told() {} }, 'palmCrew', ev.id); this.ev = ev; const a = ev.data.at; this.pos = { x: a.x, y: a.y, z: a.z } }
  put(along, side) { const a = this.ev.data.at, s = Math.sin(a.yaw), c = Math.cos(a.yaw); return { x: a.x + s * along + c * side, z: a.z + c * along - s * side } }
  stand(kind, along, side, acts) { const p = this.put(along, side), y = this.ev.data.at.yaw + (along > 0 ? 0 : Math.PI), a = this.person(kind, p.x, p.z, y); a.post = { ...p, yaw: y, acts }; return a }
  keep() { for (const a of this.people) if (a.post && this.calm(a) && a.ped?.task?.id !== 'scene') this.act(a, { x: a.post.x, z: a.post.z, yaw: a.post.yaw, acts: a.post.acts() }) }
}

export class Palm extends Happening {
  // a straight piece of an ordinary street that nobody is looking at
  static plan(sys, near, given) {
    const g = sys.game, L = g.roads?.lanes
    if (!L) return null
    const l = []
    for (const a of L) if (!a.turn && !a.dead && a.limit <= 17 && a.length > 70 && a.right < 0 && a.left < 0) for (let s = 28; s < a.length - 34; s += 9) {
      const p = g.roads.pointAt(a, s, _o), d = Math.hypot(p.x - near.x, p.z - near.z)
      if (d > (given ? 0 : 55) && d < (given ? 70 : 230)) l.push([d, a, s])
    }
    for (let k = 0; k < 24 && l.length; k++) {
      const [, a, s] = l.splice(given ? l.reduce((m, q, i) => (q[0] < l[m][0] ? i : m), 0) : Math.floor(R() * l.length), 1)[0], p = g.roads.pointAt(a, s, {}), q = g.roads.pointAt(a, s + 8, {})
      if (Math.abs(Math.sin(q.yaw - p.yaw)) > 0.06 || (!given && g.traffic?.seen?.(p.x, p.y + 1, p.z))) continue
      if (g.vehicles.list.some((v) => flat(v.pos, p) < 9)) continue
      return { lane: a.id, s: Math.round(s), at: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(3) } }
    }
    return null
  }

  show() {
    const g = this.game, a = this.data.at, S = palm()
    this.mesh = new THREE.Mesh(S.g.clone(), (Palm.mat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })))
    this.mesh.name = 'fallen-palm'
    // the root lies beyond the right hand kerb, the crown on the other side
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), y = a.y + 0.04
    this.mesh.position.set(a.x - c * 4.5, y, a.z + s * 4.5)
    this.mesh.rotation.y = a.yaw
    this.mesh.castShadow = true
    g.scene.add(this.mesh)
    this.cut = 0
    this.solid = []
    for (let k = 0; k < PARTS - 1; k++) { const l = LONG / (PARTS - 1), b = new THREE.BoxGeometry(l, 0.62, 0.55).translate((k + 0.5) * l, 0.31, 0); this.mesh.updateMatrixWorld(); b.applyMatrix4(this.mesh.matrixWorld); this.solid.push(g.world.addCollider(b)) }
    if (this.t < 3) { g.audio?.play('crashHeavy', { pos: this.mesh.position, volume: 0.7 }); g.audio?.play('wood', { pos: this.mesh.position }) }
  }

  // parts that are still there
  _saw(n) {
    if (n <= this.cut) return
    const S = palm(), g = this.game
    this.cut = Math.min(PARTS, n)
    this.mesh.geometry.setDrawRange(S.at[this.cut], S.at[PARTS] - S.at[this.cut])
    while (this.solid.length > PARTS - this.cut) { const c = this.solid.pop(); g.world.removeCollider(c); c.geometry.dispose() }
    g.audio?.play('wood', { pos: this.mesh.position, volume: 0.9 })
  }

  frame(dt) {
    if (this.phase !== 'saw') return
    const g = this.game
    this._saw(Math.floor(this.pt / SAW * PARTS))
    if (this.cut >= PARTS || !(flat(g.camera.position, this.data.at) < 90)) return
    // sawdust where the next cut is made
    if (!this.snd?.playing) this.snd = g.audio?.play('chainsaw', { loop: true, pos: this.mesh.position, volume: 0.8 })
    this.mesh.localToWorld(_p.set(Math.max(0.5, LONG * (1 - this.cut / (PARTS - 1))), 0.4, 0))
    if (this.pt % 3 < 2.2 && R() < dt * 34) g.fx.particle(_p.x, _p.y, _p.z, (R() - 0.5) * 2.4, 1 + R() * 1.6, (R() - 0.5) * 2.4, 0.6, 0.09, 0xd9bd86, 0.9, 7)
  }

  host(dt) {
    const g = this.game
    if (!this.crew) {
      if (!g.npcs.crowd?.grid?.ready) return
      const C = this.crew = new Crew(g, this), stop = () => [['handsup', 6], ['point', 3], ['handsup', 5], ['phone', 6]]
      // on both sides, in the lane that comes towards the tree
      const w = this.lane = 2.1
      C.stand('labourer', -5.2, 0, stop); C.stand('local', 5.2, w * 2.2, stop)
      this.tickT = 1
      // both directions wait until the road is clear
      const W = g.traffic?.closures?.add?.({ id: this.id, lane: this.data.lane, s0: this.data.s - 3, s1: this.data.s + 3 })
      if (W) W.phase = -1
      g.events.emit('roadClosed', { why: 'palm', lanes: [this.data.lane], on: true })
    }
    const C = this.crew
    if ((this.tickT -= dt) > 0) return
    this.tickT = 0.7
    C.keep()
    if (this.phase === 'start' && this.t > WAIT) {
      if (!this.van && g.carsReady) {
        const p = C.put(-9.5, 0)
        if (!g.vehicles.list.some((v) => flat(v.pos, p) < 5.5) || this.t > WAIT + 14) {
          this.van = C.car('hauler', { x: p.x, y: this.data.at.y + 0.3, z: p.z, yaw: this.data.at.yaw, color: 0xffb11a }); this.van.signal = 3
          for (const [i, s] of [[0, -1.7], [1, 1.9], [2, 4]]) C.stand('labourer', i === 1 ? 1.4 : -1.5, s, () => (i === 2 ? [['point', 3], ['talk', 6], ['watch', 4]] : [['sweep', 9 + R() * 5], ['point', 2], ['sweep', 8]]))
        }
      }
      if (this.van || this.t > WAIT + 20) this.sys.turn(this, 'saw')
    }
    if (this.phase === 'saw' && this.pt > SAW + 4) {
      this.sys.turn(this, 'done')
      const men = C.people.filter((a) => a.post && C.calm(a)), d = men.find((a) => a.lookKind === 'labourer')
      for (const a of men) { a.post = null; if (a !== d) C.free(a) }
      this._open()
      if (d && this.van) C.goDrive(d, this.van)
    }
    // the queue behind the van waits for the van, so it does not wait for the queue
    if (this.phase === 'done' && this.van?.ai?.man?.clear) this.van.ai.man.clear = null
    if (this.phase === 'done' && this.pt > 16) this.over = true
  }
  _open() { const g = this.game; if (this.opened || !g.isHost) return; this.opened = true; g.traffic?.closures?.remove?.(this.id); g.events.emit('roadClosed', { why: 'palm', lanes: [this.data.lane], on: false }) }
  turned() { if (this.phase === 'done') this._saw(PARTS) }

  end() {
    const g = this.game
    this.snd?.stop?.()
    if (this.mesh) { g.scene.remove(this.mesh); this.mesh.geometry.dispose() }
    for (const c of this.solid || []) { g.world.removeCollider(c); c.geometry.dispose() }
    this.solid = []; this.mesh = null
    const C = this.crew
    if (C) {
      this._open(); C.end(); this.crew = null
      // the van drives off with its driver; left behind it goes when nobody looks
      const v = this.van
      if (v && !v.ai && !v.occupants.some(Boolean)) this.sys.later.push(v)
    }
  }
}
