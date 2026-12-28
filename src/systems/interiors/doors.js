// The street side: prompts at the doors, knocking at ordinary homes, and people of the street who walk in and come out.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'

const R = Math.random, _h = {}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export class Doors {
  constructor(sys) {
    this.sys = sys; this.game = sys.game; this.items = []; this.t = 6; this.walk = []
    const g = this.game, add = (d) => this.items.push(g.interact.add(d)), free = () => !sys.busy && !sys.current
    for (const p of sys.list) {
      const [x, y, z, yaw] = p.at, shut = () => !!sys.closed?.(p.id), name = () => t(shut() ? 'eco.shut.door' : 'in.enter', { name: p.name }), go = () => (shut() ? g.ui.hud.notify(t('eco.shut.knock'), 'warn') : sys.enter(p.id))
      add({ pos: new THREE.Vector3(x + Math.sin(yaw) * 0.6, y, z + Math.cos(yaw) * 0.6), radius: Math.max(1.5, Math.min(2.4, p.w / 2 + 0.4)), label: name, canUse: free, onUse: go })
      if (p.type === 'fireStation') { const [bx, by, bz, a] = p.bay; add({ pos: new THREE.Vector3(bx + Math.sin(a) * 5, by, bz + Math.cos(a) * 5), radius: 6, inVehicle: true, label: () => t('in.drivein', { name: p.name }), canUse: (q) => free() && q.seat === 0 && q.vehicle.carId === 'firetruck' && Math.abs(q.vehicle.speed) < 7, onUse: go }) }
      // your own home: drive straight into its garage from the street in front
      if (p.type === 'safehouse') { const [bx, by, bz] = p.bay || [x + Math.sin(yaw) * 3, y, z + Math.cos(yaw) * 3]; add({ pos: new THREE.Vector3(bx, by, bz), radius: 5.5, inVehicle: true, label: () => t('in.drivein', { name: p.name }), canUse: (a) => free() && !!g.economy?.owns?.(p.id) && a.seat === 0 && (a.vehicle.kind === 'car' || a.vehicle.kind === 'bike') && Math.abs(a.vehicle.speed) < 7 && a.vehicle.def.length < 6.4, onUse: () => sys.enter(p.id) }) }
      if (p.type === 'garage') add({ pos: new THREE.Vector3(x + Math.sin(yaw) * 3, y, z + Math.cos(yaw) * 3), radius: 5.5, inVehicle: true, label: () => t('in.drivein', { name: p.name }), canUse: (a) => free() && a.seat === 0 && (a.vehicle.kind === 'car' || a.vehicle.kind === 'bike') && Math.abs(a.vehicle.speed) < 7 && a.vehicle.def.length < 6.4, onUse: () => sys.enter(p.id) })
    }
    for (const [i, [x, y, z, yaw]] of sys.homes.entries()) { const pos = new THREE.Vector3(x + Math.sin(yaw) * 0.5, y, z + Math.cos(yaw) * 0.5); add({ pos, radius: 1.35, act: 'bell', /* ui: the touch button shows a bell */ label: () => t('in.ring'), canUse: () => free() && !(this.wait > g.time), onUse: () => { this.wait = g.time + 3; sys.houses.ring(i) }, priority: -0.05 }) }
  }

  // host: now and then a passer-by goes in, or somebody comes out
  update(dt) {
    const g = this.game
    if (!g.isHost) return
    for (let i = this.walk.length - 1; i >= 0; i--) if (!g.npcs.byId.has(this.walk[i].id) || !this.walk[i].brain) this.walk.splice(i, 1)
    if ((this.t -= dt) > 0) return
    this.t = 5 + R() * 7
    if (this.walk.length > 3) return
    const near = this.sys.list.filter(p => p.type !== 'garage' && p.type !== 'fireStation' && g.routines?.isOpen?.(p) !== false && g.playerList().some(q => q.pos.y < 300 && Math.hypot(q.pos.x - p.at[0], q.pos.z - p.at[2]) < 65))
    const room = this.sys.here, p = near.length ? near[Math.floor(R() * near.length)] : null
    if (!p) { if (room?.people && R() < 0.5) room.people.welcome(); return }
    if (R() < 0.5) this.goIn(p); else this.comeOut(p)
  }

  goIn(p) {
    const g = this.game, [x, y, z] = p.at
    let best = null, bd = 24
    for (const a of g.npcs.list) {
      if (a.kind !== 'ped' || !a.alive || a.brain || a.group || a.scene || a.gang || a.vehicle || a.driver || a.sit || a.downT || a.fixed || !a.ped || a.ped.mode !== 'calm' || a.ai.fleeT > 0 || a.goal || a.ped.task?.id === 'errand' /* peds: on their way already */) continue
      const d = Math.hypot(a.pos.x - x, a.pos.z - z)
      if (d < bd && d > 2 && Math.abs(a.pos.y - y) < 1.6) { bd = d; best = a }
    }
    if (!best) return
    g.npcs.crowd?.forget(best)
    const o = this.sys.outside(p, 0.5), a = best, end = g.time + 30
    this.walk.push(a)
    a.emote = null; a.gaze = null
    const over = () => { a.brain = null; a.ped = null }
    a.brain = (n, dt, npcs) => {
      if (a.ai.fleeT > 0 || g.time > end || !a.alive) return over()
      const d = Math.hypot(o.x - a.pos.x, o.z - a.pos.z)
      if (d < 0.8) { npcs.remove(a); const r = this.sys.rooms.get(p.id); if (r?.people) r.people.welcome(); return }
      if (d > 7) { a.yaw += wrap(npcs.approach(a, o.x, o.z, 1.35, dt) - a.yaw) * Math.min(1, dt * 7); return }
      const h = Math.atan2(o.x - a.pos.x, o.z - a.pos.z)
      a.yaw += wrap(h - a.yaw) * Math.min(1, dt * 7)
      // the last steps lead up to the wall: only the floor counts
      const nx = a.pos.x + Math.sin(h) * 1.3 * dt, nz = a.pos.z + Math.cos(h) * 1.3 * dt, f = g.world.ground(nx, nz, a.pos.y + 0.9, 2, _h)
      if (!f || Math.abs(f.y - a.pos.y) > 0.6) return over()
      a.pos.x = nx; a.pos.z = nz; a.pos.y += (f.y - a.pos.y) * Math.min(1, dt * 14); a.vel.set(Math.sin(h) * 1.3, 0, Math.cos(h) * 1.3)
    }
  }

  comeOut(p) {
    const g = this.game, o = this.sys.outside(p, 0.6)
    if (g.playerList().some(q => Math.hypot(q.pos.x - o.x, q.pos.z - o.z) < 1.6)) return
    const a = g.npcs.spawn('ped', o.x, o.y, o.z, { yaw: p.at[3] }), yaw = p.at[3]
    this.walk.push(a)
    let left = 2.4 + R() * 1.2
    g.audio?.play('doorBuilding', { pos: a.pos, volume: 0.35 })
    a.crowd = true
    a.brain = (n, dt) => {
      left -= dt * 1.3
      const nx = a.pos.x + Math.sin(yaw) * 1.3 * dt, nz = a.pos.z + Math.cos(yaw) * 1.3 * dt, f = g.world.ground(nx, nz, a.pos.y + 0.9, 2, _h)
      if (left <= 0 || a.ai.fleeT > 0 || !f || Math.abs(f.y - a.pos.y) > 0.5) { a.brain = null; a.ped = null; return }
      a.yaw = yaw; a.pos.x = nx; a.pos.z = nz; a.pos.y += (f.y - a.pos.y) * Math.min(1, dt * 14); a.vel.set(Math.sin(yaw) * 1.3, 0, Math.cos(yaw) * 1.3)
    }
  }

  stop() { for (const i of this.items) i.remove(); this.items.length = 0; this.walk.length = 0 }
}
