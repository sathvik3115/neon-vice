// Money: bank, shops, prices, property, the garage and the player's phone. The parts live in economy/.
// game.economy: day, wear, price(base, kind), pay(n, key, what), earn(n, key, what), owns(placeId), closed(placeId),
// close(placeId, seconds), property, garage, bank, menu. Everything here belongs to the player on this machine.
import { t } from '../ui/i18n.js'
import './economy/strings.js'
import { Menu } from './economy/menu.js'
import { Bank } from './economy/bank.js'
import { Shops } from './economy/shops.js'
import { Property } from './economy/property.js'
import { Garage, cleanPlate, cleanTune } from './economy/garage.js'
import { PhoneApps } from './economy/phone.js'
import { factor, tidy, district } from './economy/prices.js'
import { baseLook, clean, dress, lookFor } from './economy/outfits.js'
import { WEAPONS } from '../game/Weapons.js'

const TILL = { diner: 160, cafe: 110, bar: 210, supermarket: 260, clothes: 300, gunshop: 380, garage: 220, gym: 120, nightclub: 340, hotel: 240, bank: 900 }
const SHUT = 240, HEARD = 42, FRESH = { o: null, c: 0, h: null, g: null }
const START = 250

export default class Economy {
  static id = 'economy'
  static order = 76

  constructor(game) {
    this.game = game
    game.economy = this
    this.day = 1; this.wear = { ...FRESH }; this.wardrobe = new Set(); this.shut = new Map(); this.looks = new Map()
    this.menu = new Menu(game); this.bank = new Bank(this); this.shops = new Shops(this)
    this.property = new Property(this); this.garage = new Garage(this); this.phone = new PhoneApps(this)
    game.save.register('economy', { get: () => this._save(), set: (d) => this._load(d) })
    game.save.register('weapons', { get: () => { const v = game.local.inv; return { now: v.current, items: v.items } }, set: (d) => this._arm(d) })
  }

  start() {
    const g = this.game, on = (e, f) => g.events.on(e, f)
    this.on = true
    this.day = 1; this.wear = { ...FRESH }; this.wardrobe.clear(); this.shut.clear(); this.looks.clear()
    this.hour = null; this.t = 0; this.rob = 0; this.tills = new Map()
    this.bank.start(); this.property.start(); this.garage.start(); this.shops.start(); this.phone.start()
    this.bank.n = START
    g.interiors.closed = (id) => this.closed(id)
    this.offs = [
      on('shot', ({ by, from, weapon }) => { if (!weapon?.melee) this.trouble(from || by?.pos) }),
      on('vehicleExploded', ({ vehicle }) => this.trouble(vehicle.pos)),
      on('playerDied', ({ actor }) => { if (actor === g.player) this.menu.close() }),
      on('interiorLeft', () => this.menu.close()),
    ]
  }

  stop() {
    if (!this.on) return
    this.on = false
    for (const f of this.offs) f()
    this.menu.close()
    this.phone.stop(); this.shops.stop(); this.garage.stop(); this.property.stop()
    if (this.pump) { delete this.pump.pay; this.pump = null }
    this.game.interiors.closed = null
  }

  // ---- money ------------------------------------------------------------------------------------------------------
  zone() { const g = this.game, p = g.interiors?.current; return p?.zone || g.nav.zoneAt(g.player.pos.x, g.player.pos.z) }
  price(base, kind) { const p = this.game.interiors?.current; return tidy(base * factor(kind, this.zone(), this.game.sky.hour, this.day) * (p && kind !== 'cars' && this.owns(p.id) ? 0.5 : 1)) }
  // one line on how prices are here today
  mood(kind) {
    const p = this.game.interiors?.current
    if (p && kind !== 'cars' && this.owns(p.id)) return t('eco.shop.owner')
    const f = factor(kind, this.zone(), this.game.sky.hour, this.day)
    return t(f > 1.12 ? 'eco.shop.dear' : f < 0.92 ? 'eco.shop.cheap' : 'eco.shop.fair')
  }
  pay(n, key, what) {
    if (!this.game.spend(n)) { this.game.ui.hud.notify(t('eco.shop.poor', { n }), 'warn'); return false }
    this.bank.note(key, -n, what)
    return true
  }
  earn(n, key, what) { this.game.addCash(n); this.bank.note(key, n, what) }
  owns(id) { return this.property.own.has(id) }
  saveSoon() { const s = this.game.systems.get('save'); if (s?.on) s.due = 0.5 }

  // ---- shut after trouble -----------------------------------------------------------------------------------------
  closed(id) { return (this.shut.get(id) || 0) > this.game.time }
  close(id, seconds = SHUT) { this.shut.set(id, Math.max(this.shut.get(id) || 0, this.game.time + seconds)) }
  trouble(p) {
    const I = this.game.interiors
    if (!p || !I) return
    const in_ = I.placeAt(p)
    if (in_) { if (in_.type in TILL) this.close(in_.id); return }
    for (const q of I.list) if (q.type in TILL && Math.abs(q.at[0] - p.x) < HEARD && Math.abs(q.at[2] - p.z) < HEARD && Math.abs(q.at[1] - p.y) < 25) this.close(q.id)
  }

  // a gun held on whoever minds the till
  _holdUp(dt) {
    const g = this.game, I = g.interiors, p = I.current, a = g.player, w = g.local.inv.def
    if (!p || !(p.type in TILL) || !a.aiming || !w || w.melee || w.thrown || g.modal.isOpen) { this.rob = 0; return }
    const s = I.uses?.staff(), dx = s ? s.pos.x - a.pos.x : 0, dz = s ? s.pos.z - a.pos.z : 0, d = Math.hypot(dx, dz)
    if (!s || !(d < 6) || (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / (d || 1) < 0.85) { this.rob = 0; return }
    if (!this.rob) { g.ui.hud.subtitle(t('eco.rob.clerk'), t('eco.rob.plead'), 3); s.emote = 'handsup' }
    if ((this.rob += dt) < 2.8) return
    this.rob = -6
    const done = this.tills.get(p.id) === this.day, n = done ? 0 : tidy(TILL[p.type] * (0.6 + Math.random() * 0.8) * district(p.zone))
    this.tills.set(p.id, this.day)
    this.close(p.id)
    if (n) { this.earn(n, 'robbery', p.name); g.audio?.play('till', { pos: s.pos }); g.events.emit('robbed', { npc: s, by: a, amount: n, place: p.id }) } else g.ui.hud.notify(t('eco.rob.empty'), 'warn')
    if (g.isHost) this.crime(a, p); else g.sysSend('economy', { k: 'rob', i: p.id })
  }
  crime(actor, p) { this.game.wanted.crime(actor, p.type === 'bank' ? 9 : 4, { kind: 'robbery', pos: { x: p.at[0], y: p.at[1], z: p.at[2] }, seen: true }) }

  // ---- time -------------------------------------------------------------------------------------------------------
  _clock() {
    const h = this.game.sky.hour, was = this.hour
    this.hour = h
    if (was === null) return
    const d = (h - was + 24) % 24
    if (!(d < 12)) return
    this.property.accrue(d)
    if (h < was) this._dawn()
  }
  _dawn() {
    this.day++
    const hud = this.game.ui.hud, got = this.bank.interest(), due = this.property.upkeep(), paid = due ? this.bank.charge(due, 'upkeep') : 0
    if (got) hud.notify(t('eco.bank.interest', { n: got }), 'ok')
    if (paid) hud.notify(t('eco.prop.upkeep', { n: paid }), 'warn')
  }

  // ---- clothes ----------------------------------------------------------------------------------------------------
  dress(wear) {
    const g = this.game, a = g.player
    this.wear = clean(wear)
    dress(g, a, lookFor(baseLook(a, g.character), this.wear))
    g.audio?.play('doorSlide', { volume: 0.3 })
    g.sysSend('economy', { k: 'look', w: this.wear })
    g.events.emit('outfit', { actor: a, wear: this.wear })
  }

  // a respray: a few stars are forgotten, a real manhunt only cools down
  respray(actor) {
    const g = this.game, s = g.wanted.stars(actor.id)
    if (!s) return
    if (s <= 2) g.police ? g.police.clear(actor) : g.wanted.clear(actor, 'respray'); else g.wanted.drop(actor, 1)
  }

  // ---- net: looks and cars are for everybody to see, the rest is asked of the host ----------------------------------
  onNet(from, m) {
    const g = this.game
    if (m.k === 'look') this.looks.set(from, { w: clean(m.w), a: null })
    else if (m.k === 'car') { const v = g.vehicles.byId.get(m.i); if (v) this.garage.apply(v, m) } else if (g.isHost && (m.k === 'respray' || m.k === 'rob')) {
      const a = g.actorById(from), p = a && g.interiors.placeAt(a.pos)
      if (!p) return
      if (m.k === 'respray' && p.type === 'garage') this.respray(a)
      else if (m.k === 'rob' && p.id === m.i) this.crime(a, p)
    }
  }
  snapshot() {
    const me = this.game.net?.id, l = [...this.looks].map(([id, o]) => [id, o.w])
    if (me && (this.wear.o || this.wear.h || this.wear.g)) l.push([me, this.wear])
    return { l, c: this.game.vehicles.list.filter((v) => v.plate || v.tune).map((v) => ({ i: v.id, c: v.color, p: cleanPlate(v.plate), u: cleanTune(v.tune) })) }
  }
  restore(d) {
    for (const [id, w] of d?.l || []) if (id !== this.game.net?.id) this.looks.set(id, { w: clean(w), a: null })
    this.late = (d?.c || []).slice(0, 60)
  }
  _others() {
    const g = this.game
    for (const [id, o] of this.looks) { const a = g.remotePlayers.get(id); if (a && o.a !== a) { o.a = a; dress(g, a, lookFor(baseLook(a, null), o.w)) } }
    if (this.late?.length) this.late = this.late.filter((c) => { const v = g.vehicles.byId.get(c.i); if (v) this.garage.apply(v, c); return !v })
  }

  // ---- progress ---------------------------------------------------------------------------------------------------
  _save() {
    return { cash: Math.floor(this.game.local.cash), day: this.day, bank: this.bank.save(), wear: this.wear, clothes: [...this.wardrobe], property: this.property.save(), cars: this.garage.save() }
  }
  _load(d) {
    const g = this.game
    if (!g.local || !d) return
    g.local.cash = Number.isFinite(d.cash) ? Math.max(0, Math.floor(d.cash)) : 0
    this.day = Number.isInteger(d.day) && d.day > 0 ? d.day : 1
    this.hour = null
    this.bank.load(d.bank)
    this.wardrobe = new Set((Array.isArray(d.clothes) ? d.clothes : []).map(String))
    this.property.load(d.property); this.garage.load(d.cars)
    const w = clean(d.wear)
    if (w.o || w.h || w.g) this.dress(w)
  }
  _arm(d) {
    const inv = this.game.local?.inv
    if (!inv || !d?.items) return
    inv.items = { fist: { clip: 0, reserve: 0 } }
    for (const id in d.items) { const w = WEAPONS[id], q = d.items[id]; if (w && id !== 'fist') inv.items[id] = { ...q, clip: Math.min(w.clip || 0, Math.max(0, Math.floor(+q.clip || 0))), reserve: Math.min(9999, Math.max(0, Math.floor(+q.reserve || 0))) } }
    inv.current = inv.items[d.now] ? d.now : 'fist'
  }

  update(dt) {
    if (!this.on) return
    const g = this.game
    if (g.input._snap?.pressed.has('phone')) this.phone.open()
    this.property.update(dt); this.garage.update(dt)
    if (g.interiors.current) { if (this.rob < 0) this.rob = Math.min(0, this.rob + dt); else this._holdUp(dt) } else this.rob = 0
    if ((this.t -= dt) > 0) return
    this.t = 1
    this._clock()
    if (g.net) this._others()
    const F = g.roads?.fuelStations
    if (F && this.pump !== F) {
      this.pump = F
      F.pay = (v, share) => {
        const n = tidy(Math.max(1, share * 28 * (v.def.heavy ? 2.2 : v.kind === 'bike' ? 0.5 : 1) * factor('fuel', this.zone(), g.sky.hour, this.day)))
        return this.pay(n, 'fuel', v.def.name)
      }
    }
  }
}
