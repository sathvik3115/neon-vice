// Unique jumps: ramps about town, a slow-motion shot for the first flight over each, and a small reward for any long jump.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { money } from '../../ui/dom.js'

const RISE = 2.5, LONG = 9, WIDE = 4.6, NEED = 15, STEPS = 9
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1), _hit = {}, UP = new THREE.Vector3(0, 1, 0)
// where trees stand on the usual side of the shot
const OTHER = new Set([5, 12])
const height = (k) => RISE * (0.55 * k + 0.45 * k * k)

// a wedge with a gently rising curve; foot at the origin, up along +z
function wedge() {
  const p = [], uv = [], idx = [], w = WIDE / 2
  const quad = (a, b, c, d, u) => { const i = p.length / 3; p.push(...a, ...b, ...c, ...d); uv.push(...u); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
  for (let i = 0; i < STEPS; i++) {
    const a = i / STEPS, b = (i + 1) / STEPS, y0 = height(a), y1 = height(b), z0 = a * LONG, z1 = b * LONG
    quad([w, y0, z0], [-w, y0, z0], [-w, y1, z1], [w, y1, z1], [1, a, 0, a, 0, b, 1, b])
    quad([w, 0, z0], [w, y0, z0], [w, y1, z1], [w, 0, z1], [0.02, a, 0.02, a, 0.02, b, 0.02, b])
    quad([-w, y0, z0], [-w, 0, z0], [-w, 0, z1], [-w, y1, z1], [0.02, a, 0.02, a, 0.02, b, 0.02, b])
  }
  quad([-w, 0, LONG], [w, 0, LONG], [w, RISE, LONG], [-w, RISE, LONG], [0.02, 0, 0.02, 0, 0.02, 1, 0.02, 1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function paint() {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 512
  const x = c.getContext('2d')
  x.fillStyle = '#8a6a48'; x.fillRect(0, 0, 256, 512)
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(${40 + i * 3 % 30},24,10,${0.12 + (i * 7 % 5) * 0.05})`; x.fillRect(0, i * 32, 256, 30); x.fillStyle = '#3a2a1c'; x.fillRect(0, i * 32 + 30, 256, 2); for (const n of [30, 128, 226]) x.fillRect(n, i * 32 + 14, 3, 3) }
  x.fillStyle = '#e8488f'; x.fillRect(8, 0, 12, 512); x.fillRect(236, 0, 12, 512)
  x.fillStyle = '#f5f0e6'
  for (const y of [90, 230, 370]) { x.beginPath(); x.moveTo(128, y); x.lineTo(200, y + 70); x.lineTo(200, y + 104); x.lineTo(128, y + 34); x.lineTo(56, y + 104); x.lineTo(56, y + 70); x.fill() }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  return tex
}

export class Jumps {
  constructor(game, progress) { this.game = game; this.progress = progress; this.list = []; this.colliders = [] }

  start(list) {
    this.stop()
    if (!list?.length) return
    const g = this.game
    this.geo ||= wedge()
    this.mat ||= new THREE.MeshStandardMaterial({ map: paint(), roughness: 0.85 })
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, list.length)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    list.forEach(([x, y, z, yaw], i) => {
      const r = { i, x, y, z, yaw, s: Math.sin(yaw), c: Math.cos(yaw) }
      this.list.push(r)
      _m.compose(_v.set(x, y - 0.03, z), _q.setFromAxisAngle(UP, yaw), _one)
      this.mesh.setMatrixAt(i, _m)
      this.colliders.push(g.world.addCollider(this.geo.clone().applyMatrix4(_m)))
    })
    g.renderer.instances.add(g.scene, this.mesh)
  }

  stop() {
    if (this.mesh) { this.game.renderer.instances.remove(this.mesh); this.mesh.dispose(); this.mesh = null }
    for (const c of this.colliders) { this.game.world.removeCollider(c); c.geometry.dispose() }
    this.colliders.length = 0; this.list.length = 0
    this._slow(1); this.fly = null
  }

  // the ramp under a point, or null
  on(p) {
    for (const r of this.list) {
      const dx = p.x - r.x, dz = p.z - r.z
      if (Math.abs(dx) > 14 || Math.abs(dz) > 14 || Math.abs(p.y - r.y) > 5) continue
      const f = dx * r.s + dz * r.c, l = dx * r.c - dz * r.s
      if (f > LONG * 0.35 && f < LONG + 4 && Math.abs(l) < WIDE / 2 + 1) return r
    }
    return null
  }

  _slow(k) { this.game.vehicles.timeScale = k }

  update(dt) {
    const g = this.game, v = g.player.vehicle, F = this.fly
    if (F) { this._flight(dt, F, v); return }
    if (!v || g.player.seat !== 0 || v.kind === 'boat' || v.kind === 'heli' || v.kind === 'plane' || v.wrecked) { this.was = false; return }
    if (this.was && !v.grounded && v.speed > 8 && !v.fallen) {
      const r = this.on(v.pos)
      this.fly = { v, r, t: 0, x: v.pos.x, z: v.pos.z, top: v.pos.y, down: 0 }
      if (r && v.speed > 15 && !this.progress.jumps.has(r.i) && !g.cam.cinematicActive && !g.races?.active) this._film(v, r)
    }
    this.was = v.grounded
  }

  // from beside the landing, a little low
  _film(v, r) {
    const g = this.game, F = this.fly, alone = !g.net
    const reach = Math.min(34, v.speed * 0.8)
    let best = null
    for (const side of OTHER.has(r.i) ? [-1, 1] : [1, -1]) {
      _v.set(r.x + r.s * (LONG + reach * 0.72) + r.c * side * 9, r.y + 2.2, r.z + r.c * (LONG + reach * 0.72) - r.s * side * 9)
      const h = g.world.ground(_v.x, _v.z, r.y + 9, 40, _hit)
      _v.y = Math.max(h ? h.y + 1.3 : 1.5, r.y - 0.5)
      _d.subVectors(v.pos, _v); const l = _d.length()
      if (!g.world.raycast(_v, _d.multiplyScalar(1 / l), l - 3, _hit)) { best = _v.clone(); break }
    }
    if (!best) return
    F.film = true
    if (alone) this._slow(0.32)
    g.cam.cinematic({ from: best, lookAt: () => v.pos, seconds: 6, fov: 46 })
  }

  _flight(dt, F, v) {
    const g = this.game
    if (v !== F.v || v.wrecked || v.sunk) { this._end(F); return }
    F.t += dt * g.vehicles.timeScale
    F.top = Math.max(F.top, v.pos.y)
    if (v.grounded) F.down += dt; else { F.down = 0; F.d = Math.hypot(v.pos.x - F.x, v.pos.z - F.z) }
    if (F.down < 0.12 && F.t < 9) return
    this._end(F)
    const d = Math.round(F.d || 0), air = F.t.toFixed(1), P = this.progress, H = g.ui.hud
    if (!F.r) { if (F.t > 1 && d > 22 && g.time > (this.nextT || 0)) { this.nextT = g.time + 8; const c = Math.min(250, d * 2); g.addCash(c, true); H.notify(t('jobs.stunt', { d, t: air, c: money(c) }), 'ok') } return }
    if (P.jumps.has(F.r.i)) { H.notify(t('jobs.jump.again', { d, t: air })); return }
    if (d < NEED) { H.notify(t('jobs.jump.short', { d, need: NEED }), 'warn'); return }
    P.jumps.add(F.r.i)
    const n = P.jumps.size, c = 250 + n * 50
    g.addCash(c, true)
    H.banner(t('jobs.jump'), t('jobs.jump.sub', { n, of: this.list.length, d, t: air, c: money(c) }), 'passed')
    g.audio?.play('levelUp')
    g.events.emit('jumpDone', { id: F.r.i, n, distance: d, seconds: F.t, by: g.player })
    if (n === this.list.length) { g.addCash(10000, true); H.notify(t('jobs.jump.all', { c: money(10000) }), 'ok') }
  }

  _end(F) { this.fly = null; this.was = false; if (F.film) { this._slow(1); this.game.cam.release() } }
}
