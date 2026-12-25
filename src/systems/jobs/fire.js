// Firefighter: burning cars and buildings, put out from the driver's seat with the cannon on the roof.
import { Job } from './Job.js'
import { flat } from './kit.js'

let seq = 0

export class Fire extends Job {
  begin() { this.v.sirenOn = true; this.call() }

  call() {
    const v = this.v, L = this.level, g = this.game, want = Math.min(8, L + 1)
    this.jobs = []
    let sum = 0, from = v.pos
    const walls = (this.S.data?.fires || []).filter(f => { const d = Math.hypot(f[0] - v.pos.x, f[2] - v.pos.z); return d > 90 && d < 330 + L * 60 })
    for (let i = 0; i < want; i++) {
      let j = null
      if (i % 2 && walls.length) {
        const f = walls.splice(Math.floor(Math.random() * walls.length), 1)[0]
        j = { kind: 'wall', id: 'f' + ++seq, x: f[0], y: f[1], z: f[2], nx: f[3], nz: f[4], at: { x: f[5], y: f[6], z: f[7] }, heat: 1 }
      } else {
        const k = this.kit.someKerb(v.pos.x, v.pos.z, 90, 300 + L * 60, (q) => this.jobs.every(o => flat(o.at, q) > 50) && !g.vehicles.list.some(o => flat(o.pos, q) < 12))
        if (k) j = { kind: 'car', at: k, heat: 1, v: null }
      }
      if (j) { sum += this.kit.length(from, j.at); from = j.at; this.jobs.push(j) }
    }
    if (!this.jobs.length) { this.fail('none'); return }
    this.total = this.jobs.length
    this.clock = Math.round(sum / (11.5 + Math.min(L, 10) * 0.25)) + 20 + this.total * 13
    this.note('jobs.fire.call', { n: this.total })
  }

  tick(dt) {
    const g = this.game, v = this.v, F = this.S.fires
    for (const j of [...this.jobs]) {
      const d = flat(v.pos, j.at)
      if (!j.lit && d < 210) {
        j.lit = true
        if (j.kind === 'car') {
          const c = j.v = g.vehicles.spawn(g.vehicles.randomCarId(), j.at.x, j.at.y, j.at.z, j.at.yaw, { mission: true })
          c.called = true; c.hp = 60; c.dmg.fire = 60
          g.net?.sendVehicleSpawn(c)
        } else this.S.fireOn(j)
      }
      if (!j.lit) continue
      if (j.kind === 'car') { if (!g.vehicles.byId.has(j.v.id) || j.v.wrecked) { this.burnt(j); continue } j.v.dmg.fire = 60; j.v.active = true }
      if (d > 60) continue
      const p = j.kind === 'car' ? { x: j.v.pos.x, y: j.v.pos.y + 0.8, z: j.v.pos.z } : j, m = F.miss(v, p)
      if (m < (j.kind === 'car' ? 2.8 : 3.4)) j.heat -= dt / (2.6 + this.level * 0.12); else if (j.heat < 1) j.heat = Math.min(1, j.heat + dt * 0.05)
      if (j.kind === 'wall') { const f = F.list.get(j.id); if (f) f.heat = Math.max(0, j.heat) }
      if (j.heat <= 0) this.put(j)
    }
  }

  put(j) {
    this.jobs.splice(this.jobs.indexOf(j), 1)
    if (j.kind === 'car') { this.game.emergency?.douse(j.v); j.v.dmg.fire = 0; j.v.mission = false } else this.S.fireOff(j)
    this.pay(45 + this.level * 15)
    this.sound('checkpoint')
    this.clock += 5
    this.S.step(this)
    if (!this.jobs.length) { this.passed(70 * this.level + this.clock); this.call() }
  }
  burnt(j) { this.jobs.splice(this.jobs.indexOf(j), 1); if (j.v) j.v.mission = false; this.note('jobs.fire.lost', null, 'warn'); if (!this.jobs.length) this.call() }

  end() {
    for (const j of this.jobs) if (j.lit) { if (j.kind === 'wall') this.S.fireOff(j); else if (this.game.vehicles.byId.has(j.v.id)) { j.v.mission = false; if (!j.v.wrecked) { j.v.dmg.fire = 5 } } }
    this.S.jetOff(this.v)
  }

  view() {
    const v = this.v, j = this.jobs.reduce((m, o) => (!m || flat(o.at, v.pos) < flat(m.at, v.pos) ? o : m), null)
    if (!j) return null
    const close = flat(j.at, v.pos) < 42
    return {
      text: close ? ['jobs.fire.spray'] : ['jobs.fire.go'],
      note: ['jobs.fire.count', { n: this.total - this.jobs.length, of: this.total }],
      bar: close && j.heat < 1 ? Math.max(0, j.heat) : null,
      at: { x: j.at.x, y: j.at.y, z: j.at.z, r: 4, color: 'hot', beam: !close },
      blips: this.jobs.filter(o => o !== j).map(o => ({ x: o.at.x, z: o.at.z, kind: 'job', label: ['jobs.fire.one'] })),
    }
  }
}
