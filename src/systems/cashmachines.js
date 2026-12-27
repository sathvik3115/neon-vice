// The cash machine of the prop pack on the front of those in the rooms, at the spots the rooms name `atm`. What it does is
// the bank's (economy/bank.js); without the pack the picture painted on the room's own machine stays.
import * as THREE from 'three'
import { Build } from './streetlife/build.js'
import { SHEET, packed, plain } from './props/pack.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const FRONT = 0.54 // from where one stands to the front of the machine

export default class CashMachines {
  static id = 'cashmachines'
  static order = 77

  constructor(game) { this.game = game; this.list = []; this.offs = [] }

  start() {
    const E = this.game.events
    this.offs = [E.on('interiorEntered', ({ id }) => this._put(id)), E.on('interiorLeft', () => this._clear())]
  }
  stop() { for (const f of this.offs) f(); this.offs = []; this._clear() }

  _put(id) {
    this._clear()
    const at = this.game.interiors?.anchors(id)?.atm, g = at?.length && this._model()
    if (!g) return
    for (const a of at) {
      const m = new THREE.Mesh(g, this.mat), s = Math.sin(a.yaw), c = Math.cos(a.yaw)
      m.position.set(a.x + s * FRONT, a.y, a.z + c * FRONT); m.rotation.y = a.yaw + Math.PI
      m.name = 'cash-machine'; m.receiveShadow = true
      this.game.scene.add(m); this.list.push(m)
    }
  }
  _clear() { for (const m of this.list) m.removeFromParent(); this.list.length = 0 }

  // the machine in a steel front that covers the old one
  _model() {
    if (this.geo) return this.geo
    const p = packed('atm')
    if (!p) return null
    const b = new Build().box(0.86, 1.9, 0.024, 0x7d858c, 0, 0.95, 0.012).box(0.86, 0.1, 0.05, 0x3a4048, 0, 0.05, 0.025).box(0.5, 0.012, 0.016, 0x3a4048, 0, 0.42, 0.026)
    this.geo = mergeGeometries([p.translate(0, 0.76, 0.07), plain(b.done())])
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: SHEET, emissive: 0x3a3a3a, emissiveMap: SHEET })
    return this.geo
  }
}
