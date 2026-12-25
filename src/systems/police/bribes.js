// Gold stars hidden round the city: each takes one star off. They come back after a while.
import * as THREE from 'three'
import { MASK } from '../../world/Nav.js'
import { addStrings, t } from '../../ui/i18n.js'

addStrings('en', { 'police.bribe': 'Bribe accepted: one star less' })
addStrings('nl', { 'police.bribe': 'Steekpenning aangenomen: een ster minder' })

// roughly: alleys, car parks and beach corners in every district
const NEAR = [[700, 1120], [600, 860], [330, 900], [860, 560], [700, 100], [820, -330], [900, -620], [760, -1200], [400, -1250], [-120, -1050], [-480, -1480], [-560, -800], [-620, -300], [-650, 330], [-600, 700], [-420, 1050], [-1000, 500], [0, 250]]
const BACK = 240

export class Bribes {
  constructor(S) { this.S = S; this.game = S.game; this.list = [] }

  start() {
    this.stop()
    this.list = NEAR.map(([x, z], i) => {
      // the same spot on every machine
      let s = i * 7919 + 17
      const q = this.game.nav.findNear(x, z, 0, 40, MASK.pave | MASK.walk, () => { s = (s * 16807) % 2147483647; return s / 2147483647 }, 200)
      return q && { x: q.x, y: q.y, z: q.z, on: true, back: 0, mesh: null }
    })
    this.time = 0
  }

  stop() { for (const b of this.list) if (b?.mesh) this.game.scene.remove(b.mesh); this.list = [] }

  _model() {
    if (!this.geo) {
      const s = new THREE.Shape()
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.17 : 0.4; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r) }
      this.geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -0.04)
      this.mat = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.7, roughness: 0.25, emissive: 0xff9a1a, emissiveIntensity: 0.55 })
    }
    return new THREE.Mesh(this.geo, this.mat)
  }

  update(dt) {
    const g = this.game, me = g.player
    this.time += dt
    if ((this.scanT = (this.scanT || 0) - dt) <= 0) {
      this.scanT = 0.3
      this.list.forEach((b) => {
        if (!b) return
        if (g.isHost && !b.on && g.time > b.back) { b.on = true; this._tell() }
        const show = b.on && Math.hypot(b.x - me.pos.x, b.z - me.pos.z) < 90
        if (show && !b.mesh) { b.mesh = this._model(); const h = g.world.ready(b.x, b.z, 5) && g.world.ground(b.x, b.z, b.y + 3, 6, {}); b.mesh.position.set(b.x, (h ? h.y : b.y) + 1, b.z); g.scene.add(b.mesh) } else if (!show && b.mesh) { g.scene.remove(b.mesh); b.mesh = null }
      })
    }
    this.list.forEach((b, i) => {
      if (!b?.mesh) return
      b.mesh.rotation.y = this.time * 2.2
      if (!b.on || !me.alive || !(me.wanted > 0) || b.askT > this.time) return
      const r = me.vehicle ? 2.8 : 1.3
      if (Math.hypot(b.x - me.pos.x, b.z - me.pos.z) > r || Math.abs(b.mesh.position.y - me.pos.y - 1) > 2) return
      b.askT = this.time + 2
      if (g.isHost) this.ask(me.id, i); else g.sysSend('police', { k: 'bribe', i })
      g.audio?.play('collectible')
      g.ui.hud.notify(t('police.bribe'), 'ok')
    })
  }

  // host
  ask(id, i) {
    const g = this.game, b = this.list[i], p = g.actorById(id)
    if (!b?.on || !p?.wanted) return
    b.on = false
    b.back = g.time + BACK
    g.wanted.drop(p)
    this._tell()
  }

  state() { return { k: 'br', on: this.list.map(b => (b?.on ? 1 : 0)) } }
  _tell() { this.game.sysSend('police', this.state()) }
  sync(m) { m.on.forEach((v, i) => { if (this.list[i]) this.list[i].on = !!v }) }
}
