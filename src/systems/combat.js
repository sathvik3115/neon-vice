// Combat: what weapons do to the world, thrown things, fire, the minds of armed enemies and what the player feels of it.
// The player's own handling of weapons lives in combat/{melee,gun,cover,throwing}.js and is driven by game/Player.js.
//
// For other builders (game.combat):
//   event 'shot'     { by, from, to, dir, hit: { actor, zone, vehicle, world }, weapon } on the machine that simulates the
//                    shooter, for everybody who fires; 'shotSeen' is the same on every other machine
//   event 'melee'    { by, target, weapon, kind: 'hit' | 'block' | 'takedown' }
//   fires.add(x, y, z, radius, seconds, by), grenades.launch(...), brains.cover(...), local.handsFull = true
import * as THREE from 'three'
import { addStrings } from '../ui/i18n.js'
import { WEAPONS, WEAPON_ORDER, likeOf } from '../game/Weapons.js'
import { install, wearSkins } from './combat/hooks.js'
import { dress } from './combat/skins.js'
import { molotov } from './combat/molotov.js'
import { Marks } from './combat/marks.js'
import { Fires } from './combat/fires.js'
import { Grenades } from './combat/throwing.js'
import { Brains } from './combat/brains.js'
import { Feedback } from './combat/feedback.js'

addStrings('en', {
  'combat.w.fist': 'Fists', 'combat.w.knife': 'Knife', 'combat.w.bat': 'Baseball bat', 'combat.w.pistol': 'Pistol', 'combat.w.smg': 'SMG', 'combat.w.shotgun': 'Shotgun', 'combat.w.rifle': 'Assault rifle', 'combat.w.grenade': 'Grenades', 'combat.w.molotov': 'Molotovs',
  'combat.takedown': 'Take down', 'combat.cover.in': 'In cover. X or Space: leave, right mouse: aim, left mouse: blind fire', 'combat.throw': 'Release to throw, right mouse: cancel', 'combat.nothrow': 'Nothing to throw', 'combat.skip': 'Any key: skip', 'combat.headshot': 'Headshot',
})
addStrings('nl', {
  'combat.w.fist': 'Vuisten', 'combat.w.knife': 'Mes', 'combat.w.bat': 'Honkbalknuppel', 'combat.w.pistol': 'Pistool', 'combat.w.smg': 'Machinepistool', 'combat.w.shotgun': 'Jachtgeweer', 'combat.w.rifle': 'Aanvalsgeweer', 'combat.w.grenade': 'Granaten', 'combat.w.molotov': 'Molotovcocktails',
  'combat.takedown': 'Uitschakelen', 'combat.cover.in': 'In dekking. X of spatie: weg, rechtermuisknop: richten, linkermuisknop: blind schieten', 'combat.throw': 'Loslaten om te gooien, rechtermuisknop: annuleren', 'combat.nothrow': 'Niets om te gooien', 'combat.skip': 'Willekeurige toets: overslaan', 'combat.headshot': 'Hoofdschot',
})

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()
const r2 = (n) => Math.round(n * 100) / 100

export default class Combat {
  static id = 'combat'
  static order = 44

  constructor(game) {
    this.game = game
    game.combat = this
    this.on = false
    this.ms = 0
    this.queue = []
    this.sendT = 0
    this.fires = new Fires(this)
    this.grenades = new Grenades(this)
    this.brains = new Brains(this)
    this.feedback = new Feedback(this)
  }

  // the bottle's shaders, behind the loading screen; its picture comes when the first one is in a hand
  warm() { return [molotov(false)] }

  start() {
    if (this.on) this.stop()
    this.installed ||= (install(this.game, this), true)
    this.on = true
    this.queue.length = 0
    this.marks = new Marks(this.game)
    this.feedback.start()
    this.brains.start()
  }

  stop() {
    if (!this.on) return
    this.on = false
    this.marks.dispose(); this.marks = null
    this.fires.clear(); this.grenades.clear(); this.brains.stop(); this.feedback.stop()
  }

  tell(m, to = null) { this.game.sysSend('combat', m, to) }

  update(dt) {
    const t0 = performance.now(), g = this.game
    for (const p of g.playerList()) wearSkins(p)
    for (const n of g.npcs.list) if (n.vis.weaponMesh) dress(n)
    this.marks.update(dt)
    this.fires.update(dt)
    this.grenades.update(dt)
    this.brains.update(dt)
    this.feedback.update(dt)
    if (this.queue.length && (this.sendT -= dt) <= 0) { this.sendT = 0.09; if (g.net) this.tell({ k: 's', l: this.queue.splice(0) }); else this.queue.length = 0 }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  // ---- shots -----------------------------------------------------------------------------------
  // kind: 0 nothing, 1 wall, 2 vehicle, 3 person
  // one event for every stretch of a bullet's way; `first` is true once per pull of the trigger
  shot(by, from, to, dir, weapon, hit, kind = 0, normal = null, first = true) {
    this.game.events.emit('shot', { by, from, to, dir, hit, weapon, first })
    if (!this.game.net) return
    const m = [by.id, r2(from.x), r2(from.y), r2(from.z), r2(to.x), r2(to.y), r2(to.z), Math.max(0, WEAPON_ORDER.indexOf(weapon.id)), first ? kind : kind + 8]
    if (kind === 1 && normal) m.push(r2(normal.x), r2(normal.y), r2(normal.z))
    this.queue.push(m)
  }

  _seen([id, ax, ay, az, bx, by, bz, wi, k8, nx, ny, nz]) {
    const kind = k8 & 7, first = k8 < 8, g = this.game, a = g.actorById(id), w = WEAPONS[WEAPON_ORDER[wi]] || WEAPONS.pistol
    _a.set(ax, ay, az); _b.set(bx, by, bz); _d.subVectors(_b, _a).normalize()
    if (kind === 1) { this.marks?.hole(bx, by, bz, nx, ny, nz, w.pellets ? 0.6 : 1); g.fx.impact(_b, _n.set(nx, ny, nz), 0) }
    else if (kind === 2 && a && !a.isPlayer) g.vehicles.onShot(_a, _b, w, a)     // a player's shots mark cars through Net 'shot'
    else if (kind === 3) g.fx.blood(_b, _d)
    if (a && first) this.marks?.eject(a, _a, !!w.pellets)
    g.events.emit('shotSeen', { by: a, from: _a, to: _b, dir: _d, weapon: w, first, hit: { actor: null, zone: null, vehicle: null, world: kind === 1 } })
  }

  // a mark, dust and now and then a ricochet
  wallHit(p, n, surf, w) {
    this.game.fx.impact(p, n, surf)
    this.marks?.hole(p.x, p.y, p.z, n.x, n.y, n.z, w.pellets ? 0.6 : likeOf(w.id) === 'rifle' ? 1.2 : 1)
    if (Math.random() < 0.3) this.game.audio?.play('ricochet', { pos: p, volume: 0.6 })
  }

  // the event marks the bodywork where it was hit; Vehicle.damage would add a second mark for people who are not players
  hurtCar(v, amount, by) {
    const g = this.game, me = g.net?.id ?? null
    if (v.owner === me || (v.owner === null && g.isHost)) { v.lastHitBy = by; v.damage(amount, null); v.active = true; v.idle = 0 } else g.hurtVehicle(v, amount, by)
  }

  // ---- gestures of people the host moves -------------------------------------------------------
  act(n, what) { this._gesture(n, what); if (this.game.isHost) this.tell({ k: 'a', i: n.id, a: what }) }
  _gesture(n, what) {
    const v = n?.vis, g = this.game
    if (!v) return
    if (what === 'punch') { v.punch(); g.audio?.play('whoosh', { pos: n.pos, volume: 0.6 }) } else if (what === 'kick') { v.kick?.(); g.audio?.play('whoosh', { pos: n.pos, volume: 0.6 }) }
    else if (what === 'guard' || what === 'open') v.block?.(what === 'guard')
    else if (what === 'clank') { v.hit(); g.audio?.play('block', { pos: n.pos }) }
    else if (what === 'reel') v.stagger?.()
    else if (what === 'dodgeL' || what === 'dodgeR') v.dodge?.(_n.set(what === 'dodgeL' ? 1 : -1, 0, -0.3))
    else if (what === 'reload') { v.reload(1.5); g.audio?.play('reload', { pos: n.pos, volume: 0.6 }) }
    else if (what === 'held') v.stagger?.(_n.set(0, 0, -1))
  }

  // ---- blows (guests ask the host) --------------------------------------------------------------
  // what a blow does besides damage: 'floor' or 'reel'
  effect(target, what, dx, dz) {
    const g = this.game
    if (target.isPlayer) { if (target === g.player) g.local.melee.struck(what, dx, dz); else this.tell({ k: 'e', w: what, x: r2(dx), z: r2(dz) }, target.id); return }
    if (!g.isHost) { this.tell({ k: 'e', i: target.id, w: what, x: r2(dx), z: r2(dz) }); return }
    if (!target.alive || target.vehicle || target.downT) return
    if (what === 'floor') g.knockDown?.(target, _a.set(dx * 3.4, 1.5, dz * 3.4))
    else { this.act(target, 'reel'); target.reelT = g.time + 0.7 }
  }
  // somebody is grabbed from behind and cannot act until it is over
  hold(target, by, seconds) {
    if (!this.game.isHost) { this.tell({ k: 'h', i: target.id, s: seconds }); return }
    this.brains.hold(target, by, seconds)
  }

  onNet(from, m) {
    const g = this.game
    if (!this.on) return
    if (m.k === 's') { for (const s of m.l) this._seen(s) }
    else if (m.k === 'a') this._gesture(g.npcs.byId.get(m.i), m.a)
    else if (m.k === 'fire') this.fires.show(m)
    else if (m.k === 'fo') this.fires.put(m.i)
    else if (m.k === 'th') this.grenades.fly(m)
    else if (m.k === 'gx') this.grenades.gone(m)
    else if (m.k === 'e') { if (m.i) { const n = g.isHost && g.npcs.byId.get(m.i); if (n) this.effect(n, m.w, m.x, m.z) } else g.local.melee.struck(m.w, m.x, m.z) }
    else if (m.k === 'y') this.brains.hear(m)
    else if (m.k === 'kc') this.feedback.killcam(g.npcs.byId.get(m.i))
    else if (m.k === 'h') { const n = g.isHost && g.npcs.byId.get(m.i), p = g.remotePlayers.get(from); if (n && p) this.brains.hold(n, p, Math.min(2.5, m.s)) }
  }

  snapshot() { return { fires: this.fires.snapshot() } }
  restore(d) { for (const f of d.fires || []) this.fires.show(f) }
}
