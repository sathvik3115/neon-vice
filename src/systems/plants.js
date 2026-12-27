// Trees, palms, bushes and flowers of the city: the owner's models in the places the old ones had (tools/map/plants).
// They come and go with the tiles of the city. If they cannot be loaded, the old ones are drawn (public/plants/old).
import * as THREE from 'three'
import { NUM, loadPlants, trunks } from './plants/data.js'
import { walkGrid } from './peds/grid.js'
import { SURFACE } from '../world/World.js'
import { Flora, LEVELS, look, shade } from './plants/Flora.js'
import { plantMaterial, plantDepth } from './plants/material.js'

const LEAVES = 23 // the sheet of the city that holds the old leaves; its row says how a leaf looks and how wet it gets
const _at = new THREE.Vector3(1e9, 0, 0), _turn = new THREE.Quaternion(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3()

export default class Plants {
  static id = 'plants'
  static order = 20

  constructor(game) {
    this.game = game; game.plants = this
    this.tiles = new Map(); this.list = []; this.version = 0
    this.level = LEVELS[game.quality.name] || LEVELS.medium
    this.ms = 0
    this.ready = this._load().catch((e) => { console.warn('[plants]', e?.message || e); this._old() })
    game.events?.on('quality', () => this.fit())
    game.renderer.three.domElement.addEventListener('webglcontextrestored', () => { this.sheet = 0; setTimeout(() => this._sheet(false).catch(() => {})) }) // after the city has asked for its own
  }

  async _load() {
    const g = this.game, W = g.world
    while (!W.manifest) await new Promise((ok) => setTimeout(ok, 30))
    if (new URLSearchParams(location.search).get('plants') === 'old') throw new Error('old ones asked for')
    const v = W.manifest.v
    const [data] = await Promise.all([loadPlants(v), this._sheet(false)])
    this.data = data
    const strip = W.strips[LEAVES].material.userData.uStrip
    this.mesh = new Flora(data.geometry, null, data.kinds)
    this.mesh.material = plantMaterial(null, this.mesh.u, strip)
    this.uArr = this.mesh.material.userData.uArr; this.uArr.value = this.texture
    this.mesh.name = 'plants'; this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1 // after walls, cars and people: leaves behind them cost nothing then
    this.mesh.onBeforeRender = (r, scene, camera) => { this._look(camera); this.mesh.tell(r) }
    // the city builds its shaders anew for night and rain, and these with them
    W.strips.push({ id: W.strips.length, def: { n: 0 }, material: this.mesh.material, state: 9, refs: 0 })
    W.group.add(this.mesh)
    this.fit()
    for (const [key, t] of W.tiles) this.tile(key, t, true)
    W.onTile = (key, t, on) => this.tile(key, t, on)
  }

  // the pictures: small ones first, the large ones when the line is idle (update)
  async _sheet(large) {
    const W = this.game.world, size = large ? 512 : 256
    this.sheet = large ? 1.5 : 0.5
    const job = W.pool.run('strip', { url: `plants/sheet${large ? '' : '_lo'}.webp?v=${W.manifest.v}`, size, cols: 6, n: 24 })
    if (!large && W.pool.queue.length > 1) W.pool.queue.unshift(W.pool.queue.pop()) // a city without plants is worse than one with coarse walls
    const r = await job
    const t = W._arrayTexture(r.data, r.size, r.n), old = this.texture
    t.onUpdate = () => { t.image.data = null }
    this.texture = t
    if (this.uArr) this.uArr.value = t
    old?.dispose()
    this.sheet = large ? 2 : 1
  }

  // to the quality of the moment
  fit() {
    const g = this.game, R = g.renderer
    this.level = LEVELS[g.quality.name] || LEVELS.medium
    if (!this.mesh) return
    if (this.level.shade && !this.dark) {
      const d = this.dark = new Flora(this.data.geometry, new THREE.MeshBasicMaterial(), this.data.kinds, 600)
      d.name = 'plants-shadow'; d.customDepthMaterial = plantDepth(this.uArr, d.u)
      d.onBeforeShadow = (r) => { this._shade(); d.tell(r) }
      d.userData.off = true
      R.shadowOnly(d); g.world.group.add(d)
    } else if (!this.level.shade && this.dark) {
      const d = this.dark
      this.dark = null
      d.removeFromParent(); R.stand.delete(d); d.u.value.dispose(); d.customDepthMaterial.dispose(); d.material.dispose()
    }
    this.version++
  }

  // called by World.js when a tile of the city comes in or goes
  tile(key, t, on) {
    if (this.failed) return on ? this._oldTile(key) : this._dropOld(key)
    const p = this.data?.places.get(key)
    if (!p) return
    if (on && !this.tiles.has(key)) {
      this.tiles.set(key, p)
      const g = trunks(p, this.data.kinds)
      if (g) p.collider = this.game.world.addCollider(g)
      this._stand(p)
    } else if (!on && this.tiles.delete(key) && p.collider) {
      this.game.world.removeCollider(p.collider); p.collider.geometry.dispose(); p.collider = null
    }
    if (!on && p.held) { for (const i of p.held) this.grid.release(i); p.held = null }
    this.list = [...this.tiles.values()]; this.version++
    if (this.dark) this.dark.userData.off = !this.list.length
  }

  // Trunks where the old city had only leaves are not in the navigation map: walkers go round them while they stand there.
  _stand(p) {
    const g = this.game
    if (!g.nav?.h) return void (this.late = true)
    this.grid ??= walkGrid(g)
    if (!this.grid.ready) return void (this.late = true)
    if (p.held) return
    p.held = []
    for (let i = 0, q = 0; i < p.n; i++, q += NUM) if (p.P[q + 11] === 2) {
      // the squares are two metres wide: one that stands at the rim takes the next one as well
      for (let k = 0; k < 4; k++) { const c = this.grid.hold(p.P[q] + (k & 1 ? 0.5 : -0.5), p.P[q + 2] + (k & 2 ? 0.5 : -0.5)); if (c >= 0) p.held.push(c) }
    }
  }

  _look(camera) {
    const g = this.game, n = g.renderer.three.info.render.frame
    if (n === this._frame && camera === this._eye) return
    this._frame = n
    camera.matrixWorld.decompose(_p, _q, _s)
    const lens = camera.projectionMatrix.elements[5]
    if (camera === this._eye && this.version === this._seen && lens === this._lens && _p.distanceToSquared(_at) < 0.25 && Math.abs(_q.dot(_turn)) > 0.99995) return
    _at.copy(_p); _turn.copy(_q); this._lens = lens; this._eye = camera; this._seen = this.version
    const t0 = performance.now()
    look(this.mesh, this.list, camera, g.scene.fog?.far ?? 1e9, this.level)
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  _shade() {
    const F = this.game.renderer.around
    if (!F || (this._dark === this.version && this._from?.distanceToSquared(F) < 4)) return
    this._dark = this.version; (this._from ??= new THREE.Vector3()).copy(F)
    shade(this.dark, this.list, F, this.level)
  }

  update() {
    const W = this.game.world
    if (this.late && this.mesh && walkGrid(this.game).ready) { this.late = false; for (const p of this.tiles.values()) this._stand(p) }
    if (this.sheet === 2 && this.game.quality.loTex) return void this._sheet(false).catch(() => { this.sheet = 9 }) // low was picked while playing
    if (this.sheet === 1 && this.mesh && W.hiRes && !this.game.quality.loTex && !W.stats.loading && !W.pool.queue.length) this._sheet(true).catch(() => { this.sheet = 9 })
  }
  start() {}
  // the shaders for day, night and rain, built behind the loading screen
  warm() {
    if (!this.mesh) return []
    const top = this.game.quality.surface | 0, d = this.data
    if (this.spares?.top !== top) this.spares = { top, l: [{ level: 0 }, ...(top ? [0, 1, 2, 3].map((i) => ({ level: top, night: !!(i & 1), wet: !!(i & 2), off: SURFACE.off })) : [])].map((as) => new Flora(d.geometry, plantMaterial(this.texture, this.mesh.u, this.game.world.strips[LEAVES].material.userData.uStrip, as), d.kinds, 1)) }
    return this.spares.l
  }
  stop() {}

  // ---- the old plants, for when the new ones do not arrive
  _old() {
    const W = this.game.world
    this.failed = true; this.olds = new Map()
    for (const key of W.tiles.keys()) this._oldTile(key)
    W.onTile = (key, t, on) => this.tile(key, t, on)
  }
  _oldTile(key) {
    const W = this.game.world
    if (this.olds.has(key)) return
    const o = { on: true }
    this.olds.set(key, o)
    W.pool.run('tile', { url: `plants/old/${key}.bin?v=${W.manifest.v}`, key }).then((r) => {
      if (!o.on) return
      for (const b of r.batches) W._loadStrip(W.strips[b.strip])
      o.part = W.place(r)
    }).catch(() => {}) // most tiles have none
  }
  _dropOld(key) { const o = this.olds.get(key); if (!o) return; o.on = false; if (o.part) this.game.world.unplace(o.part); this.olds.delete(key) }
}
