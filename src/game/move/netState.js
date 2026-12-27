// Movement state of a player on the wire: three numbers at the end of the 'ps' message.
// [flags, climb speed, limp or drive-by angle, one-shot]; one-shot = seq * 16 + type, with its argument in a fourth number.
// flags: 1-2 swim, 4 ladder, 8 fence, 16 hang, 32 slide, 64 ragdoll, 128 guard up, 256-512 shape of the weapon held
// (combat/skins.js), 1024 shooting out of a vehicle, 2048 the gun is put away, 4096-32768 the rest of the shape
import * as THREE from 'three'
import { SHOTS } from './Mover.js'
import { SKINS } from '../../systems/combat/skins.js'

const r2 = (n) => Math.round(n * 100) / 100
const _v = new THREE.Vector3(), _hit = {}

// the shape of the weapon: its two low bits at 256, the others from 4096 up
const skinBits = (s) => { const i = Math.max(0, SKINS.indexOf(s || null)); return (i & 3) * 256 + (i >> 2) * 4096 }

export function packMove(local) {
  const m = local.mover, p = m.pose, a = local.actor
  const f = a.vehicle ? (a.driveBy ? 1024 : 0) : (p.swim || 0) | (p.climb === 'ladder' ? 4 : p.climb === 'fence' ? 8 : 0) | (p.hang ? 16 : 0) | (p.slide ? 32 : 0) | (m.state === 'ragdoll' ? 64 : 0) | (a.guard ? 128 : 0) | skinBits(a.skin) | (local.gun?.away && !a.weapon ? 2048 : 0)
  return [f, r2(a.vehicle ? a.driveYaw || 0 : p.climb ? p.climbSpeed : p.limp || 0), m.shot.seq * 16 + m.shot.type, r2(m.shot.arg)]
}

// s: the values above; older clients send none of them
export function applyMove(game, actor, f, k, shot, arg) {
  if (f === undefined) return
  const v = actor.vis
  if (f & 2048) actor.weapon = null
  if (f !== actor._mvF || k !== actor._mvK) {
    actor._mvK = k
    actor.driveBy = !!(f & 1024)
    actor.skin = SKINS[((f >> 8) & 3) | ((f >> 10) & 60)]
    if (!!actor.guard !== !!(f & 128)) { actor.guard = !!(f & 128); v.block?.(actor.guard) }
    if (actor.driveBy) actor.driveYaw = k
    const climb = f & 4 ? 'ladder' : f & 8 ? 'fence' : null
    v.setState({ swim: f & 3, climb, climbSpeed: climb ? k : 0, hang: !!(f & 16), slide: !!(f & 32), limp: climb || actor.driveBy ? 0 : k })
    if ((f & 64) && !(actor._mvF & 64)) v.ragdoll?.({ impulse: _v.copy(actor.net?.v || actor.vel).clone(), ground: (x, z, y) => { const g = game.world.ground(x, z, y - 0.15, 30, _hit); return g ? Math.max(g.y, -1.2) : -1.2 } })
    actor._mvF = f
  }
  if (actor._mvS === undefined) actor._mvS = shot
  if (shot !== actor._mvS) {
    actor._mvS = shot
    const n = SHOTS[shot & 15]
    if (!n) return
    if (n === 'stagger') { _v.set(Math.sin(arg), 0, Math.cos(arg)); v.stagger ? v.stagger(_v) : v.hit(_v) } else if (n === 'dodge') v.dodge(_v.set(Math.sin(arg), 0, Math.cos(arg))); else v[n]?.(arg || undefined)
  }
}
