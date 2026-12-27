// What people do to props with their hands: carry, throw, strike, push and pull, and sit down on the furniture.
// The local player decides for themself; everybody else's hands follow the messages.
import { contacts } from '../../physics/contacts.js'
import { MATERIALS } from '../../physics/materials.js'
import * as THREE from 'three'
import { SEAT_H } from '../../game/NPCs.js'
import { addStrings, t } from '../../ui/i18n.js'

const _l = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _hit = {}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => (a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a)
const r2 = (n) => Math.round(n * 100) / 100

addStrings('en', {
  'props.pick': 'Pick up {thing}', 'props.drag': 'Hold to drag {thing}', 'props.sit': 'Sit down', 'props.stand': 'Stand up',
  'props.held.box': 'Put down (left mouse: throw)', 'props.held.hand': 'Put down (left mouse: strike, right mouse: throw)', 'props.held.can': 'Put down (left mouse: throw)',
  'props.k.crate': 'crate', 'props.k.fruit': 'fruit crate', 'props.k.box': 'box', 'props.k.carton': 'small box', 'props.k.barrel': 'barrel', 'props.k.fuel': 'fuel barrel', 'props.k.cone': 'traffic cone',
  'props.k.pallet': 'pallet', 'props.k.sack': 'rubbish bag', 'props.k.bottle': 'bottle', 'props.k.can': 'can', 'props.k.plank': 'plank', 'props.k.trolley': 'trolley', 'props.k.board': 'sign board',
  'props.k.barrier': 'barrier', 'props.k.ball': 'ball', 'props.k.bin': 'bin', 'props.k.newsbox': 'newspaper box', 'props.k.table': 'table', 'props.k.chair': 'chair',
})
addStrings('nl', {
  'props.pick': '{thing} oppakken', 'props.drag': 'Ingedrukt houden: {thing} verslepen', 'props.sit': 'Gaan zitten', 'props.stand': 'Opstaan',
  'props.held.box': 'Neerzetten (linkermuisknop: gooien)', 'props.held.hand': 'Neerleggen (linkermuisknop: slaan, rechtermuisknop: gooien)', 'props.held.can': 'Neerzetten (linkermuisknop: gooien)',
  'props.k.crate': 'Krat', 'props.k.fruit': 'Fruitkist', 'props.k.box': 'Doos', 'props.k.carton': 'Doosje', 'props.k.barrel': 'vat', 'props.k.fuel': 'brandstofvat', 'props.k.cone': 'Pion',
  'props.k.pallet': 'pallet', 'props.k.sack': 'Vuilniszak', 'props.k.bottle': 'Fles', 'props.k.can': 'Blikje', 'props.k.plank': 'Plank', 'props.k.trolley': 'winkelwagen', 'props.k.board': 'stoepbord',
  'props.k.barrier': 'afzetting', 'props.k.ball': 'Bal', 'props.k.bin': 'prullenbak', 'props.k.newsbox': 'krantenkast', 'props.k.table': 'tafel', 'props.k.chair': 'Stoel',
})

export class Hands {
  constructor(props) {
    this.props = props; this.game = props.game
    this.held = new Map()       // actor -> { p, m: 'box' | 'hand' | 'drag', turn }
    this.seat = null
    this.target = null
    this.was = { fire: false, aim: false }
    this.scanT = 0; this.swingT = 0; this.wait = 0
    const g = this.game
    this.spot = g.interact.add({
      radius: 2.6, priority: -0.06,
      pos: (out) => this._think(out),
      label: () => this._label(),
      onUse: () => this._use(),
    })
    this.offs = [g.events.on('playerDied', () => this._letGo()), g.events.on('vehicleEnter', () => this._letGo())]
  }

  stop() { for (const f of this.offs) f(); this.spot.remove(); this._letGo(); for (const a of this.held.keys()) this._pose(a, null); this.held.clear() }

  get mine() { return this.held.get(this.game.player) || null }

  // ---- before the player moves: this runs from the prompt, ahead of the movement of the frame -----------------------
  _think(out) {
    const g = this.game, a = g.player, i = g.input._snap, h = this.mine, m = g.local.mover
    const now = g.time
    // the button that threw it must not fire the gun as well
    if (this.thrown && !i.fire && !i.aim) { this.thrown = false; g.local.handsFull = false }
    if (this.seat) {
      if (Math.hypot(i.moveX, i.moveY) > 0.3 || i.jump || i.fire || i.pressed.has('enterExit') || m.state !== 'ground') this._stand()
      else { i.moveX = i.moveY = 0; i.crouch = i.aim = false; return out.copy(a.pos) }
    }
    if (h) {
      const fire = i.fire && !this.was.fire, aim = i.aim && !this.was.aim
      this.was.fire = i.fire; this.was.aim = i.aim
      if (m.state !== 'ground' && !(m.state === 'over') || i.pressed.has('enterExit') && g.vehicles.nearest(a.pos, 3)) { this._letGo(); return null }
      if (h.m === 'drag') {
        if (!g.input.touch?.active && !g.input.down.has('interact') || Math.hypot(h.p.body.x - a.pos.x, h.p.body.z - a.pos.z) > 2.4 || h.p.gone) this._letGo()
        return out.copy(a.pos)
      }
      if (now > this.wait) {
        if (h.m === 'box' && (fire || aim) || h.m === 'hand' && (aim || fire && h.p.kind === 'can')) this._throw(h)
        else if (h.m === 'hand' && fire && now > this.swingT) this._swing(h)
      }
      return out.copy(a.pos)
    }
    this.was.fire = i.fire; this.was.aim = i.aim
    this.scanT -= 1
    if (this.scanT <= 0) { this.scanT = 4; this.target = m.state === 'ground' && !a.vehicle && now > this.wait ? this._look() : null }
    const x = this.target
    if (!x || x.p?.gone) return null
    return x.p ? out.set(x.p.body.x, x.p.body.y, x.p.body.z) : out.set(x.s.x, x.s.y, x.s.z)
  }

  // the thing or seat in front of the player
  _look() {
    const a = this.game.player, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), y = a.pos.y
    let best = null, bs = 1.5
    for (const p of this.props._within(a.pos.x, y + 0.7, a.pos.z, 1.6)) {
      if (!p.K.hold || p.held || p.towed || p.local) continue
      const b = p.body, dx = b.x - a.pos.x, dz = b.z - a.pos.z, d = Math.hypot(dx, dz), reach = d - Math.min(b.ax, b.az)
      if (reach > 1.05 || (dx * fx + dz * fz) / (d || 1) < 0.25 || b.y - b.ay > y + 1.6 || b.y < y - 0.6) continue
      // in a stack the top one is meant
      const s = reach + (1 - (dx * fx + dz * fz) / (d || 1)) * 0.6 - (b.y - y) * 0.25 - (p.K.small ? 0.1 : 0)
      if (s < bs) { bs = s; best = { p } }
    }
    for (const s of this.game.streetlife?.slots || []) {
      if (!s.sit || s.sit === 'lie' || s.sit === 'ground' || s.by || s.gone) continue
      const dx = s.x - a.pos.x, dz = s.z - a.pos.z, d = Math.hypot(dx, dz)
      if (d > 1.25 || Math.abs(s.y - y) > 0.6) continue
      const k = d * 0.7 + 0.1
      if (k < bs) { bs = k; best = { s } }
    }
    return best
  }

  _label() {
    if (this.seat) return t('props.stand')
    const h = this.mine
    if (h) return h.m === 'drag' ? null : t(h.m === 'box' ? 'props.held.box' : h.p.kind === 'can' ? 'props.held.can' : 'props.held.hand')
    const x = this.target
    if (!x) return null
    return x.s ? t('props.sit') : t(x.p.K.hold === 'drag' ? 'props.drag' : 'props.pick', { thing: t('props.k.' + x.p.kind) })
  }

  _use() {
    if (this.seat) return this._stand()
    const h = this.mine, g = this.game
    if (h) return this._letGo()
    const x = this.target
    this.target = null
    if (!x) return
    if (x.s) return this._sit(x.s)
    if (x.p.gone || x.p.held || x.p.towed) return
    this.take(g.player, x.p)
    this._say({ k: 'h', id: x.p.id, m: x.p.K.hold })
    g.audio?.play(x.p.K.hold === 'hand' ? 'pickup' : 'thud', { pos: g.player.pos, volume: 0.25 })
  }

  _say(m) { if (this.game.net) this.game.sysSend('props', this.game.isHost ? { ...m, a: this.game.player.id } : m) }

  // ---- taking and letting go, for any actor on any machine ---------------------------------------------------------------
  take(a, p) {
    const P = this.props, m = p.K.hold, old = this.held.get(a)
    if (old) this.release(a, null)
    p.by = a; p.byT = this.game.time
    if (m === 'drag') {
      P.wake(p)
      if (p.body.asleep) return
      p.towed = a
      p.body.friction = 0.08
      const yaw = Math.atan2(p.body.x - a.pos.x, p.body.z - a.pos.z)
      this.held.set(a, { p, m, yaw, turn: p.K.roll ? 0 : wrap(heading(p.body) - yaw) })
      this._pose(a, 'box')
      return
    }
    const b = p.body
    if (b.asleep) P._unrest(p); else P.solver.drop(b)
    b.asleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
    p.held = a; p.net = null
    P._above(b)
    if (p.home) { p.chunk = null; P.mods.set(p.id, { t: this.game.time, s: null }) }
    this.held.set(a, { p, m })
    this._pose(a, m)
  }

  // vel null: set down gently
  release(a, vel, spin = null) {
    const h = this.held.get(a)
    if (!h) return null
    this.held.delete(a)
    this._pose(a, null)
    const p = h.p, b = p.body
    if (h.m === 'drag') { p.towed = null; b.friction = frictionOf(p); b.still = 0; return p }
    p.held = null
    if (p.gone) return null
    if (!vel) {
      // in front of the feet, on whatever is there
      const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), out = 0.42 + Math.max(b.hx, b.hz)
      const wall = this.game.world.raycast(_o.set(a.pos.x, a.pos.y + 0.9, a.pos.z), _d.set(fx, 0, fz), out + b.hx, _hit)
      const d = wall ? Math.max(0.1, wall.distance - b.hx - 0.05) : out, x = a.pos.x + fx * d, z = a.pos.z + fz * d
      const g = this.game.world.ground(x, z, a.pos.y + 1.5, 3, _hit)
      const y = g ? g.y : a.pos.y
      if (h.m === 'hand') { b.place(x, y + Math.min(b.hy, 0.2) + 0.06, z, a.yaw); if (p.kind === 'plank') { b.qx = Math.SQRT1_2; b.qy = 0; b.qz = 0; b.qw = Math.SQRT1_2 } } else b.place(x, y + b.hy + 0.03, z, a.yaw)
    } else { b.vx = vel.x; b.vy = vel.y; b.vz = vel.z; if (spin) { b.wx = spin.x; b.wy = spin.y; b.wz = spin.z } }
    b.turn()
    const v = [b.vx, b.vy, b.vz, b.wx, b.wy, b.wz]
    p.skip = a; p.skipT = this.game.time + (vel ? 0.4 : 0.2)
    b.asleep = true
    this.props.solver.drop(b)
    p.cell = 0
    this._free(p)
    ;[b.vx, b.vy, b.vz, b.wx, b.wy, b.wz] = v
    p.by = a; p.byT = this.game.time
    return p
  }
  _free(p) {
    const b = p.body
    this.game.physics.release(b)
    b.cx0 = 1; b.cx1 = 0
    this.props.solver.add(b)
    p.mine = !this.game.isHost
  }

  _letGo() {
    if (this.thrown) { this.thrown = false; this.game.local.handsFull = false }
    if (this.seat) this._stand()
    const p = this.release(this.game.player, null)
    if (!p) return
    this.wait = this.game.time + 0.25
    this._tell(p)
  }
  _tell(p) { this._say({ k: 'c', id: p.id, s: this.props._pack(p), w: [p.body.wx, p.body.wy, p.body.wz].map(r2) }) }

  lost(p) { for (const [a, h] of this.held) if (h.p === p) { this.held.delete(a); this._pose(a, null); if (a === this.game.player) this.wait = this.game.time + 0.3 } p.held = p.towed = null }

  _pose(a, c) {
    if (a?.vis) a.vis.setState({ carry: c })
    if (a !== this.game.player) return
    const h = this.mine, m = h?.p.body.mass
    this.game.local.handsFull = !c || !h ? false : h.m === 'drag' ? clamp(1 - m / 70, 0.36, 0.72) : m > 5 ? 0.86 : 1
    this.thrown = false
  }

  _throw(h) {
    const g = this.game, a = g.player, p = h.p, m = p.body.mass
    a.vis.punch()
    g.audio?.play('punch', { pos: a.pos, volume: 0.5 })
    // towards what the crosshair rests on
    const o = g.cam.aimOrigin, f = g.cam.aimDir, near = Math.max(1, (a.pos.x - o.x) * f.x + (a.pos.y + 1.3 - o.y) * f.y + (a.pos.z - o.z) * f.z + 0.6)
    _o.copy(o).addScaledVector(f, near)
    const hit = g.world.raycast(_o, f, 30, _hit)
    let far = near + (hit ? hit.distance : 24)
    // somebody under the crosshair is what is meant, not the wall behind them
    for (const q of g.targets()) {
      if (q === a || !q.alive || q.vehicle) continue
      const x = q.pos.x - o.x, y = q.pos.y + 1.1 - o.y, z = q.pos.z - o.z, k = x * f.x + y * f.y + z * f.z
      if (k > near && k < far && Math.hypot(x - f.x * k, z - f.z * k) < 0.5 && Math.abs(y - f.y * k) < 1) far = k
    }
    const yaw = Math.atan2(f.x, f.z), b = p.body, out = 0.5 + Math.max(b.hx, b.hz)
    const wall = g.world.raycast(_l.set(a.pos.x, a.pos.y + 1.25, a.pos.z), _d.set(Math.sin(yaw), 0, Math.cos(yaw)), out + 0.25, _hit), d0 = wall ? Math.max(0.05, wall.distance - b.hx - 0.1) : out
    b.x = a.pos.x + Math.sin(yaw) * d0; b.y = a.pos.y + (h.m === 'hand' ? 1.55 : 1.4); b.z = a.pos.z + Math.cos(yaw) * d0
    const speed = clamp(17 - m * 0.55, 7, 16)
    _d.set(o.x + f.x * far - b.x, o.y + f.y * far - b.y, o.z + f.z * far - b.z)
    const flat = Math.hypot(_d.x, _d.z), T = clamp(flat / speed, 0.12, 1.4)
    const v = new THREE.Vector3(_d.x / (flat || 1) * speed, clamp(_d.y / T + 4.905 * T, -6, 7), _d.z / (flat || 1) * speed)
    v.x += a.vel.x * 0.5; v.z += a.vel.z * 0.5
    a.yaw = yaw
    this.release(a, v, h.m === 'hand' ? { x: Math.cos(yaw) * 13, y: 0, z: -Math.sin(yaw) * 13 } : { x: Math.cos(yaw) * 2.4, y: (Math.random() - 0.5) * 2, z: -Math.sin(yaw) * 2.4 })
    this.thrown = true; g.local.handsFull = 1
    p.by = a; p.byT = g.time
    this.wait = g.time + 0.35
    this._tell(p)
  }

  _swing(h) {
    const g = this.game, a = g.player, p = h.p
    this.swingT = g.time + 0.55
    a.vis.punch()
    g.audio?.play('punch', { pos: a.pos, volume: 0.6 })
    this.blow = { t: g.time + 0.16, h }
  }
  _land({ h }) {
    const g = this.game, a = g.player, p = h.p, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), reach = p.kind === 'plank' ? 2.15 : 1.7
    if (this.mine !== h) return
    let best = null, bd = reach
    for (const o of g.targets()) {
      if (o === a || !o.alive || o.vehicle) continue
      const dx = o.pos.x - a.pos.x, dz = o.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.4 && Math.abs(o.pos.y - a.pos.y) < 1.5) { bd = d; best = o }
    }
    let used = false
    if (best && g.canHurt(a, best)) {
      g.hurt(best, p.K.hurt, { by: a, dir: _d.set(fx, 0, fz).clone(), zone: 'torso', weapon: 'object' })
      if (g.isHost && best.alive && !best.isPlayer && Math.random() < 0.45) g.knockDown(best, new THREE.Vector3(fx * 3, 1.2, fz * 3))
      g.ui.hud.hitmarker(!best.alive)
      used = true
    } else {
      const x = a.pos.x + fx * 0.9, z = a.pos.z + fz * 0.9
      for (const q of this.props._within(x, a.pos.y + 1, z, 0.55)) {
        if (q === p) continue
        used = true
        if (q.K.glass) { q.by = a; q.byT = g.time; this.props.smash(q, fx * 3, 0.5, fz * 3) } else this.props._tell({ k: 'q', id: q.id, p: [x, a.pos.y + 1, z].map(r2), v: [fx, 0.1, fz].map(r2), w: 1.6 }), this.props._bullet(q, { x, y: a.pos.y + 1, z }, fx, 0.1, fz, 1.6, a)
        break
      }
    }
    if (used) { contacts.emit({ kind: 'hit', a: p.body, matB: best ? 'flesh' : 'sheet', pos: { x: a.pos.x + fx, y: a.pos.y + 1.1, z: a.pos.z + fz }, speed: 7, impulse: p.body.mass * 7, dvA: 0 }); if (--p.uses <= 0) { p.by = a; p.byT = g.time; this.props.smash(p, fx * 2, 0.5, fz * 2) } }
  }

  // ---- sitting ----------------------------------------------------------------------------------------------------------------
  _sit(s) {
    const g = this.game, a = g.player
    s.by = 'player:' + a.id
    this.seat = s
    g.streetlife.hide(s.item, true)      // the bench would push the sitter out
    g.local.body.pos.set(s.x, s.y, s.z); g.local.body.vel.set(0, 0, 0)
    a.pos.copy(g.local.body.pos); a.yaw = s.yaw
    g.npcs.setSit(a, s.sit)
    this._say({ k: 'u', u: s.sit })
  }
  _stand() {
    const g = this.game, a = g.player, s = this.seat
    this.seat = null
    this.wait = g.time + 0.4
    if (s.by === 'player:' + a.id) s.by = null
    g.streetlife?.hide(s.item, false)
    g.npcs.setSit(a, null)
    if (!a.vehicle && a.alive) { const f = g.world.ground(s.fx, s.fz, s.y + 1, 2, _hit); g.local.body.pos.set(s.fx, f ? f.y : s.y, s.fz); a.pos.copy(g.local.body.pos) }
    this._say({ k: 'u', u: 0 })
  }

  // ---- in the frame -------------------------------------------------------------------------------------------------------------
  // before the solver: hands on something heavy steer it
  drive(dt) {
    for (const [a, h] of this.held) {
      if (h.m !== 'drag') continue
      const p = h.p, b = p.body
      if (p.gone || !a.alive || a.vehicle || a.downT) { this.release(a, null); continue }
      if (!this.game.isHost && a !== this.game.player) continue
      if (b.asleep) { this.props.wake(p, true); if (b.asleep) continue }
      const sp = Math.hypot(a.vel.x, a.vel.z)
      if (sp > 0.4) { const to = Math.atan2(a.vel.x, a.vel.z), d = wrap(to - h.yaw); if (Math.abs(d) < 1.9) h.yaw = wrap(h.yaw + d * Math.min(1, dt * 2.6)) }
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), R = b.R, half = Math.abs(R[0] * fx + R[6] * fz) * b.hx + Math.abs(R[1] * fx + R[7] * fz) * b.hy + Math.abs(R[2] * fx + R[8] * fz) * b.hz
      const reach = 0.42 + Math.min(half, 0.8), ex = a.pos.x + fx * reach - b.x, ez = a.pos.z + fz * reach - b.z, lim = 520 / b.mass * dt + 0.12
      b.vx += clamp(ex * 9 + a.vel.x - b.vx, -lim, lim); b.vz += clamp(ez * 9 + a.vel.z - b.vz, -lim, lim)
      if (R[4] > 0.8) { const w = clamp(wrap(h.yaw + h.turn - heading(b)) * 7, -5, 5); b.wy += (w - b.wy) * Math.min(1, dt * 14); b.wx *= 0.9; b.wz *= 0.9 }
      b.still = 0; b.awakeT = Math.min(b.awakeT, 1); p.net = null
    }
    if (this.blow && this.game.time > this.blow.t) { const b = this.blow; this.blow = null; this._land(b) }
  }

  // after the characters have moved: what is carried goes where the hands are
  pose() {
    const g = this.game, me = g.player
    if (this.seat) {
      const s = this.seat
      if (s.gone || me.vehicle || !me.alive || g.local.mover.state !== 'ground') this._stand()
      else { g.local.body.pos.set(s.x, s.y, s.z); g.local.body.vel.set(0, 0, 0); me.yaw = s.yaw; me.vis.root.rotation.y = s.yaw; me.vis.root.position.set(s.x, s.y + (SEAT_H[s.sit] || 0), s.z) }
    }
    for (const a of g.remotePlayers.values()) if (a.sit && !a.vehicle && a.alive) a.vis.root.position.y += SEAT_H[a.sit] || 0
    for (const [a, h] of this.held) {
      if (a.vis.propMesh) a.vis.propMesh.visible = false      // the pose brings a box of its own
      if (h.m === 'drag') { if (a === me) { me.yaw = h.yaw; me.vis.root.rotation.y = h.yaw } continue }
      const p = h.p, b = p.body
      if (!a.alive || a.vehicle || a.downT || a.vis.ragdollActive || a !== me && a.isPlayer && !g.remotePlayers.has(a.id)) { this.release(a, null); if (a === me) this._tell(p); continue }
      if (h.m === 'box') {
        a.vis.boneWorld('handL', _l); a.vis.boneWorld('handR', _r)
        _o.addVectors(_l, _r).multiplyScalar(0.5)
        const fx = Math.sin(a.vis.root.rotation.y), fz = Math.cos(a.vis.root.rotation.y)
        // never through the chest
        const out = Math.max((_o.x - a.pos.x) * fx + (_o.z - a.pos.z) * fz - 0.05, 0.24 + b.hz)
        b.x = a.pos.x + fx * out; b.z = a.pos.z + fz * out; b.y = _o.y + b.hy * 0.25
        _q.setFromAxisAngle(Y, a.vis.root.rotation.y)
      } else {
        a.vis.boneWorld('handR', _r)
        const y = a.vis.root.rotation.y, long = p.kind === 'plank'
        _q.setFromAxisAngle(Y, y).multiply(_q2.setFromAxisAngle(X, long ? 1.05 : 0.35))
        _o.set(0, long ? b.hy * 0.72 : 0.03, 0).applyQuaternion(_q)
        b.x = _r.x + _o.x; b.y = _r.y - 0.08 + _o.y; b.z = _r.z + _o.z
      }
      b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w
      b.turn()
      this.props.stock.write(p)
    }
  }

  // ---- network ----------------------------------------------------------------------------------------------------------------------
  onNet(a, m, p) {
    const g = this.game
    if (!a || a === g.player) return
    if (m.k === 'u') g.npcs.setSit(a, ['chair', 'bench', 'stool'].includes(m.u) ? m.u : null)
    else if (m.k === 'h' && p && !p.held && !p.towed) this.take(a, p)
    else if (m.k === 'c') {
      if (this.held.has(a)) this.release(a, { x: 0, y: 0, z: 0 })
      if (p && !p.gone && p.held !== g.player && p.towed !== g.player) {
        const s = m.s, b = p.body
        if (b.asleep) { if (!p.cell) return; this.props.wake(p) }
        if (b.asleep) return
        this.props._apply(p, s.slice(3, 10))
        b.cx0 = 1; b.cx1 = 0; b.vx = clamp(s[10] / 10, -30, 30); b.vy = clamp(s[11] / 10, -30, 30); b.vz = clamp(s[12] / 10, -30, 30); [b.wx, b.wy, b.wz] = m.w
        p.by = a; p.byT = g.time; p.skip = a; p.skipT = g.time + 0.5
      }
    } else return
    if (g.isHost) g.sysSend('props', { ...m, a: a.id })
  }
  state() { return [...this.held].map(([a, h]) => [a.id, this.props._pack(h.p)]) }
  restore(l) { for (const [id, s] of l || []) { const a = this.game.actorById(id), p = this.props._take(s); if (a && p && a !== this.game.player && !p.held) this.take(a, p) } }
}

const heading = (b) => Math.atan2(b.R[2], b.R[8])
const frictionOf = (p) => (p.K.roll ? 0.09 : MATERIALS[p.K.mat]?.friction ?? 0.55)
