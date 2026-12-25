// What people remember of the player, and what the neighbourhood has heard. Small on purpose: eighty people, one number
// per district, both fading with the clock of the city.
const PEOPLE = 80
const WHY = { killed: -1, shot: -1, robbed: -0.8, ruined: -0.75, hit: -0.6, threat: -0.4, saw: -0.35, insulted: -0.15, helped: 0.85, paid: 0.5, thanked: 0.2 }
const clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v)

export class Memory {
  constructor(game) { this.game = game; this.clear() }
  clear() { this.people = new Map(); this.areas = new Map(); this.clock = 0; this.fadeT = 0 }

  key(a) { return a.res ? 'r:' + a.res.id : a.lookKind + ':' + a.seed }
  area(x, z) { return this.areas.get(this.game.nav.zoneAt(x, z)) || 0 }
  of(a) { return this.people.get(this.key(a)) || null }

  // host only. why: one of WHY; actor: a player. Only the host's own player is remembered for good.
  note(npc, why, actor) {
    const g = this.game, w = WHY[why]
    if (!npc || !w || !actor?.isPlayer || !g.isHost) return
    const p = npc.ped
    if (p) { const m = this.mind(p, actor); m.s = clamp((m.s || 0) + w); m.why = why; if (m.s < -0.2) m.fear = Math.max(m.fear, g.time + 240); else if (m.s > 0.2) m.grateful = Math.max(m.grateful, g.time + 400) }
    if (actor !== g.player) return
    const zone = g.nav.zoneAt(npc.pos.x, npc.pos.z), bad = why === 'killed' ? 0.12 : why === 'saw' ? 0.012 : 0.07
    this.areas.set(zone, clamp((this.areas.get(zone) || 0) + (w < 0 ? -bad : w * 0.1)))
    // the dead tell nobody; gangs keep their own score
    if (why === 'killed' || npc.gang) { this.people.delete(this.key(npc)); return }
    if (npc.kind !== 'ped' || (!npc.res && (npc.group || !npc.ped))) return
    const k = this.key(npc), o = this.people.get(k)
    if (o) { o.s = clamp(o.s + w); if (Math.abs(w) > 0.3) o.why = why; o.t = this.clock; o.z = zone; return }
    if (Math.abs(w) < 0.3) return
    if (this.people.size >= PEOPLE) this._forgetOne()
    this.people.set(k, { s: w, why, z: zone, t: this.clock })
  }

  // the neighbourhood hears something good or bad
  word(actor, x, z, n) { if (this.game.isHost && actor === this.game.player) { const k = this.game.nav.zoneAt(x, z); this.areas.set(k, clamp((this.areas.get(k) || 0) + n)) } }

  mind(p, who) { p.mem ??= new Map(); let m = p.mem.get(who.id); if (!m) p.mem.set(who.id, m = { fear: 0, grateful: 0, bumps: 0 }); return m }

  _forgetOne() { let k = null, low = 1e9; for (const [id, o] of this.people) { const v = Math.abs(o.s) * 40 - (this.clock - o.t); if (v < low) { low = v; k = id } } this.people.delete(k) }

  // somebody from this district who has met the player, to walk the street again: { kind, seed } or null
  again(x, z) {
    if (!this.people.size || Math.random() > 0.22) return null
    const zone = this.game.nav.zoneAt(x, z), l = []
    for (const [k, o] of this.people) if (o.z === zone && !k.startsWith('r:')) l.push(k)
    if (!l.length) return null
    const [kind, seed] = l[Math.floor(Math.random() * l.length)].split(':')
    for (const a of this.game.npcs.list) if (a.lookKind === kind && a.seed === +seed) return null
    return { kind, seed: +seed }
  }

  // a person has just appeared: what do they know already?
  meet(a) {
    const g = this.game, me = g.player, p = a.ped
    if (!p || !me || a.gang) return
    const o = this.of(a), word = this.area(a.pos.x, a.pos.z), far = g.time + 9e5
    if (o) { const m = this.mind(p, me); m.s = o.s; m.why = o.why; m.known = true; if (o.s < 0) m.fear = far; else m.grateful = far } else if (Math.random() < Math.abs(word) * 0.45 - 0.08) {
      const m = this.mind(p, me)
      m.s = word * 0.6; m.heard = true
      if (word < 0) m.fear = far; else m.grateful = far
    }
  }

  update(dt) {
    const h = dt * this.game.sky.rate
    this.clock += h
    if ((this.fadeT += h) < 1) return
    this.fadeT = 0
    for (const [z, v] of this.areas) { const n = v * 0.97; if (Math.abs(n) < 0.02) this.areas.delete(z); else this.areas.set(z, n) }
    for (const [k, o] of this.people) if (this.clock - o.t > 60 + 100 * Math.abs(o.s)) this.people.delete(k)
  }

  pack() { return { c: +this.clock.toFixed(1), p: [...this.people].map(([k, o]) => [k, +o.s.toFixed(2), o.why, o.z, +o.t.toFixed(1)]), a: [...this.areas].map(([z, v]) => [z, +v.toFixed(3)]) } }
  unpack(d) {
    this.clear()
    if (!d) return
    this.clock = Number(d.c) || 0
    for (const e of (d.p || []).slice(0, PEOPLE)) if (typeof e?.[0] === 'string' && Number.isFinite(e[1])) this.people.set(e[0], { s: clamp(e[1]), why: e[2], z: e[3], t: Number(e[4]) || 0 })
    for (const e of (d.a || []).slice(0, 30)) if (Number.isFinite(e?.[1])) this.areas.set(e[0], clamp(e[1]))
  }
}
