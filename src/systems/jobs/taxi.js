// Taxi: people wave at the kerb, want to be somewhere in time and like a smooth ride.
import { Job } from './Job.js'
import { flat } from './kit.js'

const PLACES = ['cafe', 'diner', 'clothes', 'supermarket', 'bank', 'hotel', 'office', 'nightclub', 'bar', 'hospital', 'gym']
const EACH = 3

export class Taxi extends Job {
  begin() { this.done = 0; this.misses = 0; this.next() }

  next() {
    const p = this.v.pos
    this.fare = null; this.clock = null; this.state = 'seek'
    this.stop = this.kit.someKerb(p.x, p.z, 70, 240, (k) => !this.last || flat(k, this.last) > 60) || this.kit.someKerb(p.x, p.z, 60, 500)
    if (!this.stop) this.fail('none')
  }

  miss(key) { this.fare = null; this.note(key, null, 'warn'); if (++this.misses >= 3) { this.fail('misses'); return } this.next() }

  tick(dt) {
    const v = this.v, c = this.fare, d = flat(v.pos, this.stop)
    if (c && !c.alive) { this.forget(c); this.fare = null; this.miss('jobs.taxi.lost'); return }
    if (this.state === 'seek') {
      if (!c) { if (d < 110) { this.fare = this.person(this.stop.foot, { yaw: this.stop.yaw + Math.PI / 2 }); this.fare.look = v } else if (d > 420) this.next() }
      else if (this.at(this.stop, 9)) { c.board(v, v.def.seats.length > 3 ? c.side(v, 2, 3) : 1); this.state = 'board' }
    } else if (this.state === 'board') {
      if (c.aboard) this.ride()
      else if (d > 26) { c.mode = 'wait'; this.state = 'seek' }
    } else {
      if (!c.aboard) { this.forget(c); c.free(); this.miss('jobs.taxi.lost'); return }
      // hard braking and corners
      const a = Math.min(40, Math.hypot(v.vel.x - this.vx, v.vel.z - this.vz) / Math.max(dt, 0.008))
      this.vx = v.vel.x; this.vz = v.vel.z
      this.force += (a - this.force) * Math.min(1, dt * 3)
      if (this.force > 15) this.upset((this.force - 15) * 0.012 * dt)
      if (this.comfort <= 0) { this.say('jobs.taxi.enough'); if (this.still > 0 || Math.abs(v.speed) < 3) { c.leave(null); this.forget(c); this.miss('jobs.taxi.ran') } return }
      if (this.at(this.stop, 10)) this.arrive()
    }
  }

  ride() {
    const v = this.v, L = this.level, lo = 220 + Math.min(L, 10) * 50, hi = 620 + Math.min(L, 10) * 160
    const to = (Math.random() < 0.65 && this.kit.address(PLACES, v.pos.x, v.pos.z, lo, hi)) || this.kit.someKerb(v.pos.x, v.pos.z, lo, hi) || this.kit.someKerb(v.pos.x, v.pos.z, 120, 900)
    if (!to) { this.fail('none'); return }
    this.state = 'ride'; this.stop = to
    this.name = to.name || this.game.nav.zoneAt(to.x, to.z)
    this.dist = this.kit.length(v.pos, to)
    this.clock = this.total = this.kit.time(v.pos, to, L)
    this.comfort = 1; this.force = 0; this.vx = v.vel.x; this.vz = v.vel.z; this.moaned = 1
    this.say('jobs.taxi.hello.' + Math.floor(Math.random() * 3), { place: this.name })
  }

  upset(n) {
    this.comfort -= n
    if (this.comfort < this.moaned - 0.3) { this.moaned = this.comfort; this.say('jobs.taxi.moan.' + Math.floor(Math.random() * 3)) }
  }
  bumped(drop) { if (this.state === 'ride') this.upset(Math.min(0.3, 0.05 + drop / 800)) }

  arrive() {
    const L = this.level, fare = 18 + this.dist * 0.05 * (1 + L * 0.12), quick = this.clock / this.total > 0.25 ? 1 : 0.5, tip = Math.round(fare * 0.6 * Math.max(0, this.comfort) * quick)
    this.pay(fare + tip)
    this.say(this.comfort > 0.7 ? 'jobs.taxi.thanks' : 'jobs.taxi.bye')
    this.note('jobs.taxi.tip', { n: tip }, 'ok')
    this.fare.leave({ ...this.stop.foot })
    this.forget(this.fare)
    this.last = this.stop
    this.S.step(this)
    if (++this.done % EACH === 0) { this.misses = 0; this.passed(40 + 30 * L) }
    this.next()
  }

  timeout() { const c = this.fare; if (c) { c.leave(null); this.forget(c) } this.say('jobs.taxi.late'); this.miss('jobs.taxi.ran') }
  end() { if (this.fare) this.fare.leave(null) }

  view() {
    const s = this.stop, ride = this.state === 'ride'
    return {
      text: ride ? ['jobs.taxi.to', { place: this.name }] : this.state === 'board' ? ['jobs.taxi.board'] : ['jobs.taxi.seek'],
      note: ['jobs.taxi.count', { n: this.done % EACH + 1, of: EACH, c: Math.round(Math.max(0, this.comfort ?? 1) * 100) }],
      at: { x: s.x, y: s.y, z: s.z, r: 4.5, color: ride ? 'good' : 'go' },
    }
  }
}
