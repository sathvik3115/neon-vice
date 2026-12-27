// The people inside: staff who serve, guests who eat, drink, dance and look around. Host only, except for their
// clothes and exercises, which every machine works out from the id 'in:<place>:<number>'.
import * as THREE from 'three'
import { Humanoid, randomLook } from '../../chars/Humanoid.js'
import { dress, ARCHETYPES } from '../peds/archetypes.js'
import { CHAR_SCALE } from '../../game/Scale.js'
import { SEAT_H } from '../../game/NPCs.js'
import { hashSeed, rng } from '../../chars/looks.js'
import { WEAPONS } from '../../game/Weapons.js'
import { uniform } from '../police/uniforms.js'
import { KINDS } from './kinds.js'

const R = Math.random
const pick = (a) => a[Math.floor(R() * a.length)]
const MALL = { mall: 1, mallSmall: 1 }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _l = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _h = {}

// clothes the street wardrobe does not have
const SHIRT = { bottom: 'trousers', hat: 'none', glasses: 'none', chain: false }
const LOOKS = {
  shopkeeper: { ...SHIRT, top: 'shirt', topColor: 0xf3ead8, topColor2: 0xd8432a, bottomColor: 0x2f3a56 },
  waitress: { ...SHIRT, sex: 'f', hairStyle: 'bob', facial: 'none', top: 'shirt', topColor: 0x8fe3d8, topColor2: 0xffffff, bottomColor: 0xe9e9ee, shoeColor: 0xf7f7f5 },
  barman: { ...SHIRT, top: 'vest', topColor: 0x22242c, topColor2: 0xffffff, bottomColor: 0x22242c, shoeColor: 0x15171e },
  receptionist: { ...SHIRT, top: 'suit', topColor: 0x8c2f4a, topColor2: 0xffffff, bottomColor: 0x8c2f4a },
  chef: { ...SHIRT, top: 'uniform', topColor: 0xf7f7f5, topColor2: 0xe9e9ee, topColor3: 0xd8232a, bottomColor: 0x4a4f5c, hat: 'headband', hatColor: 0xffffff },
  prisoner: { ...SHIRT, top: 'uniform', topColor: 0xff7a1f, topColor2: 0xff7a1f, topColor3: 0xffffff, bottomColor: 0xff7a1f, facial: 'stubble', shoeColor: 0xf7f7f5 },
  patient: { ...SHIRT, top: 'tee', topColor: 0xbfe3e8, topColor2: 0xffffff, bottomColor: 0xbfe3e8 },
  medic: { ...SHIRT, top: 'uniform', topColor: 0xf4f4f0, topColor2: 0xd8232a, topColor3: 0xd8232a, bottomColor: 0x2b4a78, belt: 0x15171e, shoeColor: 0x22242c, gloves: true },
  mechanic: { ...SHIRT, top: 'uniform', topColor: 0x3a62a8, topColor2: 0x22324f, topColor3: 0xffc21f, bottomColor: 0x3a62a8, hat: 'baseball', hatColor: 0xd8432a, shoeColor: 0x3a2418, gloves: true },
  athlete: { top: 'tank', topColor: 0xff3d7f, bottom: 'shorts', bottomColor: 0x1f8fff, hat: 'headband', hatColor: 0xffffff, glasses: 'none', chain: false, belt: null, shoeColor: 0xf7f7f5 },
}
const VIVID = [0xff3d7f, 0x12b5b0, 0xff7a2f, 0x7a4dff, 0xffc21f, 0x1f8fff, 0xe8344a]
const ROLE = { barman: 'barman', waitress: 'waitress', cook: 'chef', prisoner: 'prisoner', patient: 'patient', boxer: 'athlete', user: 'athlete', mechanic: 'mechanic', nurse: 'medic', doctor: 'medic', receptionist: 'receptionist', guard: 'guard', bouncer: 'guard', dj: 'clubber', dancer: 'clubber', boss: 'office', manager: 'office', worker: 'office', teller: 'office' }
const KIND = { shopkeeper: 'shopkeeper', receptionist: 'receptionist', medic: 'medic', mechanic: 'mechanic', gym: 'athlete', security: 'guard', office: 'office', firefighter: 'firefighter' }
const CROWD = { mall: ['shopper', 'shopper', 'tourist', 'local', 'pensioner', 'clubber'], mallSmall: ['shopper', 'tourist', 'beachgoer', 'local'], diner: ['local', 'tourist', 'labourer', 'pensioner'], cafe: ['office', 'shopper', 'pensioner', 'tourist'], bar: ['labourer', 'local', 'drunk', 'clubber'], nightclub: ['clubber', 'clubber', 'dancer'], supermarket: ['shopper', 'local', 'pensioner'], hotel: ['tourist', 'tourist', 'office'], bank: ['office', 'shopper', 'pensioner'], hospital: ['local', 'pensioner', 'labourer'], policeStation: ['local', 'drunk'], clothes: ['shopper', 'clubber'], gunshop: ['labourer', 'local'] }

function lookOf(kind, seed) {
  if (kind === 'firefighter') return uniform(kind, seed)
  const s = LOOKS[kind]
  if (!s) return ARCHETYPES[kind] ? dress(kind, seed) : randomLook(seed, kind)
  const r = rng(hashSeed(`in:${kind}:${seed}`)), look = { ...randomLook(seed, 'civilian'), ...s }
  if (look.sex === 'f') look.facial = 'none'
  if (kind === 'athlete') { look.topColor = VIVID[Math.floor(r() * 7)]; look.bottomColor = VIVID[Math.floor(r() * 7)]; look.build = 0.4 + r() * 0.5 }
  return look
}

// guests: a spawn message carries only a kind and a seed
export function dressGuest(game, n) {
  if (n._inn || !LOOKS[n.lookKind] || !String(n.id).startsWith('in:')) return
  n._inn = true
  const look = lookOf(n.lookKind, n.seed), old = n.vis, hit = {}
  const vis = new Humanoid({ ...look, height: (look.height ?? 1.8) * CHAR_SCALE })
  vis.setGround?.((x, z, y) => game.world.ground(x, z, y + 1.2, 3.5, hit)?.y ?? null)
  game.scene.add(vis.root)
  n.look = look; n.vis = vis; n._dressed = true
  const sit = n.sit; n.sit = null; game.npcs.setSit(n, sit || null)
  vis.snap(); old.dispose()
}

const turn = (a, yaw, dt, rate = 6) => { a.yaw += wrap(yaw - a.yaw) * Math.min(1, dt * rate) }

// Walks somebody through a room along its floors and stairs; true when there (or when there is no way). s keeps the way:
// { path, at, gx, gy, gz, stuck }. x, y, z in cell space. Guards, guests and police indoors all use this.
export function stroll(sys, room, a, s, x, y, z, dt, speed) {
  const g = sys.game, l = room.local(a.pos, _l), lx = l.x, ly = l.y, lz = l.z
  if (!s.path || s.gx !== x || s.gz !== z || s.gy !== y) { s.path = room.route(lx, ly, lz, x, y, z); s.gx = x; s.gy = y; s.gz = z; s.at = 0; s.stuck = 0; s.lost = !s.path; if (!s.path) { a.vel.set(0, 0, 0); return true } }
  if (s.at * 2 >= s.path.length) { a.vel.set(0, 0, 0); return true }
  const tx = s.path[s.at * 2], tz = s.path[s.at * 2 + 1], dx = tx - lx, dz = tz - lz, d = Math.hypot(dx, dz)
  if (d < 0.14) { s.at++; return s.at * 2 >= s.path.length }
  const yaw = room.dir(Math.atan2(dx, dz)), off = wrap(yaw - a.yaw), on = room.links.length ? room.link(lx, ly, lz) : null
  turn(a, yaw, dt, 9)
  let v = speed * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(off)))) * (on ? (on.belt ? (speed > 2 ? 0.8 : 0) : 0.72) : 1)
  // wait for somebody in the way
  for (const p of around(g, a)) { const ex = p.pos.x - a.pos.x, ez = p.pos.z - a.pos.z, e = Math.hypot(ex, ez); if (e < 0.75 && (ex * Math.sin(yaw) + ez * Math.cos(yaw)) / (e || 1) > 0.5) { v = 0; if (!on?.belt) s.stuck += dt; break } }
  if (s.stuck > 2.5) { s.stuck = 0; s.path = null; return true }
  sys.nudge(room, l, tx, tz)
  const step = Math.min(v * dt, d)
  a.pos.x += Math.sin(yaw) * step; a.pos.z += Math.cos(yaw) * step
  a.vel.set(Math.sin(yaw) * v, 0, Math.cos(yaw) * v)
  if (on?.belt) { room.belt(on, _d); a.pos.addScaledVector(_d, dt) }
  const f = g.world.ground(a.pos.x, a.pos.z, a.pos.y + 0.7, 1.6, _h)
  if (f) a.pos.y += (f.y - a.pos.y) * Math.min(1, dt * 14)
  return false
}

export class People {
  constructor(sys, room) {
    this.sys = sys; this.room = room; this.game = sys.game
    this.list = []; this.taken = new Set(); this.shotAt = -99
    const h = room.head, q = Math.min(1, 0.55 + (this.game.quality.peds || 40) / 90), hour = this.game.sky.hour
    // busier when places like this are
    const T = room.place.type, busy = T === 'nightclub' || T === 'bar' ? (hour > 18 || hour < 4 ? 1 : 0.45) : hour > 7 && hour < 21 ? 1 : 0.5
    let n = 0
    for (const d of h.npcs) {
      const many = d.n || d.seats || 1, group = (d.n || d.seats) && d.role === 'patron', count = group ? Math.max(1, Math.round(many * q * busy)) : many
      if (d.role === 'dancer' && R() > 0.35 + busy * 0.65) continue
      for (let i = 0; i < count; i++) this._add(d, i, n++)
    }
  }

  _add(d, i, n) {
    const g = this.game, room = this.room, T = room.place.type
    const cop = d.cop, kind = cop ? 'cop' : KIND[d.look] === 'firefighter' ? 'firefighter' : ROLE[d.role] || KIND[d.look] || (d.role === 'patron' ? pick(CROWD[T] || KINDS[T]?.crowd || ['local']) : 'shopkeeper')
    const seed = hashSeed(room.place.id + d.role + n + (d.role === 'patron' ? Math.floor(g.time / 60) : '')) % 1e6
    const s = { d, i, stay: 0, mode: d.does, t: 0, wait: R() * 3, path: null, at: 0, seat: null, speed: 1.05 + R() * 0.35, said: -99, phase: R() * 6, y: d.at[1] || 0, home: null, out: false }
    if (d.does === 'serve' && d.route) s.stop = 0
    let at = [d.at[0], d.at[1], d.at[2]], yaw = d.yaw || 0
    const seatFor = { sit: 1, eat: 1, drink: 1, desk: 1, bike: 1, press: 1 }
    if (seatFor[d.does] || d.sit) {
      s.seat = this._seat(d)
      if (s.seat < 0) { if (d.does === 'desk' || d.does === 'bike' || d.does === 'press') return; s.seat = null; s.mode = 'wander' } else { const q = room.head.seats[s.seat]; at = q.at; yaw = q.yaw }
    }
    if (s.mode === 'queue') { at = [at[0] - Math.sin(yaw) * i * 0.95, at[1], at[2] - Math.cos(yaw) * i * 0.95] }
    if ((s.mode === 'wander' || s.mode === 'browse') && !d.enter) { const p = this._spot(s); if (p) at = [p.at[0], p.at[1], p.at[2]] }
    room.out(at, _w)
    const id = `in:${room.place.id}:${n}`
    if (g.npcs.byId.has(id)) return
    const a = g.npcs.spawn('ped', _w.x, _w.y, _w.z, { id, lookKind: kind, seed, look: lookOf(kind, seed), yaw: room.dir(yaw), group: 'inside', hp: cop ? 110 : 60, weapon: null })
    a.weapon = null; a._inn = a._dressed = true; a.crowd = false
    a.inn = s; s.home = [at[0], at[2]]; s.yaw = yaw; s.floor = _w.y
    a.ai.heading = a.yaw
    if (s.seat !== null) this._sit(a, s, true)
    if (d.does === 'lie') { a.fixed = true; a.pos.y = room.y + (d.at[1] || 0) + (d.bedY || 0.5); g.npcs.setSit(a, 'lie') }
    if (d.does === 'dance' || d.does === 'box' || d.does === 'lift' || d.does === 'bag') a.fixed = true
    a.brain = (npc, dt) => { try { this._think(npc, npc.inn, dt) } catch (e) { if (!this.failed) { this.failed = true; console.warn('[interiors]', e) } } }
    a.vis.snap()
    this.list.push(a)
  }

  // nearest free seat to a desk, or any that suits
  _seat(d) {
    const l = this.room.head.seats, own = d.does === 'desk' ? d.near : d.sit ? [d.at[0], d.at[2]] : null
    let best = -1, bd = 1e9
    for (let i = 0; i < l.length; i++) {
      const s = l[i]
      if (this.taken.has(i)) continue
      if (own) { const e = (s.at[0] - own[0]) ** 2 + (s.at[2] - own[1]) ** 2; if (e < bd && e < 4) { bd = e; best = i } continue }
      const tag = s.tag || ''
      if (d.does === 'bike' ? tag !== 'bike' : d.does === 'press' ? tag !== 'press' : tag === 'bike' || tag === 'press' || tag === 'desk' || s.cell || !this._guest(s.exit || s.at) || this._staffed(s.at)) continue
      const e = R() * 10; if (e < bd) { bd = e; best = i }
    }
    if (best >= 0) this.taken.add(best)
    return best
  }

  _guest(at) { return this.room.visit(at[0], at[2], at[1]) }
  // chairs of the staff: by a counter's inside or at a computer
  _staffed(at) {
    const h = this.room.head, near = (x, z, r) => (at[0] - x) ** 2 + (at[2] - z) ** 2 < r * r
    return h.npcs.some(d => d.does === 'serve' && d.route?.some(q => near(q[0], q[1], 0.9)) || d.does === 'desk' && d.near && near(d.near[0], d.near[1], 1.2)) || h.uses.some(u => u.kind === 'terminal' && near(u.at[0], u.at[2], 1))
  }

  _sit(a, s, now) {
    const q = this.room.head.seats[s.seat], kind = q.kind === 'stool' || q.kind === 'bike' ? 'stool' : q.kind === 'bench' || q.kind === 'sofa' ? 'bench' : 'chair'
    this.room.out(q.at, _w)
    a.fixed = true
    a.pos.set(_w.x, _w.y + SEAT_H[kind], _w.z); a.yaw = this.room.dir(q.yaw); a.vel.set(0, 0, 0)
    this.game.npcs.setSit(a, kind)
    s.sat = true
  }

  _stand(a, s) {
    if (!s.sat) return
    const q = this.room.head.seats[s.seat], e = q.exit || q.at
    this.room.out(e, _w); a.pos.copy(_w)
    this.game.npcs.setSit(a, null)
    this.taken.delete(s.seat); s.seat = null; s.sat = false; a.fixed = false
  }

  _spot(s) {
    const own = s.d.role === 'patron' ? this.room.head.spots.filter(q => this._guest(q.at)) : this.room.head.spots
    const l = own.filter(q => s.mode === 'browse' ? q.tag === 'browse' : true), all = l.length ? l : own
    return all.length ? pick(all) : null
  }

  say(a, key, count) {
    const g = this.game, s = a.inn
    if (g.time - s.said < 7) return
    s.said = g.time
    this.sys.say(a, `in.say.${key}.${Math.floor(R() * count)}`)
  }

  _go(a, s, x, z, dt, speed = s.speed, y = s.y) { return stroll(this.sys, this.room, a, s, x, y, z, dt, speed) }

  // shots, blows or a drawn gun
  alarm(by) { if (this.game.time - this.shotAt > 1) for (const a of this.list) if (a.alive && a.inn) { a.inn.fear = 9 + R() * 8; a.inn.by = by; a.inn.path = null; a.inn.wait = R() * 0.5 } this.shotAt = this.game.time }

  _afraid(a, s, dt) {
    const g = this.game, d = s.d, by = s.by
    s.fear -= dt
    a.aiming = false
    if (d.does === 'lie' || d.does === 'cell') { s.fear = 0; return }
    if ((d.cop || d.role === 'guard' || s.brave) && by?.alive && this.room.holds(by.pos)) return this._shootBack(a, s, by, dt)
    if (s.fear <= 0) { a.emote = null; a.crouch = false; a.weapon = null; s.mode = d.does; s.path = null; s.freeze = s.brave = false; if (s.out) this.drop(a); return }
    if ((s.wait -= dt) > 0) { a.vel.set(0, 0, 0); return }
    if (s.sat) this._stand(a, s)
    a.fixed = false
    if (s.freeze) { a.vel.set(0, 0, 0); a.emote = 'handsup'; return }
    if (d.role === 'patron' || d.role === 'dancer' || d.role === 'user' || d.role === 'boxer') {
      s.out = true; a.emote = null
      if (this._go(a, s, 0, 1.2, dt, 3.4, 0)) this.drop(a)
    } else { a.vel.set(0, 0, 0); a.emote = 'cower'; if (!s.cried) { s.cried = true; this.say(a, 'fear', 3) } }
  }

  _shootBack(a, s, by, dt) {
    const g = this.game
    if (s.sat) this._stand(a, s)
    a.emote = null; a.weapon = s.gun || 'pistol'; a.vel.set(0, 0, 0)
    turn(a, Math.atan2(by.pos.x - a.pos.x, by.pos.z - a.pos.z), dt, 9)
    s.fear = Math.max(s.fear, 4)
    _w.set(a.pos.x, a.pos.y + 1.45, a.pos.z); _d.set(by.pos.x, by.pos.y + 1.2, by.pos.z).sub(_w)
    const l = _d.length(), hit = g.world.raycast(_w, _d.normalize(), l - 0.4, _h)
    a.aiming = !hit
    s.shotT = (s.shotT ?? 1) - dt
    if (!hit && s.shotT <= 0) { s.shotT = 0.9 + R() * 0.9; g.npcShoot(a, by, R() < 0.35, WEAPONS[a.weapon]) }
  }

  drop(a) { const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); if (a.inn?.seat != null) this.taken.delete(a.inn.seat); this.game.npcs.remove(a) }

  _think(a, s, dt) {
    const g = this.game, room = this.room, d = s.d
    // peds: held up, see economy/holdups.js
    if (s.held) { a.ai.fleeT = 0; g.economy.holdups.think(a, s, dt); return }
    if (a.ai.fleeT > 0 && !(s.fear > 0)) { s.fear = 10 + R() * 6; s.by ||= g.player; s.wait = 0 }
    a.ai.fleeT = 0
    if (s.fear > 0) return this._afraid(a, s, dt)
    s.t += dt
    // look up at whoever comes near
    if ((s.eyeT = (s.eyeT || 0) - dt) <= 0) {
      s.eyeT = 0.4 + R() * 0.3; a.gaze = null
      let bd = d.does === 'serve' ? 4.5 : 2.6
      for (const p of g.playerList()) { const e = Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z); if (e < bd && Math.abs(p.pos.y - a.pos.y) < 2 && p.alive) { bd = e; a.gaze = p } }
      if (a.gaze && !s.met) { s.met = g.time; this._greet(a, s) } else if (!a.gaze && s.met && g.time - s.met > 40) s.met = 0
    }
    if (s.mode !== 'dance' && s.mode !== 'box' && s.mode !== 'bag' && s.mode !== 'lift') a.vel.set(0, 0, 0)
    const act = this['on_' + s.mode] || this._idle
    act.call(this, a, s, dt)
  }

  _greet(a, s) {
    const d = s.d, T = this.room.place.type
    if (d.does === 'serve') this.say(a, { bar: 'bar', nightclub: 'bar', diner: 'diner', cafe: 'diner', gunshop: 'gun', policeStation: 'police', hospital: 'hospital', bank: 'bank', hotel: 'hotel', office: 'office' }[T] || KINDS[T]?.say || 'shop', 3)
    else if (T === 'fireStation') this.say(a, 'fire', 3)
    else if (d.role === 'prisoner') this.say(a, 'prisoner', 3)
    else if (MALL[T]) { if (d.role === 'guard') this.say(a, 'mallguard', 3); else if (R() < 0.3) this.say(a, 'mall', 4) }
    else if (d.role === 'bouncer') this.say(a, 'bouncer', 2)
    else if (d.role === 'mechanic' || (T === 'garage' && d.does === 'desk')) this.say(a, 'garage', 2)
    else if (R() < 0.25) this.say(a, 'guest', 4)
  }

  _idle(a, s, dt) { a.emote = null; turn(a, this.room.dir(s.yaw + Math.sin(s.t * 0.2 + s.phase) * 0.3), dt, 4) }
  on_stand(a, s, dt) { this._idle(a, s, dt) }

  on_serve(a, s, dt) {
    const r = s.d.route
    a.emote = null
    // somebody at the counter comes first
    if (a.gaze) {
      const face = Math.atan2(a.gaze.pos.x - a.pos.x, a.gaze.pos.z - a.pos.z)
      if (Math.abs(wrap(face - this.room.dir(s.d.yaw))) < 1.3) { turn(a, face, dt, 6); s.path = null; s.wait = Math.max(s.wait, 2); if (this.sys.serving === a.id) a.emote = 'talk'; return }
    }
    if ((s.wait -= dt) > 0) { turn(a, this.room.dir(s.d.yaw + Math.sin(s.t * 0.3 + s.phase) * 0.25), dt, 5); if (s.busy) a.emote = s.busy; return }
    const q = r[s.stop % r.length]
    if (this._go(a, s, q[0], q[1], dt)) { s.wait = 5 + R() * 9; s.stop = Math.floor(R() * r.length); s.path = null; s.busy = R() < 0.3 ? 'read' : null }
  }

  on_work(a, s, dt) {
    const r = s.d.route
    if (r) {
      if ((s.wait -= dt) > 0) { turn(a, this.room.dir(s.d.yaw), dt, 5); a.emote = s.busy; return }
      const q = r[(s.stop || 0) % r.length]
      a.emote = null
      if (this._go(a, s, q[0], q[1], dt)) { s.wait = 6 + R() * 9; s.stop = Math.floor(R() * r.length); s.path = null; s.busy = pick(['argue', 'read', null]) }
      return
    }
    turn(a, this.room.dir(s.d.yaw), dt, 4)
    a.emote = Math.sin(s.t * 0.35 + s.phase) > 0.2 ? (s.d.role === 'doctor' ? 'read' : 'argue') : null
  }

  on_sit(a, s) { a.emote = seated(s, ['read', null, 'talk', null, 'text']) }
  on_desk(a, s) { a.emote = seated(s, [null, 'phone', null, 'read', null]) }
  on_eat(a, s) { a.emote = seated(s, ['eat', 'drink', 'talk', 'eat', null]) }
  on_drink(a, s) { a.emote = seated(s, ['drink', 'talk', null, 'drink', 'smoke']) }
  on_lie(a) { a.emote = null }
  on_bike(a) { a.emote = null }
  on_press(a) { a.emote = null }

  on_browse(a, s, dt) { this.on_wander(a, s, dt) }
  on_wander(a, s, dt) {
    if (s.stay && s.t > s.stay) { a.emote = null; if (this._go(a, s, 0, 0.9, dt, s.speed, 0)) this.drop(a); return }
    if ((s.wait -= dt) > 0) { if (s.face !== undefined) turn(a, this.room.dir(s.face), dt, 5); return }
    if (!s.goal) { s.goal = this._spot(s); a.emote = null; if (!s.goal) { s.wait = 5; return } }
    if (this._go(a, s, s.goal.at[0], s.goal.at[2], dt, s.speed, s.goal.at[1])) {
      if (s.lost) { s.lost = false; s.goal = null; s.path = null; s.wait = 1; return }
      s.face = s.goal.at[3] ?? s.goal.yaw; s.goal = null; s.path = null; s.wait = 4 + R() * 9
      a.emote = s.mode === 'browse' ? pick([null, 'read', 'point', null]) : pick([null, 'talk', 'text', null, 'read'])
      if (a.emote === 'talk' && !a.gaze) a.emote = null
    }
  }

  on_queue(a, s, dt) { turn(a, this.room.dir(s.d.yaw), dt, 4); a.emote = Math.sin(s.t * 0.17 + s.phase) > 0.75 ? 'text' : null }

  on_dance(a, s, dt) {
    a.emote = 'dance'; a.vel.set(0, 0, 0)
    if (s.d.still) { turn(a, this.room.dir(s.d.yaw), dt, 3); return }
    turn(a, this.room.dir(s.d.yaw + s.t * 0.14 * (s.phase > 3 ? 1 : -1)), dt, 2)
  }
  on_box(a, s, dt) { turn(a, this.room.dir(s.d.yaw), dt, 6); a.vel.set(0, 0, 0) }
  on_bag(a, s, dt) { turn(a, this.room.dir(s.d.yaw), dt, 6); a.vel.set(0, 0, 0) }
  on_lift(a, s, dt) { turn(a, this.room.dir(s.d.yaw), dt, 6); a.vel.set(0, 0, 0); a.emote = Math.sin(s.t * 1.7) > 0 ? 'handsup' : null }
  on_cell(a, s, dt) {
    if (s.sat) { a.emote = null; return }
    // up and down behind the bars
    const c = Math.sin(s.t * 0.5 + s.phase), l = this.room.local(a.pos, _l), tz = s.home[1] + c * 0.55, dz = tz - l.z
    if (Math.abs(Math.cos(s.t * 0.5 + s.phase)) < 0.35 || a.gaze) { turn(a, this.room.dir(s.d.yaw), dt, 5); a.emote = a.gaze ? 'wave' : null; return }
    a.emote = null
    const v = Math.max(-0.7, Math.min(0.7, dz * 6)), yaw = this.room.dir(v > 0 ? 0 : Math.PI)
    turn(a, yaw, dt, 7); this.room.out([l.x, 0, l.z + v * dt], _w); a.pos.x = _w.x; a.pos.z = _w.z
    a.vel.set(Math.sin(yaw) * Math.abs(v), 0, Math.cos(yaw) * Math.abs(v))
  }

  // closing time and opening time in a building with floors: everybody finds the stairs, the staff comes back
  hours(open) {
    const g = this.game
    if (open) { let n = 0; for (const d of this.room.head.npcs) { const c = d.n || d.seats || 1; if (d.role !== 'patron' && !g.npcs.byId.has(`in:${this.room.place.id}:${n}`)) this._add(d, 0, n); n += c } return }
    this.list.filter(a => a.inn && a.inn.d.role !== 'guard').forEach((a, i) => this.sys.later(1 + i * 0.7, () => {
      const s = a.inn
      if (!a.alive || !g.npcs.byId.has(a.id) || s.fear > 0) return
      if (s.sat) this._stand(a, s)
      a.fixed = false; a.emote = null; s.path = null; s.goal = null; s.mode = 'wander'; s.stay = 0.1
    }))
  }

  // the bell of the fire station: the crew runs to the engine and stands there for a moment
  drill() {
    const b = this.room.head.anchors.garageBay?.[0]
    if (!b) return
    this.list.forEach((a, i) => { const s = a.inn; if (s.sat) this._stand(a, s); a.fixed = false; a.emote = null; s.mode = 'drill'; s.t = 0; s.path = null; s.post = [b[0] - 2.3, b[2] + 3 - i * 1.4] })
  }
  on_drill(a, s, dt) {
    if (s.t > 26) { s.mode = s.d.does === 'eat' || s.d.does === 'desk' ? 'wander' : s.d.does; s.path = null; s.goal = null; a.emote = null; return }
    if (this._go(a, s, s.post[0], s.post[1], dt, 3.6, 0)) { turn(a, this.room.dir(Math.PI / 2), dt, 6); a.emote = s.t > 14 ? 'shrug' : null }
  }

  // a newcomer from the street
  welcome() {
    const T = this.room.place.type
    if (MALL[T] && this.game.routines?.isOpen?.(this.room.place) === false) return
    if (!CROWD[T] || this.list.length > (MALL[T] ? 30 : 15) || this.list.filter(a => a.inn.stay).length > (MALL[T] ? 6 : 2)) return
    for (const p of this.game.playerList()) { const l = this.room.local(p.pos, _l); if (Math.abs(l.x) < 1.8 && l.z < 3.4) return }
    const d = this.room.head.npcs.find(q => q.role === 'patron' && (q.does === 'browse' || q.does === 'wander' || q.does === 'eat' || q.does === 'drink')) || { role: 'patron', at: [0, 0, 1.4], yaw: 0, does: 'wander' }
    const n = this.list.length
    this._add({ ...d, does: d.does === 'browse' ? 'browse' : 'wander', at: [0, 0, 1.2], enter: true, n: undefined, seats: undefined }, 0, 40 + Math.floor(R() * 900))
    if (this.list.length > n) { const s = this.list[n].inn; s.stay = 45 + R() * 90; s.wait = 0.2 }
  }

  clear() { for (const a of [...this.list]) this.game.npcs.remove(a); this.list.length = 0; this.taken.clear() }
}

const seated = (s, l) => l[Math.floor(s.t * 0.16 + s.phase) % l.length]
const _near = []
function around(g, a) {
  _near.length = 0
  for (const p of g.playerList()) if (Math.abs(p.pos.y - a.pos.y) < 1.5 && (p.pos.x - a.pos.x) ** 2 + (p.pos.z - a.pos.z) ** 2 < 1) _near.push(p)
  for (const p of g.npcs.list) if (p !== a && !p.fixed && (p.inn || p.cop?.in) && Math.abs(p.pos.y - a.pos.y) < 1.5 && (p.pos.x - a.pos.x) ** 2 + (p.pos.z - a.pos.z) ** 2 < 1) _near.push(p)
  return _near
}

// blows of boxers: shown on every machine from the id alone
export function exercise(game, room, dt) {
  const h = room.head
  room.workT = (room.workT || 0) - dt
  if (room.workT > 0) return
  room.workT = 0.5 + R() * 0.7
  if (!h.npcs.some(d => d.does === 'box' || d.does === 'bag')) return
  let n = 0
  for (const d of h.npcs) for (let i = 0, c = d.n || 1; i < c; i++, n++) if ((d.does === 'box' || d.does === 'bag') && R() < 0.6) { const a = game.npcs.byId.get(`in:${room.place.id}:${n}`); if (a?.alive && !a.emote) { a.vis.punch?.(); if (d.does === 'bag') game.audio?.play('punch', { pos: a.pos, volume: 0.4 }) } }
}
