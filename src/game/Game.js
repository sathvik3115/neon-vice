import * as THREE from 'three'
import { Surfaces } from '../world/materials/Surfaces.js' // gfx: surfaces
import { Stage } from '../core/Stage.js' // gfx: staged moments, level changes
import { World, SURF } from '../world/World.js'
import { Sky } from '../world/Sky.js'
import { Water } from '../world/Water.js'
import { Nav, MASK } from '../world/Nav.js'
import { Renderer, pickQuality } from '../core/Renderer.js'
import { markDown } from '../core/benchmark.js'
import { loadCarCatalog } from '../vehicles/CarModels.js'
import { randomLook } from '../chars/Humanoid.js'
import { Actor } from './Actor.js'
import { LocalPlayer } from './Player.js'
import { CameraRig } from './CameraRig.js'
import { FX } from './FX.js'
import { Vehicles } from './Vehicles.js'
import { NPCs } from './NPCs.js'
import { Pickups } from './Pickups.js'
import { Figures } from './Figures.js'
import { bodies } from '../core/bodies.js'
import { Wanted } from './Wanted.js'
import { WEAPONS, rayCapsule, rayBox } from './Weapons.js'
import { createMission, MISSIONS, MODES } from './Missions.js'
import { hashSeed } from '../chars/looks.js'
import { struck, harm, girth, PERSON } from '../physics/people.js'
import { pushOut, onTop } from './move/cars.js'
import { contacts } from '../physics/contacts.js'
import { ofSurface } from '../physics/materials.js'
import { BASES, fetchAsset } from '../core/assets.js'
import { CAR_SCALE, CHAR_SCALE } from './Scale.js'
import { characterLook } from '../chars/presets.js'
import { prepareCarLods } from '../vehicles/CarLOD.js'
import { Emitter, Interactions, Modal, SaveStore } from './Ext.js'
import { Systems } from './Systems.js'
import { addStrings, say, t as tr } from '../ui/i18n.js'

addStrings('en', { 'hud.wantedLost': 'Wanted level lost' })
addStrings('nl', { 'hud.wantedLost': 'Je wordt niet meer gezocht' })

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion()
const _hit = {}
const _trace = { dist: 0, actor: null, zone: null, vehicle: null, world: false, normal: new THREE.Vector3(), surf: 0 }
const MENU_SPOTS = [[690, 1010, 60], [-230, 190, 70], [-250, -1250, 120], [620, -600, 60]]

// the next one, from number i on, that stands within r metres of (x, z)
function beside(at, n, i, x, z, r) {
  for (; i < n; i++) { const dx = at[i * 2] - x, dz = at[i * 2 + 1] - z; if (dx * dx + dz * dz <= r * r) return i }
  return -1
}

export class Game {
  constructor({ canvas, ui, input, audio = null }) {
    this.canvas = canvas
    this.ui = ui
    this.input = input
    this.audio = audio
    this.state = 'boot'
    this.time = 0
    this.net = null
    this.mission = null
    this.carControl = { throttle: 0, steer: 0, handbrake: false }
    this.remotePlayers = new Map()
    this._players = []
    this._targets = []
    this._hudState = { weapon: { id: '', name: '', clip: 0, reserve: 0 }, objective: null, teams: null }
    this._zone = ''
    this._menuT = 0
    this._last = performance.now()
    this.pedDensity = 1
    this.zoom = 1 // squared: how much the view is narrowed
    this.debug = {}
    this.events = new Emitter()
    this.interact = new Interactions(this)
    this.modal = new Modal(this)
    this.save = new SaveStore()
    this.blipSources = new Set()
  }

  get isHost() { return !this.net || this.net.isHost }

  async init(onProgress = () => {}) {
    const ui = this.ui
    this.quality = pickQuality(ui.settings.get('quality'))
    this.renderer = new Renderer(this.canvas, this.quality)
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(ui.settings.get('fov') || 70, innerWidth / innerHeight, 0.12, 2600)
    this.renderer.onResize = () => { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix() }
    this.cam = new CameraRig(this.camera)
    this.applySettings()
    // still slow at the lowest resolution: drop the expensive extras
    this.renderer.onStruggle = () => {
      if (ui.settings.get('quality') === 'auto') markDown()
      this.sky.sun.castShadow = false
      if (this.renderer.bloom) this.renderer.bloom.enabled = false
      this.quality = { ...this.quality, peds: Math.ceil(this.quality.peds * 0.6), cars: Math.ceil(this.quality.cars * 0.7) }
      this.world.loadRadius = Math.max(320, this.world.loadRadius * 0.8)
      this.world.unloadRadius = this.world.loadRadius + 150
      this.sky.setFog(this.world.loadRadius * 0.28, this.world.loadRadius * 0.98)
    }
    this.sky = new Sky(this.scene, this.renderer.three, { shadows: this.quality.shadows })
    this.renderer.noise = this.sky.noise // gfx: the one set of soft noise, there before anything that uses it
    this.water = new Water(this.scene, this.sky)
    this.fx = new FX(this.scene, this) // gfx: particles look at weather, vehicles and places
    // a soft pool of light that follows the action after dark, and headlights for the player's car
    this.lamp = new THREE.PointLight(0xffc890, 0, 34, 1.4)
    this.scene.add(this.lamp)
    this.headlamp = new THREE.SpotLight(0xfff2d0, 0, 70, 0.55, 0.5, 1.2)
    this.scene.add(this.headlamp, this.headlamp.target)
    this.world = new World(this.scene, { lowTextures: this.quality.loTex, workers: Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 2)) })
    this.world.loadRadius = Math.min(this.quality.load, 240)
    this.world.unloadRadius = this.world.loadRadius + 150
    this.world.maxAnisotropy = this.quality.aniso
    if (this.quality.shadows) { this.world.castShadows = true; this.renderer.shadowOnly(this.world.batches.shade) }
    this.sky.setFog(this.quality.load * 0.28, this.quality.load * 0.98)
    this.surfaces = new Surfaces(this); this.mirror = this.surfaces.mirror // gfx: surfaces
    this.stage = new Stage(this) // gfx: staged moments, level changes
    onProgress(0.1)
    const manifest = await this.world.init()
    this.manifest = manifest
    onProgress(0.4)
    this.nav = new Nav()
    await this.nav.init(this.world.baseUrl, manifest.nav, manifest.v)
    // cars are not needed to start walking: fetch them behind the scenes
    this.carsReady = false
    this._carWaiters = []
    const carsIn = () => { if (this.carsReady) return; this.carsReady = true; for (const f of this._carWaiters.splice(0)) f(); prepareCarLods().catch((e) => console.warn('[car lod]', e)) }
    const cars = (i, restart = false) => loadCarCatalog(BASES[i] + 'cars/', { restart, scale: CAR_SCALE }).then(carsIn).catch((e) => { if (i + 1 < BASES.length) return cars(i + 1); console.warn('[cars]', e.message) })
    cars(0)
    // a mirror that stalls rather than fails still must not block the cars
    if (BASES.length > 1) setTimeout(() => { if (!this.carsReady) cars(BASES.length - 1, true) }, 20000)
    onProgress(0.9)
    fetchAsset(this.world.baseUrl + manifest.map.file + '?v=' + manifest.v, { as: 'blob' })
      .then((b) => ui.minimap.setMap(URL.createObjectURL(b), { minX: manifest.map.minX, minZ: manifest.map.minZ, maxX: manifest.map.maxX, maxZ: manifest.map.maxZ }))
      .catch((e) => console.warn('[map]', e.message))
    this.vehicles = new Vehicles(this)
    this.npcs = new NPCs(this)
    this.pickups = new Pickups(this)
    this.figures = new Figures(this)
    this.wanted = new Wanted(this)
    this.systems = new Systems(this)
    this.systems.init()
    this.state = 'menu'
    this._focus = new THREE.Vector3(...this._menuSpot(0))
    this.renderer.around = this._focus // gfx: focus() is the lens now
    onProgress(1)
    requestAnimationFrame(() => this._frame())
  }

  // run now if the car models are in, otherwise as soon as they arrive
  whenCars(fn) { if (this.carsReady) fn(); else this._carWaiters.push(fn) }

  applySettings() {
    if (!this.cam) return
    const s = this.ui.settings
    this.renderer.applySettings(s); this.stage?.level(s.get('quality')) // gfx: effects, glow, film look, level
    this.cam.sens = 0.0023 * (s.get('sensitivity') || 1)
    this.cam.invertY = !!s.get('invertY')
    // the setting is a horizontal angle at 4:3, as in Vice City; three.js wants the vertical one
    this.cam.baseFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad((s.get('fov') || 70) / 2)) * 0.75))
    this.audio?.setVolumes?.({ master: s.get('master'), sfx: s.get('sfx'), music: s.get('music'), voice: s.get('voice') /* voice */ })
  }

  _menuSpot(i) { const s = MENU_SPOTS[i % MENU_SPOTS.length]; return [s[0], s[2], s[1]] }

  // ---- match lifecycle -------------------------------------------------------
  async start({ mode = 'coop', missionId = 'freeroam', net = null, name = 'Player', team = 1, hour = 16.5, roster = null, character = null }) {
    this.stopMatch()
    this.net = net
    this.mode = mode
    this.state = 'loading'
    bodies.background = true
    this.world.loadRadius = this.quality.load
    this.world.unloadRadius = this.quality.load + 150
    this.world.hiRes = true
    this.sky.hour = hour
    this.ui.showScreen('loading')
    this.ui.setLoading(0, '')
    const id = net?.id ?? 'local'
    this.character = character
    this.player = new Actor(this, { id, kind: 'player', look: character ? characterLook(character) : randomLook(hashSeed(name + id), 'player'), team: mode === 'rivals' ? team : 1, name })
    this.player.wanted = 0
    this.player.kills = 0; this.player.deaths = 0
    this.local = new LocalPlayer(this, this.player)
    this.mission = createMission(this, missionId, mode)
    this.local.giveLoadout(this.mission.loadout || ['pistol'])
    this.wanted.enabled = this.mission.police !== false
    this.pedDensity = this.mission.pedDensity ?? 1
    this.systems.start({ mode, missionId })
    net?.attach(this)
    const sp = this.mission.spawnFor(this.player)
    this.local.teleport(sp.x, sp.y + 0.3, sp.z, sp.yaw || 0)
    this._focus.copy(this.player.pos)
    if (this.isHost) this.mission.start()
    // wait for the ground under the spawn
    const t0 = performance.now()
    await new Promise((resolve) => {
      const tick = () => {
        const p = this.world.progress(sp.x, sp.z, 115)
        this.ui.setLoading(p, this.mission.def.name)
        if ((this.world.ready(sp.x, sp.z, 60) && p > 0.7) || performance.now() - t0 > 90000) resolve()
        else setTimeout(tick, 120)
      }
      tick()
    })
    const g = this.world.ground(sp.x, sp.z, sp.y + 30, 80)
    if (g) this.local.teleport(sp.x, g.y + 0.05, sp.z, sp.yaw || 0)
    // what can be put up behind the loading screen need not cost frames later: systems say when they are done
    const by = performance.now() + 1500
    for (const s of this.systems.list) if (s.settle) try { while (!s.settle() && performance.now() < by) this._begun = performance.now() } catch (e) { console.warn('[system]', s.id, 'settle', e) }
    await this.renderer.warm(this.scene, this.camera, [...this.vehicles.warm(), ...this.surfaces.warm() /* gfx: surfaces */, ...this.systems.list.flatMap((s) => s.warm?.() || [])])
    this.state = 'playing'
    this.events.emit('matchStart', { mode, missionId })
    this.ui.showScreen('game')
    this.ui.hud.setCrosshair(true)
    this.ui.hud.banner(this.mission.def.name, this.mission.def.tagline || '', 'mission')
    this.audio?.play('missionStart')
    this.input.enabled = true
    this.input.requestLock()
  }

  stopMatch() {
    if (this.player) {
      this.events.emit('matchStop')
      this.systems.stop()
      this.interact.clear()
      if (this.modal.isOpen) this.modal.close()
      this.vehicles.clear(); this.npcs.clear(); this.pickups.clear()
      this.mission?.dispose?.()
      for (const p of this.remotePlayers.values()) p.dispose()
      this.remotePlayers.clear()
      this.player.dispose()
      this.player = null; this.local = null; this.mission = null
      this.wanted.heat.clear()
    }
    this.audio?.stopAll?.()
    this.figures.clear()
    bodies.background = false
    this.renderer.hurt = 0
    this.state = 'menu'
    this.world.hiRes = false
    this.world.loadRadius = Math.min(this.quality.load, 240)
    this.world.unloadRadius = this.world.loadRadius + 150
  }

  toMenu() {
    this.net?.close()
    this.net = null
    this.stopMatch()
    this.input.exitLock()
    this.ui.showScreen('menu')
  }

  endMatch(result) {
    if (this.state !== 'playing') return
    this.state = 'ended'
    this.net?.broadcast({ t: 'end', r: result })
    this._showResults(result)
  }

  _showResults(r) {
    this.state = 'ended'
    this.input.exitLock()
    const mine = this.player?.team
    const won = r.winnerTeam ? r.winnerTeam === mine : r.passed
    this.ui.hud.banner(say(r.titleKey, r.title), say(r.subtitleKey, r.subtitle), /* ui: in this player's language */ r.winnerTeam ? (won ? 'win' : 'lose') : (r.passed ? 'passed' : 'failed'))
    this.audio?.play(won ? 'missionPassed' : 'missionFailed')
    setTimeout(() => {
      if (this.state !== 'ended') return
      this.ui.showResults({ title: r.title, subtitle: r.subtitle, titleKey: r.titleKey, subtitleKey: r.subtitleKey, winnerTeam: r.winnerTeam || null, rows: this.scoreRows(), stats: r.stats || [] })
    }, 3200)
  }

  // ---- queries ------------------------------------------------------------------
  playerList() {
    const l = this._players
    l.length = 0
    if (this.player) l.push(this.player)
    for (const p of this.remotePlayers.values()) l.push(p)
    return l
  }

  targets() {
    const l = this._targets, npcs = this.npcs.list
    l.length = 0
    if (this.player) l.push(this.player)
    if (this.remotePlayers.size) for (const p of this.remotePlayers.values()) l.push(p)
    for (let i = 0; i < npcs.length; i++) l.push(npcs[i])
    return l
  }

  actorById(id) {
    if (this.player?.id === id) return this.player
    return this.remotePlayers.get(id) || this.npcs.byId.get(id) || null
  }

  canHurt(by, target) {
    if (by === target) return false
    if (by.team && target.team && by.team === target.team) return !!this.mission?.friendlyFire
    return true
  }

  scoreRows() {
    return this.playerList().map(p => ({ id: p.id, name: p.name || 'Player', team: p.team || 1, kills: p.kills || 0, deaths: p.deaths || 0, alive: p.alive, ping: p.ping || 0, isLocal: p === this.player }))
      .concat(this.npcs.list.filter(n => n.bot).map(n => ({ id: n.id, name: n.name || 'Bot', team: n.team || 2, kills: n.kills || 0, deaths: n.alive ? 0 : 1, alive: n.alive, ping: 0, isLocal: false })))
  }

  // ---- combat -------------------------------------------------------------------
  traceShot(start, dir, range, shooter) {
    const r = _trace
    r.actor = null; r.vehicle = null; r.world = false; r.zone = null
    const w = this.world.raycast(start, dir, range, _hit)
    r.dist = w ? w.distance : range
    if (w) { r.world = true; r.normal.copy(w.normal); r.surf = w.surf }
    for (const t of this.targets()) {
      if (t === shooter || !t.alive || !t.vis.root.visible) continue
      _a.set(t.pos.x - start.x, t.pos.y + 1 - start.y, t.pos.z - start.z)
      const along = _a.dot(dir)
      if (along < -1 || along > r.dist + 1) continue
      if (_a.lengthSq() - along * along > 2.6) continue
      if (t.vehicle) continue
      for (const c of t.vis.hitCapsules()) {
        const d = rayCapsule(start, dir, c.a, c.b, c.r, r.dist)
        if (d >= 0 && d < r.dist) { r.dist = d; r.actor = t; r.zone = c.name; r.world = false; r.vehicle = null }
      }
    }
    for (const v of this.vehicles.list) {
      _a.subVectors(v.pos, start)
      const along = _a.dot(dir)
      if (along < -4 || along > r.dist + 4) continue
      _b.set(0, v.def.height / 2, 0).applyQuaternion(v.quat).add(v.pos)
      const d = rayBox(start, dir, _b, v.quat, v.def.width / 2, v.def.height / 2, v.halfLen, r.dist)
      if (d >= 0 && d < r.dist) { r.dist = d; r.vehicle = v; r.actor = null; r.world = false }
    }
    return r
  }

  hurt(target, amount, { by = null, dir = null, zone = 'torso', weapon = null } = {}) {
    if (!target.alive) return
    if (target === this.player) { this.hurtLocal(amount, by, dir, zone, weapon); return }
    if (target.isPlayer) {
      if (dir) target.vis.hit(_d.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -target.yaw))
      this.net?.send({ t: 'hit', to: target.id, d: Math.round(amount * 10) / 10, z: zone, dir: dir ? dir.toArray() : null, by: by?.id ?? null, w: weapon })
      return
    }
    if (this.isHost) this._hurtNpc(target, amount, by, dir, zone, weapon)
    else {
      if (dir) target.vis.hit(_d.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -target.yaw))
      this.net.send({ t: 'nhit', id: target.id, d: Math.round(amount * 10) / 10, z: zone, dir: dir ? dir.toArray() : null, w: weapon })
    }
  }

  _hurtNpc(npc, amount, by, dir, zone, weapon) {
    if (!npc.alive) return
    const died = npc.damage(amount, by, dir, zone)
    const ai = npc.ai
    if (npc.kind === 'ped') {
      ai.fleeT = 8
      if (by) ai.heading = Math.atan2(npc.pos.x - by.pos.x, npc.pos.z - by.pos.z)
      if (by?.isPlayer) this.wanted.crime(by, died ? 3 : 1)
    } else {
      ai.alertT = 8
      if (by && this.npcs.hostileTo(npc, by) || (by && npc.kind === 'enemy')) { ai.state = 'combat'; ai.seen = this.time; ai.lastSeen.copy(by.pos); this.npcs._alertGroup(npc) }
      if (npc.kind === 'cop' && by?.isPlayer) this.wanted.crime(by, died ? 6 : 2)
    }
    this.events.emit('npcHurt', { npc, by, amount, weapon, died })
    if (died) this._npcKilled(npc, by, weapon)
  }

  _npcKilled(npc, by, weapon) {
    this.audio?.play('death', { pos: npc.pos })
    if (by) by.kills = (by.kills || 0) + (npc.kind === 'ped' ? 0 : 1)
    if (npc.kind !== 'ped') {
      const r = Math.random()
      const kind = r < 0.3 ? 'ammo' : r < 0.45 ? 'health' : r < 0.6 && npc.weapon && npc.weapon !== 'pistol' ? 'weapon:' + npc.weapon : 'cash'
      this.pickups.add(kind, npc.pos.x, npc.pos.y, npc.pos.z, { ttl: 40, value: kind === 'cash' ? 40 + Math.floor(Math.random() * 110) : undefined })
    } else if (Math.random() < 0.5) this.pickups.add('cash', npc.pos.x, npc.pos.y, npc.pos.z, { ttl: 30, value: 10 + Math.floor(Math.random() * 60) })
    if (npc.bot || npc.kind === 'cop' || npc.group) this._feed(by, npc, weapon)
    this.events.emit('npcKilled', { npc, by, weapon })
    this.net?.broadcast({ t: 'ndead', id: npc.id, by: by?.id ?? null })
    this.mission?.onNpcKilled(npc, by)
  }

  _feed(by, victim, weapon) {
    const k = { killer: by ? (by.name || this._label(by)) : '', victim: victim.name || this._label(victim), weapon: weapon || '', killerTeam: by?.team || 0, victimTeam: victim.team || 0 }
    this.ui.hud.killfeed(k)
    this.net?.broadcast({ t: 'feed', k })
  }

  _label(a) { return a.kind === 'cop' ? 'Officer' : a.kind === 'ped' ? 'Civilian' : a.bot ? 'Bot' : a.isPlayer ? 'Player' : 'Gangster' }

  hurtLocal(amount, by, dir, zone = 'torso', cause = null) {
    const a = this.player
    if (!a?.alive || this.state !== 'playing') return
    if (this.debug.god) return
    const died = a.damage(amount, by, dir, zone)
    this.renderer.hurt = Math.min(1, this.renderer.hurt + amount / 45)
    this.cam.shake = Math.max(this.cam.shake, 0.05)
    if (by && by.pos) {
      const ang = Math.atan2(by.pos.x - a.pos.x, by.pos.z - a.pos.z) - this.cam.viewYaw
      this.ui.hud.damageFrom(-ang)
    }
    this.audio?.play('hurt')
    this.events.emit('playerHurt', { actor: a, by, amount, zone, cause, died })
    if (died) this._localDeath(by, cause)
  }

  _localDeath(by, cause) {
    const a = this.player
    a.deaths = (a.deaths || 0) + 1
    this.local.deaths++
    this.audio?.play('death')
    if (this.isHost) this.wanted.clear(a)
    if (this.isHost) this.mission.playerDied(a)
    const info = this.mission.onPlayerDeath(a, by) || {}
    const respawnIn = info.respawnIn === undefined ? 6 : info.respawnIn
    this.local.eliminated = respawnIn === null
    this.ui.hud.banner(respawnIn === null ? 'ELIMINATED' : 'WASTED', '', 'wasted')
    this.ui.showDeath({ killer: by ? (by.name || this._label(by)) : null, respawnIn })
    this.input.exitLock()
    this._respawnAt = respawnIn === null ? Infinity : this.time + respawnIn + 4
    if (by?.isPlayer || by?.bot) this._feed(by, a, cause)
    this.net?.send({ t: 'died', by: by?.id ?? null, w: cause })
    this.local.cash = Math.max(0, this.local.cash - 100)
    this.events.emit('playerDied', { actor: a, by, cause })
  }

  respawn() {
    const a = this.player
    if (!a || a.alive || this.local.eliminated || this.state !== 'playing') return
    const sp = this.mission.spawnFor(a, true)
    a.revive(100)
    a.armor = 0
    this.local.teleport(sp.x, sp.y + 0.4, sp.z, sp.yaw || 0)
    this._respawnAt = Infinity
    this.renderer.hurt = 0
    this.ui.hideDeath()
    this.input.requestLock()
    if (!this.local.inv.has('pistol')) this.local.inv.give('pistol')
    this.net?.send({ t: 'respawn' })
    this.events.emit('playerRespawn', { actor: a })
  }

  hurtVehicle(v, amount, by) {
    const me = this.net?.id ?? null
    if (v.owner === me || (v.owner === null && this.isHost)) { v.damage(amount, by); v.active = true; v.idle = 0 } else this.net?.send({ t: 'vhit', id: v.id, d: amount })
  }

  onLocalShot(from, to, w) {
    this.events.emit('shot', { by: this.player, from, to, weapon: w })
    if (this.isHost) this.npcs.makeNoise(from.x, from.z, this.player)
    this.net?.send({ t: 'shot', f: from.toArray().map(n => +n.toFixed(2)), e: to.toArray().map(n => +n.toFixed(2)), w: w.id })
  }

  npcShoot(npc, target, hit, w) {
    npc.playFire()
    npc.vis.muzzleWorld(_a)
    target.chestPos(_b)
    if (!hit) _b.set(_b.x + (Math.random() - 0.5) * 2.4, _b.y + (Math.random() - 0.3) * 1.6, _b.z + (Math.random() - 0.5) * 2.4)
    this.fx.muzzle(_a)
    this.fx.tracer(_a, _b)
    this.audio?.play(w.sound, { pos: _a, volume: 0.8 })
    this.net?.broadcast({ t: 'nshot', id: npc.id, e: _b.toArray().map(n => +n.toFixed(2)), w: w.id })
    this.npcs.makeNoise(npc.pos.x, npc.pos.z, npc)
    if (!hit) return
    _d.subVectors(_b, _a).normalize()
    const zone = Math.random() < 0.08 ? 'head' : Math.random() < 0.25 ? 'legs' : 'torso'
    let dmg = w.dmg * (w.pellets ? 3.2 : 1) * 0.5
    if (target.vehicle) { this.hurtVehicle(target.vehicle, dmg, npc); dmg *= 0.35 }
    if (target === this.player) this.hurtLocal(dmg, npc, _d, zone, w.id)
    else if (target.isPlayer) this.net?.send({ t: 'hit', to: target.id, d: dmg, z: zone, dir: _d.toArray(), by: npc.id, w: w.id })
    else this._hurtNpc(target, dmg, npc, _d, zone, w.id)
  }

  onVehicleImpact(v, point, normal, impact) {
    this.events.emit('vehicleImpact', { vehicle: v, point, normal, impact })
    this.fx.spark(point, normal)
    if (v.driver === this.player) this.cam.shake = Math.max(this.cam.shake, Math.min(0.5, impact * 0.025))
    if (this.isHost) this.npcs.makeNoise(point.x, point.z, v.driver)
  }

  onVehicleExploded(v) {
    _a.copy(v.pos).y += 0.8
    this.fx.explosion(_a)
    this.audio?.play('explosion', { pos: _a })
    this.cam.shake = Math.max(this.cam.shake, 0.5 * Math.max(0, 1 - this.camera.position.distanceTo(_a) / 60))
    this.net?.broadcast({ t: 'vexp', id: v.id })
    for (const t of this.targets()) {
      if (!t.alive) continue
      const d = t.pos.distanceTo(v.pos)
      if (t.vehicle === v) { if (t === this.player) this.hurtLocal(999, v.lastHitBy, null, 'torso', 'explosion'); else if (!t.isPlayer && this.isHost) this._hurtNpc(t, 999, v.lastHitBy, null, 'torso', 'explosion'); continue }
      if (d > 8) continue
      const dmg = 140 * (1 - d / 8)
      _d.subVectors(t.pos, v.pos).normalize()
      if (t === this.player) this.hurtLocal(dmg, v.lastHitBy, _d, 'torso', 'explosion')
      else if (!t.isPlayer && this.isHost) this._hurtNpc(t, dmg, v.lastHitBy, _d, 'torso', 'explosion')
    }
    this.mission?.onVehicleDestroyed?.(v)
    this.events.emit('vehicleExploded', { vehicle: v })
  }

  onEnterVehicle(v) { this.events.emit('vehicleEnter', { actor: this.player, vehicle: v, seat: this.player.seat }) }
  onExitVehicle(v) { this.events.emit('vehicleExit', { actor: this.player, vehicle: v }) }

  // money
  addCash(n, silent = false) { this.local.cash = Math.max(0, this.local.cash + n); if (!silent && n) this.ui.hud.notify((n > 0 ? '+$' : '-$') + Math.abs(n), n > 0 ? 'ok' : 'warn'); this.events.emit('cash', { amount: n, total: this.local.cash }) }
  spend(n) { if (this.local.cash < n) return false; this.addCash(-n); return true }

  // feature systems talk to their copies on other machines through this
  sysSend(id, msg, to = null) { if (!this.net) return; if (to) this.net.send({ t: 'sys', s: id, m: msg, to }); else this.net.broadcast({ t: 'sys', s: id, m: msg }) }

  _vehHud(car) {
    const o = this._vh || (this._vh = {})
    o.health = Math.max(0, car.hp / 1000)
    o.fuel = car.fuel ?? null
    o.temp = car.temp || 0 // engine heat, 1 = boiling
    o.gear = car.gear ?? (car.speed < -0.5 ? -1 : null)
    o.lights = this.sky.night > 0.3 ? true : null
    o.siren = car.beacon ? !!car.sirenOn : null
    return o
  }

  onVehicleSunk(v) { this.fx.splash(_a.set(v.pos.x, 0, v.pos.z)); this.audio?.play('splash', { pos: v.pos }) }

  onPickupTaken(p, actor) {
    this.mission?.onPickupTaken(p, actor)
    this.events.emit('pickupTaken', { pickup: p, actor })
    if (actor === this.player) this._grant(p.kind, p.value)
  }

  _grant(kind, value) {
    const l = this.local, a = this.player, hud = this.ui.hud
    if (kind.startsWith('weapon:')) { const id = kind.slice(7); l.inv.give(id, Number.isFinite(value) ? value : undefined); /* ui: a dropped weapon keeps its own ammunition */ l.inv.select(id); hud.notify(weaponName(id), 'ok') }
    else if (kind === 'health') a.hp = Math.min(a.maxHp, a.hp + 60)
    else if (kind === 'armor') a.armor = 100
    else if (kind === 'ammo') l.inv.addAmmo(0.5)
    else if (kind === 'cash') { l.cash += value || 50; hud.notify('+$' + (value || 50), 'ok') }
    this.audio?.play(kind === 'cash' ? 'cash' : 'pickup')
  }

  onWantedChanged(actor, now, before) {
    this.events.emit('wantedChanged', { actor, now, before })
    if (actor === this.player) { if (now > before) this.audio?.play('siren'); if (!now && before && !(actor.busted > this.time)) this.ui.hud.notify(tr('hud.wantedLost'), 'ok') }
    else this.net?.send({ t: 'wanted', to: actor.id, s: now })
  }

  // host: an NPC goes limp under an impulse and gets up again if it survived
  // impulse: change of speed in m/s; point: where the blow landed, if known
  knockDown(npc, impulse, point) {
    const vis = npc.vis
    if (!vis.ragdoll || vis.ragdollActive) return
    if (npc.alive) { vis.ragdoll({ impulse, point }); npc.downT = this.time + 2.2 + Math.random() * 1.5 }
    this.sysSend('core', { k: 'down', id: npc.id, i: [impulse.x, impulse.y, impulse.z].map(n => +n.toFixed(1)) })
  }

  // how hard and which way a vehicle hits somebody standing at local place l; the way goes to _d in the world
  _blow(v, t, l) {
    _q.copy(v.quat).invert()
    _c.copy(v.vel).applyQuaternion(_q); _b.copy(t === this.player ? this.local.body.vel : t.vel).applyQuaternion(_q)
    const r = struck(v.def.mass || 1400, girth(v) / 2, v.halfLen, l.x, l.z, _c.x, _c.z, _b.x, _b.z)
    _d.set(r.x, 0, r.z).applyQuaternion(v.quat).setY(0).normalize()
    return r
  }

  // cars run people over; the car's simulator decides
  _carsVsActors() {
    const me = this.net?.id ?? null, all = this.targets(), n = all.length, cars = this.vehicles.list
    if (!this._at || this._at.length < n * 2) this._at = new Float64Array(n * 2 + 64)
    const at = this._at
    for (let i = 0; i < n; i++) { const t = all[i], on = t.alive && !t.vehicle; at[i * 2] = on ? t.pos.x : NaN; at[i * 2 + 1] = t.pos.z }
    for (let c = 0; c < cars.length; c++) {
      const v = cars[c]
      for (let i = beside(at, n, 0, v.pos.x, v.pos.z, v.halfLen + 1.5); i >= 0; i = beside(at, n, i + 1, v.pos.x, v.pos.z, v.halfLen + 1.5)) {
        const t = all[i]
        if (!t?.alive || t.vehicle) continue
        const mine = v.owner === me || (v.owner === null && this.isHost), sp = v.vel.length()
        _a.set(t.pos.x, t.pos.y + 0.6, t.pos.z)
        const l = v.contains(_a, 0.32)
        if (!l || Math.abs(l.x) > girth(v) / 2 + 0.32 || onTop(v, t.pos)) continue
        // whoever simulates the car takes the health, the host lets residents fall whoever drives
        const blow = (mine || this.isHost && !t.isPlayer) && sp > 1 && (t !== this.player || v.driver !== this.player) && !(t.hitByCarT > this.time) ? this._blow(v, t, l) : null
        if (blow?.degree) {
          t.hitByCarT = this.time + 0.8
          // by the change of speed: a shove, a fall, thrown; only a fast one kills. Players are tougher than pedestrians.
          const dmg = harm(blow.dv, t.isPlayer)
          if (mine && dmg > 0 && (this.canHurt(v.driver || t, t) || !v.driver)) this.hurt(t, dmg, { by: v.driver, dir: _d, zone: 'torso', weapon: 'car' })
          // the vehicle itself takes the legs away and carries them off (Ragdoll._car); this only starts the fall
          if (blow.degree > 1) {
            _c.copy(_d).multiplyScalar(Math.min(2, blow.dv * 0.12)); _c.y = 0.2
            if (t === this.player) { if (t.alive && !this.local.mover?.scripted) this.local.mover?.ragdoll?.(_c) }
            else if (!t.isPlayer && this.isHost) { _c.add(t.vel); this.knockDown(t, _c) }
          } else if (t === this.player) this.local.mover?.stagger?.(_d, 0.45)
          else if (!t.isPlayer && t.alive) t.vis.stagger?.(_c.copy(_d).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -t.yaw))
          this.events.emit('personHit', { actor: t, vehicle: v, speed: blow.dv }) // nv-audio: heard by who and how fast
        }
        if ((t === this.player || (this.isHost && !t.isPlayer)) && !t.vis.ragdollActive) {
          // out of the bodywork the short way (move/cars.js)
          if (t === this.player) pushOut(v, this.local.body.pos, this.local.body.vel); else pushOut(v, t.pos, null)
        }
      }
    }
  }

  // ---- frame --------------------------------------------------------------------
  // Is there room in this frame for a job that could as well be done in the next one? Nobody waits longer than `patience` frames.
  room(job, patience = 6) {
    const w = this._waits || (this._waits = {}), n = w[job] || 0
    if (n < patience && performance.now() - this._begun > 4) { w[job] = n + 1; return false }
    w[job] = 0
    return true
  }

  // `now` is the moment this picture is made for: steadier than the clock at the time the browser gets round to it
  _frame(now = performance.now()) {
    requestAnimationFrame((t) => this._frame(t))
    this._begun = performance.now()
    const dt = Math.min(0.05, Math.max(0.001, (now - this._last) / 1000)) * (this.net ? 1 : this.timeScale || 1) // ui: the weapon wheel slows a solo game
    this._last = now
    this.time += dt
    const ui = this.ui
    const input = this.input.poll()

    if (this.state === 'playing' || this.state === 'ended') {
      const paused = ui.screen === 'pause'
      if (input.pressed.has('pause')) {
        if (this.modal.isOpen) this.modal.close()
        else if (!ui.handleBack()) {
          if (paused) { ui.showScreen('game'); this.input.requestLock() } else if (this.state === 'playing') { ui.showScreen('pause'); this.input.exitLock() }
        }
      }
      if (input.pressed.has('map')) ui.bigMap.toggle()
      if (input.pressed.has('chat') && this.net) { if (!ui.hud.chatOpen) ui.hud.openChat?.(); this.input.exitLock() }
      if (input.scores) ui.scoreboard.set(this.scoreRows()), ui.scoreboard.show(); else if (this._scores) ui.scoreboard.hide()
      this._scores = input.scores
      const active = this.state === 'playing' && !paused && !ui.bigMap.isOpen && !ui.hud.chatOpen && !this.modal.isOpen
      if (!active) { input.moveX = input.moveY = 0; input.fire = input.aim = input.jump = false; input.lookDX = input.lookDY = 0; input.pressed.clear() }
      this.interact.update(dt, input)
      this.local.update(dt, input)
      this.zoom = Math.min(1, (Math.tan(this.camera.fov * 0.00872665) / Math.tan(this.cam.baseFov * 0.00872665)) ** 2) || 1
      if (!this.player.alive && this.time > this._respawnAt) this.respawn()
      this._carsVsActors()
      this.vehicles.update(dt)
      this.local.follow(dt)     // the camera of a car: only now the car is where it will be drawn
      this.npcs.update(dt)
      for (const p of this.remotePlayers.values()) { p.interpolate(dt); p.updateVisual(dt, this.camera) }
      this.player.updateVisual(dt, null)
      this.pickups.update(dt)
      this.wanted.update(dt)
      this.systems.update(dt)
      if (this.state === 'playing') this.mission.update(dt)
      this.net?.update(dt)
      this._focus.copy(this.local.eliminated && this.local.spectate ? this.local.spectate.pos : this.player.pos)
      this._hud(dt)
      this.renderer.hurt = Math.max(0, this.renderer.hurt - dt * 0.9)
      this._downed(dt)
      this.figures.update(dt)
      this.audio?.update?.(dt, this)
    } else {
      // attract mode: slow orbit over the city behind the menus
      this._menuT += dt
      const i = Math.floor(this._menuT / 22)
      const s = this._menuSpot(i)
      const a = this._menuT * 0.07
      this._focus.set(s[0], 2, s[2])
      this.camera.position.set(s[0] + Math.cos(a) * 150, s[1] + 25, s[2] + Math.sin(a) * 150)
      this.camera.lookAt(s[0], 12, s[2])
      this.camera.fov = 55
      this.camera.updateProjectionMatrix()
    }
    // a save made far from the menu's background spots must stream around the player
    if (this.state === 'loading' && this.player) this._focus.copy(this.player.pos)
    this.world.update(this._focus)
    const night = this.sky.night
    this.lamp.intensity = night * 42
    this.lamp.position.set(this._focus.x, this._focus.y + 5.5, this._focus.z)
    const car = this.player?.vehicle
    if (car && night > 0.2 && !car.wrecked) {
      this.headlamp.intensity = night * 260
      this.headlamp.position.set(0, 0.8, car.halfLen).applyQuaternion(car.quat).add(car.pos)
      this.headlamp.target.position.set(0, -0.6, car.halfLen + 22).applyQuaternion(car.quat).add(car.pos)
    } else this.headlamp.intensity = 0
    this.sky.update(this.isHost || this.state !== 'playing' ? dt : dt, this._focus)
    this.water.update(dt, this._focus)
    this.fx.update(dt)
    this.surfaces.update(dt) // gfx: surfaces
    this.stage.update() // gfx: staged moments
    const cpu = performance.now() - this._begun
    this.renderer.cpuMs = this.renderer.cpuMs ? this.renderer.cpuMs * 0.9 + cpu * 0.1 : cpu
    if (!ui.bigMap?.covers) this.renderer.render(this.scene, this.camera, dt) // ui: nothing to see behind the full map
  }

  // a falling body meets the ground: told like every other contact, a few times a fall. The player's own is in Mover._ragdoll.
  _thud(n) {
    const r = n.vis.rag, v = r.thud
    r.thud = 0
    if (v < 1.2 || n._thudT > this.time || n.pos.distanceToSquared(this.camera.position) > 2500) return
    n._thudT = this.time + 0.35
    const x = r.X[0], y = r.X[1], z = r.X[2], g = this.world.ground(x, z, y + 0.4, 3, _hit)
    const b = (n._mass ??= { id: 900000 + (this._bodies = (this._bodies || 0) + 1), actor: n, mat: 'flesh', im: 1 / PERSON, hx: 0.25, hy: 0.9, hz: 0.2 })
    contacts.emit({ kind: 'hit', a: b, matB: ofSurface(g?.surf), pos: { x, y: g ? g.y : y, z }, speed: v, slide: Math.hypot(r.V[0], r.V[2]), impulse: PERSON * 0.55 * v })
  }

  // knocked-down NPCs: follow the ragdoll, then stand up where it came to rest
  _downed() {
    for (const n of this.npcs.list) {
      if (n.vis.rag?.active && n.vis.rag.thud > 0) this._thud(n)
      if (!n.downT) continue
      const vis = n.vis
      if (vis.ragdollActive) {
        vis.ragdollRoot?.(_a)
        if (this.isHost) { n.pos.x = _a.x; n.pos.z = _a.z; n.vel.set(0, 0, 0) }
        if (n.alive && this.time > n.downT && !vis.rag?.offCar?.() && vis.ragdollSettled) { n.downT = this.time + (vis.getUp?.() || 1); n.gettingUp = true }
      } else if (n.gettingUp) { if (this.time > n.downT) { n.gettingUp = false; n.downT = 0 } } else n.downT = 0
    }
  }

  _hud(dt) {
    const ui = this.ui, a = this.player, l = this.local, s = this._hudState
    const w = l.inv.def, am = l.inv.ammo
    s.hp = Math.max(0, Math.ceil(a.hp)); s.armor = Math.round(a.armor); s.cash = l.cash; s.wanted = a.wanted || 0
    s.weapon.id = w.id; s.weapon.name = weaponName(w.id); s.weapon.clip = w.melee ? null : am.clip; s.weapon.reserve = w.melee ? null : am.reserve
    const car = a.vehicle
    s.inVehicle = !!car
    s.speedKmh = car ? Math.round(Math.abs(car.speed) * 3.6) : 0
    s.vehicleName = car ? car.def.name : ''
    s.radio = car ? (this.audio?.radio?.stationName ?? null) : null
    let prompt = null
    if (!car && a.alive) {
      const near = this.vehicles.nearest(a.pos, 3)
      if (near && (!near.driver || (near.driver.team === a.team && near.freeSeat() >= 0))) prompt = (this.input.touch?.active ? '' : 'F  ') + near.def.name
      this._nearCar = near
    } else this._nearCar = null
    s.prompt = this.mission.prompt?.() || this.interact.prompt || prompt
    s.objective = this.mission.hud()
    const zone = this.nav.zoneAt(a.pos.x, a.pos.z)
    if (zone !== this._zone) { this._zone = zone; ui.hud.zoneChanged(zone); this.events.emit('zoneChanged', { zone }) }
    s.zone = zone
    s.clock = this.sky.clock
    s.aiming = a.aiming
    s.spread = Math.min(1, l.spread * 14 + Math.hypot(a.vel.x, a.vel.z) * 0.05)
    s.teams = this.mission.teams?.() || null
    s.weather = this.weather?.state || null
    s.vehicle = car ? this._vehHud(car) : null
    const tgt = this.waypoint || this.mission.target || null
    s.gps = tgt ? Math.round(Math.hypot(tgt.x - a.pos.x, tgt.z - a.pos.z)) : null
    ui.hud.update(s)
    ui.touch.setContext({ onFoot: !car, inVehicle: !!car, canEnter: !!this._nearCar || !!car, canInteract: !!this.interact.current, phone: true })
    // minimap
    this._blipT = (this._blipT || 0) - dt
    if (this._blipT <= 0) {
      this._blipT = 0.1
      const blips = this._blips || (this._blips = [])
      blips.length = 0
      for (const p of this.remotePlayers.values()) if (p.alive) blips.push({ x: p.pos.x, z: p.pos.z, kind: p.team === a.team ? 'mate' : 'enemy', label: p.name })
      for (const n of this.npcs.list) {
        if (!n.alive || n.kind === 'ped') continue
        const d2 = (n.pos.x - a.pos.x) ** 2 + (n.pos.z - a.pos.z) ** 2
        if (n.kind === 'cop') { if (d2 < 150 * 150) blips.push({ x: n.pos.x, z: n.pos.z, kind: 'police' }) }
        else if (n.team && n.team === a.team) blips.push({ x: n.pos.x, z: n.pos.z, kind: 'mate' })
        else if (n.group || d2 < 90 * 90) blips.push({ x: n.pos.x, z: n.pos.z, kind: 'enemy' })
      }
      for (const v of this.vehicles.list) if (v !== car && !v.wrecked && (v.mission || (v.pos.x - a.pos.x) ** 2 + (v.pos.z - a.pos.z) ** 2 < 70 * 70)) blips.push({ x: v.pos.x, z: v.pos.z, kind: 'vehicle' })
      for (const p of this.pickups.list) if (p.active && (p.kind === 'package' || (p.pos.x - a.pos.x) ** 2 + (p.pos.z - a.pos.z) ** 2 < 80 * 80)) blips.push({ x: p.pos.x, z: p.pos.z, kind: p.kind === 'package' ? 'objective' : 'pickup' })
      for (const b of this.mission.blips()) blips.push(b)
      for (const f of this.blipSources) f(blips)
      if (this.waypoint) blips.push({ x: this.waypoint.x, z: this.waypoint.z, kind: 'waypoint' })
      const heading = car ? car.yaw : this.cam.viewYaw
      ui.minimap.update({ x: this._focus.x, z: this._focus.z, heading, blips })
    }
  }
}

const WEAPON_NAME = { fist: 'Fists', pistol: 'Pistol', smg: 'SMG', shotgun: 'Shotgun', rifle: 'Assault Rifle' }
// the combat system carries the names in both languages; the table is the fallback before it has loaded
function weaponName(id) { const k = 'combat.w.' + id, s = tr(k); return s && s !== k ? s : WEAPON_NAME[id] || id }
export { MISSIONS, MODES }
