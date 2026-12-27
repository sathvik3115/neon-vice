// The building sites: always in the same place, the same on every machine. The host puts people and machines on them
// while a player is near.
import { operate, machineFor } from './operator.js'
import * as THREE from 'three'
import { pushBox } from '../streetlife.js'
import { everyVehicleReady } from '../../vehicles/CarModels.js'
import { SITES, SHIFT } from './data.js'
import { Yard, GATE } from './build.js'
import { signMaterial } from './signs.js'
import { CREW, Worker } from './crew.js'

const NEAR = 105, AWAY = 135, MACHINE = 165
const R = Math.random

export function boxes(list) {
  const out = []
  for (const [b, x, y, z, s, c] of list) pushBox(out, b, x, y, z, s, c)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  g.setIndex([...Array(out.length / 3).keys()])
  return g
}

export class Sites {
  constructor(works) { this.w = works; this.game = works.game; this.list = null; this.ready = false }

  // Runs before the match: the lots become no-go areas for walkers, paths and street furniture.
  prepare(grid) {
    const nav = this.game.nav
    this.list = SITES.map((def) => {
      const th = def.yaw + Math.PI / 2, s = Math.sin(th), c = Math.cos(th)
      const S = { def, th, s, c, P: (x, z) => ({ x: def.x + x * c + z * s, z: def.z - x * s + z * c }), crew: [], cars: [], posts: [] }
      let y = -1e9
      const lo = []
      for (let a = -def.w / 2; a <= def.w / 2; a += 2) for (let b = -def.d / 2; b <= def.d / 2; b += 2) { const p = S.P(a, b), h = nav.heightAt(p.x, p.z); if (h !== null) { y = Math.max(y, h); lo.push(h) } }
      S.y = y + 0.05; S.low = Math.min(...lo)
      // no walking through the fence; inside only the crew knows its way
      const X = def.w / 2, Z = def.d / 2
      for (let a = -X - 0.5; a <= X + 0.5; a += 0.9) for (let b = -Z - 0.5; b <= Z + 0.5; b += 0.9) {
        const p = S.P(a, b), i = grid.idx(p.x, p.z), rim = a < -X + 1 || a > X - 1 || b < -Z + 1 || (b > Z - 1 && Math.abs(a - def.gate) > GATE / 2)
        if (i < 0) continue
        if (grid.base) grid.base[i] = 0
        if (grid.c) grid.c[i] = 0
        if (rim) nav.wall[i] = 1
      }
      return S
    })
  }

  build(S) {
    const g = this.game, { def } = S, m = new Yard(def).make(), y = S.y
    S.root = new THREE.Group()
    S.root.position.set(def.x, y, def.z); S.root.rotation.y = S.th
    S.mesh = new THREE.Mesh(m.geo, this.w.solidMat); S.mesh.name = 'site-' + def.id; S.mesh.receiveShadow = true
    S.signs = new THREE.Mesh(m.signs, signMaterial(g.quality.name === 'low')); S.signs.name = 'site-signs'
    S.root.add(S.mesh, S.signs)
    if (m.jib) { S.jib = new THREE.Mesh(m.jib.geo, this.w.solidMat); S.jib.position.set(m.jib.x, m.jib.y, m.jib.z); S.jib.name = 'site-jib'; S.load = m.jib.load; S.root.add(S.jib) }
    // the levelled ground with sloping sides
    const X = def.w / 2, Z = def.d / 2, e = 0.9, deep = y - S.low + 0.25
    const skirt = new THREE.BufferGeometry(), v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d), T = [[-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z]], B = [[-X - e, -deep, Z + e], [X + e, -deep, Z + e], [X + e, -deep, -Z - e], [-X - e, -deep, -Z - e]]
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[i], B[j], T[j], T[i]) }
    quad(T[0], T[1], T[2], T[3])
    skirt.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); skirt.computeVertexNormals()
    S.skirt = new THREE.Mesh(skirt, this.w.earthMat); S.skirt.receiveShadow = true; S.skirt.name = 'site-ground'; S.root.add(S.skirt)
    S.root.updateMatrixWorld(true)
    const floor = new THREE.BufferGeometry(); floor.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); floor.setIndex([...Array(v.length / 3).keys()]); floor.applyMatrix4(S.root.matrixWorld)
    S.geo = [floor, boxes(m.solids.map(([w, h, d, x, yy, z, ry]) => { const p = S.P(x, z); return [[w, h, d, 0, 0, 0], p.x, y + yy, p.z, Math.sin(S.th + ry), Math.cos(S.th + ry)] }))]
    const W = (p) => ({ ...S.P(p.x, p.z), y: y + (p.y || 0), yaw: S.th + (p.yaw || 0) })
    S.lampList = m.lamps.map(l => ({ ...l, ...W(l) }))
    S.posts = m.posts.map(p => ({ act: p.act, ...W(p), via: p.via && S.P(p.via[0], p.via[1]), climb: p.climb && { ...S.P(p.climb.x, p.climb.z), y, on: 1 }, by: null }))
    S.spots = m.spots.map(p => ({ id: machineFor(p.id, S.def.id), raise: p.raise, out: p.out, ...W(p) }))
    S.bay = W({ ...m.bay, yaw: Math.PI }); S.gate = W(m.gate); S.out = [S.P(m.gate.x, def.d / 2 - 2), S.P(m.gate.x, def.d / 2 + 1.6), S.P(m.gate.x - 6, def.d / 2 + 2.4)]
    S.r = Math.hypot(def.w, def.d) / 2
  }

  start() {
    const g = this.game
    if (!this.list) return
    this.t = 0; this.cars = false
    everyVehicleReady().then(() => { this.cars = true })
    for (const S of this.list) {
      if (!S.root) this.build(S)
      g.scene.add(S.root)
      S.solid = [g.world.addCollider(S.geo[0], { surf: 5 }), g.world.addCollider(S.geo[1], { surf: 2 })]
      for (const l of S.lampList) this.w.lamps.add(S, { ...l })
      S.crew = []; S.cars = []; S.wait = 0; S.full = false
      for (const p of S.posts) p.by = null
    }
    this.ready = true
  }
  stop() {
    if (!this.list || !this.ready) return
    this.ready = false
    for (const S of this.list) { S.root.removeFromParent(); for (const c of S.solid) this.game.world.removeCollider(c); S.crew = []; S.cars = [] }
  }

  at(x, z, pad = 0) { if (this.list) for (const S of this.list) { const dx = x - S.def.x, dz = z - S.def.z, a = dx * S.c - dz * S.s, b = dx * S.s + dz * S.c; if (Math.abs(a) < S.def.w / 2 + pad && Math.abs(b) < S.def.d / 2 + pad) return S } return null }

  update(dt) {
    if (!this.ready) return
    const g = this.game, cam = g.camera.position, far = 430 * (g.quality.small || 1), h = g.sky.hour, day = h >= SHIFT[0] && h < SHIFT[1]
    for (const S of this.list) {
      const d = Math.hypot(S.def.x - cam.x, S.def.z - cam.z)
      S.root.visible = d < far
      S.signs.visible = d < 170
      S.mesh.castShadow = d < 75
      // the crane swings through the working day and stands with the wind at night
      if (S.jib && S.root.visible) { const want = day ? 0.5 + Math.sin(h * 9) * 0.55 : 0.9; S.turn = S.turn === undefined ? want : S.turn + Math.max(-0.09 * dt, Math.min(0.09 * dt, want - S.turn)); S.jib.rotation.y = S.turn }
    }
    this.t += dt
    if (!g.isHost || (this.tick = (this.tick || 0) - dt) > 0) return
    this.tick = 0.25
    for (const S of this.list) this.host(S, day)
  }

  host(S, day) {
    const g = this.game
    let d = 1e9
    for (const p of g.playerList()) d = Math.min(d, Math.hypot(p.pos.x - S.def.x, p.pos.z - S.def.z))
    S.dist = d
    // ---- people
    for (let i = S.crew.length - 1; i >= 0; i--) { const w = S.crew[i]; if (w.gone || !w.alive) { w.release(); S.crew.splice(i, 1); if (!w.left) S.wait = 40 } }
    if (d > AWAY) { for (const w of S.crew) w.remove(); S.crew.length = 0; S.full = false } else if (!day) {
      // one after the other they put down their tools
      if (S.crew.length && (S.wait -= 0.25) <= 0) { const w = S.crew.find(w => !w.left); if (w) { w.leave(); S.wait = 1 + R() * 3 } }
      S.full = false
    } else if (d < NEAR && (S.wait -= 0.25) <= 0 && !S.panic) {
      const most = Math.min(S.posts.length, { low: 3, medium: 5 }[g.quality.name] ?? 6)
      if (S.crew.length < most && g.room('sites', 4)) {
        const free = S.posts.filter(p => !p.by), up = S.crew.filter(w => w.up).length, l = free.filter(p => (up < 2 ? p.climb : false)), q = l.length && R() < 0.6 ? l : free.filter(p => !p.climb)
        const p = q[Math.floor(R() * q.length)]
        if (p) {
          const see = S.full && this.w.seen(p.x, p.y + 1.4, p.z)
          if (!see) { S.crew.push(new Worker(g, CREW, this.n = (this.n || 0) + 1, S.posts, p, S.out)); S.wait = S.full ? 3 : 0.25 } else S.wait = 2
        }
      } else S.full = true
    }
    // ---- machines
    if (!this.cars) return
    for (const p of S.spots) {
      const v = p.v
      if (v && !p.raise) operate(g, v, day && !S.panic, d)
      if (v && (!g.vehicles.byId.has(v.id) || Math.hypot(v.pos.x - p.x, v.pos.z - p.z) > 9)) { p.v = null; p.again = g.time + 240; this.w.pose(v, null) }
      if (p.v && d > 270 && !p.v.occupants.some(Boolean)) { this.w.dismiss(p.v); p.v = null }
      if (p.v || d > MACHINE || g.time < (p.again || 0) || (this.t > 4 && this.w.seen(p.x, p.y + 1.5, p.z))) continue
      if (g.vehicles.list.some(o => Math.abs(o.pos.x - p.x) + Math.abs(o.pos.z - p.z) < 6)) continue
      const n = p.v = g.vehicles.spawn(p.id, p.x, p.y + 0.05, p.z, p.yaw)
      n.fuel = 0.7; n.works = true
      g.net?.sendVehicleSpawn(n)
      if (p.raise) this.w.pose(n, { up: p.raise, out: p.out || 0 })
      return
    }
  }

}
