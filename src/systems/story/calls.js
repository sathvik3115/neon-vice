// Work that keeps coming: jobs contacts give over the phone, and what happens at the places you own.
import { t } from '../../ui/i18n.js'
import { MASK } from '../../world/Nav.js'
import { CAST, nameOf } from './cast.js'
import { regMission } from './text.js'

const pick = (l) => l[Math.floor(Math.random() * l.length)]
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const PAUSE = 100, OFFER = [260, 420], VANDALS = [500, 900]
// Fixed addresses have others beside them: one per run, not the one of last time. The host picks, the crew gets the spot
// with the rest of what they see.
const last = {}
const place = (g, k, key, ids, from, far = 150) => {
  const l = ids.map((id) => g.interiors.byId.get(id)).filter((q) => q && q.id !== last[key] && (!from || flat(from, { x: q.at[0], z: q.at[2] }) > far))
  while (l.length) { const [q] = l.splice(Math.floor(Math.random() * l.length), 1), at = k.kerbBy(q.at[0], q.at[2], 120); if (at) { last[key] = q.id; return Object.assign(at, { name: q.name, zone: q.zone }) } }
  return null
}
const WATERS = [
  { id: 'south', berth: 16, name: 'South Point', cp: { x: 664, z: 1458 }, box: [400, 1120, 1220, 1680], ok: (x, z) => z > 1540 || x > 1060 },
  { id: 'bay', berth: 6, name: 'Ocean Beach West', cp: [205, 920], box: [-300, 90, 760, 1250] },
  { id: 'links', berth: 42, name: 'Palm Links', cp: [165, -735], box: [-200, 90, -700, -340] },
]
const GANGS = ['sharks', 'vipers', 'diamonds']

// after: from which mission on; gone: the flag that makes them silent
export const CONTACTS = {
  benny: { after: 'anchor', gone: 'benny' }, odette: { after: 'lens' }, tess: { after: 'meter' }, junior: { after: 'meter' }, ines: { after: 'tide' }, coco: { after: 'room' }, lionel: { after: 'vault', gone: 'war' },
}

const JOBS = {
  debt: (g, k, me) => { const a = k.someKerb(me.x, me.z, 160, 620); return a && {
    id: 'debt', name: ['Overdue', 'Te laat'], info: ['Somebody forgot to pay.', 'Iemand is vergeten te betalen.'], cash: 700, cars: {},
    stages: [
      { k: 'goto', at: a.foot, r: 20, text: ['Find the people who owe money', 'Zoek de mensen die geld schuldig zijn'], say: [['odette', ['They are nine days late. I counted the days, you count the teeth.', 'Ze zijn negen dagen te laat. Ik telde de dagen, jij de tanden.']]] },
      { k: 'kill', cp: true, at: a.foot, look: pick(GANGS), spread: 10, foes: ['bat', 'pistol', 'fist', 'pistol'].slice(0, 2 + Math.floor(Math.random() * 3)), text: ['Collect the debt', 'Int de schuld'] },
      { k: 'use', at: a.foot, prop: 'bag', hold: 1, label: ['Take the money', 'Pak het geld'], text: ['Pick up the money', 'Pak het geld op'] },
    ] } },
  steal: (g, k, me) => { const a = k.someKerb(me.x, me.z, 180, 700), home = a && place(g, k, 'steal', ['garage-1', 'garage-2', 'garage-3', 'garage-4', 'garage-5'], a, 250); return a && home && {
    id: 'steal', name: ['Shopping List', 'Boodschappenlijst'], info: ['Tess needs a car that is not hers yet.', 'Tess zoekt een auto die nog niet van haar is.'], cash: 1100, vars: { place: home.name, zone: home.zone }, cars: { wish: { id: pick(['stallion', 'riptide', 'palmetto', 'belmonte', 'kestrel']), at: a } },
    stages: [
      { k: 'board', car: 'wish', text: ['Find the car Tess wants', 'Zoek de auto die Tess wil'], say: [['tess', ['It is parked. It is lonely. You know what to do.', 'Hij staat geparkeerd. Hij is eenzaam. Je weet wat je moet doen.']]] },
      { k: 'lose', bring: ['wish'], wanted: 1, text: ['Lose the police', 'Schud de politie af'] },
      { k: 'goto', cp: true, bring: ['wish'], ride: 'wish', stop: true, at: home, r: 9, text: ['Deliver the car to {place} in {zone}', 'Breng de auto naar {place} in {zone}'] },
    ] } },
  drops: (g, k, me) => { const l = []; for (let i = 0; i < 12 && l.length < 3; i++) { const a = k.someKerb(me.x, me.z, 120, 520); if (a && l.every((q) => flat(q, a) > 110)) l.push(a) } if (l.length < 3) return null; const c = k.length(me, l[0]) + k.length(l[0], l[1]) + k.length(l[1], l[2]); return {
    id: 'drops', name: ['Three Doorbells', 'Drie deurbellen'], info: ['Junior promised three deliveries at the same time.', 'Junior heeft drie bezorgingen tegelijk beloofd.'], cash: 800, cars: {},
    stages: [{ k: 'gather', points: l, r: 7, limit: Math.round(c / 10 + 45), prop: 'box', text: ['Reach all three addresses in time', 'Wees op tijd bij alle drie de adressen'], say: [['junior', ['I said yes three times. By accident.', 'Ik heb drie keer ja gezegd. Per ongeluk.']]] }] } },
  sea: (g) => { const n = g.nav, l = [], W = pick(WATERS.filter((w) => w.id !== last.sea)), [x0, x1, z0, z1] = W.box; last.sea = W.id; for (let i = 0; i < 600 && l.length < 4; i++) { const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0); let ok = !W.ok || W.ok(x, z); for (let a = 0; a < 6 && ok; a++) ok = !n.isOpen(x + Math.sin(a) * 25, z + Math.cos(a) * 25, MASK.land); if (ok && l.every((q) => Math.hypot(q[0] - x, q[1] - z) > 110)) l.push([x, z]) } return l.length > 2 && {
    id: 'sea', name: ['Lost at Sea', 'Verloren op zee'], info: ['More of the captain\'s cargo went for a swim.', 'Er is weer lading van de kapitein gaan zwemmen.'], cash: 1200, vars: { place: W.name }, cars: { boat: { id: 'squall', kind: 'boat', at: { berth: W.berth } } },
    stages: [
      { k: 'board', car: 'boat', text: ['Take the boat at {place}', 'Neem de boot bij {place}'], say: [['ines', ['The swell came up in the night. My crates are in it.', 'De deining kwam vannacht op. Mijn kratten liggen erin.']]] },
      { k: 'gather', cp: W.cp, bring: ['boat'], ride: 'boat', sea: true, r: 9, points: l, text: ['Pick up the crates', 'Haal de kratten op'] },
    ] } },
  vip: (g, k, me) => { const a = k.someKerb(me.x, me.z, 120, 420), b = a && place(g, k, 'vip', ['nightclub-1', 'nightclub-2', 'nightclub-3', 'mallSmall-1', 'hotel-1'], a, 250); return a && b && {
    id: 'vip', name: ['Guest List', 'Gastenlijst'], info: ['Coco is stuck somewhere and the show starts soon.', 'Coco zit ergens vast en de show begint zo.'], cash: 1000, vars: { place: b.name }, cars: {},
    stages: [
      { k: 'fetch', who: 'coco', from: a.foot, at: a, r: 9, text: ['Pick up Coco by car', 'Haal Coco op met een auto'], shout: ['You are an angel with wheels!', 'Je bent een engel op wielen!'] },
      { k: 'goto', cp: true, with: ['coco'], drop: ['coco'], together: true, ride: true, stop: true, at: b, r: 9, limit: Math.round(k.length(a, b) / 11 + 60), text: ['Bring Coco to {place} before the show', 'Breng Coco voor de show naar {place}'], say: [['coco', ['Fast, but elegant. Fast and elegant!', 'Snel, maar elegant. Snel én elegant!']]] },
    ] } },
  papers: (g, k, me) => { const a = k.someKerb(me.x, me.z, 200, 600), b = a && place(g, k, 'papers', ['office-2', 'office-3', 'office-4', 'bank-3', 'policeStation-1'], a, 250); return a && b && {
    id: 'papers', name: ['Service of Documents', 'Betekening van stukken'], info: ['Mister Pruitt needs a witness visited.', 'Meneer Pruitt wil dat een getuige bezoek krijgt.'], cash: 900, vars: { place: b.name }, cars: {},
    stages: [
      { k: 'use', at: a.foot, prop: 'newspaper', hold: 1.5, label: ['Take the papers', 'Pak de papieren'], text: ['Collect the papers', 'Haal de papieren op'] },
      { k: 'goto', at: b, r: 8, stop: true, limit: Math.round(k.length(a, b) / 11 + 50), text: ['Bring them to {place} in time', 'Breng ze op tijd naar {place}'] },
    ] } },
  spar: (g, k, me) => { const a = k.someKerb(me.x, me.z, 90, 350); return a && {
    id: 'spar', name: ['Sparring Partners', 'Sparringpartners'], info: ['Benny heard about people with loose hands.', 'Benny hoorde over mensen met losse handen.'], cash: 450, cars: {},
    stages: [{ k: 'kill', at: a.foot, look: 'sharks', spread: 8, foes: ['fist', 'bat', 'fist'], text: ['Teach them some manners', 'Leer ze manieren'], say: [['benny', ['Jab first. Talk later.', 'Eerst de jab. Praten komt later.']]] }] } },
}
const WORK = { benny: ['spar'], odette: ['debt', 'debt', 'drops'], tess: ['steal'], junior: ['drops'], ines: ['sea'], coco: ['vip'], lionel: ['papers'] }

export class Calls {
  constructor(story) { this.story = story; this.game = story.game; this.reset() }
  reset() { this.n = 0; this.next = {}; this.offT = pickIn(OFFER); this.badT = pickIn(VANDALS); this.trouble = null; this.shops = new Set() }
  start() {} stop() { this.trouble = null }
  save() { return { n: this.n } }
  load(d) { this.n = Number.isFinite(d?.n) ? d.n : 0 }

  known(id) { const c = CONTACTS[id]; return !!this.story.done[c.after] }
  silent(id) { const c = CONTACTS[id]; return !!(c.gone && this.story.flags[c.gone]) }
  ready(id) { return (this.next[id] || 0) <= this.game.time }

  // a job from a contact
  ask(id, forced = null) {
    const S = this.story, g = this.game
    if (!this.known(id) || this.silent(id) || !this.ready(id)) return false
    const me = g.interiors?.current ? { x: g.interiors.current.at[0], z: g.interiors.current.at[2] } : g.player.pos
    const kind = forced || pick(WORK[id]), m = JOBS[kind](g, S.kit, { x: me.x, z: me.z })
    if (!m) return false
    return this._go(m, id)
  }
  _go(m, who) {
    m.who = who; m.again = true
    m.cash = Math.round(m.cash * (1 + Math.min(this.n, 20) * 0.03) / 10) * 10
    m.id = 'call-' + m.id
    regMission(m)
    return this.story.begin(m)
  }

  businesses() { const P = this.game.economy?.property; return P ? P.list.filter((p) => P.own.has(p.id) && p.income) : [] }
  // fetch supplies for a place you own; what it earns goes in its till
  stock(p) {
    const g = this.game, k = this.story.kit, door = k.kerbBy(p.at[0], p.at[2], 120), from = door && k.someKerb(door.x, door.z, 260, 760)
    if (!from) return false
    const m = {
      id: 'stock', name: ['Stock Run', 'Voorraad halen'], info: ['The shelves are empty.', 'De schappen zijn leeg.'], cash: 200, prop_: p.id, vars: { place: p.name }, cars: { van: { id: 'hauler', at: from } },
      stages: [
        { k: 'board', car: 'van', text: ['Pick up the truck with supplies for {place}', 'Haal de truck met voorraad voor {place} op'] },
        { k: 'goto', cp: true, bring: ['van'], ride: 'van', stop: true, at: door, r: 9, limit: Math.round(k.length(from, door) / 9 + 50), text: ['Deliver the supplies to {place}', 'Bezorg de voorraad bij {place}'] },
      ],
      world: () => this._till(p, 0.6),
    }
    return this._go(m, null)
  }
  vandals(p) {
    const at = { door: p.id, out: 6 }
    const m = {
      id: 'vandal', name: ['Bad Customers', 'Slechte klanten'], info: ['A gang is smashing up your place.', 'Een bende sloopt je zaak.'], cash: 500, vars: { place: p.name }, cars: {},
      stages: [
        { k: 'goto', at, r: 25, limit: 260, text: ['Get to {place}', 'Ga naar {place}'] },
        { k: 'kill', cp: true, at, spread: 12, look: pick(GANGS), hot: true, foes: ['bat', 'bat', 'pistol', 'fist'], text: ['Throw them out of {place}', 'Gooi ze uit {place}'] },
      ],
      world: () => this._till(p, 0.4),
    }
    this.trouble = null
    return this._go(m, null)
  }
  _till(p, days) { const P = this.game.economy.property; if (P.own.has(p.id)) P.own.set(p.id, Math.min(p.income * 3, (P.own.get(p.id) || 0) + p.income * days)) }

  finished(m) { if (m.again) this.n++; if (m.who && m.again) this.next[m.who] = this.game.time + PAUSE }
  bought() {} killed() {}

  update(dt) {
    const S = this.story, g = this.game
    if (g.wanted.stars(g.player.id) || g.jobs?.active || g.races?.active || g.interiors?.busy) return
    if ((this.offT -= dt) <= 0) {
      this.offT = pickIn(OFFER)
      const l = Object.keys(CONTACTS).filter((id) => this.known(id) && !this.silent(id) && this.ready(id))
      if (l.length) g.ui.phone.message({ from: nameOf(pick(l)), text: t('story.c.offer') })
    }
    if ((this.badT -= dt) <= 0) {
      this.badT = pickIn(VANDALS)
      const l = this.businesses()
      if (l.length) { const p = pick(l); this.trouble = { p, until: g.time + 240 }; g.ui.phone.message({ from: t('story.c.manager'), text: t('story.c.vandal', { name: p.name }) }) }
    }
    if (this.trouble && g.time > this.trouble.until) { const p = this.trouble.p, P = g.economy.property; this.trouble = null; P.own.set(p.id, (P.own.get(p.id) || 0) * 0.5) }
  }
}
function pickIn([a, b]) { return a + Math.random() * (b - a) }
export { JOBS, CAST }
