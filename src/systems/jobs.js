// Side jobs: sit in the right vehicle, press one key, work until you get out. The host runs every job; a job belongs to
// the player who started it, who alone sees its objective and gets the money.
import * as THREE from 'three'
import './jobs/strings.js'
import { t } from '../ui/i18n.js'
import { money } from '../ui/dom.js'
import { Kit } from './jobs/kit.js'
import { Guide, say } from './jobs/guide.js'
import { Progress } from './jobs/progress.js'
import { Fires } from './jobs/fires.js'
import { activities, loadActivities } from './jobs/data.js'
import { Taxi } from './jobs/taxi.js'
import { Medic } from './jobs/medic.js'
import { Fire } from './jobs/fire.js'
import { Vigilante } from './jobs/vigilante.js'
import { Bus, Cargo, Courier, Pizza, Rubbish } from './jobs/rounds.js'

const JOBS = {
  taxi: { make: Taxi, cars: ['taxi', 'limo'] }, medic: { make: Medic, cars: ['ambulance'] }, fire: { make: Fire, cars: ['firetruck'] },
  vigilante: { make: Vigilante, cars: ['police', 'swat'] }, bus: { make: Bus, cars: ['bayline'] }, courier: { make: Courier, cars: ['razor'] },
  pizza: { make: Pizza, cars: ['marrow'] }, rubbish: { make: Rubbish, cars: ['gravelback'] }, cargo: { make: Cargo, cars: ['packhorse', 'hauler'] },
}
const BY_CAR = {}
for (const k in JOBS) for (const c of JOBS[k].cars) BY_CAR[c] = k
const _d = new THREE.Vector3()

export default class Jobs {
  static id = 'jobs'
  static order = 60

  constructor(game) {
    this.game = game
    game.jobs = this
    this.kinds = Object.keys(JOBS)
    this.kit = new Kit(game, (m) => game.sysSend('jobs', m))
    this.guide = Guide.of(game)
    this.progress = Progress.of(game)
    this.fires = new Fires(game)
    this.running = new Map()     // host: player id -> job
    this.mine = null             // the local player's own job: { kind, level, money }
    this.ms = 0
    this.onKey = (e) => this._key(e)
  }

  init() { return loadActivities() }
  get data() { return activities() }
  // what the local player is working at, or null
  get active() { return this.mine }

  // with a name it starts that job, without one the system comes to life
  start(arg) {
    if (typeof arg === 'string') return this.begin(arg)
    this.stop()
    this.on = true
    this.guide.start()
    const g = this.game
    this.item = g.interact.add({
      pos: (o) => (g.player.vehicle ? o.copy(g.player.pos) : null), radius: 3, inVehicle: true, hold: 0.6, priority: 0.2,
      label: () => t('jobs.start', { name: t(`jobs.${this.kindFor(g.player.vehicle)}.name`), n: this.level(this.kindFor(g.player.vehicle)) }),
      canUse: (a) => a.seat === 0 && !this.mine && g.time < this.offer && !!this.kindFor(a.vehicle) && !this.guide.busy && !this.guide.owner,
      onUse: () => this.toggle(),
    })
    this.offer = 0
    this.offs = [
      g.events.on('vehicleEnter', ({ vehicle, actor }) => {
        if (actor !== g.player || g.player.seat !== 0 || this.mine) return
        const kind = this.kindFor(vehicle)
        if (!kind || this.guide.busy || vehicle.story) return
        this.offer = g.time + 14
        g.ui.hud.notify(t('jobs.key', { name: t(`jobs.${kind}.name`) }))
      }),
    ]
    addEventListener('keydown', this.onKey)
  }

  stop() {
    removeEventListener('keydown', this.onKey)
    for (const f of this.offs || []) f()
    this.offs = null
    this.item?.remove(); this.item = null
    for (const j of this.running.values()) j.over = true
    this.running.clear(); this.kit.people.clear(); this.fires.clear()
    this.mine = null; this.on = false; this.jetOn = false
    this.guide.stop()
  }

  kindFor(v) { return (v && !v.wrecked && BY_CAR[v.carId]) || null }
  level(kind) { return (this.progress.levels[kind] || 0) + 1 }

  _key(e) {
    const g = this.game
    if (e.code !== 'KeyJ' || e.repeat || g.state !== 'playing' || g.modal.isOpen || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    if (g.player?.vehicle || this.mine) this.toggle()
  }

  // ---- the local player ------------------------------------------------------------------------
  toggle() { if (this.game.races?.active) this.game.races.quit(); else if (this.mine) this.quit(); else this.begin() }

  // starts the job that goes with the vehicle the local player drives; `kind` may ask for a particular one
  begin(kind = null) {
    const g = this.game, a = g.player, v = a?.vehicle, fits = this.kindFor(v)
    if (!v || a.seat !== 0 || !fits || (kind && kind !== fits)) { g.ui.hud.notify(t('jobs.nothing'), 'warn'); return false }
    if (this.mine || this.guide.busy || this.guide.owner) { g.ui.hud.notify(t('jobs.busy'), 'warn'); return false }
    const level = this.level(fits)
    if (g.isHost) return this._open(a, null, fits, level)
    g.sysSend('jobs', { k: 'go', j: fits, l: level })
    return true
  }
  quit() { if (!this.mine) return; if (this.game.isHost) { const j = this.running.get(null); if (j) this.finish(j, 'quit') } else this.game.sysSend('jobs', { k: 'quit' }) }

  // ---- host --------------------------------------------------------------------------------------
  _open(who, id, kind, level) {
    if (this.running.has(id) || !this.on || !JOBS[kind] || !who.vehicle || BY_CAR[who.vehicle.carId] !== kind) return false
    const j = new JOBS[kind].make(this, kind, who, who.vehicle, Math.max(1, Math.min(99, level | 0)))
    j.id = id
    this.running.set(id, j)
    this.tell(who, { k: 'open', j: kind, l: j.level })
    this.event(j, 'jobStarted', { kind, level: j.level })
    j.begin()
    return !j.over
  }

  // to the owner of a job, wherever they play
  tell(who, m) {
    if (who === this.game.player) this.hear(m)
    else for (const [id, a] of this.game.remotePlayers) if (a === who) { this.game.sysSend('jobs', { ...m, own: 1 }, id); return }
  }
  event(j, name, d) { this.game.events.emit(name, { ...d, by: j.who }); if (j.who !== this.game.player) this.tell(j.who, { k: 'ev', n: name, d }) }
  show(j, view) {
    if (j.who === this.game.player) { this.hear({ k: 'view', v: view }); return }
    // guests count the clock themselves: only news travels
    const key = JSON.stringify({ ...view, timer: 0 })
    if (key === j.sent && this.game.time - j.sentAt < 3) return
    j.sent = key; j.sentAt = this.game.time
    if (view.timer != null) view = { ...view, timer: Math.round(view.timer * 10) / 10 }
    this.tell(j.who, { k: 'view', v: view })
  }
  step(j) { this.event(j, 'jobStep', { kind: j.kind, level: j.level }) }
  passed(j, bonus) { this.tell(j.who, { k: 'level', j: j.kind, l: j.level, b: Math.round(bonus) }); this.event(j, 'jobDone', { kind: j.kind, level: j.level, pay: Math.round(bonus) }) }

  finish(j, why) {
    if (j.over) return
    j.over = true
    this.running.delete(j.id)
    try { j.end() } catch (e) { console.warn('[jobs]', j.kind, e) }
    for (const p of j.people) if (p.n) { if (p.aboard) p.leave(null); else p.free() }
    if (j.v.sirenOn && j.v !== j.who.vehicle) j.v.sirenOn = false
    this.tell(j.who, { k: 'over', j: j.kind, w: why, m: j.money, l: j.level })
    this.event(j, 'jobEnded', { kind: j.kind, level: j.level, reason: why, money: j.money })
  }

  fireOn(f) { const m = { k: 'burn', i: f.id, p: [f.x, f.y, f.z, f.nx, f.nz] }; this.fires.light(f.id, ...m.p); this.game.sysSend('jobs', m) }
  fireOff(f) { this.fires.out(f.id); this.game.sysSend('jobs', { k: 'dry', i: f.id }) }
  jetOff(v) { this.fires.jet(v.id, null); this.game.sysSend('jobs', { k: 'jet', v: v.id }) }
  doors(v, names, s) { this.game.sysSend('jobs', { k: 'door', v: v.id, n: names, s }) }

  // ---- what the owner of a job hears ---------------------------------------------------------------
  hear(m) {
    const g = this.game, H = g.ui.hud
    switch (m.k) {
      case 'open': this.mine = { kind: m.j, level: m.l, money: 0 }; g.audio?.play('missionStart'); break
      case 'view': if (this.mine) this.guide.show('jobs', m.v); break
      case 'pay': if (this.mine) this.mine.money += m.n; this.progress.earned[m.j] = (this.progress.earned[m.j] || 0) + m.n; g.addCash(m.n, true); break
      case 'say': H.subtitle('', say([m.t, m.v]), 3.2); break
      case 'note': H.notify(say([m.t, m.v]), m.c); break
      case 'snd': g.audio?.play(m.n); break
      case 'level': this.progress.levels[m.j] = Math.max(this.progress.levels[m.j] || 0, m.l); if (this.mine) this.mine.level = m.l + 1; H.banner(t('jobs.passed', { n: m.l }), m.b ? t('jobs.bonus', { n: money(m.b) }) : t(`jobs.${m.j}.name`), 'passed'); g.audio?.play('levelUp'); break
      case 'over': this.mine = null; this.guide.hide('jobs'); H.notify(`${t('jobs.why.' + m.w)}. ${m.m ? t('jobs.earned', { n: money(m.m) }) : ''}`, m.w === 'quit' || m.w === 'left' ? 'info' : 'warn'); break
      case 'ev': g.events.emit(m.n, { ...m.d, by: g.player }); break
    }
  }

  onNet(from, m) {
    const g = this.game
    if (m.own) { this.hear(m); return }
    if (g.isHost) {
      const who = g.remotePlayers.get(from)
      if (!who) return
      if (m.k === 'go') { if (!this._open(who, from, m.j, m.l)) g.sysSend('jobs', { k: 'note', t: 'jobs.busy', c: 'warn', own: 1 }, from) } else if (m.k === 'quit') { const j = this.running.get(from); if (j) this.finish(j, 'quit') } else if (m.k === 'jet' && who.vehicle?.id === m.v) this.fires.jet(m.v, m.d || null)
      return
    }
    if (this.kit.hear(m)) return
    if (m.k === 'burn') this.fires.light(m.i, ...m.p)
    else if (m.k === 'dry') this.fires.out(m.i)
    else if (m.k === 'jet') { if (g.player.vehicle?.id !== m.v || !m.d) this.fires.jet(m.v, m.d || null) }
    else if (m.k === 'door') { const v = g.vehicles.byId.get(m.v); if (v) for (const n of m.n) v.body.door(n, 1, m.s) }
  }

  snapshot() { return { seats: this.kit.seats(), fires: [...this.fires.list.values()].map(f => [f.id, f.pos.x, f.pos.y, f.pos.z, f.nx, f.nz]) } }
  restore(d) { for (const f of d.fires || []) this.fires.light(...f); setTimeout(() => { for (const [i, v, s] of d.seats || []) this.kit.hear({ k: 'in', i, v, s }) }, 800) }

  // the cannon works in every fire engine, job or not
  _cannon(dt) {
    const g = this.game, v = g.player.vehicle, on = !!v && v.carId === 'firetruck' && g.player.seat === 0 && !v.wrecked && !g.modal.isOpen && !!(g.input.fire || g.input._snap?.fire)
    if (!on) { if (this.jetOn) { this.jetOn = false; this.fires.jet(this.jetV, null); g.sysSend('jobs', { k: 'jet', v: this.jetV }) } return }
    this.jetOn = true; this.jetV = v.id
    this.fires.aim(_d)
    const d = [+_d.x.toFixed(2), +_d.y.toFixed(2), +_d.z.toFixed(2)]
    this.fires.jet(v.id, d)
    if ((this.jetT = (this.jetT || 0) - dt) <= 0) { this.jetT = 0.15; g.sysSend('jobs', { k: 'jet', v: v.id, d }) }
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    if (g.isHost) for (const j of [...this.running.values()]) { if (j.id !== null && !g.remotePlayers.has(j.id)) { this.finish(j, 'left'); continue }
      // one broken job must not stop the others
      try { j.update(dt) } catch (e) { console.warn('[jobs]', j.kind, e); this.finish(j, 'none') }
    }
    this._cannon(dt)
    this.fires.update(dt)
    this.guide.update(dt)
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }
}
