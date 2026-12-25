// The mind of a police officer on foot. Host only; runs as npc.brain. `n.cop` holds the state.
import { MASK } from '../../world/Nav.js'
import { WEAPONS } from '../../game/Weapons.js'
import { LEVELS, difficulty } from './levels.js'
import { beatModes } from './beat.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const R = Math.random
const FIRE = {
  pistol: { min: 9, max: 21, acc: 0.42, burst: [1, 3], pause: [0.7, 1.4] },
  smg: { min: 7, max: 18, acc: 0.3, burst: [3, 6], pause: [0.8, 1.6] },
  shotgun: { min: 4, max: 11, acc: 0.55, burst: [1, 1], pause: [1.1, 1.8] },
  rifle: { min: 13, max: 34, acc: 0.38, burst: [3, 5], pause: [0.9, 1.7] },
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const stand = (n) => { n.vel.x = 0; n.vel.z = 0 }
export const faceTo = (n, p, dt, npcs, rate = 9) => npcs.face(n, Math.atan2(p.x - n.pos.x, p.z - n.pos.z), dt, rate)

// Vehicles push people out of the way, the walking code does not know it: past the one they came in (`n.from`) people go
// round a corner. Moves x, z into `_to` and tells whether a detour is needed.
const _to = { x: 0, z: 0 }
function crosses(ax, az, bx, bz, w, l) {
  let t0 = 0, t1 = 1
  for (let i = 0; i < 2; i++) {
    const a = i ? az : ax, d = (i ? bz : bx) - a, h = i ? l : w
    if (Math.abs(d) < 1e-5) { if (Math.abs(a) > h) return false; continue }
    const p = (-h - a) / d, q = (h - a) / d
    t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q))
    if (t0 >= t1) return false
  }
  return true
}
function detour(n, x, z, dt) {
  const v = n.from
  if (!v || Math.abs(v.speed) > 1.5) return false
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), w = v.def.width / 2, l = v.halfLen
  let dx = n.pos.x - v.pos.x, dz = n.pos.z - v.pos.z
  if (dx * dx + dz * dz > 100) { n.from = null; return false }
  const ax = dx * c - dz * s, az = dx * s + dz * c
  dx = x - v.pos.x; dz = z - v.pos.z
  const bx = dx * c - dz * s, bz = dx * s + dz * c
  if (!crosses(ax, az, bx, bz, w + 0.3, l + 0.3) || (Math.abs(bx) < w + 0.3 && Math.abs(bz) < l + 0.3)) return false
  // no way through on this side (a parked car, a wall): try the other corner every few seconds
  n.detT = (n.detT || 0) + dt
  const skip = n.detT > 4 && n.detT % 6 > 3 ? n.detI : -1
  let best = Infinity, cx = 0, cz = 0, bi = -1
  for (let i = 0; i < 4; i++) {
    const px = (i & 1 ? 1 : -1) * (w + 0.75), pz = (i & 2 ? 1 : -1) * (l + 0.8), d = Math.hypot(px - ax, pz - az)
    const cost = d + Math.hypot(px - bx, pz - bz) + (crosses(ax, az, px, pz, w + 0.3, l + 0.3) ? 50 : 0) + (crosses(px, pz, bx, bz, w + 0.3, l + 0.3) ? 4 : 0) + (i === skip ? 30 : 0)
    if (d > 0.5 && cost < best) { best = cost; cx = px; cz = pz; bi = i }
  }
  if (skip < 0) n.detI = bi
  _to.x = v.pos.x + cx * c + cz * s; _to.z = v.pos.z - cx * s + cz * c
  return true
}

// go there: straight when close and in plain view, along a path otherwise. Returns the distance left.
export function walk(n, x, z, speed, dt, npcs, straight = false) {
  const dx = x - n.pos.x, dz = z - n.pos.z, d = Math.hypot(dx, dz)
  n.crouch = false
  if (d < 0.25) { stand(n); return d }
  if (detour(n, x, z, dt)) {
    const ex = _to.x - n.pos.x, ez = _to.z - n.pos.z, e = Math.hypot(ex, ez) || 1
    npcs.move(n, ex / e, ez / e, speed, dt)
    npcs.face(n, Math.atan2(ex, ez), dt, 10)
    return d
  }
  if (straight || d < 5) {
    if (npcs.move(n, dx / d, dz / d, Math.min(speed, d * 6), dt)) { npcs.face(n, Math.atan2(dx, dz), dt, 10); return d }
    if (n.ai.stuck < 0.25) return d
  }
  npcs.face(n, npcs.approach(n, x, z, speed, dt), dt, 10)
  return d
}

const MODES = {
  // after a player with stars
  hunt(S, n, c, dt, npcs) {
    const g = S.game, p = c.target, stars = p ? p.wanted || 0 : 0
    if (!p || !p.alive || !stars) { S.standDown(n); return }
    const k = g.wanted.info(p.id), L = LEVELS[stars], d = dist(n.pos, p.pos)
    look(S, n, c, dt, p, d)
    const known = c.vis || g.time - k.seenT < 2.5
    n.gaze = c.vis ? p : null
    if (!known) { search(S, n, c, dt, npcs, k); return }
    c.spot = null
    const armed = !!p.weapon && p.weapon !== 'bat' && !p.vehicle, shooting = g.time - k.shotT < 7
    const deadly = shooting || c.deadlyT > g.time || (L.lethal && (armed || stars >= 3 || (p.vehicle ? Math.abs(p.vehicle.speed) > 3 : d > 16)))
    if (deadly && !S.isDown(p)) gunfight(S, n, c, dt, npcs, p, d, L, shooting)
    else arrest(S, n, c, dt, npcs, p, d, k, armed)
  },

  // behind the cars of a roadblock
  block(S, n, c, dt, npcs) {
    const p = c.target, stars = p ? p.wanted || 0 : 0
    if (!p || !p.alive || !stars) { S.standDown(n); return }
    const d = dist(n.pos, p.pos)
    look(S, n, c, dt, p, d)
    if (dist(n.pos, c.post) > 0.6 && !c.vis) { walk(n, c.post.x, c.post.z, 3.4, dt, npcs); return }
    if (d < 42 && c.vis) { c.cover = c.post; gunfight(S, n, c, dt, npcs, p, d, LEVELS[stars], true) } else { stand(n); n.aiming = false; n.crouch = true; n.yaw += wrap(c.post.yaw - n.yaw) * Math.min(1, dt * 5) }
  },

  // back to the car
  mount(S, n, c, dt, npcs) {
    const u = c.unit, v = u?.v
    n.aiming = false; n.crouch = false; n.gaze = null
    if (!v || v.wrecked || u.gone) { c.unit = null; c.mode = 'home'; return }
    let seat = c.seat ?? 0
    if (!v.occupants[0] && !u.crew.some(o => o !== n && o.alive && o.cop.seat === 0 && !o.vehicle)) seat = 0
    else if (v.occupants[seat] && v.occupants[seat] !== n) seat = v.freeSeat()
    if (seat < 0) { c.unit = null; c.mode = 'home'; return }
    c.seat = seat
    const e = v.exitPoint(seat, S.tmp), d = dist(n.pos, e)
    c.mountT = (c.mountT || 0) + dt
    if (d < 1 || (c.mountT > 6 && d < 4)) { c.mountT = 0; S.seat(n, v, seat); S.game.audio?.play('door', { pos: v.pos }); return }
    walk(n, e.x, e.z, c.calm ? 1.8 : 5.4, dt, npcs)
  },

  // done: to the car if there is one, else on with the beat
  home(S, n, c, dt, npcs) {
    n.aiming = false; n.crouch = false; n.gaze = null
    S.arm(n, null)
    if (c.unit && !c.unit.gone && !c.unit.v.wrecked) { c.calm = true; c.mode = 'mount'; return }
    c.mode = 'beat'
  },

  // in the helicopter
  air() {},

  ...beatModes,
}

export function brain(S) {
  return (n, dt, npcs) => {
    const c = n.cop
    if (n.vehicle) { const v = n.vehicle; n.pos.copy(v.pos); n.vel.copy(v.vel); n.yaw = v.yaw; if (c.seat && c.target?.wanted > 1 && v.kind !== 'heli') fromCar(S, n, c, dt); return }
    if (c.sayT > 0) c.sayT -= dt
    ;(MODES[c.mode] || MODES.home)(S, n, c, dt, npcs)
  }
}

// the passenger leans out and shoots at a car on the run
function fromCar(S, n, c, dt) {
  const g = S.game, p = c.target, v = n.vehicle
  if ((c.shotT = (c.shotT ?? 2) - dt) > 0 || c.unit?.mode !== 'chase') return
  const d = dist(v.pos, p.pos)
  c.shotT = 0.35
  if (!p.alive || d > 32 || d < 3 || (p.vehicle && Math.abs(p.vehicle.speed) < 3) || !S.sees(n, p, d)) return
  const L = LEVELS[p.wanted], gun = S.arm(n, c.gun), w = WEAPONS[gun] || WEAPONS.pistol
  if (!(c.burst > 0)) c.burst = gun === 'smg' ? 4 : 2
  c.shotT = --c.burst <= 0 ? 1.7 + R() * 1.8 : Math.max(w.rate, 0.12)
  const sp = Math.hypot(p.vel.x, p.vel.z) + (p.vehicle ? Math.abs(p.vehicle.speed) : 0)
  S.shoot(n, p, w, R() < 0.26 * L.acc * difficulty(g).acc * (sp > 18 ? 0.6 : 1))
}

// eyes: four times a second
function look(S, n, c, dt, p, d) {
  if ((c.visT -= dt) > 0) return
  c.visT = 0.22 + R() * 0.1
  c.vis = S.sees(n, p, d)
  if (c.vis) S.game.wanted.spotted(p)
}

// nobody in view: the last known place first, then round about
function search(S, n, c, dt, npcs, k) {
  n.aiming = false; n.crouch = false
  const g = S.game
  if (!c.spot) {
    const q = c.tried ? g.nav.findNear(k.known.x, k.known.z, 6, Math.min(48, k.r * 0.55), MASK.pave | MASK.walk, R, 12) : g.nav.findNear(k.known.x, k.known.z, 0, 5, MASK.land, R, 10)
    c.tried = true
    c.spot = q || { x: k.known.x, z: k.known.z }
    c.waitT = 0
    c.spotT = 0
  }
  c.spotT += dt
  if (dist(n.pos, c.spot) > 1.6 && c.spotT < 16) { walk(n, c.spot.x, c.spot.z, 3.7, dt, npcs); return }
  stand(n)
  c.waitT += dt
  n.yaw += Math.sin(c.waitT * 1.7) * 1.4 * dt
  if (c.waitT > 2.4) { c.spot = null; if (R() < 0.3) S.say('lost', n) }
}

// without killing: orders, baton, handcuffs
function arrest(S, n, c, dt, npcs, p, d, k, armed) {
  const g = S.game, down = S.isDown(p)
  n.crouch = false
  c.strikeT = (c.strikeT || 0) - dt
  if (p.vehicle) {
    n.aiming = false
    const v = p.vehicle, sp = Math.abs(v.speed)
    if (sp > 2.5) { stand(n); faceTo(n, p.pos, dt, npcs); n.emote = d < 25 ? 'hail' : null; if (d < 25) S.say('stop', n); c.pullT = 0; return }
    n.emote = null
    const e = v.exitPoint(p.seat, S.tmp), de = dist(n.pos, e)
    if (de > 0.9) { walk(n, e.x, e.z, 5.4, dt, npcs, de < 9); c.pullT = 0; return }
    stand(n); faceTo(n, v.pos, dt, npcs)
    if (!c.pullT) { S.say('out', n); n.vis.reach?.(1) }
    c.pullT += dt
    if (c.pullT > 0.9) { c.pullT = 0; S.pullOut(p, n) }
    return
  }
  if (armed && !down) {
    // gun out, orders, and only then force
    S.arm(n, 'pistol')
    n.emote = null
    faceTo(n, p.pos, dt, npcs, 10)
    if (!c.vis || d > 13) { walk(n, p.pos.x, p.pos.z, 4.6, dt, npcs, c.vis); n.aiming = false; return }
    if (d < 6) npcs.move(n, -(p.pos.x - n.pos.x) / d, -(p.pos.z - n.pos.z) / d, 1.6, dt); else stand(n)
    aim(n, p, d)
    if (!c.warnT) S.say('drop', n)
    c.warnT += dt
    if (c.warnT > (p.aiming ? 2.6 : 6.5)) { c.warnT = 0; c.deadlyT = g.time + 12; g.wanted.crime(p, 1, { kind: 'armed', seen: true }) }
    return
  }
  c.warnT = 0
  n.aiming = false
  S.arm(n, 'bat')
  const still = Math.hypot(p.vel.x, p.vel.z) < 2.4
  if (d > 1.55) {
    n.emote = null
    // the first one closes in, the others spread round
    walk(n, p.pos.x, p.pos.z, d > 6 ? 5.9 : 5.3, dt, npcs, c.vis && d < 14)
    if (d < 16) S.say('halt', n)
    return
  }
  stand(n)
  faceTo(n, p.pos, dt, npcs, 12)
  if (down || (still && g.time - (k.fightT ?? -9) > 2)) { n.emote = 'point'; S.cuff(p, n, dt, down) } else if (c.strikeT <= 0) { n.emote = null; c.strikeT = 1 + R() * 0.4; S.strike(n, p) }
}

const aim = (n, p, d) => { n.aiming = true; n.aimPitch = Math.atan2(p.pos.y + (p.vehicle ? 0.8 : 1.2) - (n.pos.y + 1.4), Math.max(1, d)) }

export function gunfight(S, n, c, dt, npcs, p, d, L, now) {
  const g = S.game, gun = S.arm(n, c.gun), cfg = FIRE[gun] || FIRE.pistol
  n.emote = null
  c.warnT = 0
  // one shout before the first shot, unless shots are flying already
  if (!c.engaged) { c.engaged = true; c.pauseT = now ? 0.5 + R() * 0.6 : 1.3 + R() * 0.8; S.say('freeze', n) }
  const yawTo = Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z)
  if (!c.vis || d > cfg.max * 1.4) {
    n.aiming = false
    if (!c.post) { c.cover = null; walk(n, p.pos.x, p.pos.z, c.vis ? 4 : 4.9, dt, npcs); if (c.vis) npcs.face(n, yawTo, dt, 9) } else { stand(n); npcs.face(n, yawTo, dt, 6) }
    if (!c.vis || d > cfg.max * 1.8) return
  } else {
    npcs.face(n, yawTo, dt, 10)
    // cover: behind a car or a low wall, up to shoot and down again
    c.coverT = (c.coverT || 0) - dt
    if (!c.cover && c.coverT <= 0) { c.coverT = 3.5 + R() * 3; c.cover = findCover(S, n, p); c.holdT = 6 + R() * 7; c.duckT = 0 }
    if (c.cover) {
      const q = c.cover, dq = dist(n.pos, q)
      if (!c.post) { c.holdT -= dt; if (c.holdT <= 0 || d < 4.5) { c.cover = null; n.crouch = false; c.coverT = 2 } }
      if (dq > 0.55) { walk(n, q.x, q.z, 4.6, dt, npcs, true); npcs.face(n, yawTo, dt, 12); n.aiming = false; if (n.ai.stuck > 0.5) c.cover = c.post || null; return }
      stand(n)
      c.duckT = (c.duckT || 0) - dt
      if (c.duckT <= 0) { c.ducked = !c.ducked; c.duckT = c.ducked ? 0.8 + R() * 1.1 : 1.8 + R() * 1.6 }
      n.crouch = c.ducked
      if (c.ducked) { n.aiming = false; return }
    } else {
      n.crouch = false
      c.strafeT = (c.strafeT || 0) - dt
      if (c.strafeT <= 0) { c.strafeT = 0.8 + R() * 1.8; c.strafe = R() < 0.35 ? 0 : R() < 0.5 ? 1 : -1 }
      const fx = Math.sin(yawTo), fz = Math.cos(yawTo)
      let mx = 0, mz = 0, sp = 0
      if (d > cfg.max) { mx = fx; mz = fz; sp = 3.4 } else if (d < cfg.min) { mx = -fx; mz = -fz; sp = 2.3 } else if (c.strafe) { mx = fz * c.strafe; mz = -fx * c.strafe; sp = 2.1 }
      if (sp) { if (!npcs.move(n, mx, mz, sp, dt)) c.strafe = -c.strafe } else stand(n)
    }
  }
  aim(n, p, d)
  c.shotT = (c.shotT || 0) - dt
  if (c.pauseT > 0) { c.pauseT -= dt; return }
  if (c.shotT > 0 || Math.abs(wrap(yawTo - n.yaw)) > 0.3) return
  const w = WEAPONS[gun] || WEAPONS.pistol, D = difficulty(g)
  c.shotT = Math.max(w.rate, 0.11)
  if (!(c.burst > 0)) c.burst = cfg.burst[0] + Math.floor(R() * (cfg.burst[1] - cfg.burst[0] + 1))
  if (--c.burst <= 0) c.pauseT = cfg.pause[0] + R() * (cfg.pause[1] - cfg.pause[0])
  const sp = Math.hypot(p.vel.x, p.vel.z)
  const chance = cfg.acc * L.acc * D.acc * clamp(1.25 - d / (cfg.max * 1.9), 0.15, 1) * (sp > 4 ? 0.5 : sp > 1 ? 0.8 : 1) * (p.vehicle ? 0.5 : 1) * (p.crouch ? 0.7 : 1)
  if (!S.shoot(n, p, w, R() < chance)) { c.cover = c.post || null; c.strafe = c.strafe || 1; c.strafeT = 1; c.pauseT = 0.4 }
}

function findCover(S, n, p) {
  const g = S.game
  let best = null, bd = 13
  for (const v of g.vehicles.list) {
    if (v.vel.lengthSq() > 1 || dist(v.pos, n.pos) > 14 || Math.abs(v.pos.y - n.pos.y) > 2 || v === p.vehicle) continue
    const dx = v.pos.x - p.pos.x, dz = v.pos.z - p.pos.z, l = Math.hypot(dx, dz)
    if (l < 5) continue
    const ux = dx / l, uz = dz / l, a = v.yaw - Math.atan2(ux, uz), ext = Math.min(v.halfLen / Math.max(0.05, Math.abs(Math.cos(a))), v.def.width / 2 / Math.max(0.05, Math.abs(Math.sin(a))))
    const x = v.pos.x + ux * (ext + 0.75), z = v.pos.z + uz * (ext + 0.75), d = Math.hypot(x - n.pos.x, z - n.pos.z)
    if (d >= bd || !g.nav.isOpen(x, z, MASK.land, 0.9)) continue
    if (g.npcs.list.some(o => o !== n && o.cop?.cover && dist(o.cop.cover, { x, z }) < 1.1)) continue
    bd = d; best = { x, z }
  }
  if (best) return best
  // a wall that hides the body but not the eyes
  for (let i = 0; i < 5; i++) {
    const a = R() * 6.28, r = 2.5 + R() * 5, x = n.pos.x + Math.sin(a) * r, z = n.pos.z + Math.cos(a) * r, y = g.nav.heightAt(x, z)
    if (y === null || Math.abs(y - n.pos.y) > 0.8 || !g.nav.isOpen(x, z, MASK.land) || Math.hypot(x - p.pos.x, z - p.pos.z) < 6) continue
    if (S.blocked(x, y + 0.7, z, p.pos.x, p.pos.y + 1.2, p.pos.z) && !S.blocked(x, y + 1.65, z, p.pos.x, p.pos.y + 1.2, p.pos.z)) return { x, z }
  }
  return null
}

export function newCop(opts = {}) {
  return { mode: 'hunt', target: null, unit: null, seat: 0, gun: 'pistol', visT: R() * 0.3, vis: false, pauseT: 0.5, warnT: 0, deadlyT: 0, pullT: 0, sayT: 0, cover: null, post: null, spot: null, tried: false, engaged: false, calm: false, ...opts }
}
