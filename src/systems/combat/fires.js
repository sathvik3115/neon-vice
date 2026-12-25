// Burning petrol. The host lights, feeds and ends it; every machine draws it. The fire brigade treats an entry like a
// burning wreck (id, pos, dmg.fire, wreckT), see src/systems/emergency.js.
import * as THREE from 'three'

const R = Math.random, _p = new THREE.Vector3()
const r2 = (n) => Math.round(n * 100) / 100

class Fire {
  constructor(F, m) {
    this.F = F; this.id = m.i; this.pos = new THREE.Vector3(...m.p); this.size = m.r; this.life = m.l; this.by = m.by || null
    this.t = 0; this.tick = 0.15; this.wrecked = false; this.wreckT = 0; this.called = false; this.snd = null; this.out = 0; this.hp = 0
    const f = this
    this.dmg = { get fire() { return f.life > f.t && !f.out ? 1 : 0 }, set fire(v) { if (!v && !f.out) { f.out = f.t; if (F.game.isHost) F.C.tell({ k: 'fo', i: f.id }) } } }
  }
  // 0..1: catches, burns, dies down
  get heat() { const e = this.out ? 1 - (this.t - this.out) / 1.2 : (this.life - this.t) / 3; return Math.max(0, Math.min(1, this.t / 0.5, e)) }
}

export class Fires {
  constructor(C) { this.C = C; this.game = C.game; this.list = []; this.byId = new Map(); this.seq = 0 }

  // host. r: radius in metres, life in seconds
  add(x, y, z, r = 2.6, life = 13, by = null) {
    if (!this.game.isHost) return null
    const m = { k: 'fire', i: 'fire:' + ++this.seq, p: [r2(x), r2(y), r2(z)], r: r2(r), l: life, by: by?.id ?? null }
    this.C.tell(m)
    return this.show(m)
  }
  show(m) {
    if (this.byId.has(m.i)) return this.byId.get(m.i)
    const f = new Fire(this, m)
    this.list.push(f); this.byId.set(f.id, f)
    if (this.game.isHost) this.game.systems.get('peds')?.incident?.('fire', f.pos.x, f.pos.y, f.pos.z, f.life, this.game.actorById(f.by))
    return f
  }
  put(id) { const f = this.byId.get(id); if (f && !f.out) f.out = f.t }

  update(dt) {
    const g = this.game, c = g.camera.position, few = g.quality.name === 'low'
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]
      f.t += dt
      if (f.called && !f.out) f.life = Math.min(55, Math.max(f.life, f.t + 4))
      const h = f.heat
      if (f.t > 0.5 && h <= 0) { f.snd?.stop?.(); this.list.splice(i, 1); this.byId.delete(f.id); continue }
      if (g.isHost && (f.tick -= dt) <= 0) { f.tick = 0.4; if (h > 0.3) this._burn(f) }
      const d = Math.hypot(c.x - f.pos.x, c.z - f.pos.z)
      if (d > 120) continue
      if (!f.snd?.playing && d < 45) f.snd = g.audio?.play('fire', { loop: true, pos: f.pos, volume: 0.8 }) || f.snd
      let n = dt * (few ? 12 : 26) * f.size * h * (d > 50 ? 0.4 : 1)
      for (n = Math.floor(n + R()); n > 0; n--) {
        const a = R() * 6.28, r = Math.sqrt(R()) * f.size * (0.4 + 0.6 * h), k = 1 - r / f.size * 0.6
        g.fx.particle(f.pos.x + Math.cos(a) * r, f.pos.y + 0.1, f.pos.z + Math.sin(a) * r, (R() - 0.5) * 0.4, 1.3 + R() * 1.7 * k, (R() - 0.5) * 0.4, 0.45 + R() * 0.4, 0.34 + k * 0.36, R() < 0.35 ? 0xffd36a : 0xff7a1e, 0.85, -1.2, 0.2)
      }
      if (R() < dt * 5 * h) g.fx.particle(f.pos.x + (R() - 0.5) * f.size, f.pos.y + 1.4, f.pos.z + (R() - 0.5) * f.size, (R() - 0.5) * 0.4, 1.5 + R(), (R() - 0.5) * 0.4, 1.8, 0.8, 0x1c1a18, 0.5, -0.3, 1.2)
    }
  }

  _burn(f) {
    const g = this.game, by = g.actorById(f.by), r2 = (f.size + 0.35) ** 2
    for (const t of [...g.targets()]) {
      if (!t.alive || t.vehicle) continue
      if (!((t.pos.x - f.pos.x) ** 2 + (t.pos.z - f.pos.z) ** 2 < r2) || !(Math.abs(t.pos.y - f.pos.y) < 1.6)) continue
      if (by && t !== by && !g.canHurt(by, t)) continue
      g.hurt(t, t.isPlayer ? 5 : 11, { by: by || null, dir: null, zone: 'torso', weapon: 'fire' })
    }
    for (const v of g.vehicles.list) if (!v.wrecked && v.pos.distanceToSquared(_p.copy(f.pos)) < (f.size + v.halfLen * 0.7) ** 2) g.hurtVehicle(v, 16, by)
  }

  snapshot() { return this.list.filter(f => !f.out && f.life - f.t > 2).map(f => ({ i: f.id, p: f.pos.toArray().map(r2), r: f.size, l: Math.round(f.life - f.t), by: f.by })) }
  clear() { for (const f of this.list) f.snd?.stop?.(); this.list.length = 0; this.byId.clear() }
}
