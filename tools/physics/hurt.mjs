// The damage of one car in the lab (lab.mjs): real contacts of the solver into the real injury model, as game/vehicles/Damage.js
// does it. INJURY=<file> takes another version of src/physics/injury.js, for a before and after.
import { pathToFileURL } from 'node:url'
import { defOf } from './lab.mjs'
export const M = await import(process.env.INJURY ? pathToFileURL(process.env.INJURY).href : '../../src/physics/injury.js')
export const OLD = !M.Crash
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
export class Hurt {
  // how: { share, ram } as in Injury.blow
  constructor(L, car, seed = 3, how = {}) {
    this.car = car; this.I = new M.Injury(M.specFor(defOf(car.id)), rng(seed)); this.R = rng(seed + 77); this.how = how
    this.hp = 1000; this.blows = []; this.dv = 0; this.counted = 0; this.crash = OLD ? null : new M.Crash(); this.sum = this.done = 0; this.t = -9; this.fire = false
    L.contacts.on((e) => { const me = e.a === car.body ? 1 : e.b === car.body ? -1 : 0; if (!me) return; const dv = me > 0 ? e.dvA : e.dvB; if (dv >= 0.4) this.hit(L.time, e, dv, me) }, ['hit'])
  }
  hit(now, e, dv, sign) {
    let all, from = 0
    if (OLD) {
      if (now - this.t > 0.12) this.sum = this.done = 0
      this.t = now; this.sum += dv; this.dv = Math.max(this.dv, this.sum)
      const before = this.done; all = this.sum
      if (all < 1.5 || all < before * 1.06 + 0.2) return
      this.done = all; if (before) all = Math.max(1.51, Math.sqrt(all * all - before * before))
    } else { all = this.crash.add(now, dv); this.dv = Math.max(this.dv, this.crash.sum); if (!all) return; from = this.crash.from }
    const b = this.car.body, R = b.R, x = e.pos.x - b.x, y = e.pos.y - b.y + 0.5, z = e.pos.z - b.z, loc = (a, c, d) => [R[0] * a + R[3] * c + R[6] * d, R[1] * a + R[4] * c + R[7] * d, R[2] * a + R[5] * c + R[8] * d]
    const o = this.I.blow(...loc(x, y, z), ...loc(e.normal.x * sign, e.normal.y * sign, e.normal.z * sign), all, this.hp / 1000, {}, from, this.how)
    if (!o.stage) return
    this.hp = Math.max(1, this.hp - o.hp); this.blows.push(o.zone); this.counted++
    if (OLD) { if (this.I.dead || this.hp <= 1) { this.I.engine = 1; this.hp = Math.min(this.hp, 120) } if (this.R() < this.I.risk(o.hard) || (this.I.dead && o.hard > 12 && this.R() < 0.12)) this.fire = true } else if (this.hp <= 1) { this.I.engine = 1; this.fire = true }
    this.I.act()
  }
  // what the driver sees and feels
  get smoke() { const [l, d] = OLD ? [400, 260] : [M.LIGHT, M.DARK]; return this.fire ? 'FLAMES' : this.hp < d ? 'dark' : this.hp < l ? 'light' : '-' }
  get power() { const e = 1 - 0.72 * Math.pow(this.I.engine, 1.3), hp = this.hp; return this.I.dead ? 0 : Math.min(e, OLD ? (hp > 400 ? 1 : 0.42 + 0.58 * hp / 400) : hp > M.DARK ? 1 : 0.5 + 0.45 * hp / M.DARK) }
  get wheels() { const D = this.I.drive; return D.off.some(Boolean) ? 'lost ' + D.off.filter(Boolean).length : D.flat.some(Boolean) ? 'flat ' + D.flat.filter(Boolean).length : 'ok' }
  get steers() { const D = this.I.drive; return D.lock > 0.93 && D.play < 0.06 && Math.abs(D.pull) < 0.08 }
  get dents() { return Math.max(...this.I.zone) }
}
