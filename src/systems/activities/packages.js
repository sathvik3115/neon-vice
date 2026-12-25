// Sixty hidden packages, five in every district. Everybody finds their own.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { money } from '../../ui/dom.js'

const SHOWN = 4, SEE = 95, EACH = 100, STEP = 10

function model() {
  const g = new THREE.Group()
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.32), new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.8 }))
  const tape = new THREE.MeshStandardMaterial({ color: 0xff3df0, emissive: 0xff3df0, emissiveIntensity: 1.6, roughness: 0.5 })
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.27, 0.06), tape), b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.27, 0.33), tape)
  box.castShadow = true
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3df0, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }))
  g.add(box, a, b, halo)
  g.userData = { turn: [box, a, b], halo }
  return g
}

export class Packages {
  constructor(game, progress) { this.game = game; this.progress = progress; this.list = []; this.near = []; this.t = 0 }

  start(list) {
    this.stop()
    this.list = (list || []).map(([x, y, z], i) => ({ i, x, y, z }))
    this.pool ||= Array.from({ length: SHOWN }, model)
    for (const m of this.pool) { m.visible = false; this.game.scene.add(m) }
  }
  stop() { for (const m of this.pool || []) m.removeFromParent(); this.near.length = 0; this.list.length = 0 }

  update(dt) {
    const g = this.game, p = g.player.pos, P = this.progress
    if ((this.t -= dt) <= 0 || this.rev !== P.rev) {
      this.t = 0.4; this.rev = P.rev
      const l = this.near
      l.length = 0
      for (const q of this.list) { if (P.packages.has(q.i)) continue; q.d = Math.hypot(q.x - p.x, q.z - p.z); if (q.d < SEE) l.push(q) }
      l.sort((a, b) => a.d - b.d)
      l.length = Math.min(l.length, SHOWN)
      this.pool.forEach((m, i) => { const q = l[i]; m.visible = !!q; if (q) m.position.set(q.x, q.y, q.z) })
    }
    const reach = g.player.vehicle ? g.player.vehicle.halfLen + 0.6 : 1.5
    for (let i = 0; i < this.near.length; i++) {
      const q = this.near[i], u = this.pool[i].userData, y = 0.55 + Math.sin(g.time * 2 + q.i) * 0.08
      for (const m of u.turn) { m.position.y = y; m.rotation.y = g.time * 1.4 }
      u.halo.position.y = 0.04
      if (Math.hypot(q.x - p.x, q.z - p.z) < reach && Math.abs(q.y - p.y) < 2.2 && g.player.alive) { this.take(q); break }
    }
  }

  take(q) {
    const g = this.game, P = this.progress, H = g.ui.hud
    P.packages.add(q.i)
    this.t = 0
    const n = P.packages.size, of = this.list.length
    let cash = EACH
    g.audio?.play('collectible')
    if (n === of) { cash += 25000; H.banner(t('jobs.pack.all'), money(25000), 'passed'); g.audio?.play('missionPassed') } else if (n % STEP === 0) { const r = n * 100; cash += r; H.banner(t('jobs.pack.reward', { n }), money(r), 'passed'); g.audio?.play('levelUp') }
    H.notify(`${t('jobs.pack', { n, of })}. +${money(EACH)}`, 'ok')
    g.addCash(cash, true)
    g.events.emit('packageFound', { id: q.i, n, of, by: g.player })
  }
}
