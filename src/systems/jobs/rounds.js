// Work that goes from stop to stop: courier, pizza, bus, rubbish and freight.
import { Job } from './Job.js'
import { flat } from './kit.js'

// a list of stops, one after the other; `serve` says what happens at each
class Round extends Job {
  plan(stops, pace = 13, spare = 0) {
    this.stops = stops; this.i = 0; this.work = 0
    if (!stops.length || !stops[0]) { this.fail('none'); return false }
    let sum = 0, from = this.v.pos
    for (const s of stops) { sum += this.kit.length(from, s); from = s }
    this.clock = this.total = Math.round(sum / (pace + Math.min(this.level, 12) * 0.3) + 12 + stops.length * (4 + spare))
    return true
  }
  get stop() { return this.stops?.[this.i] }
  // stops that lead from one to the next
  chain(from, n, rMin, rMax, get = null) {
    const out = []
    let p = from
    for (let i = 0; i < n; i++) {
      const s = (get && get(p)) || this.kit.someKerb(p.x, p.z, rMin, rMax, (k) => out.every(o => flat(o, k) > 40))
      if (s) { out.push(s); p = s }
    }
    return out
  }
  tick(dt) {
    const s = this.stop
    if (!s) return
    const here = this.at(s, s.r || 7)
    this.work = here ? this.work + dt : 0
    this.approach?.(s, dt)
    if (this.over || s !== this.stop) return
    if (here && this.work >= (s.hold || 0.4)) { this.work = 0; this.serve(s) }
  }
  next() { this.i++; this.sound('checkpoint'); this.S.step(this); if (!this.stop) this.complete() }
  view() {
    const s = this.stop
    if (!s) return null
    const key = `jobs.${this.kind}.`
    return {
      text: this.work > 0 && s.hold ? [key + (s.busy || 'busy')] : [key + (s.text || 'to'), { place: s.name || this.game.nav.zoneAt(s.x, s.z) }],
      note: this.extra?.() || ['jobs.stops', { n: this.i + 1, of: this.stops.length }],
      bar: this.work > 0 && s.hold > 1 ? this.work / s.hold : null,
      at: { x: s.x, y: s.y, z: s.z, r: 4.5, color: s.good ? 'good' : 'go' },
      blips: this.stops.slice(this.i + 1).filter(o => !this.hideNext).map(o => ({ x: o.x, z: o.z, kind: 'job', label: ['jobs.stop'] })),
    }
  }
}

export class Courier extends Round {
  begin() {
    const p = this.v.pos, L = this.level, depot = this.kit.address(['office', 'bank'], p.x, p.z, 30, 1500) || this.kit.nearest(['office', 'bank', 'hotel'], p.x, p.z)
    if (!depot) { this.fail('none'); return }
    depot.text = 'fetch'; depot.first = true
    const types = ['office', 'bank', 'hotel', 'clothes', 'gym', 'nightclub', 'hospital', 'bar', 'gunshop']
    this.plan([depot, ...this.chain(depot, Math.min(9, 2 + L), 160, 420 + L * 60, (q) => (Math.random() < 0.7 ? this.kit.address(types, q.x, q.z, 160, 500 + L * 80) : null))], 15.5)
    this.hideNext = false
  }
  serve(s) {
    if (s.first) this.say('jobs.courier.got')
    else this.pay(28 + this.level * 9)
    this.next()
  }
  complete() { this.passed(50 * this.level + this.clock * 2); this.begin() }
}

export class Pizza extends Round {
  begin() { this.want = Math.min(12, 2 + this.level); this.fed = 0; this.shop() }
  shop() {
    const p = this.v.pos, shop = this.kit.nearest(['diner', 'cafe'], p.x, p.z)
    if (!shop) { this.fail('none'); return }
    shop.text = 'fetch'; shop.first = true
    const n = Math.min(6, this.want - this.fed), L = this.level
    this.plan([shop, ...this.chain(shop, n, 90, 240 + L * 25)], 13.5)
    this.boxes = 0
  }
  approach(s) {
    // customers stand outside; slow down and hand it over, no need to stop
    if (s.first) return
    const v = this.v, d = flat(v.pos, s)
    if (!s.who && d < 110) { s.who = this.person(s.foot, { yaw: s.yaw + Math.PI / 2 }); s.who.look = v }
    if (s.who && !s.who.alive) { this.forget(s.who); this.note('jobs.pizza.lost', null, 'warn'); this.next(); return }
    if (s.who && flat(v.pos, s.who.n.pos) < 6 && Math.abs(v.speed) < 6.5) this.hand(s)
  }
  hand(s) {
    const g = this.game, n = s.who.n, left = this.clock / this.total
    n.vis?.reach?.(1)
    g.props?.spawn?.('flat', n.pos.x, n.pos.y + 1.1, n.pos.z, { yaw: n.yaw, vel: { x: 0, y: 1, z: 0 } })
    s.who.mode = 'go'; s.who.to = { x: s.foot.x + Math.sin(s.yaw) * 6, z: s.foot.z + Math.cos(s.yaw) * 6 }; s.who.t = 0
    this.forget(s.who)
    this.pay(16 + this.level * 5 + Math.round(12 * Math.max(0, left)))
    this.fed++; this.boxes--
    this.next()
  }
  serve(s) { if (s.first) { this.boxes = this.stops.length - 1; this.say('jobs.pizza.got'); this.next() } }
  complete() { if (this.fed < this.want) this.shop(); else { this.passed(45 * this.level + this.clock * 2); this.begin() } }
  extra() { return ['jobs.pizza.count', { n: this.fed, of: this.want, c: Math.max(0, this.boxes) }] }
}

export class Bus extends Round {
  begin() {
    const v = this.v, n = Math.min(12, 4 + this.level), first = this.kit.someKerb(v.pos.x, v.pos.z, 60, 260)
    if (!first) { this.fail('none'); return }
    // on in one direction, so that it feels like a line
    const dir = Math.random() * 6.28, line = [first]
    for (let i = 1; i < n; i++) {
      const p = line[i - 1], a = dir + Math.sin(i * 0.9) * 0.9
      const s = this.kit.someKerb(p.x + Math.sin(a) * 210, p.z + Math.cos(a) * 210, 0, 110, (k) => line.every(o => flat(o, k) > 90)) || this.kit.someKerb(p.x, p.z, 130, 330, (k) => line.every(o => flat(o, k) > 90))
      if (s) line.push(s)
    }
    line.forEach((s, i) => { s.hold = 2.4; s.r = 8; s.last = i === line.length - 1; s.good = s.last })
    this.riders = 0; this.happy = 1; this.hideNext = false
    this.plan(line, 7.5, 8)
  }
  approach(s) {
    if (s.crowd || flat(this.v.pos, s) > 105) return
    s.crowd = []
    if (s.last) return
    const n = 1 + Math.floor(Math.random() * 3), fx = Math.sin(s.yaw), fz = Math.cos(s.yaw)
    for (let i = 0; i < n; i++) { const p = this.person({ x: s.foot.x + fx * (i * 1.1 - 1), y: s.foot.y, z: s.foot.z + fz * (i * 1.1 - 1) }, { yaw: s.yaw + Math.PI / 2 }); s.crowd.push(p) }
  }
  bumped(drop) { if (drop > 12) this.happy = Math.max(0, this.happy - 0.04 - drop / 900) }
  tick(dt) {
    const s = this.stop
    if (s && this.work > 0.2 && !s.opened) {
      s.opened = true
      for (const d of ['door_fr', 'door_rr']) this.v.body.door(d, 1, 2.6)
      this.S.doors(this.v, ['door_fr', 'door_rr'], 2.6)
      const out = s.last ? this.riders : Math.min(this.riders, Math.floor(Math.random() * 3))
      this.riders -= out
      for (let i = 0; i < Math.min(3, out); i++) { const e = this.v.exitPoint(1, this.game.camera.position.clone()), p = this.kit.person({ x: e.x + i * 0.5, y: this.v.pos.y, z: e.z + i * 0.5 }, { yaw: this.v.yaw - 1.57 }); p.to = { x: s.foot.x + Math.random() * 3, z: s.foot.z + Math.random() * 3 }; p.mode = 'go' }
    }
    if (s?.opened && s.crowd) for (const p of s.crowd) if (p.alive && p.mode === 'wait') { p.mode = 'go'; const e = this.v.exitPoint(1, this.game.camera.position.clone()); p.to = { x: e.x, z: e.z, vanish: true }; p.t = 0 }
    super.tick(dt)
  }
  serve(s) {
    const n = s.crowd.filter(p => p.alive || !p.n).length
    for (const p of s.crowd) { this.forget(p); if (p.n && p.alive) p.remove() }
    this.riders += n
    this.pay((8 + n * 9 + this.level * 2) * (0.5 + this.happy * 0.5))
    this.next()
  }
  complete() { this.passed((60 * this.level + this.clock) * (0.4 + this.happy * 0.6)); this.begin() }
  extra() { return ['jobs.bus.count', { n: this.i + 1, of: this.stops.length, c: this.riders, h: Math.round(this.happy * 100) }] }
}

export class Rubbish extends Round {
  begin() {
    const p = this.v.pos, L = this.level, l = this.chain(p, Math.min(10, 3 + L), 90, 230)
    for (const s of l) { s.hold = 1.8; s.r = 8 }
    const d = this.S.data?.dump, tip = d ? this.kit.kerbBy(d[0], d[2], 450) : this.kit.someKerb(p.x, p.z, 400, 900)
    if (tip) { Object.assign(tip, { hold: 2.5, r: 9, text: 'tip', busy: 'tipping', good: true, tip: true }); l.push(tip) }
    this.plan(l, 9.5, 5)
  }
  approach(s) {
    if (s.tip || s.bags || flat(this.v.pos, s) > 100) return
    s.bags = []
    const P = this.game.props, f = s.foot
    if (P) for (let i = 0; i < 4; i++) { const b = P.spawn('sack', f.x + (i % 2) * 0.62 - 0.3, this.kit.floor(f.x, f.z, f.y) + 0.02, f.z + (i >> 1) * 0.6 - 0.3, { yaw: i * 1.3, tint: 0x2b2f33 }); if (b) s.bags.push(b) }
  }
  serve(s) {
    if (s.tip) { this.game.fx.smoke(this.v.pos, false, 2); this.pay(60 + this.level * 12) } else { for (const b of s.bags || []) this.game.props.remove(b); s.bags = []; this.pay(18 + this.level * 5) }
    this.next()
  }
  complete() { this.passed(55 * this.level + this.clock); this.begin() }
  end() { for (const s of this.stops || []) for (const b of s.bags || []) this.game.props?.remove(b) }
}

export class Cargo extends Round {
  begin() {
    const p = this.v.pos, L = this.level, d = this.S.data?.docks, from = (d && this.kit.kerbBy(d[0], d[2])) || this.kit.someKerb(p.x, p.z, 200, 600)
    if (!from) { this.fail('none'); return }
    Object.assign(from, { text: 'load', hold: 3, r: 9, busy: 'loading', load: true, name: null })
    const types = ['supermarket', 'clothes', 'diner', 'bar', 'nightclub', 'gunshop', 'hotel'], drops = this.chain(from, Math.min(5, 1 + Math.floor((L + 1) / 2)), 300, 1200, (q) => this.kit.address(types, q.x, q.z, 300, 1600))
    for (const s of drops) { s.hold = 2.4; s.r = 9; s.good = true; s.busy = 'unloading' }
    this.whole = 1; this.loaded = false
    this.plan([from, ...drops], 12, 4)
  }
  bumped(drop) {
    if (!this.loaded) return
    this.whole = Math.max(0, this.whole - drop / (650 - Math.min(this.level, 10) * 30))
    if (this.whole <= 0) this.fail('cargo')
  }
  serve(s) {
    if (s.load) { this.loaded = true; this.say('jobs.cargo.got') } else this.pay((90 + this.level * 22) * (0.3 + this.whole * 0.7))
    this.next()
  }
  complete() { this.passed((90 * this.level + this.clock) * this.whole); this.begin() }
  extra() { return this.loaded ? ['jobs.cargo.count', { n: this.i, of: this.stops.length - 1, c: Math.round(this.whole * 100) }] : ['jobs.stops', { n: this.i + 1, of: this.stops.length }] }
}
