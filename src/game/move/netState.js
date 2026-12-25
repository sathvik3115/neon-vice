// Movement state of a player on the wire: three numbers at the end of the 'ps' message.
// [flags, climb speed or limp, one-shot]; one-shot = seq * 8 + type, with its argument in a fourth number.
import * as THREE from 'three'
import { SHOTS } from './Mover.js'

const r2 = (n) => Math.round(n * 100) / 100
const _v = new THREE.Vector3(), _hit = {}

export function packMove(local) {
  const m = local.mover, p = m.pose
  const inCar = !!local.actor.vehicle
  const f = inCar ? 0 : (p.swim || 0) | (p.climb === 'ladder' ? 4 : p.climb === 'fence' ? 8 : 0) | (p.hang ? 16 : 0) | (p.slide ? 32 : 0) | (m.state === 'ragdoll' ? 64 : 0)
  return [f, r2(p.climb ? p.climbSpeed : p.limp || 0), m.shot.seq * 8 + m.shot.type, r2(m.shot.arg)]
}

// s: the values above; older clients send none of them
export function applyMove(game, actor, f, k, shot, arg) {
  if (f === undefined) return
  const v = actor.vis
  if (f !== actor._mvF || k !== actor._mvK) {
    actor._mvK = k
    const climb = f & 4 ? 'ladder' : f & 8 ? 'fence' : null
    v.setState({ swim: f & 3, climb, climbSpeed: climb ? k : 0, hang: !!(f & 16), slide: !!(f & 32), limp: climb ? 0 : k })
    if ((f & 64) && !(actor._mvF & 64)) v.ragdoll?.({ impulse: _v.copy(actor.net?.v || actor.vel).clone(), ground: (x, z, y) => { const g = game.world.ground(x, z, y - 0.15, 30, _hit); return g ? Math.max(g.y, -1.2) : -1.2 } })
    actor._mvF = f
  }
  if (actor._mvS === undefined) actor._mvS = shot
  if (shot !== actor._mvS) {
    actor._mvS = shot
    const n = SHOTS[shot & 7]
    if (!n) return
    if (n === 'stagger') { _v.set(Math.sin(arg), 0, Math.cos(arg)); v.stagger ? v.stagger(_v) : v.hit(_v) } else v[n]?.(arg || undefined)
  }
}
