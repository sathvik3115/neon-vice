// Money: bank, shops, prices, property, the garage and the player's phone. The parts live in economy/.
// game.economy: day, wear, price(base, kind), pay(n, key, what), earn(n, key, what), owns(placeId), closed(placeId),
// close(placeId, seconds), property, garage, bank, menu. Everything here belongs to the player on this machine.
import { t } from '../ui/i18n.js'
import './economy/strings.js'
import { Menu } from './economy/menu.js'
import { Bank } from './economy/bank.js'
import { Shops } from './economy/shops.js'
import { Property } from './economy/property.js'
import { Bag } from './economy/bag.js'
import { HoldUps } from './economy/holdups.js'
import { Garage, cleanPlate, cleanTune } from './economy/garage.js'
import { PhoneApps } from './economy/phone.js'
import { factor, tidy, district } from './economy/prices.js'
import { baseLook, clean, cleanCode, dress, lookFor } from './economy/outfits.js'
import { Parlours } from './economy/parlours.js'
import { withPick } from '../chars/custom.js'
import { WEAPONS } from '../game/Weapons.js'

const TILL = new Set(['diner', 'cafe', 'bar', 'supermarket', 'clothes', 'gunshop', 'garage', 'gym', 'nightclub', 'hotel', 'bank'])   // shut for a while after trouble
const SHUT = 240, HEARD = 42, FRESH = { o: null, c: 0, h: null, k: null, g: null }
const START = 250
const HEARD_OF = new Set(['held', 'robbed', 'robno', 'robbell', 'robgun'])

export default class Economy {
  static id = 'economy'
  static order = 76

  constructor(game) {
    this.game = game
    game.economy = this
    this.day = 1; this.wear = { ...FRESH }; this.wardrobe = new Set(); this.shut = new Map(); this.looks = new Map()
    this.menu = new Menu(game); this.bank = new Bank(this); this.shops = new Shops(this)
    this.property = new Property(this); this.garage = new Garage(this); this.phone = new PhoneApps(this)
    this.holdups = new HoldUps(this)   // peds: gun at the clerk, tills shared and saved
    this.parlours = new Parlours(this)   // chars: barbers and tattoo parlours
    this.bag = new Bag(this)   // ui: food and drink kept for later
    game.save.register('economy', { get: () => this._save(), set: (d) => this._load(d) })
    game.save.register('weapons', { get: () => { const v = game.local.inv; return { now: v.current, items: v.items } }, set: (d) => this._arm(d) })
  }

  start() {
    const g = this.game, on = (e, f) => g.events.on(e, f)
    this.on = true
    this.day = 1; this.wear = { ...FRESH }; this.wardrobe.clear(); this.shut.clear(); this.looks.clear(); this.bag.clear()
    this.hour = null; this.t = 0
    this.bank.start(); this.property.start(); this.garage.start(); this.shops.start(); this.phone.start(); this.holdups.start(); this.parlours.start()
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
    this.parlours.stop(); this.holdups.stop(); this.phone.stop(); this.shops.stop(); this.garage.stop(); this.property.stop()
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
  // story: a place the running mission goes to stays open for it
  closed(id) { return (this.shut.get(id) || 0) > this.game.time && !this.game.story?.needs(id) }
  close(id, seconds = SHUT) { this.shut.set(id, Math.max(this.shut.get(id) || 0, this.game.time + seconds)) }
  trouble(p) {
    const I = this.game.interiors
    if (!p || !I) return
    const in_ = I.placeAt(p)
    if (in_) { if (TILL.has(in_.type)) this.close(in_.id); return }
    for (const q of I.list) if (TILL.has(q.type) && Math.abs(q.at[0] - p.x) < HEARD && Math.abs(q.at[2] - p.z) < HEARD && Math.abs(q.at[1] - p.y) < 25) this.close(q.id)
  }

  // ui: what the interface shows of a hold-up here. null: nothing to rob, else { done: till empty, k: 0..1 while the gun is up }
  holdUp() { return this.holdups.state() }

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
    g.sysSend('economy', { k: 'look', w: this.wear, ch: g.character })
    g.events.emit('outfit', { actor: a, wear: this.wear })
  }

  // chars: a haircut, a tattoo, a new ring: changes the character itself, for everybody to see and for good
  restyle(slot, option) {
    const g = this.game
    g.character = withPick(g.character || '', slot, option)
    this.dress(this.wear)
    g.ui.keepLook?.(g.character)
    this.saveSoon()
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
    if (HEARD_OF.has(m.k)) { if (!g.isHost) this.holdups.heard(m); return }
    if (m.k === 'look') this.looks.set(from, { w: clean(m.w), ch: cleanCode(m.ch), a: null })
    else if (m.k === 'drop') { if (g.isHost) this.bag.place(g.actorById(from), m) }
    else if (m.k === 'car') { const v = g.vehicles.byId.get(m.i); if (v) this.garage.apply(v, m) } else if (g.isHost && m.k === 'respray') {
      const a = g.actorById(from), p = a && g.interiors.placeAt(a.pos)
      if (p?.type === 'garage') this.respray(a)
    }
  }
  snapshot() {
    const me = this.game.net?.id, l = [...this.looks].map(([id, o]) => [id, o.w, o.ch])
    if (me) l.push([me, this.wear, this.game.character])
    return { l, h: this.holdups.pack(), c: this.game.vehicles.list.filter((v) => v.plate || v.tune).map((v) => ({ i: v.id, c: v.color, p: cleanPlate(v.plate), u: cleanTune(v.tune) })) }
  }
  restore(d) {
    for (const [id, w, ch] of d?.l || []) if (id !== this.game.net?.id) this.looks.set(id, { w: clean(w), ch: cleanCode(ch), a: null })
    this.holdups.unpack(d?.h)
    this.late = (d?.c || []).slice(0, 60)
  }
  _others() {
    const g = this.game
    for (const [id, o] of this.looks) { const a = g.remotePlayers.get(id); if (a && o.a !== a) { o.a = a; dress(g, a, lookFor(baseLook(a, o.ch), o.w)) } }
    if (this.late?.length) this.late = this.late.filter((c) => { const v = g.vehicles.byId.get(c.i); if (v) this.garage.apply(v, c); return !v })
  }

  // ---- progress ---------------------------------------------------------------------------------------------------
  _save() {
    return { cash: Math.floor(this.game.local.cash), day: this.day, bank: this.bank.save(), wear: this.wear, clothes: [...this.wardrobe], property: this.property.save(), cars: this.garage.save(), bag: this.bag.save(), tills: this.holdups.pack() }
  }
  _load(d) {
    const g = this.game
    if (!g.local || !d) return
    g.local.cash = Number.isFinite(d.cash) ? Math.max(0, Math.floor(d.cash)) : 0
    this.day = Number.isInteger(d.day) && d.day > 0 ? d.day : 1
    this.hour = null
    this.bank.load(d.bank)
    this.wardrobe = new Set((Array.isArray(d.clothes) ? d.clothes : []).map(String))
    this.property.load(d.property); this.garage.load(d.cars); this.bag.load(d.bag); this.holdups.unpack(d.tills)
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
    this.property.update(dt); this.garage.update(dt); this.parlours.update(dt)
    this.holdups.update(dt)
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
