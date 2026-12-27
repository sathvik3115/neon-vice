// The modelled people (src/chars/people): how many of them in full detail, their shaders on the loading screen, and the bodies of the
// street fetched before the first of them comes round the corner.
import { personOf } from '../chars/people/who.js'

const FIRST = ['01', '13', '07', '08', '05', '09', '11', '06', '10', '02', '12', '14', '15', '17', '03', '16', '18', '04', '19', '20']

export default class People {
  static id = 'people'
  static order = 3
  constructor(game) { this.game = game; this.m = null }

  init() { return (this.ready = this._load()) }
  async _load() {
    if (!personOf({ person: undefined, kind: 'civilian', seed: 1 })) return
    this.m = await import('../chars/people/Person.js').catch(() => null)
    this._limits()
    this.game.events.on('quality', () => this._limits())
  }
  _limits() {
    const n = this.game.quality.name
    if (this.m) Object.assign(this.m.LIMITS, { low: { full: 0, cloth: 0, garment: 1, reach: 6, near: 2, fine: false }, medium: { full: 3, cloth: 3, garment: 1, reach: 8, near: 2.6, fine: false }, high: { full: 5, cloth: 3, garment: 0, reach: 12, near: 3, fine: false } }[n])
  }
  async _crowd() {
    const { Crowd } = await import('../chars/people/Crowd.js')
    const crowd = await Crowd.make(this.game)
    await this._build(crowd.mesh)
    this.crowd = crowd
    this.game.crowdFrom = 27
  }
  // the shader is built beside the game, for the target the scene is drawn into; at first sight it would hold a picture up
  async _build(mesh) {
    const [r, scene, camera, target] = this.game.player?.vis?.stage || []
    if (!r) return
    const held = r.getRenderTarget()
    let ready = null
    try { r.setRenderTarget(target?.() || null); ready = r.compileAsync(mesh, camera, scene) } catch (e) { console.warn('crowd shader: ' + e.message) } finally { r.setRenderTarget(held) }
    if (ready) await Promise.race([ready, new Promise((ok) => setTimeout(ok, 4000))])
  }
  stop() { this.crowd?.clear() }
  warm() { return this.m ? this.m.samples() : [] }

  // one after the other, once the game runs: 1.5 MB
  async start() {
    if (this.done) return
    this.done = true
    await this.ready // a match can begin before this is here
    if (!this.m) return
    await new Promise((r) => setTimeout(r, 800))
    await this._crowd().catch((e) => console.warn('crowd: ' + e.message)) // without it the old figures stay
    for (const id of FIRST) await this.m.loadBody(id, 'far').catch(() => {})
  }
}
