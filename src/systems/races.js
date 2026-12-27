// Races: street circuits, runs across town, a pair of boat races and a helicopter course, against opponents or against
// the clock. The host runs the race and the opponents; every machine puts its own player on the grid and shows their race.
import * as THREE from 'three'
import './races/strings.js'
import { t } from '../ui/i18n.js'
import { money } from '../ui/dom.js'
import { Guide } from './jobs/guide.js'
import { Progress } from './jobs/progress.js'
import { TRACKS, at, build, byId, grid, runway } from './races/tracks.js'
import { BoatRacer, Racer } from './races/racer.js'
import { Gates } from './races/gates.js'
import { getCarDef } from '../vehicles/CarModels.js'
import { outfit } from './traffic/wardrobe.js'
import { seat } from './traffic/drivers.js'

const NAMES = ['Vega', 'Duke', 'Roxy', 'Moreno', 'Dixie', 'Sal', 'Kit', 'Blaze']
const REACH = { car: 13, boat: 15, heli: 11.5 }, RIVALS = { car: 5, boat: 3, heli: 0 }, SHARE = [1, 0.5, 0.25]
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const clock = (s) => { if (!Number.isFinite(s)) return '-'; const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}` }

export default class Races {
  static id = 'races'
  static order = 61

  constructor(game) {
    this.game = game
    game.races = this
    this.guide = Guide.of(game)
    this.progress = Progress.of(game)
    this.race = null            // host: the race that is on
    this.mine = null            // this player's race
    this.left = []              // host: opponents' vehicles after a race
    this.signs = []
    this.ms = 0
  }

  // what is on offer: [{ id, name, kind, km, laps, prize, best, wins, x, z }]
  get list() { return TRACKS.map(T => { const L = this._line(T), s = this.signs.find(q => q.T === T); return { id: T.id, name: t('race.' + T.id), kind: T.kind, km: L ? L.total / 1000 : 0, laps: T.laps || 1, prize: T.prize, best: this.progress.best[T.id] ?? null, wins: this.progress.wins[T.id] || 0, x: s?.x ?? null, z: s?.z ?? null } }) }
  get active() { return this.mine && { id: this.mine.T.id, trial: this.mine.trial, position: this.mine.pos, gate: this.mine.gate } }

  _line(T) { return this.game.roads ? build(this.game, T) : null }
  // par time for the bonus of a time trial
  target(T) { return Math.round(T.line.total / (T.kind === 'heli' ? 33 : T.kind === 'boat' ? 20.5 : T.top * 0.56)) }

  // with a name it starts that race, without one the system comes to life
  start(arg, opts) {
    if (typeof arg === 'string') return this.begin(arg, opts)
    this.stop()
    this.on = true
    this.signT = 0
    const g = this.game
    this.blips = (l) => { if (!this.mine) for (const s of this.signs) l.push({ x: s.x, z: s.z, kind: 'race', label: t('race.open', { name: t('race.' + s.T.id) }) }) }
    g.blipSources.add(this.blips)
  }

  stop() {
    if (this.blips) this.game.blipSources.delete(this.blips)
    for (const s of this.signs) s.item.remove()
    this.signs = []
    this.mark?.remove(); this.mark = null; this.marked = null
    this.race = null; this.left.length = 0
    this._leave()
    this.on = false
  }

  // ---- the start signs ---------------------------------------------------------------------------
  _signs() {
    const g = this.game, kit = g.jobs?.kit
    if (this.signs.length || !g.roads || !kit) return
    for (const T of TRACKS) {
      const L = this._line(T)
      if (!L) { console.warn('[races] no course for', T.id); continue }
      let p
      if (T.sign) {
        const f = kit.kerbBy(T.sign[0], T.sign[1], 100)?.foot
        p = T.kind === 'heli' ? { x: T.sign[0], y: g.nav.heightAt(T.sign[0], T.sign[1]) ?? T.pad[1], z: T.sign[1] } : f
      } else p = at(L.pts, L.start || (T.loop ? L.length - 1 : 0))
      if (!p) continue
      const s = { T, x: p.x, y: p.y, z: p.z }
      s.item = g.interact.add({
        pos: new THREE.Vector3(p.x, p.y, p.z), radius: T.kind === 'car' ? 7 : 4, inVehicle: true, priority: 0.1,
        label: () => t('race.open', { name: t('race.' + T.id) }),
        canUse: (a) => !this.mine && !this.guide.owner && !this.guide.busy && (!a.vehicle || (a.seat === 0 && Math.abs(a.vehicle.speed) < 6)),
        onUse: () => this.menu(T),
      })
      this.signs.push(s)
    }
  }

  // the coloured ring at the nearest sign
  _sign() {
    const p = this.game.player.pos
    let best = null, bd = 120
    if (!this.mine) for (const s of this.signs) { const d = flat(s, p); if (d < bd) { bd = d; best = s } }
    if (best === this.marked) return
    this.marked = best
    this.mark?.remove()
    this.mark = best ? this.game.fx.marker(0xff3df0, best.T.kind === 'car' ? 4 : 2, false).set(best.x, best.y + 0.05, best.z) : null
  }

  fits(T, v) { return !!v && !v.wrecked && !v.sunk && (T.kind === 'car' ? !v.move || v.kind === 'bike' : v.kind === T.kind) }

  menu(T) {
    const g = this.game, L = T.line, v = g.player.vehicle, fit = this.fits(T, v)
    const sub = t('race.menu', { km: (L.total / 1000).toFixed(1), laps: L.laps > 1 ? t('race.laps', { n: L.laps }) : t('race.once') })
    const items = []
    if (RIVALS[T.kind]) items.push({ id: 'race', label: t('race.go'), detail: t('race.go.sub', { n: RIVALS[T.kind], p: money(T.prize) }) })
    items.push({ id: 'trial', label: t('race.trial'), detail: `${t('race.trial.sub', { b: this.progress.best[T.id] ? clock(this.progress.best[T.id]) : t('race.none') })}. ${t('race.targetis', { t: clock(this.target(T)) })}` })
    g.modal.open('race', { onClose: () => { if (g.ui.menuPanel.isOpen) g.ui.menuPanel.close() } })
    g.ui.menuPanel.open({
      title: t('race.' + T.id), subtitle: fit ? sub : `${sub}. ${t('race.lent', { name: this._lent(T) })}`, items,
      onPick: (id) => { g.modal.close(); this.begin(T.id, { trial: id === 'trial' }) },
      onClose: () => { if (g.modal.id === 'race') g.modal.close() },
    })
  }
  _lent(T) { return getCarDef(T.cars[0])?.name || T.cars[0] }

  // ---- the local player ----------------------------------------------------------------------------
  begin(id, { trial = false } = {}) {
    const g = this.game, T = byId(id)
    if (!T || !this._line(T) || !this.on || !g.player?.alive) return false
    if (this.mine || this.guide.busy || this.guide.owner) { g.ui.hud.notify(t('race.busy'), 'warn'); return false }
    if (!RIVALS[T.kind]) trial = true
    if (g.isHost) return this._open(T, trial, g.player, 'host')
    g.sysSend('races', { k: 'ask', i: id, t: trial })
    return true
  }
  quit() { if (!this.mine) return; if (this.game.isHost) this._out(this.race?.all.find(e => e.key === 'host'), 'quit'); else this.game.sysSend('races', { k: 'quit' }) }

  async _grid(m) {
    const g = this.game, T = byId(m.i), a = g.player, me = this.mine = { T, L: this._line(T), trial: m.t, slot: m.s, vid: m.v, gate: 0, pos: m.n, of: m.n, t: 0, state: 'grid', view: 0 }
    const far = a.vehicle?.id !== m.v || flat(a.pos, m.s) > 40
    if (far) await g.ui.hud.fade(true, 0.35)
    for (let i = 0; i < 40 && this.mine === me && !g.vehicles.byId.has(m.v); i++) await new Promise(r => setTimeout(r, 100))
    const v = g.vehicles.byId.get(m.v)
    if (this.mine !== me || !v) { if (far) g.ui.hud.fade(false, 0.2); return }
    if (a.vehicle !== v) {
      g.local.teleport(m.s.x, m.s.y + 0.5, m.s.z, m.s.yaw)
      v.enter(a, 0)
      v.owner = g.net?.id ?? null
      g.net?.sendEnter(v, 0)
      g.onEnterVehicle(v)
    }
    me.v = v
    v.controller = null
    v.place(m.s.x, m.s.y + (T.kind === 'car' ? 0.25 : 0), m.s.z, m.s.yaw)
    v.speed = 0; v.yawRate = 0
    if (T.kind === 'boat') { v.pos.y = -v.def.waterline; v.settled = true }
    v.hold = true
    g.cam.yaw = m.s.yaw - Math.PI; g.cam.pitch = 0.16
    me.gates = new Gates(g, T.kind)
    if (T.kind === 'car') me.gates.line(T.line.gates[0] && at(T.line.pts, T.line.start || 0.1))
    me.path = me.L.pts.filter((_, i) => i % 3 === 0)
    this._show()
    if (far) { for (let i = 0; i < 40 && !g.world.ready(m.s.x, m.s.z, 40); i++) await new Promise(r => setTimeout(r, 100)); g.ui.hud.fade(false, 0.4) }
  }

  _leave() {
    const me = this.mine
    this.mine = null
    this.big?.remove(); this.big = null
    if (!me) return
    if (me.v) me.v.hold = false
    me.gates?.remove()
    this.guide.hide('races')
  }

  // 3, 2, 1 in the middle of the screen
  _count(n) {
    const g = this.game
    this.big?.remove()
    const e = this.big = document.createElement('div')
    e.textContent = n || t('race.goword')
    e.style.cssText = `position:absolute;left:0;right:0;top:24%;text-align:center;font:400 ${n ? 9 : 7}rem/1 "Monoton","Righteous",sans-serif;color:${n ? '#fff' : '#3ef0c0'};text-shadow:0 0 24px #ff3df0,0 4px 0 #0006;pointer-events:none;z-index:6`
    g.ui.root.append(e)
    e.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.25 }, { transform: 'scale(.92)', opacity: 0 }], { duration: 960, easing: 'ease-out' }).onfinish = () => e.remove()
    g.audio?.play('raceStart', { step: n })
  }

  _show() {
    const me = this.mine, { T, L } = me, n = L.gates.length, k = me.gate % n, a = L.gates[k], last = me.gate >= n * L.laps - 1, b = last ? null : L.gates[(k + 1) % n]
    me.gates?.set(a, b)
    const best = this.progress.best[T.id], lap = Math.min(L.laps, Math.floor(me.gate / n) + 1)
    this.guide.show('races', {
      title: ['race.' + T.id], text: me.away ? ['race.back'] : me.trial ? ['race.trial'] : ['race.place', { p: me.pos, n: me.of }],
      note: L.laps > 1 ? ['race.lap', { l: lap, n: L.laps, c: k + 1, of: n }] : ['race.gate', { c: k + 1, of: n }],
      list: me.trial ? [[best ? ['race.best', { b: clock(best) }] : ['race.targetis', { t: clock(this.target(T)) }], false]] : null,
      timer: me.t, up: me.state === 'run', path: me.path, far: false,
      at: { x: a.x, y: a.y, z: a.z, r: 8, color: last ? 'good' : 'race', mark: T.kind === 'car', beam: true },
      blips: b ? [{ x: b.x, z: b.z, kind: 'race' }] : null,
    })
  }

  hear(m) {
    const g = this.game, H = g.ui.hud, me = this.mine
    switch (m.k) {
      case 'grid': this._grid(m); break
      case 'count': if (me) { me.state = 'count'; me.cd = 3; me.shown = 4 } break
      case 'gate': if (me) { me.gate = m.g; me.t = m.t; me.view = 0; g.audio?.play('checkpoint'); this._show() } break
      case 'st': if (me) { me.pos = m.p; me.of = m.n; me.away = m.a; if (Math.abs(me.t - m.t) > 0.5) me.t = m.t } break
      case 'note': H.notify(t(m.t), 'warn'); break
      case 'out': this._leave(); H.notify(t('race.why.' + m.w), 'warn'); g.audio?.play('missionFailed'); g.events.emit('raceFinished', { id: m.i, pos: null, time: null, trial: m.tr, by: g.player }); break
      case 'fin': this._finish(m); break
      case 'rows': if (!this.mine && (this.guide.owner === 'race-results')) this._rows(m.r); break
    }
  }

  _finish(m) {
    const g = this.game, T = byId(m.i), H = g.ui.hud, P = this.progress, old = P.best[T.id], first = !old || m.t < old
    const win = !m.tr && m.p === 1, share = m.tr ? 0 : SHARE[m.p - 1] || 0
    let cash = Math.round(T.prize * share), sub = t('race.time', { t: clock(m.t) })
    if (win) P.wins[T.id] = (P.wins[T.id] || 0) + 1
    if (first) P.best[T.id] = Math.round(m.t * 100) / 100
    if (m.tr && m.t <= this.target(T) && !P.wins['t.' + T.id]) { P.wins['t.' + T.id] = 1; cash = Math.round(T.prize * 0.6); sub += `. ${t('race.target', { n: money(cash) })}` } else if (cash) sub += `. ${t('race.prize', { n: money(cash) })}`
    if (first) H.notify(t('race.record', { t: clock(m.t) }), 'ok')
    this._leave()
    if (cash) { g.addCash(cash, true); P.earned.race = (P.earned.race || 0) + cash }
    H.banner(m.tr ? t('race.trial') : win ? t('race.won') : t('race.ended', { p: m.p }), sub, m.tr || share ? 'passed' : 'mission')
    g.audio?.play(win || (m.tr && first) ? 'missionPassed' : 'levelUp')
    if (!m.tr) { this._rows(m.r); this.rowsT = 11 }
    g.events.emit('raceFinished', { id: T.id, pos: m.tr ? null : m.p, of: m.n, time: m.t, trial: !!m.tr, best: first, prize: cash, by: g.player })
  }

  _rows(rows) {
    this.guide.show('race-results', { title: ['race.results'], text: '', note: '', list: rows.map(([n, s, key], i) => [`${i + 1}  ${key === this._key() ? t('race.you') : n}  ${s ? clock(s) : s === 0 ? t('race.dnf') : '...'}`, false]) })
  }
  _key() { return this.game.isHost ? 'host' : this.game.net?.id }

  // ---- host ------------------------------------------------------------------------------------------
  tell(e, m) { if (e.key === 'host') this.hear(m); else this.game.sysSend('races', { ...m, own: 1 }, e.key) }

  _open(T, trial, asker, key) {
    const g = this.game, L = this._line(T)
    if (this.race || !L) { this.tell({ key }, { k: 'note', t: 'race.busy' }); return false }
    if (asker.vehicle && !this.fits(T, asker.vehicle)) { this.tell({ key }, { k: 'note', t: 'race.wrong' }); return false }
    const all = [{ key, actor: asker, v: asker.vehicle }], sign = this.signs.find(s => s.T === T) || at(L.pts, L.start)
    if (!trial) for (const [k, a] of [['host', g.player], ...g.remotePlayers]) {
      if (a === asker || !a.alive || !a.vehicle || a.seat !== 0 || !this.fits(T, a.vehicle) || flat(a.pos, sign) > 60 || g.jobs?.running.has(k === 'host' ? null : k)) continue
      all.push({ key: k, actor: a, v: a.vehicle })
    }
    const rivals = trial ? 0 : Math.max(1, RIVALS[T.kind] + 1 - all.length), slots = grid(T, rivals + all.length)
    this._clear(slots, all)
    const R = this.race = { T, L, trial, all, t: 0, state: 'grid', wait: 0, sendT: 0 }
    const way = rivals ? (T.way2 ||= runway(T)) : null, hard = Math.min(4, this.progress.wins[T.id] || 0), start = Math.floor(Math.random() * NAMES.length)
    for (let i = 0; i < rivals; i++) {
      const p = slots[i], v = g.vehicles.spawn(T.cars[(start + i) % T.cars.length], p.x, p.y + 0.1, p.z, p.yaw, { mission: true })
      v.locked = false; v.settled = true
      v.hp = 3000                 // a race is a rough business
      if (T.kind === 'boat') v.pos.y = -v.def.waterline
      const n = g.npcs.spawn('ped', p.x, p.y, p.z, { ...outfit(), yaw: p.yaw, group: 'race' })
      n.driver = true
      seat(n, v)
      g.net?.sendVehicleSpawn(v)
      const back = T.loop ? (p.s > L.length / 2 ? p.s - L.length : p.s) : p.s - L.start
      const drive = new (T.kind === 'boat' ? BoatRacer : Racer)(g, v, way, way.zero + back, T.kind === 'boat' ? ((i % 3) - 1) * 7 : i % 2 ? 1.25 : -1.25, 1.02 - i * 0.025 + hard * 0.02, T.top)
      drive.nearT = 0
      all.push({ key: null, name: NAMES[(start + i) % NAMES.length], v, npc: n, drive, actor: n })
    }
    all.filter(e => e.key).forEach((e, i) => {
      const p = slots[rivals + i]
      if (!e.v) {
        e.v = g.vehicles.spawn(T.cars[0], p.x, p.y + 0.2, p.z, p.yaw, { mission: true })
        e.v.locked = false; e.v.hotwire = false; e.v.fuel = 1; e.lent = true
        g.net?.sendVehicleSpawn(e.v)
      }
      e.gate = 0; e.last = null; e.away = 0
      this.tell(e, { k: 'grid', i: T.id, t: trial, v: e.v.id, n: all.length, s: { x: p.x, y: p.y, z: p.z, yaw: p.yaw } })
    })
    return true
  }

  // nothing may stand on the grid
  _clear(slots, all) {
    const g = this.game, near = (p, r) => slots.some(s => flat(s, p) < r)
    for (const a of [...(g.traffic?.agents || [])]) if (near(a.v.pos, 32)) g.traffic.remove(a)
    for (const v of [...g.vehicles.list]) if (!v.ai && near(v.pos, 4.5) && !v.occupants.some(o => o?.isPlayer) && !all.some(e => e.v === v)) { if (v.bay) v.bay.car = null; g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
  }

  _run(dt) {
    const R = this.race, g = this.game, { T, L } = R, gates = L.gates.length * L.laps, leg = L.total / gates
    const people = R.all.filter(e => e.key)
    for (const e of people) if (e.key !== 'host' && !g.remotePlayers.has(e.key)) e.out = 'left'
    if (R.state === 'grid') {
      R.wait += dt
      for (const e of R.all) if (e.drive) e.drive.race(dt, 0)
      const ready = people.every(e => e.out || (e.actor.vehicle === e.v && flat(e.v.pos, e.actor.pos) < 5))
      if ((R.wait > 2.2 && ready) || R.wait > 9) { R.state = 'count'; R.wait = 0; for (const e of people) this.tell(e, { k: 'count' }) }
      return
    }
    if (R.state === 'count') {
      R.wait += dt
      for (const e of R.all) if (e.drive) e.drive.race(dt, 0)
      if (R.wait >= 3) { R.state = 'run'; for (const e of R.all) if (e.drive) e.drive.held = false }
      return
    }
    R.t += dt
    let lead = 0
    for (const e of people) if (!e.out && !e.time) lead = Math.max(lead, e.run || 0)
    if (!people.some(e => !e.out && !e.time)) lead = L.total
    for (const e of R.all) {
      if (e.drive) {
        if (e.gone) continue
        if (e.v.wrecked || e.v.sunk || !g.vehicles.byId.has(e.v.id) || (e.npc.vehicle !== e.v)) { e.gone = true; if (!e.time) e.out = 'wrecked'; e.drive.free(); continue }
        if (e.v.hp < 1200 && !e.v.dmg.fire) { e.v.hp += 60 * dt; e.v.dmg.ease(0.05 * dt) } // damage (nv-peds): parts mend with it
        e.drive.race(dt, lead)
        e.run = e.drive.run
        if (!e.time && e.run >= L.total) { e.time = R.t; e.drive.done = true; R.first ??= R.t }
        continue
      }
      if (e.out || e.time) continue
      const v = e.v, q = v.pos, G = L.gates[e.gate % L.gates.length]
      if (v.lost || !e.actor.alive) { this._out(e, 'wrecked'); continue }
      e.away = e.actor.vehicle === v ? 0 : e.away + dt
      if (e.away > 12) { this._out(e, 'left'); continue }
      if (R.first && R.t - R.first > 100) { this._out(e, 'time'); continue }
      // closest point of this frame's step to the middle of the gate
      const l = (e.last ||= { x: q.x, y: q.y, z: q.z }), dx = q.x - l.x, dy = q.y - l.y, dz = q.z - l.z, f = Math.max(0, Math.min(1, ((G.x - l.x) * dx + (G.z - l.z) * dz) / (dx * dx + dz * dz || 1)))
      const d = Math.hypot(l.x + dx * f - G.x, T.kind === 'heli' ? l.y + dy * f + 1.2 - G.y : 0, l.z + dz * f - G.z)
      l.x = q.x; l.y = q.y; l.z = q.z
      e.run = (e.gate + 1) * leg - Math.min(leg, flat(q, G))
      if (d <= REACH[T.kind] && e.away === 0) {
        e.gate++
        e.run = e.gate * leg
        if (e.gate >= gates) { e.time = R.t; R.first ??= R.t; this._order(); this.tell(e, { k: 'fin', i: T.id, t: e.time, p: R.all.indexOf(e) + 1, n: R.all.length, tr: R.trial, r: this._table() }); this._after(e) } else this.tell(e, { k: 'gate', g: e.gate, t: Math.round(R.t * 100) / 100 })
      }
    }
    if ((R.sendT -= dt) <= 0) {
      R.sendT = 0.3
      this._order()
      R.all.forEach((e, i) => { if (e.key && !e.out && !e.time) this.tell(e, { k: 'st', p: i + 1, n: R.all.length, t: Math.round(R.t * 10) / 10, a: e.away > 0 }) })
    }
    if (people.every(e => e.out || e.time)) {
      R.over = (R.over || 0) + dt
      if (R.over > 8 || R.trial || people.every(e => e.out) || R.all.every(e => e.out || e.time)) this._close()
    }
  }

  _order() { const w = (e) => (e.time ? 1e7 - e.time : e.out ? -1 : e.run || 0); this.race.all.sort((a, b) => w(b) - w(a)) }
  _table() { return this.race.all.map(e => [e.name || e.actor.name || 'Player', e.time ? Math.round(e.time * 10) / 10 : e.out ? 0 : null, e.key]) }
  _after(e) { if (e.lent) e.v.mission = false }

  _out(e, why) {
    if (!e || e.out || e.time) return
    e.out = why
    this._after(e)
    this.tell(e, { k: 'out', i: this.race.T.id, w: why, tr: this.race.trial })
  }

  _close() {
    const R = this.race, g = this.game
    this._order()
    if (!R.trial) for (const e of R.all) if (e.time && e.key) this.tell(e, { k: 'rows', r: this._table() })
    for (const e of R.all) if (e.key) this._after(e); else if (e.drive && !e.gone) { e.v.mission = false; this.left.push({ v: e.v, n: e.npc, drive: e.drive, t: 0 }) } else e.v.mission = false
    this.race = null
  }

  // Opponents drive on until they are out of sight, then they join the traffic or go.
  _tidy(dt) {
    const g = this.game
    for (let i = this.left.length - 1; i >= 0; i--) {
      const o = this.left[i], v = o.v
      o.t += dt
      const alive = g.vehicles.byId.has(v.id) && !v.wrecked && !v.sunk && o.n.vehicle === v
      if (alive) { o.drive.done = true; o.drive.race(dt, 1e6) }
      const d = Math.min(...g.playerList().map(p => flat(p.pos, v.pos)))
      if (alive && o.t < 2) continue
      if (alive && v.kind === 'car' && o.t < 40) {
        o.drive.free()
        o.n.group = null
        if (g.traffic?.adopt(v, o.n)) { this.left.splice(i, 1); continue }
        v.ai = v.controller = o.drive
      }
      if (alive && (d < 150 || (d < 260 && g.traffic?.seen(v.pos.x, v.pos.y + 1, v.pos.z)))) continue
      this.left.splice(i, 1)
      o.drive.free()
      if (!alive) { o.n.group = null; continue }
      v.removeOccupant(o.n)
      g.npcs.remove(o.n)
      g.net?.sendVehicleRemove(v); g.vehicles.remove(v)
    }
  }

  onNet(from, m) {
    if (m.own) { this.hear(m); return }
    if (!this.game.isHost) return
    const who = this.game.remotePlayers.get(from), T = byId(m.i)
    if (m.k === 'ask' && who && T && this._line(T)) this._open(T, !!m.t || !RIVALS[T.kind], who, from)
    else if (m.k === 'quit') this._out(this.race?.all.find(e => e.key === from), 'quit')
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    if ((this.signT -= dt) <= 0) { this.signT = 0.5; this._signs(); this._sign() }
    if (g.isHost) { if (this.race) this._run(dt); if (this.left.length) this._tidy(dt) }
    const me = this.mine
    if (me) {
      if (me.state === 'count') {
        const n = Math.ceil(me.cd)
        if (n !== me.shown && n >= 0) { me.shown = n; if (n) this._count(n) }
        if ((me.cd -= dt) <= 0) { me.state = 'run'; me.t = 0; this._count(0); if (me.v) me.v.hold = false }
      } else if (me.state === 'run') me.t += dt
      if ((me.view -= dt) <= 0 && me.v) { me.view = 0.25; this._show() }
    } else if (this.rowsT > 0 && (this.rowsT -= dt) <= 0) this.guide.hide('race-results')
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }
}
