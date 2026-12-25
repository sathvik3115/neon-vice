// What a player did earlier and what the city does about it later. Host only. game.city.deeds
//  fear(zone)   0..1: violence in a district keeps people indoors and brings patrols for days
//  law(id)      -1..1: helped or hindered the police; a warning instead of a star, or a harder response
//  grudges      somebody died: a relative comes looking for the player days later
//  thanks       a district that likes the player says so with a present; so do friendly gangs, once a day
import { drop, start } from '../peds/tasks.js'
import { fight } from '../peds/brain.js'
import { G } from '../peds/grid.js'

const R = Math.random, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const FADE = 0.985

export class Deeds {
  constructor(city) { this.city = city; this.game = city.game; this.clear() }
  clear() { this.zones = new Map(); this.laws = new Map(); this.grudges = []; this.mine = 0; this.at = { pardon: -99, known: -99 }; this.paid = {} }

  get clock() { return this.city.memory.clock }
  fear(zone) { return this.zones.get(zone) || 0 }
  law(id) { return this.laws.get(id) || 0 }
  add(actor, what, n = 1) { if (what === 'law' && actor?.isPlayer && this.game.isHost) this.laws.set(actor.id, clamp(this.law(actor.id) + n * 0.4, -1, 1)) }
  scare(zone, n) { const was = this.fear(zone), now = clamp(was + n); this.zones.set(zone, now); if (was < 0.4 && now >= 0.4) for (const p of this.game.playerList()) if (this.game.nav.zoneAt(p.pos.x, p.pos.z) === zone) this.city.pay(p, 0, 'talk.ui.fear', { zone }) }

  start() {
    const g = this.game, on = (n, f) => g.events.on(n, (e) => { if (g.isHost) f(e) })
    this.laws.clear()
    if (this.mine && g.player) this.laws.set(g.player.id, this.mine)
    this.crewT = 20; this.thankT = 60; this.grudgeT = 15; this.beatT = 6; this.hourT = 0; this.busy = null; this.count = { pardon: 0, known: 0, revenge: 0, thanks: 0, crew: 0, patrols: 0 }
    this.offs = [
      on('npcKilled', ({ npc, by }) => this._killed(npc, by)),
      on('npcHurt', ({ npc, by, died }) => { if (!died && by?.isPlayer && npc.kind === 'ped' && !npc.gang) this.scare(g.nav.zoneAt(npc.pos.x, npc.pos.z), 0.015) }),
      on('wantedChanged', ({ actor, now, before }) => { if (now === 1 && !before) this._star(actor) }),
    ]
  }
  stop() { if (!this.offs) return; for (const f of this.offs) f(); this.offs = null; this.game.seasons?.crowd('fear', 1) }

  _killed(a, by) {
    const g = this.game
    if (!by?.isPlayer || a.gang || a.kind === 'enemy') return
    this.scare(g.nav.zoneAt(a.pos.x, a.pos.z), 0.13)
    if (a.kind === 'cop') this.add(by, 'law', -0.4)
    // only the player whose city this is has relatives waiting: the list is saved with the game
    if (a.res && by === g.player && this.grudges.length < 6 && !this.grudges.some(q => q.name === a.res.name)) this.grudges.push({ name: a.res.name, home: a.res.home, t: this.clock })
  }

  // the first star of a chase
  _star(p) {
    const g = this.game, v = this.law(p.id), W = g.wanted
    if (v >= 0.35 && this.clock - this.at.pardon > 24) {
      g.npcs.crowd.later(3.5, () => { if (W.stars(p.id) !== 1) return; this.at.pardon = this.clock; this.count.pardon++; this.laws.set(p.id, v - 0.2); W.clear(p, 'warning'); this.city.pay(p, 0, 'talk.ui.pardon') })
    } else if (v <= -0.35 && this.clock - this.at.known > 8) {
      g.npcs.crowd.later(2.5, () => { if (W.stars(p.id) !== 1) return; this.at.known = this.clock; this.count.known++; W.set(p, 2); this.city.pay(p, 0, 'talk.ui.known') })
    }
  }

  // ---- walk up to a player and do something ------------------------------------------------------------------------
  _come(a, p, then, tries = 5) {
    const c = this.game.npcs.crowd, q = a.ped
    if (!a.alive || !q || q.mode !== 'calm' || !p.alive || p.vehicle || p.wanted || tries < 0) { if (this.busy === a) this.busy = null; return }
    const d = flat(a.pos, p.pos)
    if (d < 2.6) { this.busy = null; a.gaze = p; q.gazeT = this.game.time + 5; then(); return }
    const path = d < 45 && c.maySearch() ? c.path(a, q, p.pos.x, p.pos.z) : null
    if (path) { path.length > 1 && path.pop(); start(a, q, 'approach', { path: path.length > 1 ? path : [{ x: a.pos.x, z: a.pos.z }, { x: p.pos.x, z: p.pos.z }], pace: 1.7 }) }
    let n = 0
    const wait = () => { if (a.alive && a.ped === q && q.mode === 'calm' && flat(a.pos, p.pos) > 2.4 && q.task?.id === 'approach' && ++n < 12) c.later(0.4, wait); else this._come(a, p, then, tries - 1) }
    c.later(0.4, wait)
  }
  _somebody(p, r0, r1, ok = () => true) { const l = this.game.npcs.crowd.walkers.filter(a => { const q = a.ped, d = flat(a.pos, p.pos); return q && a.alive && !a.gang && !a.stand && !a.scene && !a.sit && !q.lead && !q.mates && q.mode === 'calm' && !q.task?.talk && d > r0 && d < r1 && Math.abs(a.pos.y - p.pos.y) < 3 && ok(a) }); return l.length ? l[Math.floor(R() * l.length)] : null }

  _revenge() {
    const g = this.game, p = g.player, q = this.grudges.find(e => this.clock - e.t > 9)
    if (!q || this.busy || !p.alive || p.vehicle || p.wanted || p.pos.y > 500 || g.story?.run) return false
    const a = this._somebody(p, 9, 34, (n) => n.ped.kind !== 'pensioner' && (n.res || n.ped.traits.nerve > 0.4))
    if (!a) return false
    this.busy = a
    this._come(a, p, () => {
      this.grudges.splice(this.grudges.indexOf(q), 1); this.count.revenge++
      this.city.talk._re(a, 'revenge', { name: q.name })
      g.npcs.crowd.later(1.4, () => { if (a.alive && a.ped?.mode === 'calm') fight(g.npcs.crowd, a, a.ped, p, 26) })
    })
    return true
  }

  _thanks() {
    const g = this.game, p = g.player, zone = g.nav.zoneAt(p.pos.x, p.pos.z), w = this.city.memory.area(p.pos.x, p.pos.z)
    if (w < 0.3 || this.busy || !p.alive || p.vehicle || p.wanted || p.pos.y > 500 || this.clock - (this.paid[zone] ?? -99) < 12) return false
    const a = this._somebody(p, 6, 30)
    if (!a) return false
    this.busy = a
    this._come(a, p, () => { this.paid[zone] = this.clock; this.count.thanks++; a.vis.reach?.(); this.city.talk._re(a, 'thankyou'); this.city.pay(p, 20 + Math.floor(R() * 40), 'talk.ui.gift', { zone }) })
    return true
  }

  // friends in a gang: a wave from the corner, and something for the road once a day. They already join in when it comes to blows
  _crew() {
    const g = this.game
    for (const p of g.playerList()) {
      if (!p.alive || p.vehicle || p.wanted) continue
      const a = g.npcs.list.find(n => n.gang && n.alive && n.ped?.mode === 'calm' && flat(n.pos, p.pos) < 11 && g.rep?.status(n.gang, p) === 'friend')
      if (!a) continue
      a.gaze = p; a.ped.gazeT = g.time + 5; a.ped.over = 'wave'; a.ped.overT = 1.8
      const k = 'g:' + a.gang + ':' + p.id
      if (this.clock - (this.paid[k] ?? -99) < 24) { g.npcs.crowd.say(a, 'gangfriend', true); return true }
      this.paid[k] = this.clock; this.count.crew++
      this.city.talk._re(a, 'ganggift', { f: '@city.f.' + a.gang })
      this.city.pay(p, 60 + Math.floor(R() * 90), 'talk.ui.crew', { f: a.gang })
      return true
    }
    return false
  }

  // extra officers on foot where people are afraid
  _patrol() {
    const g = this.game, P = g.police
    if (!P?.officer || !g.wanted.enabled) return
    for (const p of g.playerList()) {
      const f = this.fear(g.nav.zoneAt(p.pos.x, p.pos.z))
      if (f < 0.3 || p.wanted || p.pos.y > 500) continue
      const have = g.npcs.list.filter(n => n.cop && !n.cop.unit && n.cop.mode === 'beat' && !n.vehicle && flat(n.pos, p.pos) < 120).length
      if (have >= (f > 0.6 ? 5 : 4) || !P.maySpawn?.()) continue
      const c = g.npcs.crowd, a = R() * 6.28, r = 42 + R() * 45, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, y = g.nav.heightAt(x, z)
      if (c.grid.at(x, z) !== G.pave || y === null || Math.abs(y - p.pos.y) > 12 || c.seen(x, y, z) || !g.world.ready(x, z, 6)) continue
      P.officer('cop', x, y, z, {}).cop.mode = 'beat'
      this.count.patrols++
      return
    }
  }

  update(dt) {
    const g = this.game, p = g.player
    if ((this.hourT += dt * g.sky.rate) >= 1) { this.hourT = 0; for (const [z, v] of this.zones) { const n = v * FADE; if (n < 0.03) this.zones.delete(z); else this.zones.set(z, n) } for (const [k, v] of this.laws) this.laws.set(k, v * 0.99) }
    if (!g.npcs.crowd?.grid?.ready) return
    if ((this.beatT -= dt) <= 0) { this.beatT = 3; const f = this.fear(g.nav.zoneAt(p.pos.x, p.pos.z)); g.seasons?.crowd('fear', f > 0.15 ? 1 - 0.65 * Math.min(1, f) : 1); this._patrol() }
    if ((this.crewT -= dt) <= 0) this.crewT = this._crew() ? 45 : 4
    if ((this.thankT -= dt) <= 0) this.thankT = this._thanks() ? 240 : 12
    if ((this.grudgeT -= dt) <= 0) this.grudgeT = this._revenge() ? 200 : 14 + R() * 10
  }

  pack() { const p = this.game.player; return { z: [...this.zones].map(([z, v]) => [z, +v.toFixed(3)]), l: +(this.offs && p ? this.law(p.id) : this.mine).toFixed(3), g: this.grudges.map(q => [q.name, q.home, +q.t.toFixed(1)]) } }
  unpack(d) {
    this.zones.clear(); this.grudges = []
    for (const e of (d?.z || []).slice(0, 30)) if (typeof e?.[0] === 'string' && Number.isFinite(e[1])) this.zones.set(e[0], clamp(e[1]))
    for (const e of (d?.g || []).slice(0, 6)) if (typeof e?.[0] === 'string' && Number.isFinite(e[2])) this.grudges.push({ name: e[0], home: e[1], t: e[2] })
    this.mine = clamp(Number(d?.l) || 0, -1, 1)
    if (this.offs && this.game.player) this.laws.set(this.game.player.id, this.mine)
  }
}
