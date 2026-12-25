// Vigilante: a criminal races through town. Ram the car to a standstill or box it in; the driver has to come out alive.
import { Job } from './Job.js'
import { flat } from './kit.js'
import { RoadDriver } from '../police/driver.js'
import { startPoint } from '../police/units.js'
import { outfit } from '../traffic/wardrobe.js'

const CARS = [['pico', 'regent', 'hauler'], ['palmetto', 'stallion', 'regent'], ['riptide', 'stallion', 'belmonte'], ['kestrel', 'belmonte', 'navaja'], ['phantasma', 'navaja', 'kestrel']]
const pick = (l) => l[Math.floor(Math.random() * l.length)]

export class Vigilante extends Job {
  begin() { this.v.sirenOn = true; this.bad = []; this.need = 0; this.hunt() }

  // the first levels are for learning: 1 at level one, 0 from level six on
  get easy() { return Math.max(0, 1 - (this.level - 1) / 5) }

  hunt() {
    this.need = 1 + Math.floor((this.level - 1) / 3); this.caught = 0
    this.clock = 120 + this.need * 45 + Math.round(this.easy * 45)
    this.note('jobs.vigilante.call')
  }

  spawn() {
    const g = this.game, p = this.v.pos, c = startPoint(g, p.x, p.z, 90 - this.easy * 20, 210 - this.easy * 60, 12) || g.roads.randomLanePoint(p.x, p.z, 80, 260)
    if (!c) return
    const v = g.vehicles.spawn(pick(CARS[Math.min(CARS.length - 1, Math.floor((this.level - 1) / 2))]), c.x, c.y, c.z, c.yaw, { mission: true })
    v.locked = false; v.called = true
    v.hp = 620 + Math.min(this.level, 12) * 45 - this.easy * 90
    v.def.kind === 'car' && (v.speed = 12)
    const n = g.npcs.spawn('ped', v.pos.x, v.pos.y, v.pos.z, { ...outfit(Math.random() < 0.5 ? 'gang_a' : 'gang_b'), yaw: v.yaw, group: 'job', hp: 90 })
    v.enter(n, 0)
    n.driver = true
    g.net?.sendVehicleSpawn(v)
    const b = { v, n, drive: new RoadDriver(g, v, this.pace), box: 0, state: 'run', t: 0, full: v.hp, limit: v.hp * (0.5 + this.easy * 0.15) }
    n.brain = (a, dt, npcs) => this.mind(b, a, dt, npcs)
    this.bad.push(b)
    this.flee(b)
  }

  get pace() { return 16 + Math.min(this.level, 12) * 1.4 - this.easy * 2.4 }

  flee(b) {
    const g = this.game, p = this.v.pos, q = b.v.pos
    let best = null, bs = -1e9
    for (let i = 0; i < 6; i++) { const c = g.roads.randomLanePoint(q.x, q.z, 220, 520); if (!c) continue; const s = flat(c, p) + Math.random() * 120; if (s > bs) { bs = s; best = c } }
    if (best) b.drive.go(best.x, best.z)
  }

  mind(b, a, dt, npcs) {
    if (a.vehicle) { a.pos.copy(a.vehicle.pos); a.vel.copy(a.vehicle.vel); a.yaw = a.vehicle.yaw; return }
    a.vel.set(0, 0, 0)
    a.emote = 'handsup'
    npcs.face(a, Math.atan2(this.who.pos.x - a.pos.x, this.who.pos.z - a.pos.z), dt, 6)
  }

  tick(dt) {
    const g = this.game
    if (this.bad.filter(b => b.state !== 'gone').length < Math.min(2, this.need - this.caught) && (this.spawnT = (this.spawnT ?? 0) - dt) <= 0) { this.spawnT = 1.5; this.spawn() }
    for (const b of [...this.bad]) {
      const v = b.v, d = flat(this.v.pos, v.pos), n = b.n
      b.t += dt
      const alive = n.alive && g.npcs.byId.has(n.id)
      if (b.state === 'run') {
        b.drive.update(dt)
        if (!alive || v.wrecked || v.sunk || n.vehicle !== v) { this.drop(b); this.note('jobs.vigilante.dead', null, 'warn'); continue }
        if (b.drive.arrived || b.drive.jams > 3) { b.drive.jams = 0; this.flee(b) }
        // on the first levels a driver with nobody close behind eases off, so that a lost chase can be picked up again
        b.drive.top = this.pace * (d > 80 ? 1 - this.easy * 0.3 : 1)
        // boxed in for three seconds, or a patrol car on the bumper for about twelve (seven at first)
        const close = 14 + this.easy * 4
        b.box = d < close ? b.box + (Math.abs(v.speed) < 2 + this.easy ? dt : dt * (0.25 + this.easy * 0.18)) : Math.max(0, b.box - dt * (0.3 - this.easy * 0.15))
        if (v.hp < b.limit || v.dmg.flat > 1 || b.box > 3) { b.state = 'stop'; b.t = 0; b.drive.halt(); this.say('jobs.vigilante.yield') }
        else if (d > 520) { this.drop(b); this.note('jobs.vigilante.away', null, 'warn') }
      } else if (b.state === 'stop') {
        b.drive.update(dt)
        if (!alive || v.wrecked) { this.drop(b); this.note('jobs.vigilante.dead', null, 'warn'); continue }
        if (Math.abs(v.speed) < 1 || b.t > 6) {
          const e = v.exitPoint(0, g.camera.position.clone())
          v.removeOccupant(n)
          n.driver = false
          n.pos.set(e.x, this.kit.floor(e.x, e.z, v.pos.y), e.z)
          n.from = v
          b.drive.free(); b.state = 'out'; b.t = 0
          if (v.dmg.fire) g.emergency?.douse(v)
        }
      } else if (b.state === 'out') {
        if (!alive) { this.drop(b); this.note('jobs.vigilante.dead', null, 'warn'); continue }
        if (d < 16 && b.t > 0.8) {
          this.pay(70 + this.level * 35)
          this.sound('checkpoint')
          this.note('jobs.vigilante.got', null, 'ok')
          this.S.step(this)
          this.drop(b, true)
          this.clock += 30
          if (++this.caught >= this.need) { this.passed(80 * this.level); this.hunt() }
        }
      }
    }
  }

  // out of the job; the arrested wait for the patrol, which means they are gone once nobody looks
  drop(b, held = false) {
    const g = this.game, i = this.bad.indexOf(b), n = b.n
    if (i >= 0) this.bad.splice(i, 1)
    if (b.state !== 'out') b.drive.free()
    b.state = 'gone'
    b.v.mission = false
    if (!n || !g.npcs.byId.has(n.id)) return
    n.driver = false
    if (held) { n.brain = (a, dt) => { a.vel.set(0, 0, 0); a.emote = 'handsup'; if ((a.heldT = (a.heldT || 0) + dt) > 20) { a.brain = null; a.emote = null } }; n.group = null } else if (n.vehicle) { if (n.alive) { n.vehicle.removeOccupant(n); g.npcs.remove(n) } } else { n.group = null; n.brain = null; n.emote = null }
  }
  end() { for (const b of [...this.bad]) this.drop(b) }

  view() {
    const b = this.bad.reduce((m, o) => (!m || flat(o.v.pos, this.v.pos) < flat(m.v.pos, this.v.pos) ? o : m), null)
    return {
      text: b && b.state === 'out' ? ['jobs.vigilante.arrest'] : ['jobs.vigilante.stop'],
      note: ['jobs.vigilante.count', { n: this.caught, of: this.need }],
      // what is left of the driver's nerve: goes down by ramming and by staying on the bumper
      bar: b && b.state === 'run' && (b.v.hp < b.full || b.box > 0.1) ? Math.min(1, Math.max(0, Math.min((b.v.hp - b.limit) / (b.full - b.limit), 1 - b.box / 3))) : null,
      at: b ? { x: b.v.pos.x, y: b.v.pos.y, z: b.v.pos.z, r: 3, color: 'hot', beam: true } : null,
      blips: this.bad.map(o => ({ x: o.v.pos.x, z: o.v.pos.z, kind: 'enemy', label: ['jobs.vigilante.car'] })),
    }
  }
}
