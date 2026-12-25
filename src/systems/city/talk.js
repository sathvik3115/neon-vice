// Who says what to whom. The host picks the subjects of conversations between people (peds/dialogue.js has the words) and
// answers players who greet, insult, ask the way or bring flowers. game.city.talk
import { t } from '../../ui/i18n.js'
import { ANSWERS, TURNS } from '../peds/dialogue.js'
import { LOOSE, chatPlan, drop, start } from '../peds/tasks.js'
import { G } from '../peds/grid.js'
import { fight } from '../peds/brain.js'

const R = Math.random, one = (l) => l[Math.floor(R() * l.length)], flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const TO = { food: ['diner', 'cafe', 'supermarket'], hospital: ['hospital'], police: ['policeStation'], guns: ['gunshop'], clothes: ['clothes'], bank: ['bank'], night: ['bar', 'nightclub'] }
const LISTEN = 16, _p = { x: 0, y: 0, z: 0 }

export class Talk {
  constructor(city) { this.city = city; this.game = city.game }

  start() {
    const g = this.game
    this.used = []; this.shoutT = 12; this.meetT = 14; this.pair = null; this.partner = null; this.lastRe = {}; this.met = new WeakMap(); this.count = { scripts: 0, met: 0, shouts: 0, calls: 0, answers: 0 }
    this.item = g.interact.add({
      pos: () => { const a = this.partner; if (!a) return null; _p.x = a.pos.x; _p.y = a.pos.y; _p.z = a.pos.z; return _p },
      act: 'talk', // ui: touch buttons to greet and insult
      radius: 2.2, priority: -0.5, label: () => { if (this.partner?.kind === 'cop' || this.partner?.cop) return t('talk.ui.tocop'); const n = this.nameOf(this.partner); return n ? t('talk.ui.talkto', { name: n }) : t('talk.ui.talk') }, onUse: () => this.open(this.partner),
    })
  }
  stop() { this.item?.remove(); this.item = null; this.partner = null }
  nameOf(a) { return a?.res && this.met?.get(a.res) ? a.res.name : null }

  // ---- people among themselves (host) ---------------------------------------------------------------------------
  // a script that has not been heard for a while
  _pick(topic) {
    const l = TURNS[topic]
    if (!l) return null
    let n = Math.floor(R() * l.length)
    for (let i = 0; i < l.length; i++) { const k = (n + i) % l.length; if (!this.used.includes(topic + k)) { n = k; break } }
    const id = topic + n, was = this.used.indexOf(id)
    if (was >= 0) this.used.splice(was, 1)
    this.used.push(id)
    if (this.used.length > 26) this.used.shift()
    return { key: `talk.${topic}.${n}`, n: l[n] }
  }

  _news() {
    const N = this.city.news, l = N?.list.filter(e => this.game.time - e.t < 900)
    return l?.length ? one(l.slice(0, 5)) : null
  }
  _said(e) { return { what: `@city.news.${e.kind}${e.result && this.city.news.has(e.kind + '.' + e.result) ? '.' + e.result : ''}`, zone: e.zone } }

  script(members, heat) {
    const g = this.game, a = members[0], x = a.pos.x, z = a.pos.z, zone = g.nav.zoneAt(x, z), vars = { zone }
    if (heat) return { ...this._pick('row'), vars }
    const N = this.city.news, D = this.city.deeds, w = this.city.memory.area(x, z), turf = g.gangs?.turf?.at(x, z), rain = g.weather?.rain ?? 0, h = g.sky.hour, last = N?.lastMatch(), e = this._news(), l = [['small', 3], ['price', 1]]
    if (a.gang) return { ...this._pick(R() < 0.75 ? 'gang' : 'small'), vars }
    if (rain > 0.2) l.push(['rain', 4]); else if (h > 10 && h < 18) l.push(['hot', 1.5])
    if (h > 21 || h < 4) l.push(['night', 2.5])
    if (e) l.push(['event', 3])
    if (w < -0.25 || (D?.fear(zone) || 0) > 0.3) l.push(['feared', 5]); else if (w > 0.2) l.push(['liked', 4])
    if (turf?.owner) l.push(['turf', 1.5])
    if (N?.matchDay() && h < 19.5) l.push(['match', 2]); else if (last) l.push([last.won ? 'won' : 'lost', 1])
    let sum = 0
    for (const q of l) sum += q[1]
    let k = R() * sum, topic = 'small'
    for (const q of l) if ((k -= q[1]) <= 0) { topic = q[0]; break }
    if (topic === 'event') Object.assign(vars, this._said(e))
    if (topic === 'turf') vars.f = '@city.f.' + turf.owner
    if (last) vars.score = last.score
    return { ...this._pick(topic), vars }
  }

  // called by a pair or a small group when it is time for the next line; false: nobody is near enough to follow it
  turn(k, heat, now) {
    const c = this.game.npcs.crowd, l = k.members
    if (l.length < 2 || !l.some(a => a.ped?.dist < LISTEN)) { k.sc = null; return false }
    this.meetT = Math.max(this.meetT, 20)
    if (!k.sc) { k.sc = this.script(l, heat); k.n = 0; k.first = Math.floor(R() * l.length); this.count.scripts++ }
    if (k.n >= k.sc.n) { k.sc = null; k.gest = null; k.next = now + (heat ? 0.8 : 2.5) + R() * 3; return true }
    const key = `${k.sc.key}.${k.n}`
    k.speaker = (k.first + k.n) % l.length
    k.n++
    k.next = now + c.line(l[k.speaker], key, k.sc.vars, heat) + 0.35
    if (k.n < k.sc.n) k.until = Math.max(k.until, k.next + 2)
    return true
  }

  // one side of a telephone call: seconds to the next line, or null
  mono(a, tk) {
    if (a.ped.dist > LISTEN || tk.say !== 'phone') return null
    if (!tk.sc) { let sc = this._pick('phone'), e = null; if (sc.key === 'talk.phone.5') { e = this._news(); if (!e) sc = { key: 'talk.phone.0', n: 3 } } tk.sc = { ...sc, vars: e ? this._said(e) : {} }; tk.n = 0; this.count.calls++ }
    if (tk.n >= tk.sc.n) { tk.sc = null; return 7 + R() * 8 }
    return this.game.npcs.crowd.line(a, `${tk.sc.key}.${tk.n++}`, tk.sc.vars) + 1.2 + R() * 1.5
  }

  // nothing to overhear for a while: two people who are out for a walk meet close to a player
  _gather() {
    const g = this.game, c = g.npcs.crowd, who = one(g.playerList().filter(p => p.alive && !p.vehicle && !p.wanted && p.pos.y < 500))
    if (!who || !c.maySearch()) return false
    const l = c.walkers.filter(a => { const p = a.ped; return p && a.alive && p.mode === 'calm' && (p.task?.id === 'stroll' || (p.task?.step === 'act' && !a.sit && !p.task.slot && !p.task.talk && LOOSE[p.task.id])) && !a.gang && !a.stand && !a.scene && !a.brain && !p.lead && !p.mates && !p.crossing && p.kind !== 'jogger' && !(p.chatT > g.time) && flat(a.pos, who.pos) < 55 && Math.abs(a.pos.y - who.pos.y) < 4 })
    if (l.length < 2) return false
    // ahead of a player who walks, near one who stands
    const v = Math.hypot(who.vel.x, who.vel.z), k = v > 1 ? 14 : 0, x0 = who.pos.x + (k && who.vel.x / v * k), z0 = who.pos.z + (k && who.vel.z / v * k), i = c.grid.pick(x0, z0, k ? 0 : 5, 10, 1 << G.pave | 1 << G.other, 10)
    if (!(i >= 0)) return false
    const at = { x: c.grid.cx(i), z: c.grid.cz(i) }
    l.sort((a, b) => flat(a.pos, at) - flat(b.pos, at))
    if (!(flat(l[1].pos, at) < 45)) return false
    const two = []
    for (const a of l.slice(0, 5)) { if (two.length === 2) break; const path = c.path(a, a.ped, at.x + two.length * 1.3, at.z); if (path) { two.push(a); a.ped.again = false; a.ped.chatT = g.time + 90; start(a, a.ped, 'meet', { path, pace: 1.35, acts: [[null, 45]] }) } }
    if (two.length < 2) { for (const a of two) drop(a, a.ped); return false }
    let n = 0
    const on = (a) => a.alive && a.ped?.mode === 'calm' && (a.ped.task?.id === 'meet' || (!a.ped.task && !a.ped.again))
    const wait = () => {
      // the way was barred: once more
      for (const a of two) if (a.alive && a.ped?.mode === 'calm' && !a.ped.task && !a.ped.again && c.maySearch()) { a.ped.again = true; const path = c.path(a, a.ped, at.x, at.z); if (path) start(a, a.ped, 'meet', { path, pace: 1.35, acts: [[null, 45]] }) }
      if (!two.every(on) || ++n > 90) { this.pair = null; for (const a of two) if (on(a)) drop(a, a.ped); return }
      if (flat(two[0].pos, two[1].pos) > 2.6) { c.later(0.5, wait); return }
      this.pair = null; this.count.met++
      chatPlan(c, (two[0].pos.x + two[1].pos.x) / 2, (two[0].pos.z + two[1].pos.z) / 2, two, 26 + R() * 24)
    }
    this.pair = two
    c.later(0.5, wait)
    return true
  }

  // two people who know each other, one on either side of the street
  _shout() {
    const g = this.game, c = g.npcs.crowd, free = c.walkers.filter(a => { const p = a.ped; return p && a.alive && p.mode === 'calm' && p.dist < 20 && !a.gang && !a.stand && !a.scene && !p.crossing && !p.lead && (p.task?.id === 'stroll' || p.task?.step === 'act') && !p.task?.talk })
    for (const a of free) for (const b of free) {
      if (a === b) continue
      const d = flat(a.pos, b.pos)
      if (d < 8 || d > 22 || Math.abs(a.pos.y - b.pos.y) > 2) continue
      const s = this._pick('shout')
      for (const [q, o] of [[a, b], [b, a]]) { q.gaze = o; q.ped.gazeT = g.time + 5 }
      a.ped.over = 'wave'; a.ped.overT = 1.8
      const secs = c.line(a, s.key + '.0', {}, true)
      c.later(secs + 0.2, () => { if (b.alive && b.ped?.mode === 'calm') { b.ped.over = 'wave'; b.ped.overT = 1.6; c.line(b, s.key + '.1', {}, true) } })
      this.count.shouts++
      return true
    }
    return false
  }

  // ---- with a player ---------------------------------------------------------------------------------------------
  _find() {
    const g = this.game, me = g.player
    this.partner = null
    if (!me || !me.alive || me.vehicle || me.aiming || me.pos.y > 500) return
    let bs = 2.4
    for (const a of g.npcs.list) {
      const cop = a.cop && !a.cop.in && !me.wanted && (!g.isHost || (a.cop.mode === 'beat' && !a.cop.target)), officer = cop || (a.kind === 'cop' && !g.isHost && !me.wanted)
      if (!(a.kind === 'ped' || a.gang || officer) || a.kind === 'enemy' || !a.alive || a.vehicle || (a.group && !officer) || a.downT || a.stand || a.emote === 'cower' || a.emote === 'handsup' || Math.abs(a.pos.y - me.pos.y) > 1.6) continue
      if (g.isHost ? !cop && a.ped?.mode !== 'calm' : Math.hypot(a.vel.x, a.vel.z) > 2.6) continue
      const dx = a.pos.x - me.pos.x, dz = a.pos.z - me.pos.z, d = Math.hypot(dx, dz)
      if (!(d < bs) || (dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw)) / (d || 1) < 0.35) continue
      if (!g.isHost && a.lookKind === 'vendor') continue
      bs = d; this.partner = a
    }
  }

  open(a) {
    const g = this.game, M = g.economy?.menu
    if (!a?.alive || !M) return
    this._ask('hey', a)
    const pick = (w, to) => () => { M.close(); this._ask(w, a, to) }, gift = g.vendors?.gift
    const cop = a.kind === 'cop' || !!a.cop
    const root = () => ({
      title: cop ? t('talk.ui.officer') : this.nameOf(a) || t('talk.ui.stranger'), subtitle: t('talk.ui.sub'), cash: null,
      items: [
        { icon: 'hand', label: t('talk.ui.hi'), fn: pick('greet') },
        ...(cop ? [{ icon: 'message', label: t('talk.ui.trouble'), fn: pick('trouble') }] : []),
        ...(gift && !cop ? [{ icon: 'heart', label: t('talk.ui.give'), fn: () => { g.vendors.gift = null; pick('gift')() } }] : []),
        { icon: 'pin', label: t('talk.ui.ask'), fn: () => M.push(() => ({ title: t('talk.ui.where'), subtitle: '', cash: null, items: Object.keys(TO).map(k => ({ icon: 'pin', label: t('talk.ui.to.' + k), fn: pick('way', k) })) })) },
        { icon: 'fist', label: t('talk.ui.insult'), fn: pick('insult') },
        { icon: 'close', label: t('talk.ui.bye'), fn: () => M.close() },
      ],
    })
    M.open(root)
  }
  _ask(w, a, to = null) { const g = this.game; if (g.isHost) this.answer(a, g.player, w, to); else g.sysSend('city', { q: 'talk', i: a.id, w, to }) }

  _re(a, kind, vars, loud = true) {
    const n = ANSWERS[kind]
    let i = Math.floor(R() * n)
    if (n > 1 && this.lastRe[kind] === i) i = (i + 1) % n
    this.lastRe[kind] = i
    this.count.answers++
    this.game.npcs.crowd.line(a, `re.${kind}.${i}`, vars, loud)
  }

  // an officer on the beat
  _cop(a, who, what, to) {
    const g = this.game, q = a.cop, D = this.city.deeds, law = D.law(who.id)
    if (!a.alive || q.mode !== 'beat' || q.target || q.in || who.wanted || !(a.pos.distanceTo(who.pos) < 5)) return
    const hold = (secs, nod) => { q.do = 'hear'; q.pal = who; q.nod = nod; q.beatT = secs; q.hearT = secs - 2 }
    if (what === 'hey') { hold(14, null); q.hearT = 99; return }
    if (what === 'greet') { hold(5, 'talk'); this._re(a, law <= -0.35 ? 'copcold' : law >= 0.35 ? 'copfond' : 'cophi') } else if (what === 'trouble') {
      hold(6, 'talk')
      const zone = g.nav.zoneAt(a.pos.x, a.pos.z), e = this._news()
      if (law <= -0.35) this._re(a, 'copcold'); else if (D.fear(zone) > 0.3) this._re(a, 'copfear', { zone }); else if (e) this._re(a, 'copnews', this._said(e)); else this._re(a, 'copcalm')
    } else if (what === 'insult') {
      const n = q.slur?.id === who.id && g.time - q.slur.t < 90 ? q.slur.n + 1 : 1
      q.slur = { id: who.id, n, t: g.time }
      hold(5, 'point')
      if (n < 2 && law > -0.35) { this._re(a, 'copwarn'); return }
      this._re(a, 'copfine')
      D.add(who, 'law', -0.15)
      g.wanted.crime(who, 2, { kind: 'insult', pos: a.pos, seen: true })
    } else if (what === 'way') { hold(5, 'point'); this._way(a, who, to, law <= -0.6 ? -1 : 0, null, 'officer', () => {}) }
  }

  answer(a, who, what, to = null) {
    if (a?.cop) { if (who) this._cop(a, who, what, to); return }
    const g = this.game, c = g.npcs.crowd, p = a?.ped, M = this.city.memory
    if (!p || !who || !a.alive || p.mode !== 'calm' || a.pos.distanceTo(who.pos) > 5) return
    const m = M.mind(p, who), mood = m.s || 0, st = a.gang ? g.rep.status(a.gang, who) : null, kind = p.kind, nerve = p.traits.nerve
    // stand still and look at whoever is talking
    if (!a.sit && !p.lead && !p.task?.talk) { const secs = what === 'hey' ? 14 : 4.5, yaw = Math.atan2(who.pos.x - a.pos.x, who.pos.z - a.pos.z); if (p.task?.id === 'listen') p.task.acts = [[null, p.task.actT + secs]]; else start(a, p, 'listen', { x: a.pos.x, z: a.pos.z, yaw, acts: [[null, secs]] }) }
    a.gaze = who; p.gazeT = g.time + 6; p.talkT = g.time + (what === 'hey' ? 14 : 4)
    if (what === 'hey') return
    if (a.res && who === g.player) this.met.set(a.res, true)
    const nod = (e) => { p.over = e; p.overT = 1.6 }
    if (what === 'greet') {
      if (st) { nod(st === 'friend' || st === 'warm' ? 'wave' : 'shrug'); if (st === 'hostile') { c.say(a, 'gangwarn', true); return } if (st === 'friend' || st === 'warm') { c.say(a, 'gangfriend', true); return } this._re(a, 'gang'); return }
      if (mood < -0.3) { if (nerve < 0.4) c.say(a, m.heard ? 'heard' : 'recognise', true); else this._re(a, 'cold'); drop(a, p); return }
      nod('wave')
      if (mood > 0.3) { this._re(a, 'fond'); return }
      if (m.hi) { this._re(a, 'again'); return }
      m.hi = true
      M.word(who, a.pos.x, a.pos.z, 0.006)
      this._re(a, ANSWERS[kind] && kind !== 'gang' && R() < 0.7 ? kind : 'greet')
    } else if (what === 'insult') {
      m.slur = (m.slur || 0) + 1
      if (m.slur < 3) M.note(a, 'insulted', who)
      nod('argue')
      if (a.gang) { g.gangs?.provoked(a, who); if (m.slur > 1) g.gangs?.fight(a, who); return }
      if (kind === 'drunk') { this._re(a, 'drunkback'); return }
      if (kind !== 'pensioner' && nerve + m.slur * 0.18 > 0.95) { this._re(a, 'fight'); c.later(0.7, () => { if (a.alive && a.ped === p && p.mode === 'calm') fight(c, a, p, who, 14) }); return }
      if (nerve > 0.4) { this._re(a, 'back'); return }
      this._re(a, 'hurt')
      c.later(1.6, () => { if (a.alive && a.ped === p && p.task?.id === 'listen') drop(a, p) })
    } else if (what === 'gift') { nod('wave'); M.note(a, 'paid', who); M.word(who, a.pos.x, a.pos.z, 0.02); this._re(a, 'flowers') } else if (what === 'way') this._way(a, who, to, mood, st, kind, nod)
  }

  _way(a, who, to, mood, st, kind, nod) {
    const g = this.game
    if (!Object.hasOwn(TO, to)) return
    if (mood < -0.3 || st === 'hostile' || st === 'wary') { nod('shrug'); this._re(a, 'noway'); return }
    if (kind === 'tourist' && R() < 0.5) { nod('shrug'); this._re(a, 'lost'); return }
    let best = null, bd = 1e9
    for (const q of g.places?.doors || []) { if (!TO[to].includes(q.type)) continue; const d = Math.hypot(q.at[0] - a.pos.x, q.at[2] - a.pos.z); if (d < bd) { bd = d; best = { x: q.at[0], z: q.at[2], name: q.name } } }
    if (!best) { nod('shrug'); this._re(a, 'lost'); return }
    const dx = best.x - a.pos.x, dz = best.z - a.pos.z, dir = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8
    nod('point')
    if (kind === 'drunk') { this._re(a, 'drunkway', { place: best.name }); return }
    if (bd < 30) { this._re(a, 'here', { place: best.name }); return }
    this._re(a, 'way', { place: best.name, dir: '@talk.ui.dir.' + dir, n: Math.max(50, Math.round(bd / 50) * 50), zone: g.nav.zoneAt(best.x, best.z) })
    const way = [Math.round(best.x), Math.round(best.z), best.name]
    if (who === g.player) this.mark(way); else g.sysSend('city', { way }, who.id)
  }
  mark(w) { const g = this.game; if (!Number.isFinite(w?.[0] + w?.[1])) return; g.waypoint = { x: w[0], z: w[1] }; g.ui.hud.notify(t('talk.ui.marked', { place: String(w[2]).slice(0, 60) }), 'info') }

  look() { this._find() }
  update(dt) {
    if (!this.game.npcs.crowd?.grid?.ready) return
    if (!this.pair && (this.meetT -= dt) <= 0) this.meetT = this._gather() ? 22 + R() * 16 : 3
    if ((this.shoutT -= dt) > 0) return
    this.shoutT = this._shout() ? 22 + R() * 25 : 4
  }
}
