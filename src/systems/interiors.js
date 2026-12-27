// Enterable buildings. Doors come from world/doors.json (tools/map/doors.mjs); each leads to a small cell far above the
// city, loaded when somebody walks up to it and gone soon after they leave. Rooms and furniture: tools/interiors.
// game.interiors: list, current, enter(id), exit(), anchors(id), setPart(id, part, open), handle(kind, fn).
import * as THREE from 'three'
import { fetchAsset } from '../core/assets.js'
import { t } from '../ui/i18n.js'
import { loadKit, loadType, forget, dropKit, hashOf } from './interiors/cell.js'
import { loadKinds } from './interiors/kinds.js'
import { Room } from './interiors/room.js'
import { People, dressGuest, exercise } from './interiors/people.js'
import { Uses } from './interiors/uses.js'
import { Doors } from './interiors/doors.js'
import { Fronts } from './interiors/fronts.js'
import { Stations } from './interiors/stations.js'
import { Homes } from './interiors/homes.js'
import { Goods } from './interiors/goods.js'
import { HOURS } from './routines/places.js'
import { COUNT } from './interiors/strings.js'
import { Gaits } from '../game/move/gait.js'

const SKY = 560, STEP = 26, LAYERS = 12
// shops in a mall keep the hours of the mall
HOURS.mall = HOURS.mallSmall = [9, 22]
const BLIP = { mall: 'mall', mallSmall: 'mall', fireStation: 'fireStation', /* ui: icons of their own */ safehouse: 'safehouse', gunshop: 'ammo', clothes: 'clothes', diner: 'food', cafe: 'food', bar: 'food', supermarket: 'shop', bank: 'shop', gym: 'shop', nightclub: 'shop', garage: 'garage', hospital: 'hospital', policeStation: 'policeStation', hotel: 'property', office: 'property' }
const ENV = { club: 'club', hall: 'hall' }
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), _h = {}

export default class Interiors {
  static id = 'interiors'
  static order = 75

  constructor(game) {
    this.game = game
    game.interiors = this
    this.list = []; this.homes = []; this.byId = new Map()
    this.rooms = new Map(); this.states = new Map(); this.handlers = new Map()
    this.looted = new Set(); this.soon = new Map(); this.poses = new Map(); this.timers = []; this.used = new Map()
    this.houses = new Homes(this); this.goods = new Goods(this); this.gaits = new Gaits(game)
    this.current = null; this.busy = false; this.run = 0; this.on = false; this.serving = null
  }

  async init() {
    try {
      const d = await fetchAsset('world/doors.json', { as: 'json' })
      this.homes = d.homes
      this.list = d.places.map((p) => ({ ...p, door: { x: p.at[0], y: p.at[1], z: p.at[2], yaw: p.at[3] }, cellY: 0, inside: 0 }))
      // rooms hang above their own door: the lowest floor that no room close by already uses (the same on every machine)
      for (const [i, p] of this.list.entries()) { const taken = new Set(); for (let j = 0; j < i; j++) { const q = this.list[j]; if (Math.abs(q.at[0] - p.at[0]) < 64 && Math.abs(q.at[2] - p.at[2]) < 64) taken.add(q.cellY) } let k = i % LAYERS; while (taken.has(SKY + k * STEP)) k++; p.cellY = SKY + k * STEP }
      for (const p of this.list) { this.byId.set(p.id, p); if (p.hours) HOURS[p.type] = p.hours }
      ;(this.game.places ??= {}).doors = this.list
      if (this.on) this._open()
    } catch (e) { console.warn('[interiors] no doors', e) }
  }

  start() {
    this.run++; this.on = true; this.busy = false; this.time = 0; this.nearT = 0; this.sitT = 0; this.keepKit = 0
    this.looted.clear(); this.states.clear(); this.poses.clear(); this.soon.clear(); this.timers.length = 0
    const g = this.game
    this.offs = [
      g.events.on('noise', ({ by, loudness }) => { if (by?.pos && by.isPlayer && loudness === undefined) this.roomAt(by.pos)?.people?.alarm(by) }),
      g.events.on('npcHurt', ({ npc, by }) => { if (npc.inn && by) this.roomAt(npc.pos)?.people?.alarm(by) }),
    ]
    this.offs.push(g.events.on('shopHours', ({ id, open }) => { const r = this.rooms.get(id); if (g.isHost && r?.links.length) r.people?.hours(open) }))
    this.goods.start()
    this.blips = (l) => { for (const p of this.shown || []) l.push(p) }
    g.blipSources.add(this.blips)
    if (this.list.length) this._open()
  }

  // doors in the street, once both the list and the match are there
  _open() {
    if (this.doors) return
    this.doors = new Doors(this); this.stations = new Stations(this); this.fronts = new Fronts(this)
    const P = this.game.places || {}, signs = [...(P.stations || []), ...(P.hospitals || [])]
    const blip = (p) => p.blip || BLIP[p.type] || 'property'
    this.shown = this.list.filter(p => !signs.some(s => (p.type === 'hospital' || p.type === 'policeStation') && Math.hypot(s.x - p.at[0], s.z - p.at[2]) < 70)).map(p => ({ x: p.at[0], z: p.at[2], kind: blip(p), label: p.name }))
  }

  stop() {
    if (!this.on) return
    this.run++; this.on = false
    this._outside()
    this.doors?.stop(); this.doors = null; this.fronts?.stop(); this.fronts = null; this.stations = null; this.houses.stop(); this.goods.stop()
    for (const r of [...this.rooms.values()]) this._drop(r)
    for (const f of this.offs) f()
    this.game.blipSources.delete(this.blips)
    this.timers.length = 0
    for (const k of this.used.keys()) forget(k)
    this.used.clear(); dropKit()
    this.busy = false
  }

  // ---- for other systems -----------------------------------------------------------------------------------------
  // named spots of a place in the world: { counter: [{ x, y, z, yaw }], ... }; known once the place has been loaded
  anchors(id) {
    const p = this.byId.get(id), r = this.rooms.get(id), h = r?.head || this.heads?.get(p && this._key(p))
    if (!p || !h) return null
    const yaw = p.at[3] + Math.PI, s = Math.sin(yaw), c = Math.cos(yaw), out = {}
    for (const k in h.anchors) out[k] = h.anchors[k].map(([x, y, z, a]) => ({ x: p.at[0] + x * c + z * s, y: p.cellY + y, z: p.at[2] - x * s + z * c, yaw: a + yaw }))
    return out
  }
  async load(id) { const p = this.byId.get(id); if (!p) return null; await this._file(p); return this.anchors(id) }

  // take over a kind of use ('shop', 'atm', 'wardrobe', 'sleep', 'terminal', 'part.vault', ...).
  // fn({ id, type, place, kind, use, part, pos }) returns false to let the default run. Returns a function that ends it.
  handle(kind, fn) { const l = this.handlers.get(kind) || []; l.push(fn); this.handlers.set(kind, l); return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1) } }
  taken(kind, o) { const p = this.current; for (const f of this.handlers.get(kind) || []) if (f({ id: p?.id, type: p?.type, place: p, kind, ...o }) !== false) return true; return false }

  // open or shut something for everybody. part: number, or a kind such as 'vault' for all of that kind; force opens locks
  setPart(id, part, open) {
    if (typeof part === 'string') { const p = this.byId.get(id), h = this.rooms.get(id)?.head || this.heads?.get(p && this._key(p)); for (const p of h?.parts || []) if (p.kind === part || p.label === part) this.setPart(id, p.id, open); return }
    const s = this.state(id)
    if (!!s.open[part] === !!open) return
    if (open) s.open[part] = 1; else delete s.open[part]
    this.tell({ p: id, o: [part, open ? 1 : 0] })
  }
  set(id, o) { Object.assign(this.state(id), o); this.tell({ p: id, s: o }) }
  state(id) { let s = this.states.get(id); if (!s) this.states.set(id, s = { open: {}, dark: {}, tv: 0, song: 0 }); return s }
  roomAt(pos) { if (pos.y < SKY - 12) return null; for (const r of this.rooms.values()) if (r.holds(pos)) return r; return null }
  placeAt(pos) {
    if (pos.y < SKY - 12) return null
    for (const p of this.list) if (Math.abs(p.at[0] - pos.x) < 32 && Math.abs(p.at[2] - pos.z) < 32 && pos.y > p.cellY - 5 && pos.y < p.cellY + 15) return p
    return null
  }

  tell(m) { if (this.game.net) this.game.sysSend('interiors', m) }
  later(seconds, fn) { this.timers.push([this.time + seconds, fn]) }

  // ---- loading ---------------------------------------------------------------------------------------------------
  // the file of a place: its kind, or one of the kind's other layouts, always the same one for the same door
  _key(place) { const n = this.info?.variants?.[place.type] || 1, k = place.v !== undefined ? Math.min(place.v, n - 1) : hashOf(place.id) % n; return k ? `${place.type}-${k}` : place.type }
  async _file(place) {
    loadKinds()
    const info = (await loadKit()).info
    this.info = info
    const key = this._key(place)
    this.used.set(key, this.time + 12)
    const [f] = await Promise.all([loadType(key), loadKinds()])
    ;(this.heads ??= new Map()).set(key, f.head)
    return f
  }
  async _room(place) {
    const run = this.run
    if (this.rooms.has(place.id)) return this.rooms.get(place.id)
    const f = await this._file(place)
    if (run !== this.run) return null
    if (!this.rooms.has(place.id)) this.rooms.set(place.id, new Room(this.game, place, f, this.state(place.id)))
    const r = this.rooms.get(place.id)
    r.idle = 0
    return r
  }
  _staff(r) { if (this.game.isHost && !r.people) r.people = new People(this, r) }
  _drop(r) {
    r.people?.clear(); r.people = null
    // cars left in the bay wait outside
    if (this.on) for (const v of this.game.vehicles.list) if (r.holds(v.pos) && (v.owner === this.game.player?.id || (v.owner === null && this.game.isHost))) if (v.station && this.stations?._mine(v)) this.stations._remove(v); else this._carOut(v, r.place)
    r.dispose(); this.rooms.delete(r.place.id)
  }

  // ---- in and out ------------------------------------------------------------------------------------------------
  async enter(id, { fade = 0.35 } = {}) {
    const place = this.byId.get(id), g = this.game
    if (!place || this.busy || !this.on || !g.player?.alive) return false
    if (this.current) { if (this.current.id === id) return true; await this.exit(); if (this.current) return false }
    const run = this.run, car = g.player.vehicle, l = g.local, hud = g.ui.hud
    if (car && (!(place.type === 'garage' || (place.type === 'safehouse' && g.economy?.owns?.(place.id)) || (place.type === 'fireStation' && car.carId === 'firetruck')) || g.player.seat !== 0)) return false
    this.busy = true; l.frozen = true
    this.tell({ go: id })
    // the door goes up before the car goes in
    if (car && this.fronts?.byId.has(id) && this.fronts.k(id) < 0.7) { this.fronts.open(id, 4.5); await new Promise(r => setTimeout(r, 1300)); if (run !== this.run) return false }
    g.audio?.play('doorBuilding', { volume: 0.8 })
    const [room, kit] = await Promise.all([this._room(place).catch(() => null), loadKit().catch(() => null), hud.fade(true, fade)])
    if (run !== this.run) return false
    if (!room || !kit || !g.player.alive || g.player.vehicle !== car) { this.busy = false; l.frozen = false; hud.fade(false, 0.3); return false }
    this.back = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z }
    if (car) {
      const b = room.head.anchors.garageBay[0]
      room.out([b[0], b[1] + 0.05, b[2]], _v)
      car.place(_v.x, _v.y, _v.z, room.dir(b[3] || 0)); car.speed = 0
      g.player.pos.copy(_v)
    } else {
      // a few steps in, so that the camera has room behind the player
      const s = room.head.spawn, gr = room.grids[0]
      let z = s[2]
      const flat = (q) => { room.out([s[0], s[1] + 0.6, q], _v); const f = g.world.ground(_v.x, _v.z, _v.y, 1.2, {}); return f && Math.abs(f.y - _v.y + 0.6) < 0.08 }
      while (z < 3 && gr.clear(s[0], z, s[0], z + 0.25) && flat(z + 0.45) && !(room.people?.list || []).some(a => { const q = room.local(a.pos, _v); return Math.hypot(q.x - s[0], q.z - z - 0.25) < 0.9 })) z += 0.25
      room.out([s[0], s[1] + 0.03, z], _v); l.teleport(_v.x, _v.y, _v.z, room.dir(s[3] || 0)) }
    this._inside(room, kit)
    if (!car) g.cam.door(g.world, g.player.pos, true)
    this.busy = false; l.frozen = false
    g.events.emit('interiorEntered', { id, type: place.type })
    await new Promise(r => setTimeout(r, 120))
    if (run === this.run) hud.fade(false, fade + 0.1)
    return true
  }

  async exit({ fade = 0.35, bay = false } = {}) {
    const g = this.game, room = this.here, run = this.run, l = g.local
    if (!room || this.busy) return false
    this.busy = true; l.frozen = true
    const car = g.player.vehicle
    g.audio?.play('doorBuilding', { volume: 0.8 })
    await g.ui.hud.fade(true, fade)
    if (run !== this.run) return false
    this.busy = false; l.frozen = false
    if (this.here === room) {
      const place = room.place
      this._outside()
      if (car && g.player.vehicle === car) { this._carOut(car, place); g.player.pos.copy(car.pos) } else if (g.player.alive) { const o = this.outside(place, bay ? 1.6 : 0.95, bay); l.teleport(o.x, o.y, o.z, place.at[3]); g.cam.door(g.world, g.player.pos, false) }
    }
    g.ui.hud.fade(false, fade + 0.1)
    return true
  }

  // through the big door of a fire station
  throughBay(part) {
    const id = this.here?.place.id
    if (!id) return
    this.setPart(id, part, true); this.game.audio?.play('gate', { volume: 0.7 }); this.fronts?.open(id, 5)
    this.later(1.3, () => { if (this.here?.place.id === id) this.exit({ bay: true }) }); this.later(3, () => this.setPart(id, part, false))
  }
  drill() { if (this.game.isHost) this.here?.people?.drill(); else this.tell({ dr: this.here?.place.id }) }

  // where you stand after leaving
  outside(place, far = 0.95, bay = false) {
    const [x, y, z, yaw] = (bay && place.bay) || place.at, px = x + Math.sin(yaw) * far, pz = z + Math.cos(yaw) * far, f = this.game.world.ground(px, pz, y + 1.3, 3.5, _h)
    return { x: px, y: (f ? f.y : y) + 0.04, z: pz, yaw }
  }
  _carOut(v, place) { const o = this.outside(place, v.halfLen + 1.6, true); this.fronts?.open(place.id, 4); v.place(o.x, o.y + 0.1, o.z, o.yaw); v.speed = 0; if (v.vel) v.vel.set(0, 0, 0) }

  // the city goes dark and the room lights up
  _inside(room, kit) {
    const g = this.game, look = (room.show(kit), room.look)
    this.here = room; this.current = room.place; this.moved = false; g.cam.indoor = true
    look.frame = () => { g.lamp.intensity = 0; g.headlamp.intensity = 0; room.light(this.dt || 0.016, g.camera.position, g.player.pos) }
    g.sky.setIndoor(look)
    g.world.group.visible = false; g.water.mesh.visible = false
    this.far = g.camera.far; g.camera.far = 90; g.camera.updateProjectionMatrix()
    this._staff(room)
    this.uses = new Uses(this, room)
    g.audio?.setEnvironment(ENV[room.head.env] || 'interior')
    const s = g._hudState, name = room.place.name
    if (g.ui.hud.setZone) { g.ui.hud.setZone(name); this.zone = () => g.ui.hud.setZone(null) } else { // ui: the HUD has its own override, the rest is for a HUD without it
      let zone = s.zone
      Object.defineProperty(s, 'zone', { configurable: true, enumerable: true, get: () => name, set: (v) => { zone = v } })
      this.zone = () => { delete s.zone; s.zone = zone }
    }
    g.ui.hud.zoneChanged(name)
  }

  // take all of that back; the player has been or will be put somewhere else
  _outside() {
    const room = this.here, g = this.game
    if (!room) return
    this.moved = true
    this.uses?.dispose(); this.uses = null
    this.here = null; this.current = null; this.moved = false; g.cam.indoor = false
    room.hide()
    g.sky.setIndoor(null)
    g.world.group.visible = true; g.water.mesh.visible = true
    g.camera.far = this.far; g.camera.updateProjectionMatrix()
    g.audio?.setEnvironment('street')
    this.zone?.(); this.zone = null
    if (this.on) g.ui.hud.zoneChanged(g._zone)
    g.events.emit('interiorLeft', { id: room.place.id, type: room.place.type })
  }

  // ---- the lift: doors shut, a ride, everybody in the cabin changes storey, doors open ---------------------------
  lift(id, from, to) { this._ride(id, from, to); this.tell({ p: id, l: [from, to] }) }
  _ride(id, from, to) { const r = this.rooms.get(id); if (r && !r.ride) r.ride = { from, to, t: 0, step: 0 } }
  _lifts(r, floor, open) { const s = r.state; for (const p of r.head.parts) if (p.kind === 'lift' && p.floor === floor) { if (open) s.open[p.id] = 1; else delete s.open[p.id] } }
  _riding(r, dt) {
    const q = r.ride, g = this.game, cab = r.head.uses.filter(u => u.kind === 'lift')
    q.t += dt
    if (q.step === 0) {
      q.step = 1
      if (q.from === null) q.t = 2.9; else { this._lifts(r, 0, false); this._lifts(r, 1, false); if (this.here === r) g.audio?.play('doorSlide', { volume: 0.6 }) }
    } else if (q.step === 1 && q.t > 1.1) { q.step = 2; if (this.here === r) g.audio?.play('elevator', { volume: 0.8 }) } else if (q.step === 2 && q.t > 3.4) {
      q.step = 3
      const c = q.from !== null && cab.find(u => u.floor === q.from), d = c && cab.find(u => u.floor === q.to)
      if (d) {
        const dy = d.cabin[1] - c.cabin[1], held = (p) => { const l = r.local(p, _v); return Math.abs(l.x - c.cabin[0]) < 1 && Math.abs(l.z - c.cabin[2]) < 1.05 && Math.abs(l.y - c.cabin[1]) < 1.6 }
        if (this.here === r && held(g.player.pos)) {
          const cam = g.cam
          g.local.teleportKeepCam(g.player.pos.x, g.player.pos.y + dy + 0.02, g.player.pos.z, g.player.yaw)
          cam.followY += dy; cam.lastTarget.y += dy
        }
        for (const p of g.remotePlayers.values()) if (held(p.pos)) { p.pos.y += dy; if (p.net) p.net.p.y += dy }
      }
      this._lifts(r, q.to, true)
      if (this.here === r) { g.audio?.play('phoneClick', { volume: 0.6 }); g.audio?.play('doorSlide', { volume: 0.6 }) }
    } else if (q.step === 3 && q.t > 4.4) r.ride = null
  }

  // an escalator takes the player along
  _carry(dt) {
    const g = this.game, b = g.local.body, r = this.here, l = b.grounded && !g.player.vehicle ? r.local(b.pos, _v) : null, on = l && r.link(l.x, l.y, l.z)
    this.onStairs = !!on
    if (on && r.belt(on, _w)) { b.pos.addScaledVector(_w, dt); g.player.pos.addScaledVector(_w, dt) }
  }

  // ---- people ----------------------------------------------------------------------------------------------------
  say(a, key) {
    const voice = (a.seed || 0) % 5 / 5 + 0.7
    this._speak(a, key, voice)
    this.tell({ y: a.id, k: key, v: +voice.toFixed(2) })
  }
  _speak(a, key, voice) { this.game.systems.get('peds')?.speech?.show(a, key, voice, false) }
  // the one behind the counter turns to you
  call(a) { if (this.game.isHost) { a.inn.met = 0; a.inn.said = -99; this.serving = a.id; this.later(2.5, () => { this.serving = null }) } else this.tell({ call: a.id }) }

  // somebody in the staff walks up to a shut door
  nudge(room, l, tx, tz) {
    for (const d of room.shut) {
      const p = room.part(d.id)
      if (p.kind !== 'door' || p.label === 'cell' || room.isOpen(d.id)) continue
      const q = room.local(d.at, _v), dx = q.x - l.x, dz = q.z - l.z
      if (Math.hypot(dx, dz) < 1.25 && Math.abs(q.y - l.y) < 1.5 && dx * (tx - l.x) + dz * (tz - l.z) > 0) { this.setPart(room.place.id, d.id, true); this.later(4, () => this._shutLater(room.place.id, d.id)) }
    }
  }
  _shutLater(id, part) {
    const r = this.rooms.get(id), d = r?.shut.find(q => q.id === part)
    if (!d || !r.isOpen(part)) return
    for (const l of [this.game.playerList(), r.people?.list || []]) for (const a of l) if (Math.abs(a.pos.y - d.at.y) < 2 && Math.hypot(a.pos.x - d.at.x, a.pos.z - d.at.z) < 1.3) return this.later(2, () => this._shutLater(id, part))
    this.setPart(id, part, false)
  }

  knock(pos) {
    const g = this.game
    g.player.vis.reach?.()
    for (const s of [0, 0.22, 0.44]) this.later(s, () => g.audio?.play('wood', { pos, volume: 0.55 }))
    const run = this.run
    this.later(1.7 + Math.random(), () => {
      if (this.run !== run || !g.player.alive || g.player.pos.distanceTo(pos) > 7) return
      if (Math.random() < 0.6) { g.audio?.play('bark', { pos, kind: 'chat', voice: 0.7 + Math.random() * 0.6, volume: 0.6 }); g.ui.hud.subtitle(t('in.phone.house'), t('in.say.home.' + Math.floor(Math.random() * COUNT.home)), 3.5) } else g.ui.hud.notify(t('in.nobody'), 'info')
    })
  }

  // a body in a chair or a bed, after the character has been posed
  lay(a, kind, up) {
    const r = a.vis.root
    if (kind !== 'lie') { r.position.y += up || 0; return }
    r.quaternion.setFromAxisAngle(UP, a.yaw).multiply(_flat)
    r.position.set(a.pos.x + Math.sin(a.yaw) * 0.95, a.pos.y + 0.13, a.pos.z + Math.cos(a.yaw) * 0.95)
  }

  // ---- net -------------------------------------------------------------------------------------------------------
  onNet(from, m) {
    const g = this.game
    if (m.p) {
      if (!this.byId.has(m.p)) return
      const s = this.state(m.p)
      if (m.o) { if (m.o[1]) s.open[m.o[0]] = 1; else delete s.open[m.o[0]] } else if (m.s) Object.assign(s, m.s); else if (m.l) this._ride(m.p, m.l[0], m.l[1])
      return
    }
    if (m.y) { const a = g.npcs.byId.get(m.y); if (a && !g.isHost) this._speak(a, m.k, m.v); return }
    if (m.call) { const a = g.npcs.byId.get(m.call); if (a?.inn && g.isHost) this.call(a); return }
    if (m.f) { if (m.h !== undefined) this.fronts?.engine(m.f, !!m.h); else if (m.t < 60) this.fronts?.open(m.f, m.t, false); return }
    if (m.ring !== undefined) { const a = g.remotePlayers.get(from); if (g.isHost && a) this.houses.answer(m.ring, a); return }
    if (m.hs) { if (!g.isHost) this.houses.hear(...m.hs); return }
    if (m.hd !== undefined) { const d = this.homes[m.hd]; if (d) g.audio?.play('doorBuilding', { pos: { x: d[0], y: d[1] + 1, z: d[2] }, volume: 0.5 }); return }
    if (m.sc) { if (!g.isHost) this.goods.scan(m.sc[0], m.sc[1]); return }
    if (m.dr) { if (g.isHost) this.rooms.get(m.dr)?.people?.drill(); return }
    if (m.go) { if (g.isHost) this.soon.set(m.go, this.time + 8); return }
    const a = g.remotePlayers.get(from)
    if (!a) return
    if (m.sit !== undefined) { if (m.sit) this.poses.set(from, m.sit); else this.poses.delete(from); g.npcs.setSit(a, m.sit || null) } else if (m.em !== undefined) { a.emote = m.em || null; a._emT = m.em ? this.time + (m.s || 3) : 0 } else if (m.hit) a.vis.punch?.()
  }
  snapshot() { return { s: [...this.states].filter(([, s]) => Object.keys(s.open).length || s.tv || s.song || s.dark.a || s.dark.b), q: [...this.poses] } }
  restore(d) { if (!d) return; for (const [id, s] of d.s) Object.assign(this.state(id), s); for (const [id, k] of d.q) this.poses.set(id, k) }

  // ---- every frame -----------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.on) return
    const g = this.game, me = g.player
    this.dt = dt; this.time += dt
    this.gaits.update(dt)
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.time >= this.timers[i][0]) { const f = this.timers[i][1]; this.timers.splice(i, 1); f() }
    // someone else moved the player: hospital, police, a new round
    if (this.here && !this.busy && !this.here.holds(me.pos)) this._outside()
    this.nearT -= dt
    if (this.nearT <= 0) { this.nearT = 0.4; this._survey() }
    for (const r of this.rooms.values()) {
      if (r.ride) this._riding(r, dt)
      r.update(dt)
      if (r === this.here) exercise(g, r, dt)
    }
    if (this.here?.links.length && !this.busy) this._carry(dt)
    this.uses?.update()
    for (const [id, a] of g.remotePlayers) {
      const kind = this.poses.get(id)
      if (kind) { if (a.sit !== kind) g.npcs.setSit(a, kind); if (kind === 'lie') this.lay(a, 'lie', 0) }
      if (a._emT && this.time > a._emT) { a._emT = 0; a.emote = null }
    }
    this.doors?.update(dt); this.fronts?.update(dt)
    if (g.isHost) this.stations?.update(dt)
  }

  // which rooms must exist, which files may go
  _survey() {
    const g = this.game, me = g.player, now = this.time
    if (!g.isHost) for (const n of g.npcs.list) dressGuest(g, n)
    const need = (this._need ??= new Set()); need.clear()
    if (this.here) need.add(this.here.place.id)
    for (const p of this.list) p.inside = 0
    for (const p of g.playerList()) { const q = this.placeAt(p.pos); if (q) { q.inside++; if (g.isHost) need.add(q.id) } }
    if (g.isHost) for (const id of g.police?.indoors?.busy || []) need.add(id)   // officers still in there
    for (const [id, until] of this.soon) if (now > until) this.soon.delete(id); else need.add(id)
    for (const id of need) { const r = this.rooms.get(id); if (r) { r.idle = 0; if (r.people || g.isHost) { this._staff(r); r.people.list = r.people.list.filter(a => a.alive && g.npcs.byId.has(a.id)) } } else this._room(this.byId.get(id)).catch(() => {}) }
    for (const r of [...this.rooms.values()]) { this.used.set(this._key(r.place), now + 12); if (!need.has(r.place.id) && !this.busy && ++r.idle > 8) this._drop(r) }
    // a garage knows its owner
    if (!this.current && this.fronts) for (const f of this.fronts.list) if (f.kind === 'garage' && f.show && g.economy?.owns?.(f.id)) {
      const d = Math.hypot(f.at[0] - me.pos.x, f.at[2] - me.pos.z)
      if (d < (me.vehicle ? 15 : 7) && Math.abs(me.pos.y - f.at[1]) < 4) this.fronts.open(f.id, 2.5)
    }
    // about to walk in: have it ready
    if (!this.current) { const p = this.nearest(me.pos, 13); if (p) { this.keepKit = now + 40; loadKit().catch(() => {}); this._file(p).catch(() => {}) } } else this.keepKit = now + 40
    if (this.busy) return
    for (const [type, until] of this.used) if (now > until) { this.used.delete(type); forget(type) }
    if (this.keepKit && now > this.keepKit && !this.rooms.size) { this.keepKit = 0; dropKit() }
    // a seat is repeated now and then for players who joined later
    if ((this.sitT -= 0.4) <= 0 && this.uses?.seat) { this.sitT = 5; this.tell({ sit: this.uses.seat.kind }) }
  }
  nearest(pos, r) { let best = null, bd = r; for (const p of this.list) { const d = Math.hypot(p.at[0] - pos.x, p.at[2] - pos.z); if (d < bd && Math.abs(p.at[1] - pos.y) < 8) { bd = d; best = p } } return best }
}
const UP = new THREE.Vector3(0, 1, 0)
