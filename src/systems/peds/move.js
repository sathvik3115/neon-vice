// Walking: way points, keeping out of each other's way, kerbs, walls and ground.
import * as THREE from 'three'
import { G } from './grid.js'

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _hit = {}
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const turn = (a, yaw, dt, rate = 6) => { if (Number.isFinite(yaw)) a.yaw += angDiff(yaw, a.yaw) * Math.min(1, dt * rate) }
export const faceTo = (a, pos, dt, rate = 6) => turn(a, Math.atan2(pos.x - a.pos.x, pos.z - a.pos.z), dt, rate)
export const halt = (a) => { a.vel.x = 0; a.vel.z = 0 }

// carried out every frame, between thoughts as well: the walker glides on at the speed last decided
export function glide(crowd, a, p, dt) {
  const vx = a.vel.x, vz = a.vel.z, moving = vx || vz
  if (moving) { a.pos.x += vx * dt; a.pos.z += vz * dt; p.walked += Math.hypot(vx, vz) * dt }
  if (a.fixed) return
  p.groundT -= dt
  if (p.groundT <= 0) {
    p.groundT = moving ? (p.tier === 0 ? 0.1 : p.tier === 1 ? 0.3 : 0.8) : 1.2
    const y = floorAt(crowd.game, a.pos.x, a.pos.z, a.pos.y, p.tier)
    if (y === null) {
      // no floor there: back to where there was one, and find another way
      if (moving) { a.pos.x = p.okX; a.pos.z = p.okZ; crowd.grid.block(a.pos.x + Math.sin(a.yaw) * 1.6, a.pos.z + Math.cos(a.yaw) * 1.6, crowd.game.time); halt(a); p.path = null; p.snag = 1 }
    } else { p.floor = y; p.okX = a.pos.x; p.okZ = a.pos.z }
  }
  if (p.floor !== null) a.pos.y += (p.floor - a.pos.y) * Math.min(1, dt * 12)
}

export function floorAt(game, x, z, y, tier = 0) {
  if (tier < 2 && game.world.ready(x, z, 6)) {
    const g = game.world.ground(x, z, y + 1.1, 2.7, _hit)
    return g && g.y > -0.45 && Math.abs(g.y - y) < 0.95 ? g.y : null
  }
  const h = game.nav.heightAt(x, z)
  return h === null || Math.abs(h - y) > 2 ? null : h
}

// Head for a point at a speed. Returns false when the way is barred.
export function steer(crowd, a, p, x, z, speed, dt, free = false) {
  let dx = x - a.pos.x, dz = z - a.pos.z
  const l = Math.hypot(dx, dz)
  if (l < 0.02) { halt(a); return true }
  dx /= l; dz /= l
  let lat = 0
  if (p.tier < 2) {
    // others on foot, the player among them
    for (const o of crowd.walkers) {
      if (o === a || o === p.lead || o === p.foe) continue
      const rx = o.pos.x - a.pos.x, rz = o.pos.z - a.pos.z
      if (rx > 2.6 || rx < -2.6 || rz > 2.6 || rz < -2.6) continue
      const f = rx * dx + rz * dz
      if (f < 0.05 || f > 2.4) continue
      const s = rx * dz - rz * dx
      if (s > 0.85 || s < -0.85) continue
      lat += (s > -0.08 ? -1 : 1) * (0.85 - Math.abs(s)) * (1.25 - f * 0.4)
    }
    for (const o of p.around) {
      const rx = o.x - a.pos.x, rz = o.z - a.pos.z, f = rx * dx + rz * dz, R = o.r + 0.36
      if (f < -0.1 || f > R + 1.5 || f > l + R * 0.5) continue
      const s = rx * dz - rz * dx
      if (s > R || s < -R) continue
      lat += (s > 0 ? -1 : 1) * Math.min(1.7, (R - Math.abs(s)) * 1.6 / Math.max(0.45, f - o.r * 0.6))
    }
    if (lat) {
      lat = Math.max(-1.6, Math.min(1.6, lat))
      const nx = dx + dz * lat, nz = dz - dx * lat, n = Math.hypot(nx, nz) || 1
      const k = crowd.grid.baseAt(a.pos.x + nx / n * 0.9, a.pos.z + nz / n * 0.9)
      // sidestep, but not into a wall and not off the kerb
      if (k && (!crowd.grid.isRoad(k) || p.crossing || crowd.grid.isRoad(crowd.grid.at(a.pos.x, a.pos.z)))) { dx = nx / n; dz = nz / n }
      else if (Math.abs(lat) > 0.9) speed *= 0.35
    }
  }
  if (!free) {
    // walls only: what somebody bumped into (grid.block) matters when a way is planned, the ray below finds the thing itself
    const G = crowd.grid, r = Math.min(0.35 + speed * dt, l)
    if (G.baseAt(a.pos.x, a.pos.z) && !G.baseAt(a.pos.x + dx * r, a.pos.z + dz * r)) {
      // round a corner: along it
      const ax = Math.abs(dx), az = Math.abs(dz), ox = ax > 0.3 && G.baseAt(a.pos.x + Math.sign(dx) * r, a.pos.z), oz = az > 0.3 && G.baseAt(a.pos.x, a.pos.z + Math.sign(dz) * r)
      if (ox && (!oz || ax > az)) { dx = Math.sign(dx); dz = 0; speed *= Math.max(0.5, ax) } else if (oz) { dz = Math.sign(dz); dx = 0; speed *= Math.max(0.5, az) } else { halt(a); p.snag += dt; return false }
    }
  }
  p.probeT -= dt
  if (p.probeT <= 0 && p.tier < 2 && !free && crowd.game.world.ready(a.pos.x, a.pos.z, 6)) {
    p.probeT = p.tier ? 0.8 : speed > 3 ? 0.18 : 0.35
    _d.set(dx, 0, dz); _o.set(a.pos.x, a.pos.y + 0.95, a.pos.z)
    const reach = Math.min(0.55 + speed * 0.3, l + 0.3)   // what stands behind the goal is not in the way
    if (crowd.game.world.raycast(_o, _d, reach, _hit)) {
      halt(a)
      p.snag += 0.35
      if (!p.barred) crowd.grid.block(a.pos.x + dx * (reach + 0.4), a.pos.z + dz * (reach + 0.4), crowd.game.time)
      p.barred = true
      return false
    }
    p.barred = false
  }
  if (p.barred) { p.snag += dt; return false }
  a.vel.x = dx * speed; a.vel.z = dz * speed
  turn(a, Math.atan2(dx, dz), dt, speed > 2.5 ? 9 : 5)
  return true
}

// follow p.path; 'go' on the way, 'wait' at a kerb, 'done' at the end, 'lost' when it does not work out
export function follow(crowd, a, p, speed, dt) {
  const path = p.path
  if (!path) return 'lost'
  const w = path[p.at]
  if (!w) return 'done'
  const last = p.at === path.length - 1
  const d = Math.hypot(w.x - a.pos.x, w.z - a.pos.z)
  if (d < (last ? 0.3 : speed > 2.5 ? 1.1 : 0.65)) {
    if (p.crossing && !w.road) { p.crossing = false; a.ai.onRoad = false }
    p.at++
    if (last) { halt(a); return 'done' }
    return 'go'
  }
  if (w.road && !p.crossing && p.gate !== p.at) {
    if (!mayCross(crowd, a, p, w, dt)) { halt(a); return 'wait' }
    p.gate = p.at
    p.crossing = true
    a.ai.onRoad = true
    a.gaze = null
  }
  if (p.crossing) speed = Math.max(speed, p.rush > 0 ? 3.6 : speed * 1.12)
  if (!steer(crowd, a, p, w.x, w.z, speed, dt) && p.snag > 0.8) { p.snag = 0; p.path = null; return 'lost' }
  // no headway in spite of trying
  p.paceT += dt
  if (p.paceT > 1.6) {
    const net = Math.hypot(a.pos.x - p.lastX, a.pos.z - p.lastZ)
    p.lastX = a.pos.x; p.lastZ = a.pos.z; p.paceT = 0
    if (net < speed * 0.3) { if (++p.stuck > 1) { p.stuck = 0; p.path = null; return 'lost' } } else p.stuck = 0
  }
  return 'go'
}

// where does this road crossing end?
function farSide(p) { let k = p.at; while (k < p.path.length - 1 && p.path[k].road) k++; return p.path[k] }

function mayCross(crowd, a, p, w, dt) {
  const roads = crowd.game.roads
  if (p.kerbT === 0) {
    p.zebra = null
    if (roads) { let bd = 81; for (const c of roads.crossings) { const d = (c.x - w.x) ** 2 + (c.z - w.z) ** 2; if (d < bd) { bd = d; p.zebra = c } } }
    const e = farSide(p)
    p.kerbYaw = Math.atan2(e.x - a.pos.x, e.z - a.pos.z)
    p.kerbMax = 11 + Math.random() * 6
  }
  p.kerbT += dt
  turn(a, p.kerbYaw, dt, 5)
  const c = p.zebra, light = c && roads.lightState(c.junction, c.approach)
  let go = false
  if (light && !(p.traits.jaywalk && p.kerbT > 2.5)) go = p.kerbT > 0.4 && roads.walkState(c.junction, c.approach)
  else if (p.kerbT > 0.5) {
    const e = farSide(p), car = threat(crowd, a.pos.x, a.pos.z, e.x, e.z, p.kerbT > p.kerbMax ? 1.6 : 4.6)
    a.gaze = car || a.gaze
    go = !car
  }
  if (!go && p.kerbT > 45) { p.kerbT = 0; p.path = null; return false }
  if (go) p.kerbT = 0
  return go
}

// the first moving car that would reach the strip between two points within so many seconds
export function threat(crowd, ax, az, bx, bz, secs) {
  const lx = bx - ax, lz = bz - az, L = Math.hypot(lx, lz) || 1, ux = lx / L, uz = lz / L
  for (const v of crowd.fast) {
    const rx = v.pos.x - ax, rz = v.pos.z - az
    if (rx * rx + rz * rz > 3600) continue
    // distance of the car from the line we want to walk, and how fast it closes in
    const off = rx * uz - rz * ux, vo = v.vel.x * uz - v.vel.z * ux, pad = v.halfLen + 0.8
    if (Math.abs(off) > pad && off * vo >= 0) continue
    const t = Math.abs(off) <= pad ? 0 : (Math.abs(off) - pad) / Math.max(0.1, Math.abs(vo))
    if (t > secs) continue
    const along = rx * ux + rz * uz + (v.vel.x * ux + v.vel.z * uz) * t
    if (along > -2.2 && along < L + 2.2) return v
  }
  return null
}

// best direction to run: away from a point, over open ground
export function escape(crowd, a, fromX, fromZ, was) {
  const g = crowd.grid, away = Math.atan2(a.pos.x - fromX, a.pos.z - fromZ)
  let best = null, bs = -1e9
  for (let i = 0; i < 9; i++) {
    const h = away + (i === 0 ? 0 : (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.62), s = Math.sin(h), c = Math.cos(h)
    let run = 0, road = 0
    for (let d = 1.5; d <= 13; d += 1.9) { const k = g.at(a.pos.x + s * d, a.pos.z + c * d); if (!k) break; run = d; if (g.isRoad(k)) road++ }
    if (run < 1.5) continue
    const sc = Math.min(run, 11) * 0.3 + Math.cos(h - away) * 2 - road * 0.16 + (was !== null ? Math.cos(h - was) * 0.7 : 0) + Math.random() * 0.3
    if (sc > bs) { bs = sc; best = h }
  }
  return best
}

export const OPEN = 1 << G.pave | 1 << G.other | 1 << G.dirt | 1 << G.grass
