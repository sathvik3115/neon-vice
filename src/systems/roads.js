// Publishes the road graph as game.roads and keeps the signal clock equal on every machine.
import { Roads } from '../world/Roads.js'
import { fetchAsset } from '../core/assets.js'
import { Signals } from './traffic/signals.js'

export default class RoadSystem {
  static id = 'roads'
  static order = 5

  constructor(game) { this.game = game; this.syncT = 0 }

  async init() {
    const v = this.game.manifest?.v
    this.roads = new Roads(await fetchAsset('world/roads.json' + (v ? '?v=' + v : ''), { as: 'json' }))
    this.game.roads = this.roads
    if (this.on) this._show()
  }

  start() { this.on = true; this.t0 = this.game.time; this.shift = 0; if (this.roads) this._show() }
  _show() { this.signals ??= new Signals(this.game, this.roads); this.signals.start() }

  update(dt) {
    if (!this.roads) return
    const g = this.game
    this.roads.clock = g.time - this.t0 + this.shift
    if (g.isHost && g.net && (this.syncT -= dt) <= 0) { this.syncT = 4; g.sysSend('roads', { t: +this.roads.clock.toFixed(2) }) }
    this.signals?.update(dt)
  }

  stop() { this.on = false; this.signals?.stop() }
  _clock(t) { const off = t - (this.game.time - this.t0); if (Math.abs(off - this.shift) > 0.15) this.shift = off }
  onNet(from, m) { if (!this.game.isHost && typeof m.t === 'number') this._clock(m.t) }
  snapshot() { return this.roads ? { t: this.roads.clock } : undefined }
  restore(d) { if (typeof d?.t === 'number') this._clock(d.t) }
}
