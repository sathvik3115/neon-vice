// The police and buildings: a wanted player who was seen going in gets two or three officers after them, the rest waits
// at the door. They search room by room and over the stairs, and leave when the trail is cold. Host only.
import { WEAPONS } from '../../game/Weapons.js'
import { LEVELS, difficulty } from './levels.js'
import { dist, faceTo, stand, walk } from './officer.js'
import { stroll } from '../interiors/people.js'

const R = Math.random
const COLD = 26, LONG = 70
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// another storey of the world: the cells hang far above the street
export const apart = (a, b) => Math.abs(a.pos.y - b.pos.y) > 40

export class Indoors {
  constructor(S) { this.S = S; this.game = S.game; this.cases = new Map(); this.busy = new Set(); this.t = 0; this.ms = 0 }
  stop() { this.cases.clear(); this.busy.clear() }

  // the door of the building the police know a player is in: { x, y, z, yaw }, or null
  door(p) { const c = p && this.cases.get(p.id); return c?.knew ? c.place.door : null }

  update(dt) {
    if ((this.t -= dt) > 0) return
    const step = 0.25 - this.t
    this.t = 0.25
    const g = this.game, W = g.wanted, I = g.interiors
    if (!I) return
    for (const p of g.playerList()) {
      const place = p.alive && p.wanted ? I.placeAt(p.pos) : null
      let c = this.cases.get(p.id)
      if (c && c.place !== place) { this.cases.delete(p.id); c = null }
      if (!place) continue
      const k = W.info(p.id)
      if (!c) this.cases.set(p.id, c = { place, p, at: g.time, knew: g.time - k.seenT < 6, since: g.time, team: 0, sent: 0, floors: 1, nextAt: g.time + 1.5, last: null, done: new Set(), told: false, over: false })
      const seen = g.time - k.seenT < 1.5 && k.known.y > place.cellY - 6
      if (seen) { c.last = this._local(place, p.pos); c.lastT = g.time; c.done.clear() }
      if (!c.knew && seen) { c.knew = true; c.since = g.time; c.over = false; c.sent = 0 }
      c.team = 0
      for (const n of g.npcs.list) if (n.alive && n.cop?.in === place.id && n.cop.target === p) c.team++
      if (!c.knew) { this._doubt(c, k, step); continue }
      // they stay on it while somebody is in there looking
      k.known.x = place.at[0]; k.known.z = place.at[2]
      if (c.team || g.time - c.since < 45) k.t = 0
      const cold = g.time - Math.max(c.lastT ?? -99, c.inAt ?? c.since)
      if (c.team && (cold > LONG + (c.floors - 1) * 35 || (cold > COLD && c.empty))) c.over = true
      if ((c.over && !c.team) || (!c.team && cold > 70)) { c.knew = false; c.over = false; c.sent = 0; c.inAt = undefined; c.empty = false; c.quiet = g.time + 25; this._scan(p, 'out', { name: place.name }) }
    }
    // somebody left behind in a room that is gone
    this.busy.clear()
    for (const n of [...g.npcs.list]) if (n.cop?.in) { if (I.rooms.has(n.cop.in)) { if (n.alive) this.busy.add(n.cop.in) } else if (n.alive) this._out(n); else g.npcs.remove(n) }
  }

  // nobody saw them go in; an officer who searches the street may still try the door
  _doubt(c, k, dt) {
    const g = this.game, d = c.place.door
    if (g.time < (c.quiet || 0) || g.time - c.at < 8 || Math.hypot(k.known.x - d.x, k.known.z - d.z) > 60) return
    for (const n of g.npcs.list) if (n.alive && n.cop?.mode === 'hunt' && !n.vehicle && n.cop.target === c.p && !n.cop.in && dist(n.pos, d) < 14 && R() < 0.05 * dt) { c.knew = true; c.since = g.time; return }
  }

  _local(place, pos) { const r = this.game.interiors.rooms.get(place.id); if (!r) return null; const l = r.local(pos); return [l.x, l.y, l.z] }
  _scan(p, key, o) { if (p === this.game.player) this.game.interiors.goods?.scan(key, o); else this.game.sysSend('interiors', { sc: [key, o] }, p.id) }
  size(p) { return p.wanted >= 3 ? 3 : 2 }

  // an officer in the street whose player is in a building. False: nobody knows, search as ever
  outside(n, c, dt, npcs, p) {
    const q = this.cases.get(p.id), g = this.game
    if (!q?.knew) return false
    const d = q.place.door, I = g.interiors, fx = Math.sin(d.yaw), fz = Math.cos(d.yaw)
    n.gaze = null
    if (c.go === q && !q.over) {
      const x = d.x + fx * 0.8, z = d.z + fz * 0.8, l = Math.hypot(n.pos.x - x, n.pos.z - z)
      c.goT = (c.goT || 0) + dt
      if (l > 1.1 && !(c.goT > 12 && l < 7)) { if (c.goT > 25) { c.go = null; q.sent-- } n.aiming = false; walk(n, x, z, 4.6, dt, npcs, l < 6); return true }
      stand(n)
      if (g.time < q.nextAt || !I.rooms.has(q.place.id)) return true
      q.nextAt = g.time + 1
      this._in(n, c, q)
      return true
    }
    c.go = null
    if (!q.over && q.sent < this.size(p) && q.sent + (q.lost || 0) < 9 && dist(n.pos, d) < 40) { c.go = q; c.goT = 0; q.sent++; return true }
    // the rest: half a circle round the door
    if (c.ring !== q) { c.ring = q; const a = d.yaw + (R() - 0.5) * 2, r = 5 + R() * 4, s = g.nav.findNear(d.x + Math.sin(a) * r, d.z + Math.cos(a) * r, 0, 3, undefined, R, 8); c.ringAt = s && Math.abs(s.y - d.y) < 3 ? s : { x: d.x + fx * 6, z: d.z + fz * 6 }; c.ringT = 0 }
    const l = dist(n.pos, c.ringAt)
    c.ringT += dt
    if (l > 1 && c.ringT < 14) { n.aiming = false; walk(n, c.ringAt.x, c.ringAt.z, 4, dt, npcs); return true }
    stand(n); faceTo(n, d, dt, npcs, 6)
    this.S.arm(n, p.wanted > 1 ? c.gun : 'pistol')
    n.aiming = p.wanted > 1; n.aimPitch = 0
    return true
  }

  _in(n, c, q) {
    const g = this.game, r = g.interiors.rooms.get(q.place.id), s = r.head.spawn
    c.floor = (q.sent + 1) % r.grids.length; q.floors = r.grids.length
    c.in = q.place.id; c.go = null; c.way = {}; c.goal = null; c.waitT = 0; c.vis = false; c.engaged = false
    r.out([s[0] + (q.sent % 2 ? 0.3 : -0.3), s[1] + 0.03, s[2]], n.pos)
    n.yaw = r.dir(0); n.vel.set(0, 0, 0); n.ai.path = null; n.from = null; n.aiming = false; n.crouch = false
    g.interiors.fronts?.open?.(q.place.id, 3)
    g.audio?.play('doorBuilding', { pos: { x: n.pos.x, y: n.pos.y + 1, z: n.pos.z }, volume: 0.8 })
    q.inAt = Math.max(q.inAt || 0, g.time)
    this.S.voice.say('inside', n.pos, n.seed)
    if (!q.told) { q.told = true; this._scan(q.p, 'in', { n: this.size(q.p), name: q.place.name }) }
  }

  _out(n) {
    const I = this.game.interiors, c = n.cop, o = I.outside(I.byId.get(c.in), 1.1)
    n.pos.set(o.x + (R() - 0.5) * 0.8, o.y, o.z + (R() - 0.5) * 0.8); n.yaw = o.yaw; n.vel.set(0, 0, 0)
    c.in = null; c.way = null; c.goal = null; c.ring = null; c.go = null; c.vis = false; n.ai.path = null; n.ai.stuck = 0; n.crouch = false; n.aiming = false; n.emote = null
    this.game.audio?.play('doorBuilding', { pos: { x: o.x, y: o.y + 1, z: o.z }, volume: 0.6 })
  }

  // through the room; the goal follows a running player twice a second. True when there
  _go(n, c, r, to, speed, dt) {
    const w = c.way
    if (!c.goal || (c.goalT = (c.goalT || 0) - dt) <= 0) { c.goalT = 0.5; if (!c.goal || Math.hypot(c.goal[0] - to[0], c.goal[1] - to[1], c.goal[2] - to[2]) > 0.7) c.goal = to }
    n.crouch = false
    // what stays shut for a guest stays shut for them: cells, vaults, lifts
    const l = r.local(n.pos), lx = l.x, ly = l.y, lz = l.z, tx = w.path?.[w.at * 2] ?? lx, tz = w.path?.[w.at * 2 + 1] ?? lz
    for (const d of r.shut) {
      const p = r.part(d.id)
      if ((p.kind === 'door' && p.label !== 'cell') || r.isOpen(d.id)) continue
      const q = r.local(d.at), dx = q.x - lx, dz = q.z - lz
      if (Math.hypot(dx, dz) < 1.1 && Math.abs(q.y - ly) < 1.6 && dx * (tx - lx) + dz * (tz - lz) > 0) { stand(n); w.path = null; return true }
    }
    return stroll(this.game.interiors, r, n, w, c.goal[0], c.goal[1], c.goal[2], dt, speed)
  }

  // everything an officer does between going in and coming out
  think(n, c, dt, npcs) {
    const S = this.S, g = this.game, r = g.interiors.rooms.get(c.in)
    if (!r) { this._out(n); return }
    const p = c.target, q = p && this.cases.get(p.id), here = p?.alive && p.wanted && q?.place.id === c.in
    if (!here || (q.over && !c.vis)) {
      // out: at a run when the player just left, calmly otherwise
      const run = p?.wanted && !here && g.time - g.wanted.info(p.id).seenT < 6
      n.aiming = false; n.emote = null; n.gaze = null
      if (!run) S.arm(n, null)
      if (this._go(n, c, r, [0, 0, 1], run ? 5 : 1.9, dt)) { const l = r.local(n.pos); if (Math.hypot(l.x, l.z - 1) < 2.5 || (c.outT = (c.outT || 0) + dt) > 6) { c.outT = 0; this._out(n) } else c.way.path = null }
      return
    }
    const d = n.pos.distanceTo(p.pos)
    if ((c.visT -= dt) <= 0) { c.visT = 0.22 + R() * 0.1; c.vis = S.sees(n, p, dist(n.pos, p.pos)); if (c.vis) { g.wanted.spotted(p); q.last = this._local(q.place, p.pos); q.lastT = g.time; q.over = false; q.empty = false; q.done.clear() } }
    n.gaze = c.vis ? p : null
    const k = g.wanted.info(p.id), L = LEVELS[p.wanted], armed = !!p.weapon && p.weapon !== 'bat', shooting = g.time - k.shotT < 7
    if (!c.vis && g.time - (q.lastT ?? -99) > 2.5) { this._search(n, c, q, r, dt); return }
    c.point = null
    const deadly = shooting || c.deadlyT > g.time || (L.lethal && (armed || p.wanted >= 3 || d > 14))
    const down = S.isDown(p)
    if (deadly && !down) this._fight(n, c, q, r, p, d, L, shooting, dt, npcs); else this._arrest(n, c, q, r, p, d, k, armed, down, dt, npcs)
  }

  _search(n, c, q, r, dt) {
    const g = this.game
    n.aiming = false; n.emote = null; n.crouch = false
    this.S.arm(n, q.p.wanted > 1 ? c.gun : 'pistol')
    if (!c.point) {
      // where they were last seen first, then the nearest corner nobody has looked at yet
      if (q.last && !q.done.has('last')) { q.done.add('last'); c.point = q.last } else {
        const l = r.local(n.pos), lx = l.x, ly = l.y, lz = l.z
        let best = null, bd = 1e9
        for (const s of this._points(r)) { if (q.done.has(s)) continue; const e = Math.hypot(s[0] - lx, s[2] - lz) + Math.abs(s[1] - ly) * 2 + R() * 5 + (r.grids[c.floor]?.y === s[1] ? 0 : 30); if (e < bd) { bd = e; best = s } }
        if (best) { c.point = best; for (const s of this._points(r)) if (Math.abs(s[1] - best[1]) < 1 && Math.hypot(s[0] - best[0], s[2] - best[2]) < (r.links.length ? 4.5 : 2.6)) q.done.add(s) } else { q.empty = true; c.point = [0, 0, 2.2] }
      }
      c.waitT = 0; c.goal = null; c.pointT = 0; c.there = false
    }
    c.pointT += dt
    if (!c.there && c.pointT < 30 && !this._go(n, c, r, c.point, 3.1, dt)) return
    c.there = true
    stand(n)
    c.waitT += dt
    n.yaw += Math.sin(c.waitT * 2.1) * 1.9 * dt
    if (c.waitT > 1.6) { c.point = null; if (R() < 0.35) this.S.say('room', n) }
  }

  // places worth a look: where guests stand, sit and work, on every storey
  _points(r) {
    if (r.search) return r.search
    const h = r.head, out = []
    for (const s of [...h.spots, ...h.seats.map(s => ({ at: s.exit || s.at })), ...h.npcs.flatMap(d => (d.route || []).map(q => ({ at: [q[0], d.at[1] || 0, q[1]] })))]) {
      const a = s.at, y = r.grid(a[1]).y
      if (!out.some(o => Math.abs(o[1] - y) < 1 && Math.hypot(o[0] - a[0], o[2] - a[2]) < 2)) out.push([a[0], y, a[2]])
    }
    return (r.search = out)
  }

  _fight(n, c, q, r, p, d, L, now, dt, npcs) {
    const S = this.S, g = this.game, gun = S.arm(n, c.gun), w = WEAPONS[gun] || WEAPONS.pistol, D = difficulty(g)
    n.emote = null; c.warnT = 0
    if (!c.engaged) { c.engaged = true; c.pauseT = now ? 0.5 + R() * 0.5 : 1.3 + R() * 0.7; S.say('freeze', n) }
    if (!c.vis || d > 16) { n.aiming = false; this._go(n, c, r, q.last || [0, 0, 2], 3.8, dt); return }
    // off the stairs first
    const s = r.local(n.pos)
    if (r.link(s.x, s.y, s.z)) { n.aiming = false; this._go(n, c, r, q.last || [0, 0, 2], 3.8, dt); return }
    const yaw = Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z)
    npcs.face(n, yaw, dt, 11)
    // from one spot with a view to the next, out of the doorway first
    if ((c.spotT = (c.spotT || 0) - dt) <= 0) { c.spotT = 2.2 + R() * 2.6; c.duck = R() < 0.35; c.stance = this._stance(n, r, q) }
    stand(n)
    let moving = false
    if (c.stance) {
      const l = r.local(n.pos), dx = c.stance[0] - l.x, dz = c.stance[1] - l.z, e = Math.hypot(dx, dz)
      if (e > 0.15) {
        const a = r.dir(Math.atan2(dx, dz)), v = Math.min(2.4, e * 5), s = Math.sin(a), o = Math.cos(a)
        n.pos.x += s * v * dt; n.pos.z += o * v * dt; n.vel.set(s * v, 0, o * v); moving = true
      }
    }
    n.crouch = !!c.duck && !moving
    n.aiming = true; n.aimPitch = Math.atan2(p.pos.y + 1.2 - (n.pos.y + 1.4), Math.max(1, dist(n.pos, p.pos)))
    c.shotT = (c.shotT || 0) - dt
    if (c.pauseT > 0) { c.pauseT -= dt; return }
    if (c.shotT > 0 || Math.abs(wrap(yaw - n.yaw)) > 0.3) return
    c.shotT = Math.max(w.rate, 0.11)
    if (!(c.burst > 0)) c.burst = gun === 'smg' || gun === 'rifle' ? 3 + Math.floor(R() * 3) : 1 + Math.floor(R() * 2)
    if (--c.burst <= 0) c.pauseT = 0.9 + R() * 0.9
    const sp = Math.hypot(p.vel.x, p.vel.z), hit = 0.38 * L.acc * D.acc * Math.min(1, Math.max(0.2, 1.2 - d / 26)) * (sp > 4 ? 0.5 : sp > 1 ? 0.8 : 1) * (p.crouch ? 0.7 : 1)
    if (!S.shoot(n, p, w, R() < hit)) c.pauseT = 0.4
    if (g.time - (q.bangT ?? -9) > 3) { q.bangT = g.time; r.people?.alarm(p) }
  }

  // a free spot a few steps away with a straight way to it, not on top of a colleague: [x, z] or null
  _stance(n, r, q) {
    const l = r.local(n.pos), lx = l.x, ly = l.y, lz = l.z, G = r.grid(ly), t = q.last
    if (!t || r.link(lx, ly, lz)) return null
    const from = G.near(lx, lz)
    let best = null, bs = -1e9
    for (let i = 0; i < 12; i++) {
      const a = R() * 6.28, e = 1 + R() * 3.5, x = lx + Math.sin(a) * e, z = lz + Math.cos(a) * e
      if (z < 1.2 || !G.free(x, z) || from < 0 || !G.clear(G.px(from), G.pz(from), x, z)) continue
      const d = Math.hypot(x - t[0], z - t[2])
      let s = -Math.abs(d - 6) - (d < 2.5 ? 6 : 0) + R()
      for (const o of this.game.npcs.list) if (o !== n && o.cop?.in === n.cop.in && o.alive) { const m = r.local(o.pos), u = o.cop.stance; if (Math.hypot(m.x - x, m.z - z) < 1.3 || (u && Math.hypot(u[0] - x, u[1] - z) < 1.3)) s -= 5 }
      if (s > bs) { bs = s; best = [x, z] }
    }
    return best
  }

  _arrest(n, c, q, r, p, d, k, armed, down, dt, npcs) {
    const S = this.S, g = this.game
    n.crouch = false
    c.strikeT = (c.strikeT || 0) - dt
    if (armed && !down) {
      S.arm(n, 'pistol'); n.emote = null
      if (!c.vis || d > 9) { n.aiming = false; this._go(n, c, r, q.last || [0, 0, 2], 4.2, dt); return }
      stand(n); faceTo(n, p.pos, dt, npcs, 10)
      n.aiming = true; n.aimPitch = Math.atan2(p.pos.y - n.pos.y - 0.2, Math.max(1, d))
      if (!c.warnT) S.say('drop', n)
      c.warnT += dt
      if (c.warnT > (p.aiming ? 2.6 : 6.5)) { c.warnT = 0; c.deadlyT = g.time + 12; g.wanted.crime(p, 1, { kind: 'armed', seen: true }) }
      return
    }
    c.warnT = 0; n.aiming = false
    S.arm(n, 'bat')
    if (d > 1.55) { n.emote = null; this._go(n, c, r, q.last || [0, 0, 2], 5, dt); if (c.vis) S.say('halt', n); return }
    stand(n); faceTo(n, p.pos, dt, npcs, 12)
    const still = Math.hypot(p.vel.x, p.vel.z) < 2.4
    if (down || (still && g.time - (k.fightT ?? -9) > 2)) { n.emote = 'point'; S.cuff(p, n, dt, down) } else if (c.strikeT <= 0) { n.emote = null; c.strikeT = 1 + R() * 0.4; S.strike(n, p) }
  }
}
