// The lorries behind it all: mixers and tippers for the building sites, the refuse round with two people on the steps,
// the street sweeper at night and the lift truck that mends lamps. Host only; they are ordinary cars of the traffic
// system with a way laid out for them.
import { everyVehicleReady } from '../../vehicles/CarModels.js'
import { walk, stand } from '../police/officer.js'
import { SHIFT } from './data.js'
import { BINMEN, CREW, hire, letGo } from './crew.js'

const R = Math.random
const _p = {}, _q = {}
const pick = (l) => l[Math.floor(R() * l.length)]
const leg = (a, b, rev) => ({ x0: a.x, y0: a.y, z0: a.z, w0: a.w, x1: b.x, y1: b.y, z1: b.z, w1: b.w, rev })
// lift truck: turntable behind the cab, height and distance from the middle, boom from rest to the basket
const LIFT = { y: 2.9, z: -2.52, len: 6.24, more: 2.5, scale: 1.2 }

export class Fleet {
  constructor(main) { this.m = main; this.game = main.game; this.runs = []; this.lampN = 0 }
  start() { this.stop(); this.on = true; this.ready = false; this.t = 0; this.tick = 0; this.siteT = 14; this.binT = 6; this.sweepT = 8; this.lampT = 20; everyVehicleReady().then(() => { this.ready = true }) }
  stop() { this.on = false; this.runs.length = 0 }

  // ---- getting a truck on its way ------------------------------------------------------------------
  // a place upstream of lane metre `s` from which the truck can drive there: { lane, s, path }
  upstream(l, s, least = 85, most = 230) {
    const roads = this.game.roads, T = this.game.traffic
    for (let n = 0; n < 8; n++) {
      let at = l, d = s
      const path = []
      for (let k = 0; k < 9 && d < most; k++) {
        if (!at.turn) for (let x = Math.min(at.length, at === l ? s : 1e9) - 14; x > 10; x -= 24) {
          const go = d - x
          if (go < least || go > most) continue
          const p = roads.pointAt(at, x, _p), near = this.m.nearest(p.x, p.z)
          if (near < 45 || near > 215 || T.closures.shut(at.id, x - 10, x + 20) || this.m.seen(p.x, p.y + 1.4, p.z) || !T.laneFree(at, x, 18, 18)) continue
          return { lane: at, s: x, path }
        }
        const back = at.prev.map(i => roads.lanes[i]).filter(o => !o.dead && o.turn !== 'U')
        if (!back.length) break
        path.unshift(at.id)
        at = pick(back)
        d += at.length
      }
    }
    return null
  }

  send(id, l, s, least, most) {
    const g = this.game, T = g.traffic
    const u = this.upstream(l, s, least, most)
    if (!u) return null
    const a = T.spawnAt(u.lane, u.s, id)
    a.path = [...u.path]; a.plan(); a.fixed = true; a.fleet = true; a.v.works = true
    return a
  }
  // still the driver of this car and on the road?
  ok(a) { return a.v.ai === a && !a.v.wrecked && a.state !== 'crash' && a.state !== 'panic' && a.state !== 'out' }
  free(a) { a.fixed = false; a.halt = null; a.standing = false; a.slow = 0 }

  update(dt) {
    if (!this.on || !this.game.isHost || !this.ready || !this.game.traffic || !this.game.roads?.lanes) return
    for (const r of this.runs) if (r.men) this._ride(r, dt)
    if ((this.tick -= dt) > 0) return
    this.tick = 0.25; this.t += 0.25
    const g = this.game, h = g.sky.hour, day = h >= SHIFT[0] && h < SHIFT[1] - 0.6, q = g.quality.name
    for (let i = this.runs.length - 1; i >= 0; i--) if (this.runs[i].step(this.runs[i]) === false) { this._end(this.runs[i]); this.runs.splice(i, 1) }
    const has = (k) => this.runs.some(r => r.kind === k)
    if ((this.siteT -= 0.25) <= 0) { this.siteT = 6; if (day && !has('site') && this.toSite()) this.siteT = q === 'low' ? 150 : 60 + R() * 60 }
    if ((this.binT -= 0.25) <= 0) { this.binT = 7; if (((h >= 6 && h < 12) || (h >= 14 && h < 16.5)) && !has('bins') && this.toBins()) this.binT = 120 + R() * 90 }
    if ((this.sweepT -= 0.25) <= 0) { this.sweepT = 7; if ((h >= 21.5 || h < 7) && !has('sweep') && this.toSweep()) this.sweepT = 100 + R() * 80 }
    if ((this.lampT -= 0.25) <= 0) { this.lampT = 9; if (h >= 8 && h < 16.5 && this.toLamp()) this.lampT = 200 + R() * 120 }
  }

  _end(r) { if (r.a) this.free(r.a); for (const n of r.men || []) if (this.game.npcs.byId.has(n.id)) { if (this.m.nearest(n.pos.x, n.pos.z) > 70) this.game.npcs.remove(n); else letGo(this.game, n) } }

  // ---- building sites ------------------------------------------------------------------------------
  toSite(only = null, id = null) {
    const g = this.game, roads = g.roads
    let S = null, bd = 190
    for (const o of this.m.sites.list) { if (only && o.def.id !== only) continue; const d = this.m.nearest(o.def.x, o.def.z); if (d < bd) { bd = d; S = o } }
    if (!S?.bay) return false
    // from the lane along the fence
    const near = roads.nearestLane(S.gate.x, S.gate.z, S.def.yaw, S.y, 40)
    if (!near) return false
    const L = near.lane, sg = roads.project(L, S.gate.x, S.gate.z, _q).s
    if (sg < 16 || L.length - sg < 4 || g.vehicles.list.some(v => Math.hypot(v.pos.x - S.bay.x, v.pos.z - S.bay.z) < 6)) return false
    const a = this.send(id || (S.def.kind === 'pit' ? (R() < 0.4 ? 'camel' : 'gravelback') : R() < 0.4 ? 'gravelback' : 'tumbler'), L, sg - 11)
    if (!a) return false
    const v = a.v, at = (s, d, w) => { const p = roads.pointAt(L, s, _p), c = Math.cos(p.yaw), n = Math.sin(p.yaw); return { x: p.x - c * d, y: p.y, z: p.z + n * d, w: p.yaw + w } }
    a.halt = { lane: L.id, s: sg - 11 }
    const inYaw = S.th + Math.PI, gate = { x: S.gate.x, y: S.y, z: S.gate.z, w: inYaw }, bay = { x: S.bay.x, y: S.y, z: S.bay.z, w: inYaw }
    const r = { kind: 'site', a, S, t: 0, step: () => {
      r.t += 0.25
      if (!this.ok(a)) { S.panic = false; return false }
      if (r.at === undefined) {
        if (a.lane !== L && !a.path.includes(L.id)) return false
        if (r.t > 120) return false
        if (a.lane === L && a.s > sg - 13.5 && a.speed < 0.4) {
          r.at = 'in'
          const p = { x: v.pos.x, y: v.pos.y, z: v.pos.z, w: v.yaw }
          a.manoeuvre([leg(p, at(sg - 6, -0.7, 0.12), false), leg(at(sg - 6, -0.7, 0.12), gate, false), leg(gate, bay, false)], () => { r.at = 'stand'; r.t = 0; r.long = 28 + R() * 25; a.halt = null; a.standing = true; v.signal = 3; v.reverse = false; a.speed = 0; a.man = { hold: true, legs: [], wait: true } })
        }
        return true
      }
      if (r.at === 'stand' && r.t > r.long) {
        r.at = 'out'; a.standing = false
        const e = at(sg - 9, 0, 0), g2 = { ...gate }
        a.manoeuvre([leg(bay, g2, true), leg(g2, e, true)], (done) => {
          v.reverse = false
          if (!done) { r.at = 'stand'; r.t = 0; r.long = 12; a.man = { wait: true, legs: [] }; return }
          a.lane = L; a.s = sg - 9; a.off = 0; a.offT = 0; a.yawOff = 0; a.path.length = 0; a.plan(); a.state = 'drive'; a.speed = 0; r.at = 'gone'
        }, () => g.traffic.laneFree(L, sg - 6, 24, 12, v))
      }
      return r.at !== 'gone'
    } }
    this.runs.push(r)
    return r
  }

  // ---- the refuse round ---------------------------------------------------------------------------------
  // bins standing right of a lane, close enough to walk to: [{ it, s, d }]
  bins(L, from = 0) {
    const out = [], roads = this.game.roads, m = roads.pointAt(L, L.length / 2, _p), r = L.length / 2 + 14
    for (const c of this.game.streetlife?.chunks?.values() || []) for (const it of c.items) {
      if (it.type !== 'bin' || Math.abs(it.x - m.x) > r || Math.abs(it.z - m.z) > r) continue
      const q = roads.project(L, it.x, it.z, _q)
      if (q.d > 2 && q.d < 9.5 && q.s > from && q.s < L.length - 14 && q.s > 16) out.push({ it, s: q.s, d: q.d })
    }
    return out.sort((a, b) => a.s - b.s)
  }

  toBins() {
    const g = this.game, all = []
    for (const c of g.streetlife?.chunks?.values() || []) for (const it of c.items) if (it.type === 'bin') { const d = this.m.nearest(it.x, it.z); if (d > 18 && d < 120) all.push(it) }
    for (let i = 0; i < 6 && all.length; i++) {
      const it = all.splice(Math.floor(R() * all.length), 1)[0], n = g.roads.nearestLane(it.x, it.z, null, it.y, 12)
      if (!n || n.lane.turn) continue
      let L = n.lane
      if (g.roads.project(L, it.x, it.z, _q).d < 0) continue
      while (L.right >= 0) L = g.roads.lanes[L.right]
      const l = this.bins(L)
      if (!l.length) continue
      const a = this.send('grumble', L, l[0].s, 60)
      if (!a) continue
      const r = { kind: 'bins', a, done: new Set(), n: 0, men: [], t: 0, step: () => this._round(r) }
      this.runs.push(r)
      return r
    }
    return false
  }

  _round(r) {
    const a = r.a, v = a.v, g = this.game
    if (!this.ok(a)) return false
    const d = this.m.nearest(v.pos.x, v.pos.z)
    // two people while somebody is near enough to see them
    if (d < 95 && r.men.length < 2 && g.room('works', 4) && (r.at || !(d < 45))) { const p = this._step(v, r.men.length), n = hire(g, BINMEN, r.men.length, p.x, p.y, p.z, v.yaw); n.brain = () => {}; n.riding = true; r.men.push(n) }
    if (d > 120 && r.men.length && !r.at) { for (const n of r.men) g.npcs.remove(n); r.men = [] }
    for (let i = r.men.length - 1; i >= 0; i--) { const n = r.men[i]; if (!n.alive || !g.npcs.byId.has(n.id)) r.men.splice(i, 1); else if (n.ai?.fleeT > 0) { letGo(g, n); r.men.splice(i, 1) } }
    if (!r.at) {
      a.standing = false
      if (a.lane.turn || a.state !== 'drive') return true
      const L = a.lane
      // keep to the kerb, and look for the next bin
      if (L.right >= 0) { if (!a.blink) { a.blink = 2; a.blinkT = 0.5 } return true }
      const brake = 7 + a.speed * a.speed / 4
      if (a.halt?.lane !== L.id) { const b = g.traffic.jams.waiting < 9 && this.bins(L, a.s + brake).find(b => !r.done.has(b.it) && !g.traffic.closures.shut(L.id, b.s - 12, b.s + 12)); a.halt = b ? { lane: L.id, s: Math.min(L.length - 8, b.s + 3.4), b } : null }
      if (a.halt && a.halt.s - a.s < 14 && !a.pass && !a.off) a.offT = 0.7
      if (a.halt && Math.abs(a.halt.s - a.s) < 1.6 && a.speed < 0.25) { r.at = a.halt.b; r.t = 0; a.standing = true; r.men.forEach((n, i) => { n.riding = false; n.job = 0; n.jobT = 0; const c = this._step(v, i, 1.1); n.pos.x = c.x; n.pos.z = c.z; n.pos.y = v.pos.y }) } else if (a.halt && a.s > a.halt.s + 2) { r.done.add(a.halt.b.it); a.halt = null }
      return true
    }
    r.t += 0.25
    if ((r.men.length ? r.men.every(n => n.riding) && r.t > 3 : r.t > 9) || r.t > 40) { for (const n of r.men) { n.riding = true; n.emote = null } r.done.add(r.at.it); r.n++; r.at = null; a.halt = null; a.standing = false }
    return true
  }

  // a step behind the lorry, `out` metres further back
  _step(v, i, out = 0) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), x = i ? 1.03 : -1.03, z = -3.94 - out; return { x: v.pos.x + x * c + z * s, y: v.pos.y + (out ? 0 : 0.5), z: v.pos.z - x * s + z * c } }

  _ride(r, dt) {
    const v = r.a.v, N = this.game.npcs
    r.men.forEach((n, i) => {
      if (n.riding) {
        const p = this._step(v, i)
        n.pos.set(p.x, p.y, p.z); n.yaw = v.yaw; n.vel.set(0, 0, 0); if (n.emote !== 'lean') n.emote = 'lean'
        return
      }
      if (n.ai?.fleeT > 0 || !n.alive) return
      const B = r.at?.it, back = this._step(v, i, 0.9)
      n.jobT += dt; n.from = v
      if (n.job === 0) {
        // one fetches the bin, the other gets the lift ready
        const to = i === 0 && B ? { x: B.x + Math.sin(v.yaw) * 0.7, z: B.z + Math.cos(v.yaw) * 0.7 } : back
        n.emote = null
        if (walk(n, to.x, to.z, 2.1, dt, N, true) < 0.6 || n.jobT > 9) { n.job = 1; n.jobT = 0; stand(n) }
      } else if (n.job === 1) {
        stand(n)
        N.face(n, i === 0 && B ? Math.atan2(B.x - n.pos.x, B.z - n.pos.z) : v.yaw, dt, 8)
        n.crouch = i === 0; n.emote = i === 0 ? null : 'point'
        if (n.jobT > (i ? 4.5 : 2.2)) { n.job = 2; n.jobT = 0; n.crouch = false; n.emote = null }
      } else if (n.job === 2) {
        if (walk(n, back.x, back.z, 2.1, dt, N, true) < 0.5 || n.jobT > 9) { n.job = 3; n.jobT = 0; stand(n); if (i === 0) { this.game.audio?.play('refuse.lift', { pos: v.pos, volume: 0.7 }); this.game.events.emit('refuseLift', { vehicle: v }) } }
      } else if (n.job === 3) { stand(n); N.face(n, v.yaw, dt, 8); n.emote = 'clap'; if (n.jobT > 1.6) { n.emote = 'lean'; n.riding = true } }
    })
  }

  // ---- the sweeper ------------------------------------------------------------------------------------------
  toSweep() {
    const g = this.game, p = pick(g.playerList()), c = g.roads.randomLanePoint(p.pos.x, p.pos.z, 25, 90)
    if (!c || c.lane.turn || c.lane.length < 60) return false
    let L = c.lane
    while (L.right >= 0) L = g.roads.lanes[L.right]
    const a = this.send('whisk', L, L.length * 0.6, 40, 150)
    if (!a) return false
    a.v.lightsOn = true
    const r = { kind: 'sweep', a, step: () => { if (!this.ok(a)) return false; const kerb = a.lane.right < 0 && !a.lane.turn; a.slow = kerb ? 3.4 : 6; if (kerb && !a.pass && !a.offT && !g.traffic.closures.map.has(a.lane.id)) a.offT = 0.75; return true } }
    this.runs.push(r)
    return r
  }

  // ---- lamps -------------------------------------------------------------------------------------------------
  // A lamp close to the kerb gets a small closure of its own, with the lift truck in it.
  toLamp(any = false) {
    const g = this.game, W = this.m.works, roads = g.roads
    if ([...W.list.values()].some(w => w.lamp)) return false
    const all = (g.citylights?.lamps || []).filter(l => { const d = this.m.nearest(l.x, l.z); return d > (any ? 15 : 45) && d < 150 })
    for (let i = 0; i < 10 && all.length; i++) {
      const l = all.splice(Math.floor(R() * all.length), 1)[0], foot = l.foot ?? l.y - 7, n = roads.nearestLane(l.x, l.z, null, foot, 12)
      if (!n || n.lane.turn || n.lane.right >= 0 || !(l.y - foot > 4) || Math.abs(foot - roads.pointAt(n.lane, n.s, _p).y) > 1.2) continue
      const L = n.lane, q = roads.project(L, l.x, l.z, _q), s = q.s, d = q.d
      if (d < 1.5 || d > 7 || s < 34 || L.length - s < 30 || L.limit > 18) continue
      // how far out the boom has to lean decides where the truck stands
      const up = l.y - 2.1 - roads.pointAt(L, s, _p).y - LIFT.y, len = Math.min(LIFT.len + LIFT.more, Math.max(LIFT.len + 0.3, Math.hypot(up, Math.abs(d) + 1.5))), flat = Math.sqrt(Math.max(1, len * len - up * up)), along = Math.sqrt(Math.max(0, flat * flat - d * d)), st = s - along - LIFT.z
      const s0 = st - 12.5, s1 = st + 6.5
      if (s0 < 22 || s1 > L.length - 16) continue
      const p = roads.pointAt(L, st, _p), D = { id: 'l' + ++this.lampN + '.' + Math.floor(g.time), slot: -1, lane: L.id, s0, s1, x: p.x, z: p.z, seed: this.lampN, kind: 'lamp', lamp: { x: l.x, y: l.y, z: l.z, st } }
      if (!any && !W.quiet(D)) continue
      if ([...W.list.values()].some(w => Math.hypot(w.x - D.x, w.z - D.z) < 70)) continue
      const w = W.open(D)
      if (w) { w.until = this.t + 200 + R() * 120; w.look = { up, len, d, along }; return w }
    }
    return false
  }

  // four times a second, called by the works
  repair(W, dt) {
    const g = this.game, at = W.lamp, v = W.truck, d = W.dist
    if (d > 260 || (this.t > W.until && this.m.works.quiet(W))) { this._pack(W); this.m.works.close(W); return }
    if (!v) {
      if (!this.ready || W.t < 0.5) return
      const p = this.m.works.at(W, at.st, 0.1), n = W.truck = g.vehicles.spawn('stilts', p.x, p.y + 0.05, p.z, p.yaw)
      n.fuel = 0.7; n.works = true; n.signal = 3
      g.net?.sendVehicleSpawn(n)
      const px = p.x + Math.sin(p.yaw) * LIFT.z, pz = p.z + Math.cos(p.yaw) * LIFT.z, base = p.y + LIFT.y, dx = at.x - px, dz = at.z - pz, flat = Math.hypot(dx, dz), up = at.y - 2.1 - base
      const a = Math.min(1.25, Math.atan2(up, Math.max(1, flat - 1))), len = Math.min(LIFT.len + LIFT.more, Math.max(LIFT.len, Math.hypot(flat - 1, up))), yaw = Math.atan2(dx, dz)
      this.m.pose(n, { up: -a, out: (len - LIFT.len) / LIFT.scale, turn: Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) })
      const c = Math.cos(a) * len + 0.74
      W.basket = { x: px + Math.sin(yaw) * c, y: base + Math.sin(a) * len + 0.55 * Math.cos(a) - 0.7, z: pz + Math.cos(yaw) * c, yaw }
      return
    }
    const gone = !g.vehicles.byId.has(v.id) || Math.hypot(v.pos.x - W.x, v.pos.z - W.z) > 6
    if (gone) { this._pack(W); this.m.works.close(W); return }
    v.signal = 3
    const B = W.basket
    if (d < 110 && !W.man && W.t > 1.5 && g.room('works', 4)) {
      const n = W.man = hire(g, CREW, 1, B.x, B.y, B.z, B.yaw)
      n.fixed = true
      n.brain = (a, k, N) => { a.pos.set(B.x, B.y, B.z); a.vel.set(0, 0, 0); N.face(a, B.yaw, k, 6); a.emoT = (a.emoT || 0) - k; if (a.emoT <= 0) { a.emoT = 3 + R() * 5; a.emote = a.emote === 'handsup' ? 'point' : 'handsup' } }
      const p = this.m.works.verge((k) => this.m.works.at(W, at.st + 3, k)), o = W.mate = hire(g, CREW, 0, p.x, p.y, p.z, p.yaw + 2.4)
      o.brain = (a, k, N) => { stand(a); N.face(a, Math.atan2(B.x - a.pos.x, B.z - a.pos.z), k, 5); if ((a.emoT = (a.emoT || 0) - k) <= 0) { a.emoT = 4 + R() * 6; a.emote = a.emote === 'watch' ? 'point' : 'watch' } }
    } else if (d > 130 && W.man) this._men(W)
    if (W.mate?.ai?.fleeT > 0) { letGo(g, W.mate); W.mate = null }
  }
  _men(W) { for (const k of ['man', 'mate']) { const n = W[k]; if (n && this.game.npcs.byId.has(n.id)) this.game.npcs.remove(n); W[k] = null } }
  _pack(W) { this._men(W); const v = W.truck; W.truck = null; if (v && this.game.vehicles.byId.has(v.id)) { this.m.pose(v, null); if (!v.occupants.some(Boolean) && !this.m.seen(v.pos.x, v.pos.y + 1.5, v.pos.z)) this.m.dismiss(v) } }

  stats() { return this.runs.map(r => ({ kind: r.kind, car: r.a.v.carId, at: typeof r.at === 'string' ? r.at : r.at ? 'bin' : 'drive', x: Math.round(r.a.v.pos.x), z: Math.round(r.a.v.pos.z), n: r.n, men: r.men?.length, near: Math.round(this.m.nearest(r.a.v.pos.x, r.a.v.pos.z)) })) }
}
