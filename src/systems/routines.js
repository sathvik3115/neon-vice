// Daily life: people come out of a door when it is their time, go to work, to lunch, to a bar and home again, and shops
// keep hours. The crowd (src/systems/peds.js) asks here where a newcomer comes from and where somebody is going.
// Host only. game.routines: isOpen(placeId | place), hours(placeId), errand(a, p), arrive(kind)
import { addStrings, t } from '../ui/i18n.js'
import { Vector3 } from 'three'
import { hashSeed } from '../chars/looks.js'
import { prime } from './peds/brain.js'
import { floorAt } from './peds/move.js'
import { G } from './peds/grid.js'
import { BED, HOME, HOURS, STAFF, openAt, originsFor, plansFor } from './routines/places.js'

addStrings('en', { 'city.closed': 'Closed. Open from {h}', 'city.closing': '{n} is closing', 'city.opening': '{n} is open' })
addStrings('nl', { 'city.closed': 'Gesloten. Open vanaf {h}', 'city.closing': '{n} gaat dicht', 'city.opening': '{n} is open' })

const GROUND = 1 << G.pave | 1 << G.other
const R = Math.random, _h = {}, _o = new Vector3(), _v = new Vector3()
const GUESTS = ['local', 'tourist', 'shopper', 'office', 'pensioner', 'clubber', 'labourer']
const clock = (h) => String(h).padStart(2, '0') + ':00'
const pick = (l) => l[Math.floor(R() * l.length)]
const one = (l) => { let s = 0; for (const e of l) s += e[1]; let r = R() * s; for (const e of l) if ((r -= e[1]) <= 0) return e[0]; return l[0]?.[0] }

export default class Routines {
  static id = 'routines'
  static order = 47

  constructor(game) { this.game = game; game.routines = this; this.doors = null; this.on = false; this.ms = 0; this.count = { in: 0, out: 0 } }

  start() {
    const g = this.game, I = g.interiors
    this.on = true
    this.free = !(g.mission?.def?.stages?.length) && !g.mission?.def?.lts
    this.doors = []; this.open = new Map()
    this.hourT = 1; this.walkers = 0; this.leaving = []; this.early = new Set(); this.lost = []; this.seeking = null
    const closed = (o) => { if (!o.place || this.isOpen(o.place)) return false; g.ui.hud.notify(t('city.closed', { h: clock(HOURS[o.place.type][0]) }), 'warn'); return true }
    this.offs = [
      ...(I ? ['shop', 'wardrobe'].map(k => I.handle(k, (o) => (o.type === 'safehouse' || o.type === 'hotel' ? false : closed(o)))) : []),
      g.events.on('interiorEntered', ({ id }) => {
        const p = I?.byId.get(id)
        if (!p || this.isOpen(p)) return
        g.ui.hud.notify(t('city.closed', { h: clock(HOURS[p.type][0]) }), 'info')
        if (g.isHost) this._empty(p)
      }),
    ]
  }

  stop() { this.on = false; for (const f of this.offs || []) f?.(); this.offs = null; this.doors = null }

  // the places arrive a little after the match begins
  _doors() {
    const g = this.game, I = g.interiors
    if (!I?.list.length) return
    for (const p of I.list) if (p.type !== 'safehouse') { const [x, y, z, yaw] = p.at; this.doors.push({ x, y, z, yaw, type: p.type, place: p }) }
    for (const [x, y, z, yaw] of I.homes || []) this.doors.push({ x, y, z, yaw, type: 'home', place: null })
    for (const d of this.doors) if (d.place) this.open.set(d.place.id, openAt(d.type, g.sky.hour))
  }

  // ---- opening hours ------------------------------------------------------------------------------
  isOpen(place, later = 0) { const p = typeof place === 'string' ? this.game.interiors?.byId.get(place) : place; return !p || !this.on || !this.free || openAt(p.type, (this.game.sky.hour + later) % 24) }
  hours(id) { return HOURS[this.game.interiors?.byId.get(id)?.type] || null }

  // nobody works in a closed shop
  _empty(p) {
    const people = this.game.interiors.rooms.get(p.id)?.people
    if (people) for (const a of [...people.list]) if (a.inn?.d.role !== 'guard') people.drop(a)
  }

  _change(p, open) {
    const early = this.early.delete(p.id), g = this.game, near = g.playerList().some(q => q.pos.y < 500 && Math.hypot(q.pos.x - p.at[0], q.pos.z - p.at[2]) < 85)
    g.events.emit('shopHours', { id: p.id, type: p.type, open })
    const room = g.interiors.rooms.get(p.id)
    if (open) { if (room?.people && !room.people.list.length) for (const [i, d] of room.head.npcs.entries()) if (d.role !== 'patron') room.people._add(d, 0, 500 + i) }
    else if (room?.people) {
      // everybody walks to the door; whoever cannot get there from behind the counter stays till nobody looks
      for (const [i, a] of [...room.people.list].entries()) g.npcs.crowd?.later(1 + i * 1.6, () => {
        const s = a.inn, l = s && a.alive && g.npcs.byId.has(a.id) ? room.local(a.pos, new Vector3()) : null
        if (!l) return
        if (s.sat) room.people._stand(a, s)
        if (!room.grid(l.y).path(l.x, l.z, 0, 0.9)) return
        a.fixed = false; a.emote = null; s.path = null; s.mode = 'wander'; s.stay = 0.1
      })
    }
    if (!near) return
    if (open && early) return      // they are here already
    const [kind, n] = STAFF[p.type] || [], door = this.doors.find(d => d.place === p)
    if (!kind) return
    for (let i = 0; i < n; i++) g.npcs.crowd?.later(2 + i * (3 + R() * 5), () => {
      if (!this.on) return
      if (!open) { const a = this.emerge(door, kind, i === n - 1); if (a) a.goal = 'home' } else this._fetch(door, kind)
    })
  }

  // a little before the hour those who open up come along: from the street, or from a home round the corner
  _early(d) {
    const g = this.game, [kind, n] = STAFF[d.type] || []
    if (!kind || !g.playerList().some(q => q.pos.y < 500 && Math.hypot(q.pos.x - d.x, q.pos.z - d.z) < 85)) return
    if (!this._way(d)) return      // still being looked for: asked again in a second
    this.early.add(d.place.id)
    for (let i = 0; i < Math.min(n, 3); i++) g.npcs.crowd?.later(1 + i * (4 + R() * 6), () => {
      if (!this.on || this._fetch(d, kind)) return
      const homes = this.near([...HOME, ...BED], d.x, d.z, 6, 90).filter(q => Math.abs(q.y - d.y) < 7 && !(q.busy > g.time)).sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z)), a = homes.length ? this.emerge(homes[i % Math.min(3, homes.length)], kind) : this._corner(d, kind)
      if (a) { a.goal = a.opens = d; a.goalT = g.time + 90 }
    })
  }

  // or from round the corner, out of sight
  _corner(d, kind) {
    const g = this.game, c = g.npcs.crowd, w = this._way(d)
    for (let k = 0; w && k < 12; k++) {
      const i = c.grid.pick(w.x, w.z, 18, 70, GROUND, 14), x = c.grid.cx(i), z = c.grid.cz(i), y = i < 0 ? -1 : c.grid.height(i), f = y < 0.15 || Math.abs(y - d.y) > 7 || c.seen(x, y, z) ? null : floorAt(g, x, z, y)
      if (f !== null) return c._person(kind, x, f, z)
    }
    return null
  }

  // somebody on their way to open up
  _fetch(door, kind) {
    const c = this.game.npcs.crowd
    let best = null, bd = 60
    for (const a of c.walkers) { const p = a.ped; if (!p || a.gang || p.mode !== 'calm' || p.lead || p.mates || a.sit || p.task?.talk || p.task?.id === 'errand') continue; const d = Math.hypot(a.pos.x - door.x, a.pos.z - door.z) + (p.kind === kind ? 0 : 20); if (d < bd) { bd = d; best = a } }
    if (best && c.maySearch()) { const e = this._to(best, best.ped, door); if (e) { best.goal = best.opens = door; best.goalT = this.game.time + 90; c.begin(best, 'errand', e); return true } }
    return false
  }

  // ---- people and doors ---------------------------------------------------------------------------
  // doors of these types near a point, open ones only
  near(types, x, z, r0, r1) {
    const h = this.game.sky.hour
    return this.doors.filter(d => types.includes(d.type) && !d.cut && (!this.free || openAt(d.type, h)) && Math.abs(d.x - x) < r1 && Math.abs(d.z - z) < r1 && Math.hypot(d.x - x, d.z - z) > r0 && Math.hypot(d.x - x, d.z - z) < r1)
  }

  // a task that ends inside; null when there is nothing for them here
  errand(a, p, again = false) {
    if (a.res && this.on) return this.game.residents.errand(a, p)
    if (a.goal?.place) { if (this.on && this.game.time < a.goalT && (a.goalN = (a.goalN || 0) + 1) < 4) return this._to(a, p, a.goal); a.goal = null; a.goalN = 0 }      // on their way, whatever came in between
    if (!this.on || a.gang || p.lead || p.mates || this.game.time < (p.errT || 0)) return null
    p.errT = this.game.time + 14 + R() * 20
    const hour = this.game.sky.hour, plans = a.goal === 'home' ? [[[...HOME, ...BED], 1]] : plansFor(p.kind, hour)
    if (!plans.length || (!a.goal && !again && R() > 0.55)) return null
    const ok = plans.map(([types, w]) => [this.near(types, a.pos.x, a.pos.z, 4, 85).filter(d => !(d.missT > this.game.time)), w]).filter(o => o[0].length)
    if (!ok.length) return null
    const l = one(ok)
    // the same person always prefers the same door
    l.sort((q, w) => Math.hypot(q.x - a.pos.x, q.z - a.pos.z) - Math.hypot(w.x - a.pos.x, w.z - a.pos.z))
    const d = l[hashSeed(p.kind + a.seed) % Math.min(3, l.length)], e = this._to(a, p, d)
    // no way there from here: another door, and this one not again for a while
    if (!e) { d.missT = this.game.time + 30; if (!again && this.game.npcs.crowd.maySearch()) { p.errT = 0; return this.errand(a, p, true) } }
    if (e && !a.goal) { a.goal = d; a.goalT = this.game.time + 80 }
    return e
  }

  _to(a, p, d) {
    const c = this.game.npcs.crowd, w = Math.abs(d.y - a.pos.y) > 7 ? null : this._way(d)
    if (!w) return null
    const path = c.path(a, p, w.x, w.z)
    if (!path) return null
    const e = path[path.length - 1]
    if (Math.hypot(e.x - w.x, e.z - w.z) > 2) return null
    return { path, x: e.x, z: e.z, yaw: Math.atan2(d.x - e.x, d.z - e.z), pace: 1.1, acts: [[null, 4]], enter: () => this._walkIn(a, d) }
  }

  // the walking grid stops some metres short of many doors: the nearest place on it with a clear walk to this one, or null.
  // Worked out once for every door, when its street is there
  _way(d) {
    if (d.way !== undefined) return d.way
    const g = this.game, grid = g.npcs.crowd.grid, W = g.world
    if (!W.ready(d.x, d.z, 16)) return null
    const x0 = d.x + Math.sin(d.yaw) * 0.6, z0 = d.z + Math.cos(d.yaw) * 0.6
    let best = null, bl = 16
    for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const s = Math.sin(d.yaw + o), k = Math.cos(d.yaw + o)
      for (let r = 0.6; r < bl; r += 0.8) {
        const x = x0 + s * r, z = z0 + k * r, c = grid.at(x, z)
        if (!c || grid.isRoad(c) || !grid.roomy(x, z)) continue
        let y = d.y, ok = !W.raycast(_o.set(x0, d.y + 1.1, z0), _v.set(s, 0, k), r, _h) && !W.raycast(_o.set(x0, d.y + 0.65, z0), _v, r, _h)
        for (let q = 0; q <= r && ok; q += 0.6) { const f = W.ground(x0 + s * q, z0 + k * q, y + 0.9, 2, _h); if (!f || Math.abs(f.y - y) > 0.5) ok = false; else y = f.y }
        if (ok) { bl = r; best = { x, z } }
        break
      }
    }
    if (!best) this.lost.push(d)
    return d.way = best
  }

  // doors without a straight way: looked for bit by bit
  _seek() {
    if (!this.search) { this.search = import('./routines/ways.js').then(m => { this.search = m.search }, () => {}); return }
    if (this.search.then) return
    const g = this.game, S = this.seeking ??= this.lost.length && g.world.ready(this.lost[0].x, this.lost[0].z, 40) ? { d: this.lost[0], run: this.search(g.world, g.npcs.crowd.grid, this.lost[0]) } : null
    if (!S) { if (this.lost.length > 1) this.lost.push(this.lost.shift()); return }
    for (const t = performance.now(); performance.now() - t < 0.4;) {
      const e = S.run.next()
      if (!e.done) continue
      if (!e.value && !g.world.ready(S.d.x, S.d.z, 40)) { this.seeking = null; return }      // the street went away: again later
      if (e.value) { const [x, z] = e.value.pop(); S.d.way = { x, z, via: e.value } } else S.d.cut = true      // on a roof or behind a ledge: nobody walks there
      this.lost.splice(this.lost.indexOf(S.d), 1); this.seeking = null
      return
    }
  }

  // one step along the points; true when they are there, null when something is in the way
  _step(a, pts, dt) {
    const g = this.game, [x, z] = pts[0], dx = x - a.pos.x, dz = z - a.pos.z, l = Math.hypot(dx, dz)
    if (l < 0.3) { pts.shift(); return !pts.length }
    const nx = a.pos.x + dx / l * 1.3 * dt, nz = a.pos.z + dz / l * 1.3 * dt, f = g.world.ground(nx, nz, a.pos.y + 1.1, 2.6, _h), y = f ? f.y : a.pos.y, t = Math.atan2(dx, dz) - a.yaw
    a.gap = f ? 0 : (a.gap || 0) + dt
    if (a.gap > 0.5 || Math.abs(y - a.pos.y) > 1) return null      // a seam in the floor is no hole; on stairs the body follows a little late
    a.yaw += Math.atan2(Math.sin(t), Math.cos(t)) * Math.min(1, dt * 7)
    a.pos.x = nx; a.pos.z = nz; a.pos.y += (y - a.pos.y) * Math.min(1, dt * 14); a.vel.set(dx / l * 1.3, 0, dz / l * 1.3)
    return false
  }

  // the last steps lead up to the wall, where the walking grid ends: only the floor counts
  _walkIn(a, d) {
    const g = this.game, pts = [...(d.way?.via || [])].reverse()
    pts.push([d.x + Math.sin(d.yaw) * 0.45, d.z + Math.cos(d.yaw) * 0.45])
    let end = g.time + 5, [px, pz] = [a.pos.x, a.pos.z]
    for (const [x, z] of pts) { end += Math.hypot(x - px, z - pz); px = x; pz = z }
    // shut by the time they are there: only those who work there still get in
    if (d.place && !(this.isOpen(d.place) && this.isOpen(d.place, (end - g.time) / 1.3 * g.sky.rate)) && a.opens !== d && !(a.res && this.doors[a.res.job] === d)) { a.goal = null; a.ped.task = null; a.ped.path = null; return }
    a.brain = (n, dt) => {
      const r = a.ai.fleeT > 0 || g.time > end ? null : this._step(a, pts, dt)
      if (r === false) return
      a.brain = null; a.vel.set(0, 0, 0)
      if (r) g.npcs.crowd.later(0, () => this._inside(a, d)); else if (a.ped) { a.ped.task = null; a.ped.path = null }
    }
  }

  _inside(a, d) {
    const g = this.game
    if (!g.npcs.byId.has(a.id) || !a.alive) return
    this.count.in++
    g.residents?.entered(a, d)
    if (d.place) g.interiors.rooms.get(d.place.id)?.people?.welcome()
    g.audio?.play('doorBuilding', { pos: a.pos, volume: 0.3 })
    g.npcs.remove(a)
  }

  // a newcomer for the crowd, stepping out of a door; null when no door suits
  arrive(kind) {
    const g = this.game, c = g.npcs.crowd
    if (!this.on || !this.doors) return null
    const l = originsFor(kind, g.sky.hour), p = pick(c.players)
    if (!l.length || !p || p.pos.y > 500) return null
    const ok = l.map(([types, w]) => [this.near(types, p.pos.x, p.pos.z, 6, 90).filter(d => Math.abs(d.y - p.pos.y) < 12 && !(d.busy > g.time)), w]).filter(o => o[0].length)
    if (!ok.length) return null
    // the one who went in is the one who comes out
    const d = pick(one(ok)), v = g.residents?.visitor(d)
    return this.emerge(d, v?.kind || kind, false, null, v?.seed)
  }

  emerge(d, kind, lock = false, res = null, seed = res?.seed) {
    const g = this.game, x = d.x + Math.sin(d.yaw) * 0.6, z = d.z + Math.cos(d.yaw) * 0.6
    if (g.playerList().some(q => Math.hypot(q.pos.x - x, q.pos.z - z) < 1.8)) return null
    const f = g.world.ready(x, z, 6) ? g.world.ground(x, z, d.y + 1, 2.4, _h) : null
    if (!f) return null
    const a = g.npcs.crowd._person(kind, x, f.y, z, seed, res)
    d.busy = g.time + 6
    this.count.out++
    a.yaw = d.yaw; a.ped = null
    let left = 2.2 + R() * 1.4, turnT = lock ? 2.4 : 0, s = Math.sin(d.yaw), k = Math.cos(d.yaw), yaw = d.yaw
    const w = this._way(d), via = w?.via && [...w.via, [w.x, w.z]]
    g.audio?.play('doorBuilding', { pos: a.pos, volume: 0.3 })
    a.brain = (n, dt) => {
      if (a.ai.fleeT > 0) { this._ready(a); return }
      if (turnT > 0 && left < 1.7) {
        // the last one out locks up
        if (turnT > 2.3) a.vis.reach?.()
        turnT -= dt; a.vel.set(0, 0, 0); a.yaw += Math.atan2(Math.sin(d.yaw + Math.PI - a.yaw), Math.cos(d.yaw + Math.PI - a.yaw)) * Math.min(1, dt * 6)
        return
      }
      left -= dt * 1.3
      if (via) { if (this._step(a, via, dt) !== false) { a.vel.set(0, 0, 0); this._ready(a) } return }
      // and on to where the pavement begins
      if (w && left < 1.6 && yaw === d.yaw) { const dx = w.x - a.pos.x, dz = w.z - a.pos.z, l = Math.hypot(dx, dz); if (l > 2) { yaw = Math.atan2(dx, dz); s = dx / l; k = dz / l; left = l } }
      const nx = a.pos.x + s * 1.3 * dt, nz = a.pos.z + k * 1.3 * dt, q = g.world.ground(nx, nz, a.pos.y + 0.9, 2, _h)
      if (left <= 0 || !q || Math.abs(q.y - a.pos.y) > 0.5) { a.vel.set(0, 0, 0); this._ready(a); return }
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * Math.min(1, dt * 8)
      a.pos.x = nx; a.pos.z = nz; a.pos.y += (q.y - a.pos.y) * Math.min(1, dt * 14); a.vel.set(s * 1.3, 0, k * 1.3)
    }
    return a
  }

  // out of the doorway: from here on they think for themselves, and remember what they knew
  _ready(a) { const g = this.game; a.brain = null; if (g.npcs.crowd) { prime(g.npcs.crowd, a); g.city?.memory.meet(a) } }

  // a steady coming and going at the doors in sight
  _pulse() {
    const g = this.game, c = g.npcs.crowd
    if (!c?.grid?.ready || (this.pulseT = (this.pulseT ?? 4) - 1) > 0) return
    this.pulseT = 5 + R() * 6
    const p = pick(c.players), l = p && p.pos.y < 500 ? c.walkers.filter(a => a.ped && !a.isPlayer) : []
    if (!l.length) return
    if (l.filter(a => !a.gang && !a.scene).length < c.want() * 1.25 + 3 && R() < 0.5) { if (!this.arrive(pick(l).ped.kind)) this.arrive(pick(GUESTS)); return }
    // whoever has a door to go to and nothing better to do
    for (let i = 0; i < 6; i++) {
      const a = pick(l), q = a.ped
      if (q.mode !== 'calm' || a.brain || a.scene || a.sit || a.gang || a.downT || q.task?.talk || q.task?.id === 'errand' || !c.maySearch()) continue
      q.errT = 0
      const e = this.errand(a, q)
      if (e) { c.begin(a, 'errand', e); return }
    }
  }

  update(dt) {
    const g = this.game
    if (this.on && g.isHost && this.lost.length && g.npcs.crowd?.grid?.ready) this._seek()
    if (!this.on || !g.isHost || !this.free || (this.hourT -= dt) > 0) return
    this.hourT = 1
    if (!this.doors.length) this._doors()
    this._pulse()
    for (const d of this.doors) {
      if (!d.place || !HOURS[d.type]) continue
      const now = openAt(d.type, g.sky.hour)
      if (!now && !this.early.has(d.place.id) && openAt(d.type, (g.sky.hour + 0.85) % 24)) this._early(d)
      if (now !== this.open.get(d.place.id)) { this.open.set(d.place.id, now); this._change(d.place, now) }
    }
  }
}
