// Small things the local player can do with vehicles: blinkers, bonnet and boot, breaking into a locked car,
// starting it without a key, climbing into a boat from the water, filling up.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'

import { LEFT, RIGHT, HAZARD } from './Body.js'

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _l = new THREE.Vector3()
const ALARM = 16

export class Extras {
  constructor(game) { this.game = game; this.items = []; this.near = null; this.scan = 0; this.onKey = (e) => this._key(e) }

  start() {
    this.stop()
    const g = this.game, I = g.interact, car = () => g.player?.vehicle
    this.items = [
      I.add({ pos: () => this.lid && this._lidPos(), radius: 1.5, label: () => t(`veh.${this.lid.name}.${this.lid.v.body.isOpen(this.lid.name) ? 'shut' : 'open'}`), canUse: () => !!this.lid, onUse: (a) => this.toggle(this.lid.v, this.lid.name, a), priority: -0.05 }),
      I.add({ pos: (o) => (car() ? o.copy(g.player.pos) : null), radius: 3, inVehicle: true, hold: 1.7, priority: 1, label: () => t('veh.hotwire'), canUse: (a) => !!car()?.hotwire && a.seat === 0, onUse: () => this.started(car()) }),
      // turned over: heave it back onto its wheels
      I.add({ pos: () => this.flip && this.flip.pos, radius: 5.5, hold: 0.9, priority: 2, label: () => t('veh.flip'), canUse: () => !!this.flip, onUse: () => { g.vehicles.right(this.flip); this.flip = null } }),
      I.add({ pos: () => this.raft && g.player.pos, radius: 6, label: () => t('veh.board'), canUse: () => !!this.raft, onUse: () => { g.local.entry.start(this.raft) } }),
    ]
    addEventListener('keydown', this.onKey)
    this.offs = [g.events.on('vehicleEnter', ({ vehicle: v }) => { this.low = false; const tip = v.kind === 'heli' ? 'veh.heli' : v.kind === 'plane' ? 'veh.plane' : v.def.arms ? 'veh.arms' : null; if (tip && !(this.told ||= new Set()).has(tip)) { this.told.add(tip); g.ui.hud.notify(t(tip + (g.ui.touch?.active ? '.touch' : ''))) } /* ui: buttons that are on the screen */ })]
  }

  stop() { removeEventListener('keydown', this.onKey); for (const f of this.offs || []) f(); this.offs = null; for (const i of this.items) i.remove(); this.items = []; this.lid = this.raft = null }

  // Comma left, full stop right, slash both
  _key(e) {
    const g = this.game, v = g.player?.vehicle
    if (e.repeat || !v || g.player.seat !== 0 || g.state !== 'playing' || g.modal.isOpen || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    const side = e.code === 'Comma' ? LEFT : e.code === 'Period' ? RIGHT : e.code === 'Slash' ? HAZARD : 0
    if (side && v.kind !== 'boat' && v.kind !== 'heli' && v.kind !== 'plane') { v.signal = v.signal === side ? 0 : side; this.turned = 0 }
  }

  _lidPos() {
    const { v, name } = this.lid
    return _p.set(0, 0, (name === 'boot' ? -1 : 1) * (v.halfLen + 0.35)).applyQuaternion(v.quat).add(v.pos)
  }

  update(dt) {
    const g = this.game, a = g.player
    if (!a) return
    const v = a.vehicle
    if (v && a.seat === 0) {
      // the blinker cancels itself after the bend
      if (v.signal && v.signal !== HAZARD) {
        const way = v.signal === LEFT ? 1 : -1
        this.turned = (this.turned || 0) + v.yawRate * way * dt
        if (this.turned > 0.75 && Math.abs(v.steer) < 0.12) { v.signal = 0; this.turned = 0 }
      }
      if (!this.low && v.fuel < 0.12 && v.fuel > 0) { this.low = true; g.ui.hud.notify(t('veh.lowFuel'), 'warn') }
    }
    if ((this.scan -= dt) > 0) return
    this.scan = 0.12
    this.lid = null; this.raft = null; this.flip = null
    if (v || !a.alive || g.local.entry.active) return
    const swim = g.local.mover?.swimming
    let best = 1.5
    for (const c of g.vehicles.list) {
      if (Math.abs(c.pos.x - a.pos.x) + Math.abs(c.pos.z - a.pos.z) > 12 || c.wrecked || c.sunk || c.vel.lengthSq() > 0.5) continue
      if (c.over > 1.2 || c.motion.mode === 'sleep' && c.motion.car && c.kind !== 'bike' && c.rb.R[4] < 0.45) { if (g.vehicles.distance(c, a.pos) < 2.2) this.flip = c; continue }
      if (c.kind === 'boat') { if (swim && !c.driver && g.vehicles.distance(c, a.pos) < 2.4) this.raft = c; continue }
      if (c.driver || c.ai || c.alarm > 0 || Math.abs(c.pos.y - a.pos.y) > 1.4) continue
      _l.subVectors(a.pos, c.pos).applyQuaternion(_q.copy(c.quat).invert())
      if (Math.abs(_l.x) > c.def.bodyWidth * 0.55) continue
      const back = -_l.z - c.halfLen, front = _l.z - c.halfLen
      if (back > -0.3 && back < best && c.body.has('boot')) { best = back; this.lid = { v: c, name: 'boot' } } else if (front > -0.3 && front < best && c.body.has('bonnet')) { best = front; this.lid = { v: c, name: 'bonnet' } }
    }
  }

  toggle(v, name, by) {
    const g = this.game, open = !v.body.isOpen(name)
    if (!open || !v.locked || name === 'bonnet') {
      this.apply(v, name, open)
      g.sysSend('traffic', { k: 'lid', v: v.id, n: name, o: open ? 1 : 0 })
      g.events.emit('vehicleLid', { vehicle: v, part: name, open, by })
    } else { v.alarm = ALARM; g.ui.hud.notify(t('veh.locked')) }
    this.lid = null
  }

  apply(v, name, open) { if (v.body.door(name, open ? 1 : 0)) { this.game.audio?.play('door', { pos: v.pos, volume: 0.6 }); v.active = true; v.idle = 0 } }

  // the window goes, the alarm starts, the lock opens; the engine still needs persuading
  breakIn(v, seat, side) {
    const g = this.game, me = g.net?.id ?? null
    if (!v.driver) v.owner = me
    v.locked = false; v.hotwire = true; v.alarm = ALARM
    v.active = true; v.idle = 0
    v.dmg.glass[side > 0 ? 2 : 3] = 2
    v.dmg.changed()
    v.dmg._shatter(true) // damage (nv-peds): told through contacts
    if (g.isHost) g.wanted?.crime?.(g.player, 1, { kind: 'carTheft' }); else g.sysSend('traffic', { k: 'theft' })
    g.npcs?.makeNoise?.(v.pos.x, v.pos.z, g.player)
    g.events.emit('vehicleBroken', { vehicle: v, by: g.player })
  }

  started(v) {
    if (!v) return
    v.hotwire = false; v.alarm = Math.min(v.alarm, 2.5)
    this.game.audio?.play('repair', { pos: v.pos, volume: 0.35 })
    this.game.events.emit('vehicleHotwired', { vehicle: v, by: this.game.player })
  }
}

