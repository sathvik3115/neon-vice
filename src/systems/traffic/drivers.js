// The people behind the wheel: seated in cars near a player, on foot after a crash or a theft.
import * as THREE from 'three'
import { outfit } from './wardrobe.js'

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _hit = {}
const CREW = { police: 'cop' }

const seated = (npc) => { const v = npc.vehicle; if (v) { npc.pos.copy(v.pos); npc.vel.copy(v.vel); npc.yaw = v.yaw } else npc.brain = null }

export function seat(npc, v) {
  npc.brain = seated
  npc.emote = null
  npc.aiming = false
  v.occupants[0] = npc
  npc.vehicle = v
  npc.seat = 0
  npc.pos.copy(v.pos)
  v.seated(npc)
}

export function addDriver(game, v) {
  const npc = game.npcs.spawn('ped', v.pos.x, v.pos.y, v.pos.z, { ...outfit(CREW[v.carId]), yaw: v.yaw })
  npc.driver = true
  seat(npc, v)
  return npc
}

// put somebody who sits in a car on their feet beside it. side: 1 left, -1 right, 0 whichever is off the road
export function getOut(game, v, npc, side = 0) {
  v.removeOccupant(npc)
  const pick = v.def.kind === 'bus' ? -1 : side || -1
  for (const s of [pick, -pick, pick]) {
    _p.set(s * (v.def.width / 2 + 0.6), 0.2, v.def.kind === 'bus' ? v.def.parts.door_fr.pivot[2] - 0.6 : v.def.seats[0][2]).applyQuaternion(v.quat).add(v.pos)
    const gr = game.world.ground(_p.x, _p.z, v.pos.y + 1.3, 3, _hit), y = gr ? gr.y : v.pos.y
    _d.set(_p.x - v.pos.x, 0, _p.z - v.pos.z).normalize()
    npc.pos.set(v.pos.x, v.pos.y + 1, v.pos.z)
    const clear = gr && !game.world.raycast(npc.pos, _d, v.def.width / 2 + 1, _hit)
    npc.pos.set(_p.x, y, _p.z)
    npc.yaw = v.yaw + s * 1.57
    if (clear) break
  }
  npc.vel.set(0, 0, 0)
  npc.brain = null
  npc.driver = false
  if (npc.ai) { npc.ai.heading = npc.yaw; npc.ai.state = 'wander'; npc.ai.t = 3; npc.ai.path = null; npc.ai.stuck = 0 }
  game.audio?.play('door', { pos: v.pos })
  return npc
}

export function flee(npc, from, seconds = 9) {
  npc.brain = null
  if (!npc.ai) return
  npc.ai.fleeT = seconds
  npc.ai.heading = from ? Math.atan2(npc.pos.x - from.x, npc.pos.z - from.z) + (Math.random() - 0.5) * 0.7 : npc.yaw
}

// walk up to whoever did it, shout, and hit them if they stand there on foot; done(npc) runs at the end
export function angry(game, npc, target, hits, seconds, done) {
  let t = 0, blow = 0.5
  npc.brain = (a, dt, npcs) => {
    t += dt
    if (a.ai.fleeT > 0) { a.brain = null; a.emote = null; done(a, true); return }
    const dx = target.pos.x - a.pos.x, dz = target.pos.z - a.pos.z, d = Math.hypot(dx, dz)
    if (t > seconds || !target.alive || d > 28) { a.emote = null; a.brain = null; done(a, false); return }
    const reach = target.vehicle ? 2.3 : 1.25
    if (d > reach) { a.emote = null; npcs.face(a, npcs.approach(a, target.pos.x, target.pos.z, hits ? 4.4 : 2.4, dt), dt, 9); return }
    a.vel.set(0, 0, 0)
    npcs.face(a, Math.atan2(dx, dz), dt, 9)
    a.emote = 'talk'
    if (hits && !target.vehicle && (blow -= dt) <= 0) {
      blow = 1.1
      a.emote = null
      a.vis.punch?.()
      _d.set(dx / (d || 1), 0, dz / (d || 1))
      game.hurt(target, 5, { by: a, dir: _d, zone: 'torso', weapon: 'fist' })
      game.audio?.play('punch', { pos: a.pos })
    }
  }
}

// walk back to the car and get in; done(true) once seated
export function goBack(game, npc, v, done) {
  let t = 0
  npc.brain = (a, dt, npcs) => {
    t += dt
    if (a.ai.fleeT > 0 || v.driver || v.wrecked || !game.vehicles.byId.has(v.id)) { a.brain = null; done(false); return }
    _p.set(v.def.width / 2 + 0.5, 0, v.def.seats[0][2]).applyQuaternion(v.quat).add(v.pos)
    if (Math.hypot(_p.x - a.pos.x, _p.z - a.pos.z) < 0.9 || t > 7) { game.audio?.play('door', { pos: v.pos }); npc.driver = true; seat(a, v); done(true); return }
    npcs.face(a, npcs.approach(a, _p.x, _p.z, 2.2, dt), dt, 9)
  }
}
