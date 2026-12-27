// Turns what happens in the game into sound, so that no other system has to know the names. Every machine listens for itself.
// The parts live in soundscape/: fight.js (bullets, blows, grenades), cars.js (damage, alarms, services), city.js (rooms,
// crowds, gangs, world events), works.js (machines, water, big buildings), year.js (special days, storms, food stands),
// tale.js (music for the story). game.audio does the playing.
import { addStrings, t } from '../ui/i18n.js'
import { contacts } from '../physics/contacts.js'
import { Impacts } from '../audio/impacts.js'
import { Fight } from './soundscape/fight.js'
import { Cars } from './soundscape/cars.js'
import { City } from './soundscape/city.js'
import { Works } from './soundscape/works.js'
import { Year } from './soundscape/year.js'
import { Tale } from './soundscape/tale.js'

addStrings('en', { 'audio.police': 'Police radio', 'audio.ambulance': 'Ambulance radio', 'audio.fire': 'Fire brigade radio' })
addStrings('nl', { 'audio.police': 'Politieradio', 'audio.ambulance': 'Ambulanceradio', 'audio.fire': 'Brandweerradio' })
const LABELS = { get police() { return t('audio.police') }, get ambulance() { return t('audio.ambulance') }, get fire() { return t('audio.fire') } }

const UP = { x: 0, y: 1, z: 0 }, SIDE = { x: 1, y: 0, z: 0 }

export default class Soundscape {
  static id = 'soundscape'
  static order = 96

  constructor(game) {
    this.game = game
    this.parts = [new Fight(this), new Cars(this), new City(this), new Works(this), new Year(this), new Tale(this)]
    this.offs = []; this.later = []; this.on = false; this.ms = 0
    this.onKey = (e) => this._key(e)
    this.told = new WeakMap(); this.bangs = []
    // whatever touches anything: audio/impacts.js
    this.impacts = new Impacts({ play: (n, o) => this.play(n, o), ears: () => game.camera.position, quality: () => game.quality?.name, mine: () => game.player?.vehicle })
  }

  start() {
    if (this.on) this.stop()
    const g = this.game, on = (n, f) => this.offs.push(g.events.on(n, (e) => { if (!this.on) return; try { f(e || {}) } catch (err) { this._oops(n, err) } }))
    this.on = true; this.lap = 0
    g.audio?.radio?.setLabels?.(LABELS)
    if (g.audio?.system) g.audio.system.litter = (p) => this.impacts.glassAt(p)
    addEventListener('keydown', this.onKey)
    for (const p of this.parts) p.start(on)
    this.offs.push(contacts.on((e) => { if (e.a?.car) this.told.set(e.a.car, g.time); if (e.b?.car) this.told.set(e.b.car, g.time); this.impacts.hear(e) }))
    on('personHit', (e) => { if (e.actor && e.vehicle) this._struck(e) })
    on('vehicleImpact', ({ vehicle: v, point: p, normal: n, impact }) => { if (v && p) this.bangs.push([v, { x: p.x, y: p.y, z: p.z }, n && { x: n.x, y: n.y, z: n.z }, impact]) })
    const mine = (e) => !e.by || e.by === g.player
    // these systems play an older sound in the same breath; it makes way
    on('jobDone', (e) => { if (mine(e)) this.swap('levelUp', 'jobLevel') })
    on('packageFound', (e) => { if (mine(e) && e.n !== e.of) this.swap('collectible', 'packageFound') })
    on('jumpDone', (e) => { if (mine(e)) this.swap('levelUp', 'uniqueJump') })
    on('raceFinished', (e) => { if (!mine(e) || e.time == null) return; const won = e.pos === 1 || (e.trial && e.best); this.swap(won ? 'missionPassed' : 'levelUp', won ? 'raceWin' : 'raceFinish'); if (won) this.play('crowdCheer', { volume: 0.7 }) })
    on('cash', (e) => { if (e.amount >= 1000) this.after(0, () => g.audio?.swap?.('cash', 'cashIn', { must: true })) })
    on('playerDied', (e) => { if (e.actor === g.player) this.play('wasted') })
    on('busted', (e) => { if (e.actor && e.actor !== g.player) this.play('cuffs', { pos: e.actor.pos }) })
  }

  stop() {
    if (!this.on) return
    this.on = false
    removeEventListener('keydown', this.onKey)
    for (const f of this.offs.splice(0)) f?.()
    this.later.length = 0
    for (const p of this.parts) p.stop()
    this.impacts.stop(); this.bangs.length = 0
    this.game.audio?.setTalking?.(false)
  }

  // a car that hit something without the physics telling so (moved by another machine, or by the old rules); looked at once
  // all contacts of the frame are in
  _bang([v, point, normal, impact]) {
    if (this.game.time - (this.told.get(v) ?? -9) < 0.12) return
    const m = v.def?.mass || 1500
    this.impacts.hear({ kind: 'hit', a: { id: 'v' + v.id, car: v, mass: m }, b: null, matA: 'sheet', matB: 'concrete', pos: point, normal: normal || UP, speed: impact, slide: 0, impulse: m * impact, energy: 0.5 * m * impact * impact, dvA: impact, dvB: 0, sizeA: v.def?.length || 4, sizeB: 0, id: 'old' + v.id, held: false })
  }

  // people are no bodies of the physics, so nobody else tells that a car struck one
  _struck({ actor: t, vehicle: v, speed }) {
    const m = v.def?.mass || 1500, J = (80 * m) / (80 + m) * speed
    this.impacts.hear({ kind: 'hit', a: { id: 'v' + v.id, car: v, mass: m }, b: { id: 'p' + t.id, actor: t, mass: 80 }, matA: 'sheet', matB: 'flesh', pos: { x: t.pos.x, y: t.pos.y + 0.8, z: t.pos.z }, normal: SIDE, speed, slide: 0, impulse: J, energy: 0.5 * J * speed, dvA: J / m, dvB: J / 80, sizeA: v.def?.length || 4, sizeB: 1.8, id: 'hit' + v.id + t.id, held: false })
  }

  play(name, opts) { return this.game.audio?.play(name, opts) }
  swap(old, name, opts) { return this.game.audio?.swap?.(old, name, opts) }
  // `seconds` from now; 0 is the next frame
  after(seconds, fn) { this.later.push([this.game.time + seconds, fn]) }
  // straight-line metres to the ears
  away(p) { const c = this.game.camera.position; return Math.hypot(p.x - c.x, (p.y || 0) - c.y, p.z - c.z) }
  _oops(what, e) { if (!(this.errors ??= new Set()).has(e.message)) { this.errors.add(e.message); console.warn('[soundscape]', what, e) } }

  // square brackets turn the dial both ways; X keeps going forward
  _key(e) {
    const g = this.game, d = e.code === 'BracketRight' ? 1 : e.code === 'BracketLeft' ? -1 : 0
    if (!d || e.repeat || !g.player?.vehicle || g.state !== 'playing' || g.modal?.isOpen || g.ui?.hud?.chatOpen || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    if (d > 0) g.audio?.radio?.next(); else g.audio?.radio?.previous?.()
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    if (this.later.length) for (let i = this.later.length - 1; i >= 0; i--) if (g.time >= this.later[i][0]) { const f = this.later.splice(i, 1)[0][1]; try { f() } catch (e) { this._oops('later', e) } }
    const hud = g.ui?.hud
    g.audio?.setTalking?.(!!(hud?.talking ?? hud?._subT))
    const r = g.systems?.get?.('races')?.mine, n = r?.L?.gates?.length
    if (n && r.L.laps > 1) { const l = Math.floor(r.gate / n); if (l > this.lap && r.gate < n * r.L.laps) this.swap('checkpoint', 'lap'); this.lap = l } else this.lap = 0
    if (this.bangs.length) for (const b of this.bangs.splice(0)) this._bang(b)
    this.impacts.update(dt)
    for (const p of this.parts) try { p.update(dt) } catch (e) { this._oops('update', e) }
    this.ms += (performance.now() - t0 - this.ms) * 0.02
  }
}
