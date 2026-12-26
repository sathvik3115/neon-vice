// What the picture needs to know from the game: moments that are staged rather than played (the lens focuses on the
// people in them), and another quality level picked while playing.
import * as THREE from 'three'
import { pickQuality } from './Renderer.js'
import { carShade } from '../vehicles/CarModels.js'
import { dropKit, loadKit } from '../systems/interiors/cell.js'

const _v = new THREE.Vector3()
// made without a shadow on low, by name
const CASTS = /^(front-|furniture-|prop-|advert-)/

export class Stage {
  constructor(game) {
    this.game = game; this.asked = game.ui.settings.get('quality')
    game.renderer.three.domElement.addEventListener('webglcontextrestored', () => this._again())
  }

  // the city's pictures are thrown away once the graphics card has them: when it forgets them they are fetched anew
  _again() {
    const W = this.game.world, need = new Set()
    for (const t of W?.tiles.values() || []) for (const id of t.def.strips) need.add(W.strips[id])
    for (const s of W?.strips || []) s.state = 0
    for (const s of need) W._loadStrip(s)
    // and so are those of the rooms
    dropKit()
    const cells = []
    this.game.scene.traverse((o) => { const u = (Array.isArray(o.material) ? o.material[0] : o.material)?.uniforms; if (u?.uKit) cells.push(u.uKit) })
    if (cells.length) loadKit().then((k) => { for (const u of cells) u.value = k.tex }).catch(() => {})
  }

  // before every picture
  update() {
    const g = this.game, p = g.player, R = g.renderer
    if (!R.post) return
    const down = p && !p.alive && g.state === 'playing', talk = g.modal?.id === 'story'
    if (!p || g.interiors?.busy || !(down || talk || g.state === 'ended')) return R.focus(null)
    const d = _v.copy(p.pos).setY(p.pos.y + (down ? 0.4 : 1.3)).sub(g.camera.position).length()
    R.focus({ distance: d, range: down ? 1.2 : 2.2, strength: down ? 1 : talk ? 0.7 : 0.85 })
  }

  // the setting: a level, or auto. Everybody who depends on it listens to the event `quality`.
  level(setting) {
    if (setting === this.asked) return
    this.asked = setting
    const g = this.game, q = pickQuality(setting), was = g.quality
    if (!g.world || q.name === was.name) return
    g.quality = q
    g.renderer.setQuality(q)
    const W = g.world, dark = q.shadows > 0, play = g.state !== 'menu'
    W.castShadows = dark; W.maxAnisotropy = q.aniso
    W.loadRadius = play ? q.load : Math.min(q.load, 240); W.unloadRadius = W.loadRadius + 150
    if (dark) {
      if (!g.renderer.stand.has(W.batches.shade)) g.renderer.shadowOnly(W.batches.shade)
      for (const v of g.vehicles.list) if (!v.shade && (v.shade = carShade(v.vis))) g.renderer.shadowOnly(v.shade)
      g.scene.traverse((o) => { if (o.isMesh && CASTS.test(o.name)) o.castShadow = true })
      if (g.citylights?.posts) g.citylights.posts.castShadow = true
      if (g.figures && !g.figures.shade) { g.figures.far.removeFromParent(); g.figures = new g.figures.constructor(g) }
      g.sky.sun.castShadow = true
      g.renderer.shadows.attach(g.sky.sun)
    } else g.sky.sun.castShadow = false
    g.renderer.instances.refit(dark && !was.shadows ? CASTS : null)
    g.sky.setFog(q.load * 0.28, q.load * 0.98)
    g.events.emit('quality', q)
  }
}
