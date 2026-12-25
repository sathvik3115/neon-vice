// Rooms and what leaks out of them, street events, gangs at war, shops that were robbed.
const R = Math.random
const LOOP = { busker: ['busker', 1], protest: ['chant', 1], parade: ['parade', 1] }
// the stages of the special days come as parades with a name of their own
const STAGE = { 'season-carnival': ['carnivalBand', 1], 'season-festival': ['festivalBand', 1] }
// [event, phase]: what bystanders do about it
const REACT = {
  fight: { fight: 'crowdGasp', done: 'crowdBoo' }, crash: { start: 'crowdGasp' }, driveby: { shooting: 'crowdGasp' }, mugging: { start: 'crowdGasp', done: 'crowdClap' }, fire: { start: 'crowdGasp', done: 'crowdClap' },
  ambulance: { down: 'crowdGasp', done: 'crowdClap' }, race: { running: 'crowdCheer', done: 'crowdCheer' }, busker: { joined: 'crowdClap' }, protest: { joined: 'crowdCheer', done: 'crowdCheer' }, chase: { done: 'crowdClap' },
}

export class City {
  constructor(S) { this.S = S; this.game = S.game; this.acts = new Map(); this.gangs = new Set(); this.heart = { x: 0, y: 0, z: 0 } }

  start(on) {
    const S = this.S, g = this.game
    this.scan = 0; this.yellT = 1; this.club = null; this.row = null; this.bell = null
    // interiors.js has already set a plain room; this names the real one
    on('interiorEntered', ({ type }) => { this._door(null); if (type !== 'nightclub') g.audio?.setEnvironment?.(type); else g.audio?.setEnvironment?.('club') })
    on('interiorLeft', () => { this.scan = 0; if (this.bell) this.bell.until = Math.min(this.bell.until, g.time + 1) })
    on('worldEvent', (e) => this._event(e))
    on('gangFight', ({ npc, on: yes }) => { if (yes && npc) this.gangs.add(npc); else this.gangs.delete(npc) })
    on('robbed', ({ npc, place, alarm }) => { if (place == null || !alarm || !npc?.pos) return; this._quiet(); this.bell = { h: S.play('alarmBell', { loop: true, key: 'robbery', pos: { x: npc.pos.x, y: npc.pos.y + 2, z: npc.pos.z } }), until: g.time + 25 } })
  }
  stop() { for (const a of this.acts.values()) a.h?.stop?.(); this.acts.clear(); this.gangs.clear(); this._door(null); this.row?.stop?.(); this.row = null; this._quiet() }
  _quiet() { this.bell?.h?.stop?.(); this.bell = null }

  _event({ id, kind, at, phase }) {
    const S = this.S, l = STAGE[id] || LOOP[kind], over = phase === 'end' || phase === 'done' || phase === 'failed', brawl = kind === 'fight' && phase === 'fight'
    const what = REACT[kind]?.[phase]
    if (what && at && S.away(at) < 75) S.after(0.25 + R() * 0.4, () => S.play(what, { pos: { x: at.x, y: at.y + 1.5, z: at.z } }))
    if (over) { this.acts.get(id)?.h?.stop?.(); this.acts.delete(id); return }
    if ((l || brawl) && at && !this.acts.has(id)) { const pos = { x: at.x, y: at.y + 1.4, z: at.z }; this.acts.set(id, { pos, h: S.play(brawl ? 'brawl' : l[0], { loop: true, key: 'event:' + id, pos, volume: brawl ? 0.6 : l[1] }) }) }
  }

  // the dance floor of the nearest open club, through its front door
  _door(p) {
    if (p === this.club) return
    this.leak?.stop?.(); this.leak = null; this.club = p
    if (p) this.leak = this.S.play('club', { loop: true, key: 'clubdoor', pos: { x: p.at[0], y: p.at[1] + 1, z: p.at[2] }, volume: 0.85 })
  }

  update(dt) {
    const S = this.S, g = this.game
    if (this.bell && g.time > this.bell.until) this._quiet()
    if (this.acts.size) for (const e of g.worldEvents?.list || []) { const a = this.acts.get(e.id); if (a) { a.pos.x = e.x; a.pos.y = e.y + 1.4; a.pos.z = e.z } }
    if ((this.scan -= dt) <= 0) {
      this.scan = 0.6
      let best = null, bd = 70
      if (!g.interiors?.current && g.player.pos.y < 400) for (const p of g.interiors?.list || []) if (p.type === 'nightclub') { const d = Math.hypot(p.at[0] - g.player.pos.x, p.at[2] - g.player.pos.z); if (d < bd && g.routines?.isOpen?.(p) !== false) { bd = d; best = p } }
      this._door(best)
      this._war()
    }
    if (this.row && (this.yellT -= dt) <= 0) {
      this.yellT = 0.7 + R() * 1.6
      let k = Math.floor(R() * this.gangs.size)
      for (const n of this.gangs) if (k-- === 0) { S.play('bark', { kind: R() < 0.6 ? 'angry' : 'shout', voice: 2 * ((n.seed || 0) % 12) + (n.look?.sex === 'f' ? 1 : 0), pos: n.pos }); break }
    }
  }

  // two or more at it nearby is a fight; the bed sits in the middle of them
  _war() {
    const S = this.S, h = this.heart
    let n = 0, x = 0, y = 0, z = 0
    for (const a of this.gangs) { if (!a.alive || !this.game.npcs.byId.has(a.id)) { this.gangs.delete(a); continue } if (S.away(a.pos) < 70) { n++; x += a.pos.x; y += a.pos.y; z += a.pos.z } }
    if (n < 2) { if (this.row) { this.row.stop?.(); this.row = null } return }
    h.x = x / n; h.y = y / n + 1.4; h.z = z / n
    const volume = Math.min(0.9, 0.35 + n * 0.09)
    if (this.row) this.row.set({ volume }); else this.row = S.play('brawl', { loop: true, key: 'gangs', pos: h, volume })
  }
}
