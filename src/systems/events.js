// World events: things that happen in the street whether you mind them or not. The host picks, plays and ends them;
// guests see the people and cars through the ordinary mirror and get the prompts, flames and signs from here.
// game.worldEvents.start(kind, at?) -> id or null, .list, .kinds. Event: worldEvent { id, kind, at, phase, by }
import * as THREE from 'three'
import { addStrings, t } from '../ui/i18n.js'
import { lineFor } from './peds/speech.js'
import { KINDS } from './events/kinds.js'
import { flat } from './events/kit.js'

addStrings('en', {
  'city.ev.settle': 'Calm them down', 'city.ev.lead': 'Lead them to safety', 'city.ev.aid': 'Give first aid', 'city.ev.tip': 'Give $5', 'city.ev.engine': 'Look at the engine', 'city.ev.photo': 'Take their picture',
  'city.ev.thanks': 'A grateful citizen gives you ${n}', 'city.ev.bounty': 'The police thank you: ${n}', 'city.ev.race': 'Street race! Beat them to the flag', 'city.ev.won': 'You won the race: ${n}', 'city.ev.lost': 'They got there first',
  'city.ev.march': 'You marched along. The neighbourhood likes that',
  'city.ev.chasehelp': 'You are in the way of a fugitive. Hold them for the police', 'city.ev.chasehinder': 'You are holding up the police. The fugitive is getting away', 'city.ev.getaway': 'The fugitive got away and does not forget you: ${n}', 'city.near.chase': 'Police chase coming your way',
  'city.near.mugging': 'Somebody is being robbed nearby', 'city.near.fire': 'A building is on fire nearby', 'city.near.ambulance': 'Somebody has collapsed nearby', 'city.near.protest': 'A protest march is closing the street', 'city.near.driveby': 'Shots from a passing car',
})
addStrings('nl', {
  'city.ev.settle': 'Sus de ruzie', 'city.ev.lead': 'Breng in veiligheid', 'city.ev.aid': 'Verleen eerste hulp', 'city.ev.tip': 'Geef $5', 'city.ev.engine': 'Kijk naar de motor', 'city.ev.photo': 'Maak hun foto',
  'city.ev.thanks': 'Een dankbare burger geeft je ${n}', 'city.ev.bounty': 'De politie bedankt je: ${n}', 'city.ev.race': 'Straatrace! Wees als eerste bij de vlag', 'city.ev.won': 'Je won de race: ${n}', 'city.ev.lost': 'Zij waren er eerder',
  'city.ev.march': 'Je liep mee. De buurt waardeert dat',
  'city.ev.chasehelp': 'Je zit een vluchter in de weg. Houd die vast voor de politie', 'city.ev.chasehinder': 'Je houdt de politie op. De vluchter ontkomt', 'city.ev.getaway': 'De vluchter is ontkomen en vergeet je niet: ${n}', 'city.near.chase': 'Een politieachtervolging komt jouw kant op',
  'city.near.mugging': 'Er wordt vlakbij iemand beroofd', 'city.near.fire': 'Er staat vlakbij een gebouw in brand', 'city.near.ambulance': 'Er is vlakbij iemand onwel geworden', 'city.near.protest': 'Een protestmars sluit de straat af', 'city.near.driveby': 'Er wordt geschoten uit een auto',
})

const R = Math.random, MAX = 2
const within = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
const SIGNS = [['SAVE OUR', 'BEACH'], ['NO MORE', 'TOWERS'], ['PEOPLE', 'FIRST'], ['KEEP IT', 'PINK']]
const MOVES = new Set(['protest', 'race', 'chase'])
const _p = new THREE.Vector3()

export default class WorldEvents {
  static id = 'worldEvents'
  static order = 48

  constructor(game) {
    this.game = game
    game.worldEvents = this
    this.kinds = Object.keys(KINDS)
    this.scenes = []      // host
    this.list = []        // what everybody knows: { id, kind, x, y, z, phase, use, to, fx, signs }
    this.on = false; this.seq = 0; this.ms = 0
  }

  start(kind, at) { return typeof kind === 'string' ? this.play(kind, at) : this._start() }

  _start() {
    const g = this.game
    this.stop()
    this.on = true
    this.free = !(g.mission?.def?.stages?.length) && !g.mission?.def?.lts
    this.nextT = 28 + R() * 20; this.last = []; this.placards = new Map(); this.sendT = 0; this.fireT = 0
    this.items = []
    this.offs = [
      g.events.on('npcHurt', (e) => { if (g.isHost) for (const s of this.scenes) if (!s.done) this._safe(s, () => s.hurt(e)) }),
    ]
    this.blip = (l) => { for (const e of this.list) { if (e.to && e.phase === 'joined') l.push({ x: e.to[0], z: e.to[1], kind: 'race' }) } }
    g.blipSources.add(this.blip)
    // one prompt for whichever event has something to offer
    this.item = g.interact.add({
      pos: () => this._usePos(), radius: 2.4, priority: 1,
      label: () => (this._near ? t(this._near.use.k) : null), canUse: () => !!this._near && !(this._near.use.cost > g.local.cash), onUse: () => this._use(),
    })
    Object.defineProperty(this.item, 'hold', { get: () => this._near?.use?.hold || 0, set() {} })
  }

  stop() {
    if (!this.on) return
    this.on = false
    for (const f of this.offs) f()
    this.item?.remove()
    this.game.blipSources.delete(this.blip)
    for (const s of this.scenes) { s.over = true }
    this.scenes.length = 0; this.list.length = 0
    for (const id of [...this.placards.keys()]) this._sign(id, false)
    this.crackle?.stop?.(); this.crackle = null
  }

  _safe(s, f) { try { return f() } catch (e) { if (!(this.errors ??= new Set()).has(e.message)) { this.errors.add(e.message); console.warn('[worldEvents]', s.kind, e) } s.over = true; return false } }

  // ---- host ----------------------------------------------------------------------------------------
  // at: { x, z } near which it should happen; without it, near a player
  play(kind, at = null) {
    const g = this.game, K = KINDS[kind], crowd = g.npcs.crowd
    if (!K || !this.on || !g.isHost || !crowd?.grid?.ready) return null
    const l = g.playerList().filter(p => p.alive && p.pos.y < 500), p = l[Math.floor(R() * l.length)]
    if (!p && !at) return null
    const near = at ? { x: at.x, y: at.y ?? g.nav.heightAt(at.x, at.z) ?? 2, z: at.z } : p.pos
    const s = new K.C(this, kind, 'we' + (++this.seq))
    let c = K.place === 'any' ? near : null
    for (let i = 0; i < 3 && !c; i++) c = s.spot(near, at ? 0 : 26, at ? 12 + i * 6 : 72 + i * 14, K.place === 'wide' ? 2.6 : 0)
    if (!c || !this._safe(s, () => s.begin(c, near))) { this._undo(s); return null }
    this.scenes.push(s)
    this.told(s)
    return s.id
  }

  // it did not work out here: nobody has seen it yet
  _undo(s) { const g = this.game; for (const v of s.cars) { for (const o of v.occupants) if (o) v.removeOccupant(o); v.ai = null; g.net?.sendVehicleRemove(v); g.vehicles.remove(v) } for (const a of s.people) { a.scene = null; if (g.npcs.byId.has(a.id) && a.alive && !crowdPasser(a, s)) g.npcs.remove(a) } }

  finish(s, phase, by = null, linger = 5) { if (s.done) return; s.done = true; s.use = null; s.phase = phase; s.by = by?.id ?? null; s.life = s.t + linger; this.told(s) }

  told(s) { const m = this._state(s); this._heard(m); this.game.sysSend('worldEvents', { e: m }) }
  _state(s) { const u = s.use; return { id: s.id, kind: s.kind, x: +s.pos.x.toFixed(1), y: +(s.pos.y ?? 0).toFixed(1), z: +s.pos.z.toFixed(1), phase: s.phase, by: s.by ?? null, use: u ? { k: u.k, hold: u.hold || 0, n: u.n, cost: u.cost || 0 } : null, to: s.to?.map(v => +v.toFixed(1)) || null, fx: s.fx, signs: s.signs, r: s.result || null } }

  toast(p, key) { this.game.city?.pay(p, 0, key) }
  shout(a, kind) {
    const g = this.game, key = kind === 'askphoto' ? 'ped.greet.tourist.1' : lineFor(kind, 'local')
    if (!key || !a.alive) return
    const voice = 2 * (a.seed % 12) + (a.look?.sex === 'f' ? 1 : 0)
    g.npcs.crowd.speech.show(a, key, voice, true)
    if (g.net) g.sysSend('peds', { s: a.id, k: key, v: voice, l: 1 })
  }
  flash(p) { this._flash(p); this.game.sysSend('worldEvents', { flash: [p.x, p.y, p.z] }) }
  _flash(p) { const g = this.game; g.audio?.play('camera', { pos: p }); g.fx.particle(g.player.pos.x, g.player.pos.y + 1.6, g.player.pos.z, 0, 0, 0, 0.12, 1.4, 0xffffff, 0.8) }

  _end(s) {
    const i = this.scenes.indexOf(s)
    if (i >= 0) this.scenes.splice(i, 1)
    s.over = true
    try { s.end() } catch (e) { console.warn('[worldEvents]', s.kind, e) }
    for (const v of s.cars) if (v.stray) (this.strays ??= []).push(v)
    this._heard({ ...this._state(s), phase: 'end' })
    this.game.sysSend('worldEvents', { e: { id: s.id, kind: s.kind, x: s.pos.x, y: s.pos.y, z: s.pos.z, phase: 'end' } })
  }

  _choose() {
    const g = this.game, h = g.sky.hour, rain = g.weather?.rain ?? 0
    const l = this.kinds.filter(k => !this.last.includes(k) && (!KINDS[k].day || within(h, ...KINDS[k].day)) && !(rain > 0.3 && ['busker', 'protest', 'photo'].includes(k)))
    let x = R() * l.reduce((n, k) => n + KINDS[k].w, 0)
    for (const k of l) if ((x -= KINDS[k].w) <= 0) return k
    return l[0]
  }

  // ---- everybody ------------------------------------------------------------------------------------
  _heard(m) {
    const g = this.game, i = this.list.findIndex(e => e.id === m.id), old = i >= 0 ? this.list[i] : null
    if (m.phase === 'end') { if (i >= 0) this.list.splice(i, 1) } else if (old) Object.assign(old, m); else this.list.push({ ...m })
    if (!old || old.was !== m.phase || m.phase === 'end') {
      if (old) old.was = m.phase; else if (m.phase !== 'end') this.list[this.list.length - 1].was = m.phase
      const near = g.player && flat(g.player.pos, m) < 110 && g.player.pos.y < 500, key = 'city.near.' + m.kind
      const tell = { mugging: 'start', fire: 'start', ambulance: 'down', protest: 'start', driveby: 'shooting', chase: 'running' }[m.kind]
      if (near && tell === m.phase) g.ui.hud.notify(t(key), 'info')
      g.events.emit('worldEvent', { id: m.id, kind: m.kind, at: { x: m.x, y: m.y, z: m.z }, phase: m.phase, by: m.by ? g.actorById(m.by) : null, result: m.r || null })
    }
  }

  _usePos() {
    const g = this.game, me = g.player
    this._near = null
    if (!me || me.vehicle || !this.on) return null
    let bd = 2.4
    for (const e of this.list) {
      const n = e.use && g.npcs.byId.get(e.use.n)
      if (!n) continue
      const d = flat(n.pos, me.pos)
      if (d < bd) { bd = d; this._near = e; _p.set(n.pos.x, n.pos.y, n.pos.z) }
    }
    return this._near ? _p : null
  }
  _use() {
    const g = this.game, e = this._near
    if (!e?.use) return
    if (e.use.cost && !g.spend(e.use.cost)) return
    g.player.vis.reach?.()
    if (g.isHost) this._used(e.id, g.player); else { g.sysSend('worldEvents', { u: e.id }); e.use = null }
  }
  _used(id, by) { const s = this.scenes.find(q => q.id === id); if (!s?.use || !by) return; const n = this.game.npcs.byId.get(s.use.n); if (!n || flat(n.pos, by.pos) > 5) return; this._safe(s, () => s.used(by)); this.told(s) }

  // a placard on a stick over somebody's head
  _sign(id, on) {
    const g = this.game, o = this.placards.get(id)
    if (!on) { if (o) { g.scene.remove(o); this.placards.delete(id) } return }
    if (o) return
    const k = this.placards.size % SIGNS.length
    this.boards ||= SIGNS.map((w, i) => {
      const cv = document.createElement('canvas'), c = cv.getContext('2d')
      cv.width = 256; cv.height = 176
      c.fillStyle = ['#fff6e0', '#ffd23e', '#ffffff', '#ff9ec4'][i]; c.fillRect(0, 0, 256, 176)
      c.fillStyle = '#1b1430'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 52px Impact, "Arial Black", sans-serif'
      c.fillText(w[0], 128, 56, 236); c.fillText(w[1], 128, 120, 236)
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace
      return new THREE.MeshStandardMaterial({ map, roughness: 0.9 })
    })
    this.boardGeo ||= new THREE.BoxGeometry(0.72, 0.5, 0.02); this.stickGeo ||= new THREE.CylinderGeometry(0.016, 0.016, 0.8, 5); this.stickMat ||= new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9 })
    const b = new THREE.Group(), face = new THREE.Mesh(this.boardGeo, this.boards[k]), stick = new THREE.Mesh(this.stickGeo, this.stickMat)
    face.position.y = 0.62; stick.position.set(0, 0.22, -0.02)
    b.add(face, stick)
    g.scene.add(b)
    this.placards.set(id, b)
  }

  _show(dt) {
    const g = this.game, want = new Set()
    for (const e of this.list) if (e.signs && e.phase !== 'failed') for (const id of e.signs) { const n = g.npcs.byId.get(id); if (n?.alive && n.emote === 'handsup') want.add(id) }
    for (const id of [...this.placards.keys()]) if (!want.has(id)) this._sign(id, false)
    for (const id of want) {
      this._sign(id, true)
      const n = g.npcs.byId.get(id), b = this.placards.get(id)
      n.vis.boneWorld('handR', _p)
      if (!(_p.distanceToSquared(n.pos) < 9)) _p.set(n.pos.x, n.pos.y + 1.9, n.pos.z)
      b.position.copy(_p); b.rotation.set(0, n.yaw, Math.sin(g.time * 3 + n.seed) * 0.1)
    }
    // flames up a wall
    let f = null
    for (const e of this.list) if (e.fx && flat(g.player.pos, e) < 160) f = e.fx
    if (!f) { if (this.crackle) { this.crackle.stop?.(); this.crackle = null } return }
    if (!this.crackle) this.crackle = g.audio?.play('fire', { loop: true, pos: { x: f[0], y: f[1] + 1, z: f[2] }, volume: 1 }) || null
    this.fireT += dt * (g.quality.name === 'low' ? 70 : 110)
    const s = Math.sin(f[3]), c = Math.cos(f[3])
    while (this.fireT > 1) {
      this.fireT--
      const w = (R() + R() - 1) * 2.6, up = R() * R() * 4.2, x = f[0] + s * 0.18 + c * w, z = f[2] + c * 0.18 - s * w
      if (R() < 0.8) g.fx.particle(x, f[1] + 0.2 + up, z, s * 0.25, 1.4 + R() * 1.8, c * 0.25, 0.5 + R() * 0.5, 0.8 + R() * 0.8, up > 2.4 ? 0xd8480f : R() < 0.55 ? 0xff7a14 : 0xffb52e, 0.8, -1, 0.2)
      else g.fx.smoke(_p.set(x, f[1] + 2.4 + R() * 2.4, z), true, 1.3)
    }
  }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    const t0 = performance.now()
    if (this.list.length || this.placards.size) this._show(dt)
    if (g.isHost && g.npcs.crowd?.grid?.ready) {
      for (const s of [...this.scenes]) {
        s.t += dt
        // everybody has left: no need to finish the scene
        if ((s.farT = (s.farT || 0) + dt) > 1) { s.farT = 0; if (s.kind !== 'race' && s.mode !== 'car' && s.who()[1] > 170) s.over = true; if (MOVES.has(s.kind)) this.told(s) }
        if (!s.over && !s.done) this._safe(s, () => s.tick(dt))
        if (s.over || s.t > s.life) this._end(s)
      }
      if (this.free && (this.nextT -= dt) <= 0) {
        this.nextT = 7
        const calm = g.playerList().some(p => p.alive && !(p.wanted > 2) && p.pos.y < 500)
        if (calm && this.scenes.length < MAX && !g.gangs?.war) { const k = this._choose(); if (k && this.play(k)) { this.last.push(k); if (this.last.length > 5) this.last.shift(); this.nextT = 38 + R() * 45 } }
      }
      if (this.strays?.length && (this.sendT -= dt) <= 0) {
        this.sendT = 3
        this.strays = this.strays.filter(v => { if (!g.vehicles.byId.has(v.id) || v.ai || v.occupants.some(Boolean)) return false; if (g.playerList().some(p => flat(p.pos, v.pos) < 130)) return true; g.net?.sendVehicleRemove(v); g.vehicles.remove(v); return false })
      }
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.02
  }

  // ---- net -------------------------------------------------------------------------------------------
  onNet(from, m) {
    const g = this.game
    if (g.isHost) { if (m.u) this._used(m.u, g.actorById(from)); return }
    if (m.e) this._heard(m.e)
    if (m.flash) this._flash({ x: m.flash[0], y: m.flash[1], z: m.flash[2] })
  }
  snapshot() { return this.scenes.map(s => this._state(s)) }
  restore(l) { if (Array.isArray(l)) for (const m of l) this._heard(m) }
}
// people who were there before the scene stay
const crowdPasser = (a, s) => s.kind === 'chase' && a !== s.made
