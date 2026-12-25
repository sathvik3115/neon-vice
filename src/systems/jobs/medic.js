// Paramedic: as many patients as the level counts, three berths in the back, one clock for everybody.
import { Job } from './Job.js'
import { flat } from './kit.js'

export class Medic extends Job {
  begin() { this.call() }

  call() {
    const v = this.v, h = this.home = this.kit.hospital(v.pos.x, v.pos.z), L = this.level
    if (!h) { this.fail('none'); return }
    this.sick = []
    let sum = 0, from = v.pos
    for (let i = 0; i < Math.min(L, 9); i++) {
      const k = this.kit.someKerb(h.x, h.z, 90, 260 + L * 45, (q) => this.sick.every(s => flat(s.at, q) > 45) && flat(q, v.pos) > 40)
      if (!k) continue
      sum += this.kit.length(from, k); from = k
      this.sick.push({ at: k, who: null, state: 'down' })
    }
    if (!this.sick.length) { this.fail('none'); return }
    sum += this.kit.length(from, h) * Math.ceil(this.sick.length / this.beds.length)
    this.clock = Math.round(sum / (11.5 + Math.min(L, 10) * 0.35)) + 28 + this.sick.length * 9
    this.note('jobs.medic.call', { n: this.sick.length })
  }

  get beds() { return this.v.def.seats.length > 3 ? [2, 3, 1] : [1] }
  get inside() { return this.sick.filter(s => s.state === 'in') }

  tick() {
    const v = this.v
    let free = this.beds.length - this.sick.filter(s => s.state === 'in' || s.state === 'board').length
    this.goal = null
    let bd = 1e9
    for (const s of this.sick) {
      if (s.state === 'home') continue
      if (s.who && !s.who.alive) { this.say('jobs.medic.dead'); this.fail('patient'); return }
      const d = flat(v.pos, s.at)
      if (s.state === 'down') {
        if (!s.who && d < 115) s.who = this.person(s.at.foot, { lie: true, yaw: s.at.yaw, hp: 80 })
        if (free > 0 && s.who && this.at(s.at, 10)) { const used = this.sick.map(o => (o === s ? -1 : o.bed)), bed = this.beds.find(b => !used.includes(b) && !v.occupants[b]); if (bed) { s.bed = bed; s.state = 'board'; free--; s.who.board(v, bed, true) } }
        else if (free > 0 && d < bd) { bd = d; this.goal = s.at }
      } else if (s.state === 'board') { if (s.who.aboard) { s.state = 'in'; this.clock += 6; this.sound('checkpoint'); this.say('jobs.medic.in.' + Math.floor(Math.random() * 3)) } else if (d > 30) { s.state = 'down'; s.bed = -1; s.who.mode = 'lie' } else this.goal = s.at }
    }
    const aboard = this.inside
    this.drop = aboard.length && !this.goal
    if (aboard.length && this.at(this.home, 11)) {
      for (const s of aboard) { s.state = 'home'; s.bed = -1; s.who.leave({ ...this.home.foot, vanish: true }); this.forget(s.who); this.pay(25 + this.level * 6) }
      this.clock += 8 * aboard.length
      this.sound('checkpoint')
      this.S.step(this)
      if (this.sick.every(s => s.state === 'home')) { this.passed(60 * this.level + this.clock); this.call() }
    }
  }

  bumped(drop) { if (this.inside.length) { this.clock -= Math.min(8, 1 + drop / 30); if (this.t - (this.ow || -9) > 4) { this.ow = this.t; this.say('jobs.medic.ouch') } } }

  view() {
    const to = this.drop ? this.home : this.goal || this.home, saved = this.sick.filter(s => s.state === 'home').length
    return {
      text: this.drop ? ['jobs.medic.drop'] : ['jobs.medic.get'],
      note: ['jobs.medic.count', { n: saved, of: this.sick.length, in: this.inside.length, max: this.beds.length }],
      at: { x: to.x, y: to.y, z: to.z, r: 5, color: this.drop ? 'good' : 'go' },
      blips: [...this.sick.filter(s => s.state === 'down').map(s => ({ x: s.at.x, z: s.at.z, kind: 'job', label: ['jobs.medic.patient'] })), { x: this.home.x, z: this.home.z, kind: 'hospital' }],
    }
  }
}
