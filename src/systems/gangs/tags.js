// Graffiti: flat pictures on walls, the oldest makes room for the newest.
import * as THREE from 'three'
import { FACTIONS } from './factions.js'

const MAX = 24, W = 1.7, H = 0.85

export class Tags {
  constructor(game) { this.game = game; this.list = []; this.mats = {} }

  _mat(f) {
    if (this.mats[f]) return this.mats[f]
    const F = FACTIONS[f], cv = document.createElement('canvas'), c = cv.getContext('2d')
    cv.width = 256; cv.height = 128
    c.translate(128, 70); c.rotate(-0.09); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
    c.font = 'italic 900 78px Impact, "Arial Black", sans-serif'
    c.globalAlpha = 0.35; c.fillStyle = F.css
    for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 20 + (i * 37 % 90); c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.45, 2 + i % 5, 0, 7); c.fill() }
    c.globalAlpha = 1
    c.lineWidth = 16; c.strokeStyle = '#15121f'; c.strokeText(F.mark, 0, 0, 226)
    c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.strokeText(F.mark, 0, 0, 226)
    c.fillStyle = F.css; c.fillText(F.mark, 0, 0, 226)
    c.fillRect(-92, 42, 186, 6)
    const map = new THREE.CanvasTexture(cv)
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
    return this.mats[f] = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  }

  // yaw: the way the wall faces
  add(f, x, y, z, yaw) {
    if (!FACTIONS[f] || ![x, y, z, yaw].every(Number.isFinite)) return null
    // painting over a rival's work
    const over = this.list.findIndex(t => Math.hypot(t.x - x, t.z - z) < 1.6 && Math.abs(t.y - y) < 1.5)
    if (over >= 0) this._drop(over)
    if (this.list.length >= MAX) this._drop(0)
    const m = new THREE.Mesh(this.geo ||= new THREE.PlaneGeometry(W, H), this._mat(f))
    m.position.set(x + Math.sin(yaw) * 0.025, y, z + Math.cos(yaw) * 0.025)
    m.rotation.y = yaw
    m.renderOrder = 1
    this.game.scene.add(m)
    const t = { f, x, y, z, yaw, m }
    this.list.push(t)
    return t
  }
  _drop(i) { const [t] = this.list.splice(i, 1); this.game.scene.remove(t.m) }
  clear() { while (this.list.length) this._drop(0) }
  pack() { return this.list.map(t => [t.f, +t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2), +t.yaw.toFixed(2)]) }
  unpack(l) { this.clear(); if (Array.isArray(l)) for (const t of l.slice(-MAX)) if (Array.isArray(t)) this.add(...t) }
}
