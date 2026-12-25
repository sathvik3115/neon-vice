// Feels out the bare collision geometry around the player: ledges, fences, ladders, parked cars.
import * as THREE from 'three'
import { capsuleFree } from '../../world/Collision.js'
import { LADDERS } from './ladders.js'

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _l = new THREE.Vector3()
const _h = {}, _g = {}

const ray = (world, x, y, z, dx, dz, len) => { _o.set(x, y, z); _d.set(dx, 0, dz); return world.raycast(_o, _d, len, _h) }

/**
 * The obstacle in front of the feet (x, y, z) in unit direction (dx, dz).
 * Returns null, or the shared result:
 * { top, height, ex, ez (edge), nx, nz (out of the wall), solid (there is a floor on top), room ('stand' | 'crouch' | null),
 *   thin (can be crossed), across (how thick), lx, ly, lz (landing on the far side), drop (from the top to it, Infinity over water) }
 */
const _ledge = {}
export function findLedge(world, x, y, z, dx, dz, { max = 2.6, min = 0.42, reach = 0.95, radius = 0.37, height = 1.9 } = {}) {
  let d = -1, last = 0, nx = 0, nz = 0, top = NaN
  const STEP = 0.15
  for (let h = min; h <= max + STEP; h += STEP) {
    const hit = ray(world, x, y + h, z, dx, dz, reach)
    if (d < 0) {
      if (hit) { if (Math.abs(hit.normal.y) > 0.75) continue; d = hit.distance; last = h; nx = hit.normal.x; nz = hit.normal.z }
      continue
    }
    if (hit && hit.distance < d + 0.3) {
      // something sticks out further up: that is the edge to deal with
      if (hit.distance < d - 0.35) return null
      if (Math.abs(hit.normal.y) < 0.75) { nx = hit.normal.x; nz = hit.normal.z; d = hit.distance }
      last = h
      continue
    }
    let a = last, b = h
    for (let i = 0; i < 5; i++) { const m = (a + b) / 2, q = ray(world, x, y + m, z, dx, dz, reach); if (q && q.distance < d + 0.3) a = m; else b = m }
    top = y + a
    // the lip itself may stick out further than the wall below it
    const lip = ray(world, x, top - 0.03, z, dx, dz, reach)
    if (lip && lip.distance < d) d = lip.distance
    break
  }
  if (Number.isNaN(top)) return null
  const l = Math.hypot(nx, nz)
  if (l < 0.3) return null
  nx /= l; nz /= l
  if (-(nx * dx + nz * dz) < 0.45) return null
  const r = _ledge
  r.nx = nx; r.nz = nz
  r.ex = x + dx * d; r.ez = z + dz * d
  // the floor on top, if there is one
  let floor = NaN, floors = 0
  for (const e of [0.12, 0.3]) {
    const g = world.ground(r.ex - nx * e, r.ez - nz * e, top + 0.42, 0.85, _g)
    if (g && g.normal.y > 0.6) { floors++; floor = g.y }
  }
  r.solid = floors === 2
  if (r.solid) top = Math.max(floor, top - 0.05)
  r.top = top
  r.height = top - y
  r.room = null
  if (r.solid) {
    const sx = r.ex - nx * (radius + 0.08), sz = r.ez - nz * (radius + 0.08)
    if (capsuleFree(world, sx, floor, sz, radius, height)) r.room = 'stand'
    else if (capsuleFree(world, sx, floor, sz, radius, 1.25)) r.room = 'crouch'
  }
  // how thick is it, and what is on the other side?
  r.thin = false; r.across = 0; r.drop = 0
  for (let e = 0.1; e <= 1.35; e += 0.18) {
    const g = world.ground(r.ex - nx * e, r.ez - nz * e, top + 0.3, 0.72, _g)
    if (g) continue
    // clear above and beyond the obstacle at waist height over its top
    if (ray(world, r.ex + nx * 0.2, top + 0.25, r.ez + nz * 0.2, -nx, -nz, e + 0.9)) break
    if (ray(world, r.ex + nx * 0.2, top + 0.9, r.ez + nz * 0.2, -nx, -nz, e + 0.9)) break
    r.thin = true; r.across = e
    r.lx = r.ex - nx * (e + radius + 0.12); r.lz = r.ez - nz * (e + radius + 0.12)
    const f = world.ground(r.lx, r.lz, top + 0.2, 60, _g)
    r.ly = f ? f.y : -4
    // a cornice or canopy just behind a railing is no landing: the fall goes on past its lip
    const f2 = world.ground(r.lx - nx * 0.7, r.lz - nz * 0.7, r.ly + 0.5, 60, _g), beyond = f2 ? f2.y : -4
    if (r.ly < 0) { r.ly = Math.min(-1.2, top - 1.4); r.drop = Infinity } else r.drop = top - (r.ly - beyond > 2 ? beyond : r.ly)
    const at = Math.max(r.ly, top - 1.5)
    if (!capsuleFree(world, r.lx, at, r.lz, radius, height)) r.thin = false
    break
  }
  return r
}

// The way up out of the water: sea walls and steep banks up to `max` high. (x, z) is the swimmer, (dx, dz) where they push.
// Returns null or { path: [x, y, z, ...] up the face, nx, nz, top, tx, tz (standing spot), room, wall (sheer face) }.
const _up = { path: [] }
export function findBank(world, x, z, dx, dz, { max = 9, reach = 2.2, radius = 0.37, height = 1.9 } = {}) {
  const w = ray(world, x, 0.15, z, dx, dz, reach)
  if (!w) return null
  let nx = w.normal.x, nz = w.normal.z
  const l = Math.hypot(nx, nz)
  if (l < 0.05) return null
  nx /= l; nz /= l
  if (-(nx * dx + nz * dz) < 0.4) return null
  const px = x + dx * w.distance, pz = z + dz * w.distance
  // open sky above the climber
  _o.set(px + nx * 0.42, 0.2, pz + nz * 0.42); _d.set(0, 1, 0)
  const lid = world.raycast(_o, _d, max + 2, _h), sky = lid ? 0.2 + lid.distance : Infinity
  const path = _up.path
  path.length = 0
  let y = 0.15
  for (let e = 0.12; e < 14; e += 0.3) {
    const ax = px - nx * e, az = pz - nz * e
    const g = world.ground(ax, az, y + (e < 0.2 ? max : 2.4), max + 1, _g)
    if (!g || g.y < y - 0.6) return null
    y = Math.max(y, g.y)
    if (g.y > max || g.y + 1 > sky) return null
    if (g.normal.y > 0.74) {
      const edge = g.y
      // right behind the edge, on a narrow top, or just over a parapet
      for (const f of [radius + 0.05, radius + 0.3, 0.1, 1, 1.4, 1.8]) {
        const tx = ax - nx * f, tz = az - nz * f, t = world.ground(tx, tz, edge + 0.6, 1.9, _g)
        if (!t || t.normal.y < 0.74) continue
        if (f > 0.7 && ray(world, ax + nx * 0.3, edge + 0.7, az + nz * 0.3, -nx, -nz, f + 0.6)) break
        const ty = t.y, room = capsuleFree(world, tx, ty, tz, radius, height) ? 'stand' : capsuleFree(world, tx, ty, tz, radius, 1.25) ? 'crouch' : null
        if (!room) continue
        _up.nx = nx; _up.nz = nz; _up.top = ty; _up.tx = tx; _up.tz = tz; _up.room = room; _up.peak = edge
        _up.wall = path.length === 0
        _up.fx = px + nx * 0.42; _up.fz = pz + nz * 0.42
        return _up
      }
      return null
    }
    path.push(ax + nx * 0.4, g.y, az + nz * 0.4)
  }
  return null
}

// the height of a wall edge in front of someone hanging or shuffling along it, or NaN
export function edgeAt(world, x, z, topY, nx, nz) {
  if (ray(world, x, topY + 0.18, z, -nx, -nz, 0.75)) return NaN
  const w = ray(world, x, topY - 0.18, z, -nx, -nz, 0.75)
  if (!w) return NaN
  const e = w.distance + 0.06
  const g = world.ground(x - nx * e, z - nz * e, topY + 0.3, 0.6, _g)
  return g ? g.y : topY
}

// The ladder within reach of the feet: { x, z, lo, hi, nx, nz } with n pointing at the climber's side, or null.
const _lad = {}
const known = [...LADDERS]
export function addLadder(x, z, lo, hi, nx, nz, width = 0.6) { known.push([x, z, lo, hi, nx, nz, width]) }
export function findLadder(world, x, y, z, reach = 1.1) {
  for (const l of known) {
    const dx = x - l[0], dz = z - l[1]
    if (dx * dx + dz * dz > reach * reach || y > l[3] + 0.6 || y < l[2] - 1.2) continue
    // climb on the side with more air in front of it
    if (l.side === undefined) {
      const my = (l[2] + l[3]) / 2
      const free = (s) => { const h = ray(world, l[0] + l[4] * 0.08 * s, my, l[1] + l[5] * 0.08 * s, l[4] * s, l[5] * s, 3); return h ? h.distance : 3 }
      l.side = free(1) >= free(-1) ? 1 : -1
    }
    _lad.x = l[0]; _lad.z = l[1]; _lad.lo = l[2]; _lad.hi = l[3]; _lad.nx = l[4] * l.side; _lad.nz = l[5] * l.side
    return _lad
  }
  return null
}

// A standing car right in front: { car, zone: 'roof' | 'low', height, x, z (landing on the far side) }.
const _car = {}
export function findCar(game, x, y, z, dx, dz, reach = 1) {
  for (const v of game.vehicles.list) {
    const ox = x - v.pos.x, oz = z - v.pos.z
    if (ox * ox + oz * oz > 36 || Math.abs(v.pos.y - y) > 1.2 || v.vel.lengthSq() > 1) continue
    _q.copy(v.quat).invert()
    _l.set(ox, 0, oz).applyQuaternion(_q)
    _d.set(dx, 0, dz).applyQuaternion(_q)
    const hw = v.def.width / 2, hl = v.halfLen
    const px = _l.x + _d.x * reach, pz = _l.z + _d.z * reach
    if (Math.abs(px) > hw || Math.abs(pz) > hl || (Math.abs(_l.x) < hw && Math.abs(_l.z) < hl)) continue
    const side = Math.abs(_l.x) >= hw - 0.05
    if (!side) continue
    const low = Math.abs(_l.z) > hl * 0.42
    _car.car = v
    _car.zone = low ? 'low' : 'roof'
    _car.height = low ? v.def.height * 0.66 : v.def.height
    if (_car.zone === 'low') _l.set(-Math.sign(_l.x) * (hw + 0.55), 0, _l.z); else _l.set(0, v.def.height, THREE.MathUtils.clamp(_l.z, -hl * 0.2, hl * 0.12))
    _l.applyQuaternion(v.quat).add(v.pos)
    _car.x = _l.x; _car.y = _l.y; _car.z = _l.z
    return _car
  }
  return null
}

// Roof of a car under a point, for standing on it; null when there is none between yTop and yBottom.
export function carRoof(game, x, z, yTop, yBottom) {
  for (const v of game.vehicles.list) {
    const ox = x - v.pos.x, oz = z - v.pos.z
    if (ox * ox + oz * oz > 16) continue
    const y = v.pos.y + v.def.height
    if (y > yTop || y < yBottom) continue
    _q.copy(v.quat).invert()
    _l.set(ox, 0, oz).applyQuaternion(_q)
    if (Math.abs(_l.x) < v.def.width * 0.42 && _l.z > -v.halfLen * 0.55 && _l.z < v.halfLen * 0.3) return y
  }
  return null
}
