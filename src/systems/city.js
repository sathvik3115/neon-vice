// The city's own memory and its place in the save file, plus two small dealings with people on foot: taking the wallet
// of somebody with their hands up, and giving a few dollars to somebody who asks. game.city
import { addStrings, t } from '../ui/i18n.js'
import { Memory } from './city/memory.js'
import { Talk } from './city/talk.js'
import { Deeds } from './city/deeds.js'
import { Guests } from './city/guests.js'

addStrings('en', { 'city.rob': 'Take the wallet', 'city.robbed': 'You took ${n}', 'city.empty': 'The wallet is empty', 'city.give': 'Give $5' })
addStrings('nl', { 'city.rob': 'Portemonnee afpakken', 'city.robbed': 'Je pakte ${n} af', 'city.empty': 'De portemonnee is leeg', 'city.give': 'Geef $5' })

const PURSE = { tourist: 90, office: 80, clubber: 60, shopper: 70, pensioner: 40, drunk: 6, labourer: 35, vendor: 160 }
const _p = { x: 0, y: 0, z: 0 }

export default class City {
  static id = 'city'
  static order = 40

  constructor(game) {
    this.game = game
    game.city = this
    this.memory = new Memory(game)
    this.talk = new Talk(this); this.deeds = new Deeds(this); this.guests = new Guests(this)
    this.saved = null
    this.parts = new Map()
    this.parts.set('deeds', { pack: () => this.deeds.pack(), unpack: (d) => this.deeds.unpack(d), reset: () => this.deeds.clear() })
    game.save.register('city', { get: () => this._get(), set: (d) => { this.saved = d; this._put(d) } })
  }

  // other city systems keep their share here: { pack(), unpack(data) }
  share(id, part) { this.parts.set(id, part); if (this.saved?.[id] !== undefined) part.unpack(this.saved[id]) }

  _get() {
    const out = { v: 1, memory: this.memory.pack() }
    for (const [id, p] of this.parts) out[id] = p.pack()
    return this.saved = out
  }
  _put(d) { if (!d || typeof d !== 'object') return; this.memory.unpack(d.memory); for (const [id, p] of this.parts) if (d[id] !== undefined) p.unpack(d[id]) }
  // a new game
  reset() { this.saved = null; this.memory.clear(); for (const p of this.parts.values()) p.reset?.() }

  start() {
    const g = this.game
    // every match begins in a city that knows nobody; a saved one comes back through `set` right after this
    this.reset()
    this.robbed = new WeakSet(); this.given = new WeakSet()
    this.lookT = 0; this.victim = null; this.asker = null
    this.talk.start(); this.deeds.start(); this.guests.start()
    const at = (get) => () => { const a = get(); if (!a) return null; _p.x = a.pos.x; _p.y = a.pos.y; _p.z = a.pos.z; return _p }
    this.items = [
      g.interact.add({ pos: at(() => this.victim), radius: 2.3, priority: 1, label: () => t('city.rob'), onUse: () => this._ask('rob', this.victim) }),
      g.interact.add({ pos: at(() => this.asker), radius: 1.8, label: () => t('city.give'), canUse: () => g.local.cash >= 5, onUse: () => { const a = this.asker; if (a && g.spend(5)) { this.given.add(a); this.asker = null; this._ask('give', a) } } }),
    ]
  }

  stop() { this.guests.stop(); this.deeds.stop(); this.talk.stop(); for (const i of this.items || []) i.remove(); this.items = null; this.victim = this.asker = null }

  _ask(what, a) {
    if (!a?.alive) return
    this.game.player.vis.reach?.()
    if (this.game.isHost) this._do(what, a, this.game.player); else this.game.sysSend('city', { q: what, i: a.id })
  }

  _do(what, a, actor) {
    const g = this.game, crowd = g.npcs.crowd
    if (!a?.alive || !actor || a.pos.distanceTo(actor.pos) > 4) return
    if (what === 'rob') {
      if (this.robbed.has(a) || a.emote !== 'handsup') return
      this.robbed.add(a)
      const n = Math.floor(Math.random() * (PURSE[a.lookKind] ?? 45) * 1.3)
      this.memory.note(a, 'robbed', actor)
      g.wanted.crime(actor, 2, { kind: 'robbery', pos: a.pos })
      if (a.ped) a.ped.saw = { kind: 'robbery', pos: { x: a.pos.x, y: a.pos.y, z: a.pos.z }, suspect: actor }
      g.events.emit('robbed', { npc: a, by: actor, amount: n })
      crowd?.spook?.(a, actor)
      this.pay(actor, n, n ? 'city.robbed' : 'city.empty')
    } else if (what === 'give') { this.memory.note(a, 'paid', actor); crowd?.say(a, 'thanks', true) }
  }

  // money for a player anywhere: { n } dollars with a line of text
  pay(actor, n, key, vars = {}) {
    const g = this.game
    if (actor === g.player) { if (n > 0) { g.addCash(n, true); g.audio?.play('cash') } if (key) g.ui.hud.notify(t(key, { n, ...vars, ...(vars.f ? { f: t('city.f.' + vars.f) } : {}) }), n >= 0 ? 'ok' : 'warn') } else g.sysSend('city', { pay: n, k: key, v: vars }, actor.id)
  }

  onNet(from, m) {
    const g = this.game
    if (m.q === 'me') { if (g.isHost) this.guests.hello(from, m) } else if (m.q === 'talk') { if (g.isHost) this.talk.answer(g.npcs.byId.get(m.i), g.actorById(from), m.w, m.to) } else if (m.rec) { if (!g.isHost) this.guests.told(m.rec) } else if (m.way) { if (!g.isHost) this.talk.mark(m.way) } else if (m.q) { if (g.isHost) this._do(m.q, g.npcs.byId.get(m.i), g.actorById(from)) } else if (m.pay !== undefined && !g.isHost) this.pay(g.player, Math.min(2000, +m.pay || 0), m.k, m.v)
  }

  update(dt) {
    const g = this.game, me = g.player
    if (!me) return
    if (g.isHost) { this.memory.update(dt); this.talk.update(dt); this.deeds.update(dt) }
    this.guests.update(dt)
    if ((this.lookT -= dt) > 0) return
    this.lookT = 0.25
    this.victim = this.asker = null
    this.talk.look()
    if (me.vehicle || !me.alive || me.pos.y > 500) return
    let bd = 9
    for (const a of g.npcs.list) {
      if (a.kind !== 'ped' || !a.alive || a.group) continue
      const d = (a.pos.x - me.pos.x) ** 2 + (a.pos.z - me.pos.z) ** 2
      if (d > bd) continue
      if (a.emote === 'handsup' && !this.robbed.has(a)) { this.victim = a; bd = d } else if (a.lookKind === 'drunk' && !this.given.has(a) && d < 4 && !me.aiming && a.emote !== 'cower') this.asker = a
    }
  }
}
