// Hold-ups of shops and the bank counter. The host watches who holds a gun on whom, decides what the clerk does and keeps
// the tills; every machine hears about the result. A till fills up again over the hours that follow.
import { addStrings, t } from '../../ui/i18n.js'
import { WEAPONS } from '../../game/Weapons.js'
import { tidy, district } from './prices.js'

const HOLD = 2.8
const TILL = { diner: 160, cafe: 110, bar: 210, supermarket: 260, clothes: 300, gunshop: 380, garage: 220, gym: 120, nightclub: 340, hotel: 240, bank: 900 }
// how likely it is that somebody keeps a gun under the counter, or a button
const ARMED = { gunshop: 0.6, bar: 0.25, nightclub: 0.25, garage: 0.2, supermarket: 0.12, diner: 0.08 }
const BUTTON = { bank: 0.85, gunshop: 0.5, nightclub: 0.4, hotel: 0.45, supermarket: 0.4, clothes: 0.35 }
const FULL = 18, VAULT = 30, LOW = 0.25, MOST = 40
const R = Math.random, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// key: list of [English, Dutch]; spoken by the clerk
const SAY = {
  plead: [['Easy! Take the till, just do not shoot!', 'Rustig! Neem de kassa, maar schiet niet!'], ['All right, all right! Hands are up!', 'Goed, goed! Mijn handen zijn omhoog!'], ['Please, I only work here!', 'Alsjeblieft, ik werk hier alleen maar!']],
  again: [['You again? Twice is enough!', 'Jij weer? Twee keer is wel genoeg!'], ['Not you again. I just filled it!', 'Niet jij weer. Ik had hem net gevuld!']],
  liked: [['You? People here speak well of you!', 'Jij? De mensen hier praten zo goed over je!'], ['I thought you were one of the good ones.', 'Ik dacht dat jij bij de goeden hoorde.']],
  dread: [['I know who you are. Take it, take everything!', 'Ik weet wie je bent. Neem het, neem alles!'], ['It is you! Please, whatever you want!', 'Jij bent het! Alsjeblieft, wat je maar wilt!']],
  give: [['Here, that is all of it!', 'Hier, dit is alles!'], ['Take it and go!', 'Pak aan en wegwezen!'], ['There. No coins missing.', 'Hier. Er ontbreekt geen cent.']],
  none: [['Somebody was here before you. It is empty!', 'Iemand was je voor. Hij is leeg!'], ['There is nothing left in it!', 'Er zit niets meer in!']],
  gun: [['Not in my shop!', 'Niet in mijn zaak!'], ['Two can play that game!', 'Dat kan ik ook!']],
}
const en = { 'eco.rob.alarm': 'The clerk has pressed the alarm', 'eco.rob.gun': 'The clerk has a gun!' }, nl = { 'eco.rob.alarm': 'De verkoper heeft op de alarmknop gedrukt', 'eco.rob.gun': 'De verkoper heeft een wapen!' }
for (const k in SAY) SAY[k].forEach((l, i) => { en[`eco.say.${k}.${i}`] = l[0]; nl[`eco.say.${k}.${i}`] = l[1] })
addStrings('en', en); addStrings('nl', nl)

export class HoldUps {
  constructor(eco) { this.eco = eco; this.game = eco.game; this.clear() }
  clear() { this.hours = 0; this.tills = new Map(); this.live = new Map(); this.calls = []; this.mine = null }

  start() { this.clear(); this.offs = [this.game.events.on('npcHurt', ({ npc }) => { const h = npc.inn?.held; if (h) this._end(h, true) })] }
  stop() { for (const f of this.offs || []) f(); this.offs = null; this.clear() }

  // ---- the tills ----------------------------------------------------------------------------------------------------
  // 0..1: how full the till of this place is
  share(p) { const e = this.tills.get(p.id); return e ? clamp((this.hours - e.at) / (p.type === 'bank' ? VAULT : FULL)) : 1 }
  _emptied(id) { const e = this.tills.get(id); this.tills.delete(id); this.tills.set(id, { at: this.hours, n: Math.min(9, (e?.n || 0) + 1) }); if (this.tills.size > MOST) this.tills.delete(this.tills.keys().next().value) }
  pack() { return [...this.tills].map(([id, e]) => [id, +(this.hours - e.at).toFixed(2), e.n]) }
  unpack(l) {
    this.tills.clear()
    for (const e of Array.isArray(l) ? l.slice(0, MOST) : []) if (typeof e?.[0] === 'string' && Number.isFinite(e[1]) && e[1] >= 0) this.tills.set(e[0], { at: this.hours - e[1], n: Math.max(1, Math.min(9, Math.floor(+e[2]) || 1)) })
  }

  // for the interface: null when there is nothing to rob here, else { id, name, done, k }
  state() {
    const g = this.game, p = g.interiors?.current
    if (!p || !(p.type in TILL)) return null
    const h = g.isHost ? this.live.get(p.id) : null, k = h ? (h.p === g.player && !h.done ? h.k : 0) : this.mine && this.mine.id === p.id && g.time - this.mine.t < 0.7 ? this.mine.k : 0
    return { id: p.id, name: p.name, done: this.share(p) < LOW, k: clamp(k) }
  }

  // ---- host: who points what at whom ----------------------------------------------------------------------------------
  // the clerk in front of a player's gun, or null
  _clerk(p, room) {
    const w = WEAPONS[p.weapon]
    if (!p.alive || !p.aiming || !w || w.melee || w.thrown) return null
    let best = null, bd = 6.5
    for (const a of room.people?.list || []) {
      if (!a.alive || a.inn?.d.does !== 'serve' || a.inn.brave) continue
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, d = Math.hypot(dx, dz)
      if (d < bd && Math.abs(a.pos.y - p.pos.y) < 2 && dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw) > 0.85 * d) { bd = d; best = a }
    }
    return best
  }

  update(dt) {
    const g = this.game, I = g.interiors
    this.hours += dt * g.sky.rate
    if (!g.isHost || !I) return
    for (const p of g.playerList()) {
      if (!p.aiming || p.pos.y < 200) continue
      const place = I.placeAt(p.pos), room = place && place.type in TILL ? I.rooms.get(place.id) : null, a = room && this._clerk(p, room)
      if (!a) continue
      const h = this.live.get(place.id)
      if (!h) this._begin(p, a, place, room); else if (h.a === a && h.p === p) h.seenT = g.time
    }
    for (const h of this.live.values()) this._run(h, dt)
    for (let i = this.calls.length - 1; i >= 0; i--) if (g.time > this.calls[i].t) { const c = this.calls.splice(i, 1)[0]; this._report(c) }
  }

  _begin(p, a, place, room) {
    const g = this.game, C = g.city, was = this.tills.get(place.id)?.n || 0, host = p === g.player
    const word = host ? C?.memory.area(place.at[0], place.at[2]) || 0 : 0, dread = clamp(Math.max(C?.deeds.fear(g.nav.zoneAt(place.at[0], place.at[2])) || 0, -word))
    // more than one gun in the room: nobody plays the hero
    const guns = g.playerList().filter((q) => q.aiming && room.holds(q.pos)).length
    const h = { p, a, place, room, k: 0, t: 0, seenT: g.time, sentT: 0, done: false, left: false,
      gun: this.share(place) > LOW && R() < ((ARMED[place.type] || 0.03) + was * 0.08) * (1 - dread * 0.7) * (guns > 1 ? 0.4 : 1),
      bell: R() < ((BUTTON[place.type] ?? 0.2) + was * 0.1) * (1 - dread * 0.5) }
    this.live.set(place.id, h)
    const s = a.inn
    s.held = h; s.path = null; s.fear = 0
    this._say(a, was ? 'again' : dread > 0.35 ? 'dread' : word > 0.25 ? 'liked' : 'plead')
    // the others: guards reach for their gun, some guests freeze, the rest runs and calls the police
    let saw = 0
    room.people.alarm(p)
    for (const b of room.people.list) {
      const q = b.inn
      if (!q || b === a || !b.alive) continue
      if (b.res) C?.memory.note(b, 'saw', p)
      if (q.d.does === 'serve') continue
      if (q.d.role === 'patron' && (q.freeze = R() < 0.45)) continue
      if (q.d.role === 'patron') saw++
      if (q.d.role === 'guard' || q.d.cop) q.shotT = 1.8 + R()
    }
    s.fear = 0
    if (saw) this._call(h, 9 + R() * 5)
    g.events.emit('holdUp', { place: place.id, npc: a, by: p, phase: 'start' })
  }

  _run(h, dt) {
    const g = this.game, a = h.a, on = g.time - h.seenT < 0.35
    h.t += dt
    if (!a.alive || !g.npcs.byId.has(a.id) || !g.interiors.rooms.has(h.place.id)) { this._end(h); return }
    if (!h.p.alive || !h.room.holds(h.p.pos)) { if (h.bell && !h.rung) this._ring(h); this._call(h, 4); this._end(h, true); return }
    if (h.done) { if (h.t - h.done > 1.5 && g.time - h.seenT > 1.2) this._end(h, true); return }
    if (!on) {
      h.k = Math.max(0, h.k - dt * 0.8)
      if (g.time - h.seenT > 1.6) { if (h.bell && !h.rung) this._ring(h); else this._call(h, 6); this._end(h, true); return }
    } else h.k += dt / HOLD
    if (h.gun && h.k > 0.45) { this._draw(h); return }
    if (h.bell && !h.rung && h.k > 0.6) this._ring(h)
    if (h.p !== g.player && g.time - h.sentT > 0.2) { h.sentT = g.time; g.sysSend('economy', { k: 'held', i: h.place.id, v: +h.k.toFixed(2) }, h.p.id) }
    if (h.k >= 1) this._give(h)
  }

  _give(h) {
    const g = this.game, { p, a, place } = h, full = this.share(place), n = full < LOW ? 0 : tidy(TILL[place.type] * full * (0.6 + R() * 0.8) * district(place.zone))
    h.done = h.t
    this._say(a, n ? 'give' : 'none')
    if (!n) { this._tell(p, { k: 'robno' }); this._call(h, 5); return }
    g.city?.memory.note(a, 'robbed', p)
    g.city?.deeds.add(p, 'law', -0.3)
    g.city?.deeds.scare(g.nav.zoneAt(place.at[0], place.at[2]), 0.05)
    // robbed at gunpoint is always reported; without a button it takes them a moment
    this._call(h, 12)
    const m = { k: 'robbed', i: place.id, s: a.id, b: p.id, n, a: h.rung ? 1 : 0 }
    g.sysSend('economy', m)
    this.robbed(m)
  }

  // every machine: the money, the till, the shutters and the event others listen to
  robbed(m) {
    const g = this.game, place = g.interiors.byId.get(m.i), npc = g.npcs.byId.get(m.s), by = g.actorById(m.b)
    if (!place || !(m.n > 0)) return
    const n = Math.min(5000, Math.floor(m.n))
    this._emptied(m.i)
    this.eco.close(m.i)
    npc?.vis.reach?.()
    if (by === g.player) { this.mine = null; this.eco.earn(n, 'robbery', place.name); by.vis.reach?.() }
    if (npc) g.audio?.play('till', { pos: npc.pos })
    g.events.emit('robbed', { npc, by, amount: n, place: m.i, alarm: !!m.a })
  }

  _draw(h) {
    const s = h.a.inn
    this._say(h.a, 'gun')
    this._tell(h.p, { k: 'robgun' })
    this._end(h)
    s.brave = true; s.gun = h.place.type === 'gunshop' ? 'shotgun' : 'pistol'
    s.fear = 14; s.by = h.p; s.wait = 0; s.shotT = 0.9
    this._call(h, 3)
    this.game.events.emit('holdUp', { place: h.place.id, npc: h.a, by: h.p, phase: 'gun' })
  }

  _ring(h) {
    h.rung = true
    this._tell(h.p, { k: 'robbell' })
    this._call(h, 0.5)
    this.game.events.emit('holdUp', { place: h.place.id, npc: h.a, by: h.p, phase: 'alarm' })
  }

  // the police hear of it once, at the earliest moment somebody can tell them
  _call(h, secs) {
    const at = this.game.time + secs, c = h.call
    if (c) { if (!c.over) c.t = Math.min(c.t, at); return }
    this.calls.push(h.call = { t: at, h, over: false })
  }
  _report(c) {
    const { h } = c, p = h.p
    c.over = true
    if (this.game.playerList().includes(p)) this.game.wanted.crime(p, h.place.type === 'bank' ? 9 : h.done || h.rung ? 4 : 2, { kind: 'robbery', pos: { x: h.place.at[0], y: h.place.at[1], z: h.place.at[2] }, seen: true })
  }

  _end(h, afraid = false) {
    this.live.delete(h.place.id)
    const s = h.a.inn
    if (!s || s.held !== h) return
    s.held = null; h.a.emote = null
    if (afraid && h.a.alive) { s.fear = 11 + R() * 6; s.by = h.p; s.wait = 0; s.cried = true }
  }

  _tell(p, m) { if (p === this.game.player) this.heard(m); else this.game.sysSend('economy', m, p.id) }
  _say(a, k) { this.game.interiors.say(a, `eco.say.${k}.${Math.floor(R() * SAY[k].length)}`) }

  // ---- the clerk, called by the people of the room ------------------------------------------------------------------
  think(a, s, dt) {
    const h = s.held, p = h.p
    a.vel.set(0, 0, 0); a.aiming = false; a.crouch = false; a.gaze = p
    a.yaw += wrap(Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z) - a.yaw) * Math.min(1, dt * 7)
    a.emote = h.done && h.t - h.done < 0.9 ? null : 'handsup'
  }

  // ---- what a player is told ------------------------------------------------------------------------------------------
  heard(m) {
    const hud = this.game.ui.hud
    if (m.k === 'held') this.mine = { id: m.i, k: clamp(+m.v || 0), t: this.game.time }
    else if (m.k === 'robno') { this.mine = null; hud.notify(t('eco.rob.empty'), 'warn') } else if (m.k === 'robbell') hud.notify(t('eco.rob.alarm'), 'warn')
    else if (m.k === 'robgun') { this.mine = null; hud.notify(t('eco.rob.gun'), 'warn') } else if (m.k === 'robbed') this.robbed(m)
  }
}
