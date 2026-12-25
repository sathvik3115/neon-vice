// Shared tools of jobs, races and activities: kerb-side places, travel times and people who ride along.
import * as THREE from 'three'
import { MASK } from '../../world/Nav.js'
import { walk, faceTo, stand } from '../police/officer.js'
import { outfit } from '../traffic/wardrobe.js'

const _v = new THREE.Vector3(), _hit = {}, _s = {}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

export class Kit {
  // `tell` sends a message to every other machine
  constructor(game, tell) { this.game = game; this.tell = tell; this.people = new Set() }

  // where a vehicle can stop at the side of the street near x, z, and where somebody waits for it on foot
  kerb(x, z, max = 80) {
    const R = this.game.roads, near = R?.nearestLane(x, z, null, null, max)
    if (!near) return null
    let l = near.lane
    for (let i = 0; i < 6 && l.right >= 0; i++) l = R.lanes[l.right]
    if (l.turn || l.length < 24) return null
    const p = R.pointAt(l, clamp(R.project(l, x, z, _s).s, 9, l.length - 9)), rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw)
    let w = null
    for (const mask of [MASK.pave, MASK.walk]) for (let r = 3; r < 8 && !w; r += 0.8) { const q = this.game.nav, a = p.x + rx * r, b = p.z + rz * r; if (q.isOpen(a, b, mask) && Math.abs(q.heightAt(a, b) - p.y) < 1.2) w = { x: a, y: q.heightAt(a, b), z: b } }
    if (!w) return null
    return { x: p.x + rx, y: p.y, z: p.z + rz, yaw: p.yaw, foot: w }
  }

  // the same, looking further round for a stretch of street that will do
  kerbBy(x, z, reach = 160) {
    let k = this.kerb(x, z)
    for (let r = 25; r <= reach && !k; r += 25) for (let i = 0; i < 8 && !k; i++) k = this.kerb(x + Math.sin(i * 0.785) * r, z + Math.cos(i * 0.785) * r, 40)
    return k
  }

  // a random one, `ok` may refuse
  someKerb(x, z, rMin, rMax, ok = null, rng = Math.random) {
    for (let i = 0; i < 30; i++) {
      const p = this.game.roads?.randomLanePoint(x, z, rMin, rMax, rng), k = p && this.kerb(p.x, p.z, 12)
      if (k && (!ok || ok(k))) return k
    }
    return null
  }

  // a known address between two distances: { ...kerb, name }
  address(types, x, z, rMin, rMax) {
    const l = (this.game.places?.doors || []).filter(d => types.includes(d.type)).map(d => ({ d, r: Math.hypot(d.at[0] - x, d.at[2] - z) })).filter(o => o.r >= rMin && o.r <= rMax)
    while (l.length) {
      const [o] = l.splice(Math.floor(Math.random() * l.length), 1), k = this.kerbBy(o.d.at[0], o.d.at[2], 50)
      if (k) return Object.assign(k, { name: o.d.name })
    }
    return null
  }
  // the nearest of a kind
  nearest(types, x, z) {
    const l = (this.game.places?.doors || []).filter(d => types.includes(d.type)).sort((a, b) => Math.hypot(a.at[0] - x, a.at[2] - z) - Math.hypot(b.at[0] - x, b.at[2] - z))
    for (const d of l) { const k = this.kerbBy(d.at[0], d.at[2], 75); if (k) return Object.assign(k, { name: d.name }) }
    return null
  }

  hospital(x, z) {
    let best = null, bd = 1e9
    for (const h of this.game.places?.hospitals || []) { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h } }
    if (!best) return null
    const r = best.road || best
    return this.kerbBy(r.x, r.z, 75) || { x: r.x, y: r.y ?? 5, z: r.z, yaw: 0, foot: { x: best.x, y: r.y ?? 5, z: best.z } }
  }

  length(a, b) { const r = this.game.roads?.route({ x: a.x, z: a.z }, { x: b.x, z: b.z }); return Math.max(flat(a, b), r ? r.length : flat(a, b) * 1.4) }
  // seconds for a brisk drive; levels make it tighter
  time(a, b, level = 1, pace = 13) { return Math.round(this.length(a, b) / (pace + Math.min(level, 12) * 0.35) + 14) }

  // stand on the ground, whatever is loaded there
  floor(x, z, y) { const g = this.game; return (g.world.ready(x, z, 4) ? g.world.ground(x, z, y + 1.5, 5, _hit)?.y : g.nav.heightAt(x, z)) ?? y }

  person(at, opts = {}) { const p = new Person(this, at, opts); this.people.add(p); return p }
  clear() { for (const p of [...this.people]) p.free() }

  // messages that seat and unseat passengers on the other machines
  hear(m) {
    const g = this.game, n = g.npcs.byId.get(m.i), v = m.v && g.vehicles.byId.get(m.v)
    if (m.k === 'in') { if (n && v) { if (n.vehicle) n.vehicle.removeOccupant(n); v.enter(n, m.s) } return true }
    if (m.k === 'off') { if (n?.vehicle) n.vehicle.removeOccupant(n); return true }
    return false
  }
  seats() { const l = []; for (const p of this.people) if (p.n?.vehicle && p.n.seat) l.push([p.n.id, p.n.vehicle.id, p.n.seat]); return l }
}

// Somebody a job deals with. Host only; the mind is a small list of modes.
export class Person {
  constructor(kit, at, { yaw = 0, kind = null, lie = false, hp = 60 } = {}) {
    this.kit = kit
    const g = kit.game, n = this.n = g.npcs.spawn('ped', at.x, kit.floor(at.x, at.z, at.y), at.z, { ...outfit(kind), yaw, group: 'job', hp })
    this.home = { x: at.x, z: at.z }
    this.mode = lie ? 'lie' : 'wait'
    this.t = 0
    n.person = this
    if (lie) g.npcs.setSit(n, 'lie')
    n.brain = (a, dt, npcs) => this.mind(a, dt, npcs)
  }

  get alive() { return !!this.n && this.n.alive && this.kit.game.npcs.byId.has(this.n.id) }
  get aboard() { return !!this.n?.vehicle }

  // of two seats behind each other's doors, the one on this person's side
  side(v, left, right) { _v.subVectors(this.n.pos, v.pos); return _v.x * Math.cos(v.yaw) - _v.z * Math.sin(v.yaw) > 0 ? left : right }

  // walk to a seat of v and get in
  board(v, seat, hurt = false) {
    const g = this.kit.game
    g.npcs.setSit(this.n, null); g.npcs.setLimp(this.n, hurt)
    this.v = v; this.seat = seat; this.mode = 'board'; this.t = 0; this.n.emote = null
  }

  sit() {
    const { n, v, seat, kit } = this
    if (v.occupants[seat] && v.occupants[seat] !== n) { const s = v.freeSeat(); if (s < 1) return false; this.seat = s }
    v.enter(n, this.seat)
    n.pos.copy(v.pos)
    kit.tell({ k: 'in', i: n.id, v: v.id, s: this.seat })
    kit.game.audio?.play('door', { pos: v.pos })
    this.mode = 'ride'
    return true
  }

  // out on the kerb side; walks to `to` and disappears there, or becomes a passer-by
  leave(to = null) {
    const { n, kit } = this, g = kit.game, v = n?.vehicle
    if (!n) return
    if (v) {
      const e = v.exitPoint(this.seat ?? 1, _v)
      v.removeOccupant(n)
      n.pos.set(e.x, kit.floor(e.x, e.z, v.pos.y), e.z)
      n.vel.set(0, 0, 0)
      n.from = v
      kit.tell({ k: 'off', i: n.id })
      g.audio?.play('door', { pos: v.pos })
    }
    if (to) { this.to = to; this.mode = 'go'; this.t = 0; n.emote = null } else this.free()
  }

  // an ordinary passer-by from now on
  free() {
    const n = this.n
    this.kit.people.delete(this)
    if (!n) return
    this.n = null
    if (!this.kit.game.npcs.byId.has(n.id)) return
    if (n.vehicle) { this.n = n; this.leave(null); return }
    n.group = null; n.brain = null; n.person = null; n.emote = null; n.ped = undefined
    if (n.alive) this.kit.game.npcs.setSit(n, null)
  }
  remove() { const n = this.n; this.kit.people.delete(this); this.n = null; if (n && this.kit.game.npcs.byId.has(n.id)) { n.vehicle?.removeOccupant(n); this.kit.game.npcs.remove(n) } }

  mind(n, dt, npcs) {
    this.t += dt
    const v = this.v
    switch (this.mode) {
      case 'lie': n.vel.set(0, 0, 0); npcs.setSit(n, 'lie'); return
      case 'ride': if (n.vehicle) { n.pos.copy(n.vehicle.pos); n.vel.copy(n.vehicle.vel); n.yaw = n.vehicle.yaw } else { this.mode = 'wait'; this.lost = true } return
      case 'board': {
        if (v.wrecked || v.sunk) { this.mode = 'wait'; return }
        const e = v.exitPoint(this.seat, _v), d = Math.hypot(e.x - n.pos.x, e.z - n.pos.z)
        if (Math.abs(v.speed) > 2.5) { stand(n); faceTo(n, v.pos, dt, npcs); return }
        n.from = v
        if (d < 1.1 || (this.t > 7 && d < 6)) { this.sit(); return }
        walk(n, e.x, e.z, n.limp ? 1.9 : 2.6, dt, npcs)
        return
      }
      case 'go': if (walk(n, this.to.x, this.to.z, n.limp ? 1.6 : 1.7, dt, npcs) < 1 || this.t > 9) { if (this.to.vanish && this.t > 1.5) this.remove(); else this.free() } return
      default: {
        // waiting: looks out for whoever comes and calls them over
        const w = this.look
        if (w && flat(w.pos, n.pos) < 60) { faceTo(n, w.pos, dt, npcs, 5); n.emote = this.t % 5 < 3 ? 'hail' : null } else n.emote = null
        stand(n)
        if (Math.hypot(n.pos.x - this.home.x, n.pos.z - this.home.z) > 2.5) walk(n, this.home.x, this.home.z, 1.6, dt, npcs)
      }
    }
  }
}
