// Street furniture: benches, bus stops, kiosks, cafe tables, beach things. Placed from a seed on every machine
// alike, streamed in 64 m chunks, drawn instanced and solid through the world's own collision list.
// Other systems use `slots`: places where a person can sit, stand, wait or perform.
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { walkGrid } from './peds/grid.js'
import { CHUNK, placeChunk } from './streetlife/place.js'
import { SHEET, loadPack, whenPacked, loadMore } from './props/pack.js'
import { TYPES } from './streetlife/models.js'

// structures stay part of the solid world; the rest can be knocked loose, so the props solver must not see it as scenery
const STRUCT = { busstop: 1, phone: 1, kiosk: 1 }
const AWAY = 1000      // how far below the city the collision of a missing thing is parked

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _d = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const _hit = {}
const RANGE = { low: 90, medium: 135, high: 175 }

export default class StreetLife {
  static id = 'streetlife'
  static order = 40

  constructor(game) {
    this.game = game
    this.chunks = new Map()
    this.slots = []
    this.solids = []        // round obstacles for walkers: { x, z, r }
    this.version = 0
    this.on = false
    this.checkT = 0
    this.meshes = null
  }

  async init() {
    loadPack(this.game.manifest?.v).catch((e) => console.warn('[props pack]', e?.message || e))
    this.grid = walkGrid(this.game); await this.grid.building
  }

  start() {
    this.on = true
    this.checkT = 0
    if (!this.meshes) this._createMeshes()
    this.game.streetlife = this
    this.later = setTimeout(() => loadMore(this.game.manifest?.v), 6000)
  }

  stop() {
    this.on = false
    clearTimeout(this.later)
    for (const c of this.chunks.values()) this._drop(c)
    this.chunks.clear()
    this.slots.length = 0; this.solids.length = 0
    this._disposeMeshes()
    this.game.streetlife = null
  }

  _createMeshes() {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: SHEET }) // prop pack: one sheet for all
    // white parts take the tint of the item; after dark things keep a little of their own colour, like the rest of the city
    this.mat.onBeforeCompile = (s) => { s.uniforms.uGlow = this.glow; s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif ( min( color.r, min( color.g, color.b ) ) > 0.995 ) vColor *= instanceColor.rgb;\n#endif'); s.fragmentShader = 'uniform float uGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uGlow;') }
    this.glow = { value: 0 }
    this.meshes = {}
    for (const id in TYPES) {
      const mesh = new THREE.InstancedMesh(TYPES[id].make(), this.mat, TYPES[id].max)
      mesh.name = 'furniture-' + id
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.castShadow = this.game.quality.shadows > 0 && !TYPES[id].flat
      mesh.setColorAt(0, _c.set(0xffffff))
      this.game.renderer.instances.add(this.game.scene, mesh)
      this.meshes[id] = mesh
    }
    this.undress = whenPacked((names) => this._redress(names))
  }
  // the models of the prop pack came in after the match had begun
  _redress(names) {
    const I = this.game.renderer.instances
    for (const id of names) {
      const m = this.meshes?.[id]
      if (!m) continue
      I.remove(m); m.geometry.dispose(); m.geometry = TYPES[id].make(); I.add(this.game.scene, m)
    }
  }

  _disposeMeshes() {
    if (!this.meshes) return
    this.undress?.()
    for (const id in this.meshes) { const m = this.meshes[id]; this.game.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    this.mat.dispose()
    this.meshes = null
  }

  // people near any player need their benches on the host, not only what the host itself can see
  _centres() {
    const g = this.game, l = this._cen || (this._cen = [])
    l.length = 0
    l.push(g._focus || g.player.pos)
    if (g.isHost) for (const p of g.remotePlayers.values()) l.push(p.pos)
    return l
  }

  update(dt) {
    if (!this.on || !this.grid.ready) return
    this.glow.value = this.game.sky.night * 0.16
    this.checkT -= dt
    const busy = this.planning || this.raising
    if (busy || this.fresh) {
      if (!this.game.room('street')) return
      if (this.fresh) { this.fresh = false; this._refresh() } else if (this.raising) this._raise(this.raising)
      else {
        const end = performance.now() + 1
        let step
        do step = busy.work.next(); while (!step.done && performance.now() < end)
        if (step.done) { busy.plan = step.value; busy.work = this.planning = null }
      }
      return
    }
    if (this.checkT > 0 || !this.game.room('street')) return
    this.checkT = 0.12
    const range = RANGE[this.game.quality.name] || 135, cen = this._centres()
    let job = null, bd = 1e9, changed = false
    for (const f of cen) {
      const c0 = Math.floor((f.x - range) / CHUNK), c1 = Math.floor((f.x + range) / CHUNK), d0 = Math.floor((f.z - range) / CHUNK), d1 = Math.floor((f.z + range) / CHUNK)
      for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
        const k = cx * 4096 + cz, c = this.chunks.get(k)
        if (c && c.state === 2) continue
        const mx = (cx + 0.5) * CHUNK, mz = (cz + 0.5) * CHUNK, d = Math.hypot(mx - f.x, mz - f.z)
        if (d < range + 20 && d < bd && this.game.world.ready(mx, mz, CHUNK * 0.8)) { bd = d; job = { k, cx, cz, c } }
      }
    }
    this.idle = !job
    if (job) {
      // one step per visit: first the plan, then standing it on the real ground
      if (!job.c) this.chunks.set(job.k, this.planning = { key: job.k, cx: job.cx, cz: job.cz, state: 1, plan: null, work: placeChunk(this.grid, job.cx, job.cz), items: [], slots: [], solids: [], colliders: null })
      else this._raise(job.c)
      this.checkT = bd < 110 ? 0.02 : 0.12
    }
    for (const c of this.chunks.values()) {
      let near = false
      for (const f of cen) if (Math.hypot((c.cx + 0.5) * CHUNK - f.x, (c.cz + 0.5) * CHUNK - f.z) < range + 90) { near = true; break }
      if (!near || (c.state === 2 && !this.game.world.ready((c.cx + 0.5) * CHUNK, (c.cz + 0.5) * CHUNK, 8))) { this._drop(c); this.chunks.delete(c.key); changed = true }
    }
    if (changed) this._refresh()
  }

  settle() { this.checkT = 0; this.idle = false; this.update(0); return !this.on || !this.grid.ready || this.idle }

  // stand the planned items on the streamed ground, a millisecond's worth a frame; whatever does not fit is left out (the same on every machine)
  _raise(c) {
    const w = this.game.world, pos = c.pos ||= { struct: [], loose: [] }, end = performance.now() + 1
    this.raising = c
    c.next ||= 0
    while (c.next < c.plan.length) {
      if (performance.now() > end) return
      const it = c.plan[c.next++]
      const T = TYPES[it.type]
      const guess = this.game.nav.heightAt(it.x, it.z)
      if (guess === null) continue
      const g = w.ground(it.x, it.z, guess + 1.6, 3.4, _hit)
      if (!g || g.normal.y < 0.94 || Math.abs(g.y - guess) > 1.2) continue
      const y = g.y, r = Math.min(1.4, it.room * 0.75)
      let ok = true
      for (let k = 0; k < 4 && ok; k++) { const a = it.yaw + k * Math.PI / 2; const h = w.ground(it.x + Math.sin(a) * r, it.z + Math.cos(a) * r, y + 1.4, 2.6, _hit); if (!h || Math.abs(h.y - y) > (it.type === 'bench' || T.flat ? 0.22 : 0.16)) ok = false }
      for (let k = 0; k < 6 && ok; k++) { const a = it.yaw + k * Math.PI / 3; _d.set(Math.sin(a), 0, Math.cos(a)); _p.set(it.x, y + 0.9, it.z); if (w.raycast(_p, _d, r + 0.25, _hit)) ok = false }
      if (!ok) continue
      this._stand(c, it, T, y, pos)
      if (it.pair) {
        const px = it.x + Math.cos(it.yaw) * 1.25, pz = it.z - Math.sin(it.yaw) * 1.25, h = w.ground(px, pz, y + 1.4, 2.6, _hit)
        if (h && Math.abs(h.y - y) < 0.25) this._stand(c, { ...it, x: px, z: pz }, T, h.y, pos)
      }
      if (it.shade) this._stand(c, { ...it, type: 'parasol', x: it.x - Math.sin(it.yaw) * 1.2 + Math.cos(it.yaw) * 0.62, z: it.z - Math.cos(it.yaw) * 1.2 - Math.sin(it.yaw) * 0.62, bare: true }, TYPES.parasol, y, pos)
    }
    this.raising = null
    c.state = 2
    c.plan = c.pos = null
    c.colliders = {}
    for (const part in pos) {
      const p = pos[part]
      if (!p.length) continue
      const col = c.colliders[part] = solid(new Float32Array(p), 'furniture' + c.key + part)
      col.props = part === 'loose'
      col.standing = part === 'struct' // solid for people; cars meet the thing itself (props.js, physics/world.js)
      w.colliders.push(col)
    }
    this.onUp?.(c)
    this.fresh = true
  }

  _stand(c, it, T, y, pos) {
    const s = Math.sin(it.yaw), co = Math.cos(it.yaw)
    const part = STRUCT[it.type] ? 'struct' : 'loose', out = pos[part]
    const item = { type: it.type, x: it.x, y, z: it.z, yaw: it.yaw, tint: it.tint, n: c.items.length, chunk: c, part, from: out.length, len: 0, off: false, hidden: 0 }
    c.items.push(item)
    for (const b of T.boxes) pushBox(out, b, it.x, y, it.z, s, co)
    item.len = out.length - item.from
    if (T.boxes.length) c.solids.push({ x: it.x, z: it.z, r: Math.max(0.35, Math.max(...T.boxes.map(b => Math.hypot(Math.abs(b[3]) + b[0] / 2, Math.abs(b[5]) + b[2] / 2)))), item })
    if (!it.bare) T.slots.forEach(([use, lx, lz, turn, sit = null, up = 0], i) => {
      const x = it.x + lx * co + lz * s, z = it.z - lx * s + lz * co
      const yaw = it.yaw + turn
      // where to walk to before taking the place: a step in front of it
      const f = sit === 'lie' ? 0.75 : sit ? 0.85 : 0
      c.slots.push({ id: c.key + ':' + c.items.length + ':' + i, use, type: it.type, x, y: y + up, z, yaw, sit, by: null, item, fx: x + Math.sin(yaw) * f, fz: z + Math.cos(yaw) * f })
    })
  }

  _drop(c) {
    if (this.raising === c) this.raising = null
    if (this.planning === c) this.planning = null
    for (const s of c.slots) s.gone = true
    if (c.state === 2) this.onDown?.(c)
    for (const part in c.colliders || {}) { this.game.world.removeCollider(c.colliders[part]); c.colliders[part].geometry.dispose() }
    c.colliders = null
  }

  // a thing's own collision can be lifted out of the chunk and put back without building anything
  hide(item, on) {
    item.hidden += on ? 1 : -1
    if (item.hidden !== (on ? 1 : 0)) return
    const col = item.chunk.colliders?.[item.part]
    if (!col) return
    const p = col.geometry.attributes.position.array
    for (let i = item.from + 1; i < item.from + item.len; i += 3) p[i] += on ? -AWAY : AWAY
  }
  // knocked loose or broken: gone from its place until put() brings it back
  take(item) {
    if (item.off) return
    item.off = true
    this.hide(item, true)
    for (const s of item.chunk.slots) if (s.item === item) s.gone = true
    this._refresh()
  }
  put(item) {
    if (!item.off) return
    item.off = false
    this.hide(item, false)
    for (const s of item.chunk.slots) if (s.item === item) { s.gone = false; s.by = null }
    this._refresh()
  }

  _refresh() {
    this.version++
    this.slots.length = 0; this.solids.length = 0
    for (const id in this.meshes) this.meshes[id].count = 0
    const f = this.game._focus || this.game.player.pos
    const list = [...this.chunks.values()].filter(c => c.state === 2).sort((a, b) => Math.hypot((a.cx + 0.5) * CHUNK - f.x, (a.cz + 0.5) * CHUNK - f.z) - Math.hypot((b.cx + 0.5) * CHUNK - f.x, (b.cz + 0.5) * CHUNK - f.z))
    for (const c of list) {
      for (const s of c.slots) if (!s.item.off) this.slots.push(s)
      for (const s of c.solids) if (!s.item.off) this.solids.push(s)
      for (const it of c.items) {
        if (it.off) continue
        const mesh = this.meshes[it.type], T = TYPES[it.type]
        if (mesh.count >= T.max) continue
        const i = mesh.count++
        mesh.setMatrixAt(i, _m.compose(_p.set(it.x, it.y, it.z), _q.setFromAxisAngle(UP, it.yaw), _s))
        mesh.setColorAt(i, _c.set(it.tint))
      }
    }
    for (const id in this.meshes) { const m = this.meshes[id]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true }
  }

  // nearest free place for one of the wanted uses; score lets the caller prefer some
  findSlot(x, z, r, uses, rand = 0) {
    let best = null, bd = r
    for (const s of this.slots) {
      if (s.by || !uses.includes(s.use)) continue
      const d = Math.hypot(s.x - x, s.z - z)
      if (d > r) continue
      const k = d * (1 - rand * Math.random())
      if (k < bd) { bd = k; best = s }
    }
    return best
  }
}

// a collision mesh as the world keeps them
export function solid(pos, key) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setIndex([...Array(pos.length / 3).keys()])
  const bvh = new MeshBVH(geometry), box = new THREE.Box3()
  geometry.boundsTree = bvh
  bvh.getBoundingBox(box)
  return { bvh, geometry, box, surf: new Uint8Array(pos.length / 3), index: geometry.index.array, key, props: false }
}

// twelve triangles for one collision box, turned with its item
export function pushBox(out, [w, h, d, bx, by, bz], x, y, z, s, c) {
  const v = []
  for (let i = 0; i < 8; i++) {
    const lx = bx + (i & 1 ? w : -w) / 2, ly = by + (i & 2 ? h : -h) / 2, lz = bz + (i & 4 ? d : -d) / 2
    v.push([x + lx * c + lz * s, y + ly, z - lx * s + lz * c])
  }
  for (const [a, b, e, f] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) out.push(...v[a], ...v[b], ...v[e], ...v[a], ...v[e], ...v[f])
}
