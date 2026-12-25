// Five gangs, the streets they hold and what they think of each player. The host decides; guests get turf, reputation,
// graffiti and who is fighting. A member at peace is an ordinary pedestrian (kind 'ped', src/systems/peds.js); in a
// fight the kind becomes 'enemy' and the combat code takes over. game.gangs, game.rep
import { t } from '../ui/i18n.js'
import { FACTIONS, IDS, LOOKS_PER_GANG } from './gangs/factions.js'
import { Turf } from './gangs/turf.js'
import { TurfMap } from './gangs/map.js'
import { Tags } from './gangs/tags.js'
import { prime } from './peds/brain.js'
import { G } from './peds/grid.js'
import { chatPlan, drop, start } from './peds/tasks.js'
import { getOut } from './traffic/drivers.js'

const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)], clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v)
const pair = (a, b) => (a < b ? a + ' ' + b : b + ' ' + a)
const HOSTILE = -0.35, FRIEND = 0.4, NEAR = 130, PEACE = 16
const PER = { low: 3, medium: 5, high: 7 }, SETTING = { low: 0.5, normal: 1, high: 1.4 }
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const standing = (v) => (v <= HOSTILE ? 'hostile' : v < -0.1 ? 'wary' : v < 0.15 ? 'neutral' : v < FRIEND ? 'warm' : 'friend')

export default class Gangs {
  static id = 'gangs'
  static order = 46

  constructor(game) {
    this.game = game
    game.gangs = this
    this.turf = new Turf()
    this.map = new TurfMap(game, this.turf)
    this.tags = new Tags(game)
    this.reps = new Map()   // player id -> { faction: -1..1 }
    this.squads = []
    this.on = false
    this.ms = 0
    this.savedTags = []
    game.rep = {
      get: (f, actor = game.player) => this._rep(actor?.id)[f] || 0,
      add: (f, n, actor = game.player) => this.addRep(actor, f, n),
      status: (f, actor = game.player) => standing(this._rep(actor?.id)[f] || 0),
      list: () => IDS.map(id => ({ id, name: t('city.f.' + id), colour: FACTIONS[id].css, value: this._rep(game.player?.id)[id] || 0, turf: this.turf.count(id) })),
    }
    game.city?.share('gangs', {
      pack: () => ({ t: this.turf.pack(), r: { ...(this.on && game.player ? this._rep(game.player.id) : this.mine || {}) }, g: this.on ? this.tags.pack() : this.savedTags }),
      unpack: (d) => { this.turf.unpack(d.t, IDS); this.mine = this._cleanRep(d.r); this.savedTags = Array.isArray(d.g) ? d.g : []; if (this.on && game.player) { this.reps.set(game.player.id, { ...this.mine }); this.tags.unpack(this.savedTags) } },
      reset: () => { this.turf.reset(); this.mine = {}; this.savedTags = []; if (this.on && game.player) this.reps.set(game.player.id, {}); this.tags.clear() },
    })
  }

  _cleanRep(r) { const o = {}; for (const f of IDS) if (Number.isFinite(r?.[f])) o[f] = clamp(r[f]); return o }
  _rep(id) { let r = this.reps.get(id); if (!r) this.reps.set(id, r = {}); return r }

  start() {
    const g = this.game
    this.stop()
    this.on = true
    this.free = !(g.mission?.def?.stages?.length) && !g.mission?.def?.lts
    this.reps.clear()
    if (g.isHost) { this.reps.set(g.player.id, { ...(this.mine || {}) }); this.tags.unpack(this.savedTags) }
    this.squadT = 3; this.memberT = 0; this.lookT = 0; this.tideT = 95; this.mapT = 0; this.carT = 25 + R() * 30; this.driftT = 60; this.clashT = 20; this.here = null; this.told = new Map(); this.hurtAt = new WeakMap()
    this.war = null; this.fights = 0; this.truces = new Map()
    const on = (n, f, host = true) => g.events.on(n, (e) => { if (this.on && (!host || g.isHost)) f(e) })
    this.offs = [
      on('npcHurt', (e) => this._hurt(e)),
      on('npcKilled', (e) => this._killed(e)),
      on('playerHurt', ({ by }) => { if (by && !by.isPlayer && by.kind !== 'cop') { if (g.isHost) this.backUp(g.player, by); else g.sysSend('gangs', { k: 'help', i: by.id }) } }, false),
      on('vehicleEnter', ({ vehicle }) => { if (g.isHost) this._stolen(vehicle, g.player); else g.sysSend('gangs', { k: 'stole', v: vehicle.id }) }, false),
      g.ui.on('mapToggle', ({ open }) => { if (this.on) this.map.legend(open, (f) => g.rep.status(f)) }),
    ]
  }

  stop() {
    if (!this.on) return
    const g = this.game
    if (g.isHost && g.player) { this.mine = { ...this._rep(g.player.id) }; this.savedTags = this.tags.pack() }
    this.on = false
    for (const f of this.offs) f()
    this.squads.length = 0
    this.tags.clear(); this.map.stop()
  }

  // ---- reputation ---------------------------------------------------------------------------------
  addRep(actor, f, n) {
    const g = this.game
    if (!FACTIONS[f] || !Number.isFinite(n) || !actor?.isPlayer) return
    if (!g.isHost) { g.sysSend('gangs', { k: 'rep+', f, n }); return }
    const r = this._rep(actor.id), was = r[f] || 0
    r[f] = clamp(was + n)
    if (actor === g.player) this._moved(f, was, r[f]); else if (g.remotePlayers.has(actor.id)) g.sysSend('gangs', { k: 'rep', r }, actor.id)
    g.events.emit('repChanged', { faction: f, value: r[f], before: was, actor })
  }

  _moved(f, was, now) {
    const a = standing(was), b = standing(now), g = this.game
    if (a === b) return
    const key = b === 'hostile' ? 'city.rep.hostile' : b === 'friend' ? 'city.rep.friend' : now > was ? 'city.rep.up' : 'city.rep.down'
    g.ui.hud.notify(t(key, { f: t('city.f.' + f) }), now > was ? 'ok' : 'warn')
  }

  // ---- members ------------------------------------------------------------------------------------
  member(f, x, y, z, yaw) {
    const g = this.game, a = g.npcs.spawn('ped', x, y, z, { lookKind: f, seed: Math.floor(R() * LOOKS_PER_GANG), yaw, hp: 90 })
    a.crowd = true
    prime(g.npcs.crowd, a)
    return a
  }

  near(f, pos, r) { return this.game.npcs.list.filter(a => a.alive && a.gang === f && flat(a.pos, pos) < r && Math.abs(a.pos.y - pos.y) < 8) }

  // foe: a player, a person, or the name of a gang
  fight(a, foe, secs = 26) {
    const g = this.game
    if (!g.isHost || !a?.alive || !a.gang || !foe) return
    const key = typeof foe === 'string' ? foe : foe.gang || foe.id
    if (key === a.gang || foe === a) return
    ;(a.war ??= new Map()).set(key, g.time + secs)
    if (a.kind === 'enemy') return
    if (a.vehicle) return   // people in cars are the business of whoever put them there
    if (a.ped) drop(a, a.ped)
    a.ped = null
    a.kind = 'enemy'
    a.brain = null
    a.weapon = pick(FACTIONS[a.gang].guns)
    a.gaze = null; a.emote = null; a.umbrella = false; a.fixed = false
    Object.assign(a.ai, { state: 'combat', seen: g.time, fleeT: 0, target: null, leash: 45, stuck: 0, path: null, acc: 0.8, pauseT: 0.5 + R() * 0.9, shotT: 0, visT: 0 })
    a.ai.home.copy(a.pos)
    a.ai.lastSeen.copy(typeof foe === 'string' ? a.pos : foe.pos)
    this.fights++
    g.sysSend('gangs', { k: 'fight', i: a.id, w: a.weapon })
    g.events.emit('gangFight', { npc: a, on: true })
  }

  // the time is up: both sides around here stop together
  _truce(a, k) {
    this.truces.set(pair(a.gang, k), this.game.time + 25)
    for (const n of this.game.npcs.list) if (n.war && flat(n.pos, a.pos) < 90) { if (n.gang === a.gang) n.war.delete(k); else if (n.gang === k) n.war.delete(a.gang) }
  }

  calm(a) {
    const g = this.game
    a.war = null
    if (a.kind !== 'enemy') return
    a.kind = 'ped'; a.weapon = null; a.aiming = false; a.aimPitch = 0; a.crouch = false; a.brain = null; a.ped = null
    a.ai.aggressive = false; a.ai.fleeT = 0; a.vel.set(0, 0, 0)
    prime(g.npcs.crowd, a)
    g.sysSend('gangs', { k: 'calm', i: a.id })
    g.events.emit('gangFight', { npc: a, on: false })
  }

  raise(f, pos, r, foe, secs) { for (const a of this.near(f, pos, r)) this.fight(a, foe, secs) }

  // a gun in the face or a push too many (called by the pedestrian mind)
  provoked(a, by) {
    if (!by?.isPlayer) { this.fight(a, by); return }
    this.addRep(by, a.gang, -0.05)
    this.game.npcs.crowd?.say(a, 'angry', true)
    this.raise(a.gang, a.pos, 22, by)
  }

  // friends of a player join in
  backUp(player, foe) {
    if (!foe?.alive || foe.isPlayer || foe.kind === 'cop' || foe.group === 'police') return
    const r = this._rep(player.id)
    for (const a of this.game.npcs.list) if (a.alive && a.gang && a.gang !== foe.gang && !a.vehicle && (r[a.gang] || 0) >= FRIEND && flat(a.pos, player.pos) < 38) this.fight(a, foe)
  }

  _hurt({ npc, by, weapon, died, amount }) {
    const g = this.game
    if (!by || by === npc) return
    if (by.isPlayer && (npc.kind === 'enemy' || npc.gang)) this.backUp(by, npc)
    if (!npc.gang || died) return
    if (by.isPlayer) {
      if (weapon === 'object' && amount < 9) return
      if (g.time - (this.hurtAt.get(npc) || -9) > 3) { this.hurtAt.set(npc, g.time); this.addRep(by, npc.gang, weapon === 'car' ? -0.02 : -0.04) }
      this.fight(npc, by)
      this.raise(npc.gang, npc.pos, 32, by)
    } else if (by.kind !== 'cop') {
      // blows between two gangs that are at it already do not prolong the fight, and a truce holds for a while
      if (by.gang && (npc.war?.has(by.gang) || this.truces.get(pair(npc.gang, by.gang)) > g.time)) return
      this.fight(npc, by); if (by.gang) this.raise(npc.gang, npc.pos, 28, by)
    }
  }

  _killed({ npc, by }) {
    const f = npc.gang
    if (!f || !by) return
    const a = this.turf.at(npc.pos.x, npc.pos.z)
    if (by.isPlayer) {
      this.addRep(by, f, -0.13)
      const r = this._rep(by.id), helped = new Set()
      for (const o of this.game.npcs.list) if (o.alive && o.gang && o.gang !== f && o.war?.has(f) && flat(o.pos, npc.pos) < 60) helped.add(o.gang)
      for (const o of IDS) if (o !== f) this.addRep(by, o, helped.has(o) ? 0.08 : 0.015)
      if (a && this.free) {
        if (a.owner === f) { const l = this.turf.rivals(a).sort((p, q) => (r[q] || 0) - (r[p] || 0)); if (l.length) this._push(a, l[0], 0.12, by) } else if (a.owner !== f) this._push(a, a.owner, 0.05, by)
      }
      this.raise(f, npc.pos, 40, by)
    } else if (by.gang && a && this.free) this._push(a, by.gang, 0.05)
  }

  _stolen(v, by) {
    if (!v?.gang || !by || v.takenBy) return
    v.takenBy = by.id
    if ((this._rep(by.id)[v.gang] || 0) >= FRIEND) return
    this.addRep(by, v.gang, -0.08)
    this.raise(v.gang, v.pos, 35, by)
  }

  // ---- turf ---------------------------------------------------------------------------------------
  _push(a, f, n, by = null) {
    const old = this.turf.push(a, f, n)
    if (old) this._flipped(a, old, by)
  }

  // for missions and the economy: give an area to a gang
  take(id, f, by = null) { const a = this.turf.byId.get(id); if (!a || !FACTIONS[f] || !this.game.isHost || a.owner === f) return false; const old = a.owner; this.turf.set(a, f, 0.6); this._flipped(a, old, by); return true }

  _flipped(a, old, by) {
    const g = this.game
    if (this.war?.a === a) this.war = null
    if (by?.isPlayer) this.addRep(by, a.owner, 0.1)
    g.sysSend('gangs', { k: 'turf', i: a.i, o: a.owner, s: a.s, was: old })
    this._news(a, old, by)
  }

  _news(a, old, by) {
    const g = this.game, p = g.player
    g.events.emit('turfChanged', { turf: a.id, name: t('city.t.' + a.id), from: old, to: a.owner, by })
    if (p && (by === p || (p.pos.x > a.x0 - 400 && p.pos.x < a.x1 + 400 && p.pos.z > a.z0 - 400 && p.pos.z < a.z1 + 400))) g.ui.hud.notify(t('city.turf.taken', { f: t('city.f.' + a.owner), t: t('city.t.' + a.id) }), 'info')
  }

  // out of sight areas change hands by arithmetic; near a player a rival crew really turns up
  _tide() {
    const g = this.game, busy = new Set(g.playerList().map(p => this.turf.at(p.pos.x, p.pos.z)).filter(Boolean))
    for (const a of this.turf.list) if (!busy.has(a)) a.s = Math.min(1, a.s + 0.05)
    if (busy.size && R() < 0.5 && !this.war) { const a = pick([...busy]), l = this.turf.rivals(a); if (l.length && this.attack(a.id, pick(l))) return }
    const l = this.turf.list.filter(a => !busy.has(a) && this.turf.rivals(a).length), a = pick(l)
    if (a) this._push(a, pick(this.turf.rivals(a)), 0.25 + R() * 0.45)
  }

  // a crew of rivals comes for the area a player is in
  attack(id, f, n = 4) {
    const g = this.game, a = this.turf.byId.get(id), crowd = g.npcs.crowd
    if (!g.isHost || !a || a.owner === f || this.war || !crowd?.grid?.ready) return false
    const p = g.playerList().find(q => this.turf.at(q.pos.x, q.pos.z) === a && q.pos.y < 500)
    if (!p) return false
    const c = this._spot(p.pos, 38, 85, a)
    if (!c) return false
    if (!this.squads.some(s => s.f === a.owner && s.list.length && flat(s, p.pos) < 100)) { const d = this._spot(p.pos, 25, 70, a); if (d) this.squads.push(this._squad(a.owner, d, 3)) }
    const s = this._squad(f, c, n)
    s.raid = true
    this.squads.push(s)
    this.war = { a, f, squad: s, until: g.time + 110, met: false }
    const m = { k: 'war', a: f, b: a.owner, t: a.id }
    this._warNews(m); g.sysSend('gangs', m)
    return true
  }
  _warNews(m) { const g = this.game, a = this.turf.byId.get(m.t); if (a && this.turf.at(g.player.pos.x, g.player.pos.z) === a) g.ui.hud.notify(t(m.held ? 'city.turf.held' : 'city.turf.war', { a: t('city.f.' + m.a), b: t('city.f.' + m.b), f: t('city.f.' + m.b), t: t('city.t.' + m.t) }), 'warn') }

  _warTick() {
    const w = this.war, g = this.game
    if (!w) return
    const a = w.a, raid = w.squad.list.filter(n => n.alive), home = g.npcs.list.filter(n => n.alive && n.gang === a.owner && !n.vehicle && raid.some(r => flat(r.pos, n.pos) < 95))
    if (w.squad.left) return
    if (home.length && raid.length) {
      w.met = true
      for (const r of raid) { this.fight(r, a.owner, 30); r.ai.aggressive = true }
      for (const h of home) if (raid.some(r => flat(r.pos, h.pos) < 45)) this.fight(h, w.f, 30)
    }
    if (raid.length && home.length && g.time < w.until) return
    this.war = null
    if (raid.length && w.met && !home.length) { const old = a.owner; this.turf.set(a, w.f, 0.5); this._flipped(a, old, null) } else if (!raid.length) { a.s = Math.min(1, a.s + 0.3); const m = { k: 'war', held: 1, a: w.f, b: a.owner, t: a.id }; this._warNews(m); g.sysSend('gangs', m) }
    for (const r of raid) r.ai.aggressive = false
  }

  // ---- crews on the corner --------------------------------------------------------------------------
  _squad(f, at, n) { return { f, x: at.x, y: at.y, z: at.z, left: n, list: [], actT: 2 + R() * 4, born: this.game.time } }

  _spot(pos, r0, r1, a) {
    const c = this.game.npcs.crowd, q = c.grid
    for (let k = 0; k < 6; k++) {
      const i = q.pick(pos.x, pos.z, r0, r1, 1 << G.pave | 1 << G.other, 10)
      if (i < 0) continue
      const x = q.cx(i), z = q.cz(i), y = q.height(i)
      if (y < 0.15 || y > 60 || Math.abs(y - pos.y) > 12 || (a && this.turf.at(x, z) !== a) || c.seen(x, y, z) || this.squads.some(s => flat(s, { x, z }) < 24)) continue
      return { x, y, z }
    }
    return null
  }

  wanted(p, a) {
    const g = this.game, h = g.sky.hour, base = (PER[g.quality.name] ?? 5) * (SETTING[g.ui.settings?.get?.('pedestrians')] ?? 1)
    return Math.round(base * (h < 4 ? 0.9 : h < 11 ? 0.45 : h < 17 ? 0.8 : 1.15) * (1 - 0.5 * (g.weather?.rain ?? 0)) * (this.free ? 1 : 0.4) * (0.7 + 0.3 * a.s))
  }

  _crews() {
    const g = this.game, crowd = g.npcs.crowd
    this.squads = this.squads.filter(s => { s.list = s.list.filter(a => a.alive && g.npcs.byId.has(a.id)); return s.left > 0 || s.list.length })
    for (const p of g.playerList()) {
      if (!p.alive || p.pos.y > 500 || Math.hypot(p.vel.x, p.vel.z) > 16) continue
      const a = this.turf.at(p.pos.x, p.pos.z)
      if (!a) continue
      let n = 0
      for (const s of this.squads) if (s.f === a.owner && flat(s, p.pos) < NEAR) n += s.left + s.list.length
      const want = this.wanted(p, a)
      if (n < want) { const c = this._spot(p.pos, 28, 85, a); if (c) this.squads.push(this._squad(a.owner, c, Math.min(want - n + 1, 2 + Math.floor(R() * 2)))); continue }
      // where two areas meet, the neighbours show themselves too
      if (this.turf.edge(a, p.pos.x, p.pos.z) < 90 && this.free) {
        const o = a.next.find(q => q.owner !== a.owner && p.pos.x > q.x0 - 90 && p.pos.x < q.x1 + 90 && p.pos.z > q.z0 - 90 && p.pos.z < q.z1 + 90)
        if (o && !this.squads.some(s => s.f === o.owner && flat(s, p.pos) < NEAR)) { const c = this._spot(p.pos, 28, 95, o); if (c) this.squads.push(this._squad(o.owner, c, 2)) }
      }
    }
  }

  // one person at a time: building somebody takes a few milliseconds
  _fill() {
    const g = this.game, crowd = g.npcs.crowd
    for (const s of this.squads) {
      if (s.left <= 0) continue
      const h = R() * 6.28, r = s.list.length ? 1 + R() : 0, x = s.x + Math.sin(h) * r, z = s.z + Math.cos(h) * r
      if (crowd.seen(s.x, s.y, s.z) || crowd.nearest(s.x, s.z) > 150) { s.left = 0; continue }
      s.left--
      if (!crowd.grid.at(x, z)) continue
      const a = this.member(s.f, x, s.y, z, R() * 6.28)
      a.squad = s
      s.list.push(a)
      return
    }
  }

  // standing about together, business, and back to the corner when they drift off
  _idle(s) {
    const g = this.game, crowd = g.npcs.crowd, l = s.list.filter(a => a.kind === 'ped' && a.ped?.mode === 'calm' && !a.vehicle && !a.brain && !a.downT)
    s.actT = 9 + R() * 14
    if (s.left || !l.length) return
    for (const a of l) if (flat(a.pos, s) > 24 && a.ped.task?.id !== 'back' && crowd.maySearch()) { const path = crowd.path(a, a.ped, s.x + (R() - 0.5) * 3, s.z + (R() - 0.5) * 3); if (path) start(a, a.ped, 'back', { path }) }
    const close = l.filter(a => flat(a.pos, s) < 9 && a.ped.task?.id !== 'tag' && !a.ped.task?.talk)
    if (close.length > 1 && R() < 0.65) chatPlan(crowd, s.x, s.z, close.slice(0, 3), 16 + R() * 22)
    else if (close.length && R() < 0.35) this._deal(close[0])
  }

  // a passer-by comes over, something changes hands
  _deal(a) {
    const g = this.game, crowd = g.npcs.crowd
    const b = g.npcs.list.find(n => n.kind === 'ped' && !n.gang && n.alive && n.crowd && !n.brain && n.ped?.mode === 'calm' && !n.ped.lead && !n.ped.mates && !n.sit && !n.ped.task?.talk && flat(n.pos, a.pos) < 22 && n.ped.traits.nerve > 0.25)
    if (!b || !crowd.maySearch()) return null
    const x = a.pos.x + Math.sin(a.yaw) * 0.95, z = a.pos.z + Math.cos(a.yaw) * 0.95, path = crowd.path(b, b.ped, x, z)
    if (!path) return null
    drop(a, a.ped)
    start(a, a.ped, 'deal', { yaw: a.yaw, acts: [[null, 4], ['talk', 14]] })
    start(b, b.ped, 'deal', { path, x, z, at: a.pos, acts: [['talk', 2.4], [null, 1.6], ['shrug', 1.2]], onEnd: () => { b.ped.did = 'deal' } })
    const swap = () => { if (a.alive && b.alive && a.ped && b.ped?.task?.id === 'deal' && flat(a.pos, b.pos) < 1.8) { this._reach(a); this._reach(b); return true } return false }
    let n = 0
    const wait = () => { if (n++ > 14 || swap()) return; crowd.later(1, wait) }
    crowd.later(3, wait)
    return b
  }
  _reach(a) { a.vis.reach?.(1); this.game.sysSend('gangs', { k: 'reach', i: a.id }) }

  // called by the 'tag' habit when the can is empty; the wall is in the task
  paint(a, w) {
    const f = a.gang, y = a.pos.y + 1.35, yaw = Math.atan2(w.nx, w.nz)
    if (this.tags.add(f, w.x, y, w.z, yaw)) this.game.sysSend('gangs', { k: 'tag', d: [f, w.x, y, w.z, yaw] })
  }
  hiss(a) { this._hiss(a.pos); this.game.sysSend('gangs', { k: 'hiss', p: [+a.pos.x.toFixed(1), +a.pos.y.toFixed(1), +a.pos.z.toFixed(1)] }) }
  _hiss(pos) { const s = this.game.audio?.play('spray', { pos, volume: 0.35, loop: true }); if (s?.stop) setTimeout(() => s.stop(), 700) }

  // ---- their own cars ------------------------------------------------------------------------------
  car(f, p, { r0 = 85, r1 = 170, crew = 2, drive = true } = {}) {
    const g = this.game, T = g.traffic
    if (!T?.adopt || !g.roads) return null
    for (let k = 0; k < 6; k++) {
      const q = g.roads.randomLanePoint(p.x, p.z, r0, r1)
      if (!q || q.lane?.turn || T.seen?.(q.x, q.y + 1, q.z) || g.vehicles.list.some(v => flat(v.pos, q) < 11)) continue
      const yaw = q.yaw ?? g.roads.pointAt(q.lane, q.s, {}).yaw, v = g.vehicles.spawn(pick(FACTIONS[f].cars), q.x, q.y, q.z, yaw, { color: FACTIONS[f].css })
      v.gang = f
      g.net?.sendVehicleSpawn(v)
      const seats = Math.min(crew, v.kind === 'bike' ? 1 : v.def.seats.length)
      for (let s = 0; s < seats; s++) { const a = this.member(f, v.pos.x, v.pos.y, v.pos.z, v.yaw); a.ped = null; this.seat(a, v, s) }
      if (drive && !T.adopt(v, v.driver)) { for (const a of v.occupants) if (a) g.npcs.remove(a); g.net?.sendVehicleRemove(v); g.vehicles.remove(v); return null }
      return v
    }
    return null
  }
  seat(a, v, s) {
    v.enter(a, s)
    a.brain = (n) => { const c = n.vehicle; if (!c) { n.brain = null; n.ped = null; return } n.pos.copy(c.pos); n.vel.copy(c.vel); n.yaw = c.yaw }
    a.pos.copy(v.pos)
    if (s) this.game.sysSend('gangs', { k: 'in', i: a.id, v: v.id, s })
  }
  leave(a) { const v = a.vehicle; if (!v) return; const s = v.occupants.indexOf(a); getOut(this.game, v, a, s % 2 ? -1 : 1); a.ped = null; this.game.sysSend('gangs', { k: 'out', i: a.id }) }

  // ---- frame ---------------------------------------------------------------------------------------
  // members look at who is around: rivals, enemies, friends
  _watch() {
    const g = this.game, now = g.time
    for (const a of g.npcs.list) {
      if (!a.gang || !a.alive) continue
      if (a.vehicle) {
        // left behind in a car without a driver
        const v = a.vehicle
        if (!g.vehicles.byId.has(v.id)) { g.npcs.remove(a); return }
        if (a !== v.driver && (!v.driver || v.driver.isPlayer) && Math.abs(v.speed) < 3 && !v.scripted) { const by = v.driver; this.leave(a); if (by) this.fight(a, by) }
        continue
      }
      if (a.kind === 'enemy') {
        let far = 1e9
        for (const p of g.playerList()) far = Math.min(far, flat(p.pos, a.pos))
        if (far > 190) { g.npcs.remove(a); return }
        if (!a.war) { this.calm(a); continue }
        for (const [k, until] of a.war) {
          const foe = FACTIONS[k] ? null : g.actorById(k)
          if (!FACTIONS[k] && !foe?.alive) { a.war.delete(k); continue }
          const close = foe ? flat(foe.pos, a.pos) < 38 : g.npcs.list.some(n => n.alive && n.gang === k && flat(n.pos, a.pos) < 45)
          if (now > until) { if (close && now - until < 10) continue; if (foe) a.war.delete(k); else this._truce(a, k) } else if (!close && until - now > PEACE) a.war.set(k, now + PEACE)
        }
        if (!a.war.size && !a.downT) this.calm(a)
        continue
      }
      if (a.downT || !a.ped) continue
      const own = this.turf.at(a.pos.x, a.pos.z)?.owner === a.gang
      for (const p of g.playerList()) {
        if (!p.alive || p.pos.y > 500) continue
        const d = flat(p.pos, a.pos), r = this._rep(p.id)[a.gang] || 0
        if (d > 30 || Math.abs(p.pos.y - a.pos.y) > 5) continue
        if (r <= HOSTILE && own && this.free && d < 26 && !(p.vehicle && Math.abs(p.vehicle.speed) > 9) && g.npcs.sees(a, p)) { g.npcs.crowd?.say(a, 'gangwar', true); this.raise(a.gang, a.pos, 24, p); break }
        if (d < 7 && !p.vehicle && now > (a.nextWord || 0)) {
          a.nextWord = now + 25 + R() * 20
          a.gaze = p; a.ped.gazeT = now + 3
          g.npcs.crowd?.say(a, r >= FRIEND ? 'gangfriend' : r < -0.1 ? 'gangwarn' : R() < 0.5 ? 'gangidle' : 'gangwarn0', r < -0.1)
        }
      }
    }
  }

  _clash() {
    if (!this.free) return
    const g = this.game, l = g.npcs.list.filter(a => a.gang && a.alive && a.kind === 'ped' && !a.vehicle)
    for (const a of l) for (const b of l) if (a.gang < b.gang && flat(a.pos, b.pos) < 34 && R() < 0.5) {
      this.raise(a.gang, a.pos, 26, b.gang); this.raise(b.gang, b.pos, 26, a.gang)
      g.police?.report?.({ x: a.pos.x, y: a.pos.y, z: a.pos.z, kind: 'shots' })
      return
    }
  }

  update(dt) {
    const g = this.game, me = g.player
    if (!this.on || !me) return
    const t0 = performance.now()
    if ((this.mapT -= dt) <= 0) {
      this.mapT = 1
      this.map.update()
      const a = me.pos.y > 500 ? this.here : this.turf.at(me.pos.x, me.pos.z)
      if (a !== this.here) { this.here = a; if (a && g.time - (this.told.get(a.id) ?? -999) > 120 && g.time > 4) { this.told.set(a.id, g.time); g.ui.hud.notify(t('city.turf.enter', { f: t('city.f.' + a.owner), s: t('city.st.' + g.rep.status(a.owner)) }), g.rep.status(a.owner) === 'hostile' ? 'warn' : 'info') } }
    }
    if (g.isHost && g.npcs.crowd?.grid?.ready) {
      if ((this.lookT -= dt) <= 0) { this.lookT = 0.35; this._watch(); this._warTick() }
      if ((this.squadT -= dt) <= 0) { this.squadT = 1.6; this._crews() }
      if ((this.memberT -= dt) <= 0) { this.memberT = 0.22; this._fill() }
      for (const s of this.squads) if ((s.actT -= dt) <= 0) this._idle(s)
      if ((this.clashT -= dt) <= 0) { this.clashT = 11 + R() * 10; this._clash() }
      if (this.free && (this.tideT -= dt) <= 0) { this.tideT = 85 + R() * 60; this._tide() }
      if ((this.carT -= dt) <= 0) {
        this.carT = 35 + R() * 40
        for (const v of [...g.vehicles.list]) if (v.gang && !v.ai && !v.scripted && !v.occupants.some(Boolean) && !g.playerList().some(p => flat(p.pos, v.pos) < 260)) { g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
        const p = pick(g.playerList()), a = p && p.pos.y < 500 && this.turf.at(p.pos.x, p.pos.z)
        if (a && g.vehicles.list.filter(v => v.gang && !v.wrecked).length < 3 && g.carsReady) this.car(a.owner, p.pos)
      }
      if ((this.driftT -= dt) <= 0) {
        this.driftT = 60
        // grudges and favours both fade
        for (const [id, r] of this.reps) { for (const f in r) r[f] += r[f] < 0 ? Math.min(0.012, -r[f]) : -Math.min(0.004, r[f]); if (id !== me.id && g.remotePlayers.has(id)) g.sysSend('gangs', { k: 'rep', r }, id) }
      }
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.02
  }

  // ---- net -----------------------------------------------------------------------------------------
  onNet(from, m) {
    const g = this.game, a = m.i !== undefined ? g.npcs.byId.get(m.i) : null, who = g.remotePlayers.get(from)
    if (g.isHost) {
      if (!who) return
      if (m.k === 'help') { const foe = g.npcs.byId.get(m.i); if (foe) this.backUp(who, foe) } else if (m.k === 'stole') { const v = g.vehicles.byId.get(m.v); if (v && flat(v.pos, who.pos) < 15) this._stolen(v, who) } else if (m.k === 'rep+' && Number.isFinite(m.n)) this.addRep(who, m.f, Math.max(-0.3, Math.min(0.3, m.n)))
      return
    }
    switch (m.k) {
      case 'fight': if (a) { a.kind = 'enemy'; a.weapon = m.w } break
      case 'calm': if (a) { a.kind = 'ped'; a.weapon = null; a.aiming = false } break
      case 'turf': { const q = this.turf.list[m.i]; if (q) { this.turf.set(q, m.o, m.s); this._news(q, m.was, null) } break }
      case 'war': this._warNews(m); break
      case 'rep': { const was = this._rep(g.player.id), now = this._cleanRep(m.r); this.reps.set(g.player.id, now); for (const f of IDS) this._moved(f, was[f] || 0, now[f] || 0); break }
      case 'tag': this.tags.add(...m.d); break
      case 'hiss': this._hiss({ x: m.p[0], y: m.p[1], z: m.p[2] }); break
      case 'reach': a?.vis.reach?.(1); break
      case 'in': { const v = g.vehicles.byId.get(m.v); if (a && v) { if (a.vehicle) a.vehicle.removeOccupant(a); v.enter(a, m.s) } break }
      case 'out': if (a?.vehicle) a.vehicle.removeOccupant(a); break
    }
  }

  snapshot() {
    const seats = []
    for (const v of this.game.vehicles.list) if (v.gang) v.occupants.forEach((o, s) => { if (s && o && !o.isPlayer) seats.push([o.id, v.id, s]) })
    return { t: this.turf.pack(), g: this.tags.pack(), r: [...this.reps], seats }
  }
  restore(d) {
    this.turf.unpack(d.t, IDS)
    this.tags.unpack(d.g)
    for (const [id, r] of d.r || []) if (id === this.game.player?.id) this.reps.set(id, this._cleanRep(r))
    setTimeout(() => { if (this.on) for (const [i, v, s] of d.seats || []) this.onNet(null, { k: 'in', i, v, s }) }, 700)
  }
}
