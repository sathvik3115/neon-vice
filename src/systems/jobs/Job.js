// One job of one player. Runs on the host; what the player sees travels to them as a small view.
import { flat } from './kit.js'

export class Job {
  constructor(S, kind, who, v, level) {
    this.S = S; this.game = S.game; this.kit = S.kit
    this.kind = kind; this.who = who; this.v = v; this.level = level
    this.money = 0; this.t = 0; this.away = 0; this.still = 0
    this.clock = null        // seconds left
    this.hp = v.hp
    this.viewT = 0
    this.people = []
  }

  // ---- for the jobs themselves
  begin() {}
  tick() {}
  end() {}
  bumped() {}               // the vehicle lost `drop` of its 1000 points in one blow
  timeout() { this.fail('time') }
  view() { return null }

  near(p, r) { return !!p && flat(this.v.pos, p) < r + this.v.halfLen * 0.5 && Math.abs(this.v.pos.y - p.y) < 6 }
  at(p, r) { return this.still > 0.25 && this.near(p, r) }
  pay(n) { n = Math.round(n); if (n > 0) { this.money += n; this.S.tell(this.who, { k: 'pay', n, j: this.kind }) } }
  say(key, vars) { this.S.tell(this.who, { k: 'say', t: key, v: vars }) }
  note(key, vars, tone = 'info') { this.S.tell(this.who, { k: 'note', t: key, v: vars, c: tone }) }
  sound(name) { this.S.tell(this.who, { k: 'snd', n: name }) }
  fail(why) { this.S.finish(this, why) }
  passed(bonus) {
    this.pay(bonus)
    this.S.passed(this, bonus)
    this.level++
  }
  person(at, opts) { const p = this.kit.person(at, opts); this.people.push(p); return p }
  forget(p) { const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1) }

  update(dt) {
    const v = this.v, who = this.who
    this.t += dt
    if (v.wrecked || v.sunk) { this.S.finish(this, 'wrecked'); return }
    if (!who.alive) { this.S.finish(this, 'left'); return }
    if (who.vehicle !== v || who.seat !== 0) {
      // riders who fell off get a moment to get back on
      this.away += dt
      if (this.away > (v.kind === 'bike' ? 15 : 1)) this.S.finish(this, 'left')
      else if (this.away > 0.3) this.S.show(this, { title: [`jobs.${this.kind}.name`], text: ['jobs.back'], timer: v.kind === 'bike' ? 15 - this.away : null, at: { x: v.pos.x, y: v.pos.y, z: v.pos.z, r: 2, beam: false }, line: false })
      return
    }
    this.away = 0
    this.still = Math.abs(v.speed) < 1.1 ? this.still + dt : 0
    // a crash is a row of small blows: they count once, together
    if (v.hp < this.hp - 3) { this.blow = (this.blow || 0) + this.hp - v.hp; this.blowT ??= 0.7 }
    if (this.blow && (this.blowT -= dt) <= 0) { const n = this.blow; this.blow = 0; this.blowT = null; this.bumped(n) }
    this.hp = v.hp
    if (this.clock !== null && (this.clock -= dt) <= 0) { this.clock = null; this.timeout(); if (this.over) return }
    this.tick(dt)
    if (this.over) return
    if ((this.viewT -= dt) <= 0) { this.viewT = 0.25; const w = this.view(); if (w) { w.title ||= ['jobs.titled', { name: { t: `jobs.${this.kind}.name` }, n: this.level }]; if (w.timer === undefined) w.timer = this.clock; this.S.show(this, w) } }
  }
}
