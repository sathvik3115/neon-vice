// Things to find and do in the city besides work: unique jumps, hidden packages and the import garage.
import './activities/strings.js'
import { Progress } from './jobs/progress.js'
import { activities, loadActivities } from './jobs/data.js'
import { Jumps } from './activities/jumps.js'
import { Packages } from './activities/packages.js'
import { Imports } from './activities/imports.js'

export default class Activities {
  static id = 'activities'
  static order = 62

  constructor(game) {
    this.game = game
    game.activities = this
    this.progress = Progress.of(game)
    this.jumps = new Jumps(game, this.progress)
    this.packages = new Packages(game, this.progress)
    this.imports = new Imports(game, this.progress, (m) => game.sysSend('activities', m))
    this.ms = 0
  }

  init() { return loadActivities() }

  start() {
    this.stop()
    this.on = true
    if (activities()) this._begin()
    else loadActivities().then((d) => { if (d && this.on && !this.ready) this._begin() })
  }
  _begin() {
    const d = activities()
    this.ready = true
    this.jumps.start(d.jumps); this.packages.start(d.packages); this.imports.start(d.yard)
  }
  stop() { this.on = this.ready = false; this.jumps.stop(); this.packages.stop(); this.imports.stop() }

  onNet(from, m) { if (this.game.isHost && m.k === 'take') setTimeout(() => this.on && this.imports.take(this.game.vehicles.byId.get(m.v)), 300) }

  update(dt) {
    const g = this.game
    if (!this.ready || !g.player) return
    const t0 = performance.now()
    this.jumps.update(dt); this.packages.update(dt)
    if ((this.t = (this.t || 0) - dt) <= 0) { this.t = 0.5; this.imports.update() }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }
}
