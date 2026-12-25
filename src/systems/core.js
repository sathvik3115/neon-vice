// The lead's own cross-machine odds and ends that are too small for a system each.
import * as THREE from 'three'

const _v = new THREE.Vector3()

export default class Core {
  static id = 'core'
  static order = 1
  constructor(game) { this.game = game }
  // sleeping passes the night, but only when nobody else shares the clock
  start() { this._off = this.game.events.on('sleep', ({ hours = 6 }) => { const g = this.game; if (g.playerList().length <= 1) g.sky.hour = (g.sky.hour + hours) % 24 }) }
  stop() { this._off?.(); this._off = null }
  onNet(from, m) {
    const g = this.game
    if (m.k === 'down') { const n = g.npcs.byId.get(m.id); if (n && n.vis.ragdoll && !n.vis.ragdollActive) { n.vis.ragdoll({ impulse: _v.fromArray(m.i) }); n.downT = g.time + 2.5 } }
    if (m.k === 'horn') { const v = g.vehicles.byId.get(m.v); if (v) g.audio?.play('horn', { pos: v.pos }) }
  }
}
