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
    this._places(await fetchAsset('world/places.json' + (v ? '?v=' + v : ''), { as: 'json' }).catch(() => null))
    this.game.roads = this.roads
    if (this.on) this._show()
  }

  // petrol stations [{ id, x, y, z, yaw, built }], berths for boats and pads for helicopters
  _places(p) {
    const R = this.roads
    R.fuelStations = (p?.fuel || []).map((f, id) => ({ id, x: f[0], y: f[1], z: f[2], yaw: f[3], built: !!f[4], main: id !== 1 }))
    R.berths = (p?.berths || []).map((b, id) => ({ id, x: b[0], y: b[1], z: b[2], yaw: b[3] }))
    R.helipads = (p?.pads || []).map((b, id) => ({ id, x: b[0], y: b[1], z: b[2], kind: b[3], roof: !!b[4] }))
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
