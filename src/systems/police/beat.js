// What officers do when nobody has stars: walk the beat, talk, look at a scene, wave traffic round a wreck, and run
// after thieves. These are modes of the officer brain (officer.js).
import { G, walkGrid } from '../peds/grid.js'
import { LEVELS } from './levels.js'

const R = Math.random
const PAVE = 1 << G.pave | 1 << G.other
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const stop = (n) => { n.vel.x = 0; n.vel.z = 0 }
const turn = (n, p, dt, npcs) => npcs.face(n, Math.atan2(p.x - n.pos.x, p.z - n.pos.z), dt, 7)

// follow way points; true once there
function follow(n, c, speed, dt, npcs) {
  const w = c.way?.[c.wayI]
  if (!w) return true
  const dx = w.x - n.pos.x, dz = w.z - n.pos.z, d = Math.hypot(dx, dz)
  if (d < 0.7) { c.wayI++; return c.wayI >= c.way.length }
  const h = Math.atan2(dx, dz)
  npcs.face(n, h, dt, 7)
  if (!npcs.move(n, dx / d, dz / d, speed, dt) && n.ai.stuck > 0.7) { c.way = null; return true }
  return false
}

function near(S, n, r) {
  let best = null, bd = r
  for (const o of S.game.npcs.list) if (o.kind === 'ped' && o.alive && !o.vehicle && !o.downT && !(o.ai.fleeT > 0) && !o.brain) { const d = dist(o.pos, n.pos); if (d < bd) { bd = d; best = o } }
  return best
}

// a player who waves a gun about in front of an officer
function gunInHand(S, n, c, dt, npcs) {
  const g = S.game
  if ((c.lookT = (c.lookT || 0) - dt) <= 0) {
    c.lookT = 0.35
    c.armed = null
    if (g.wanted.enabled) for (const p of g.playerList()) if (p.alive && !p.vehicle && p.weapon && p.weapon !== 'bat' && (p.aiming || g.time > (c.toldT || 0)) && dist(p.pos, n.pos) < (p.aiming ? 17 : 8) && S.sees(n, p, dist(p.pos, n.pos))) { c.armed = p; break }
  }
  const p = c.armed
  if (!p) { c.warned = Math.max(0, (c.warned || 0) - dt * 0.4); return false }
  stop(n); turn(n, p.pos, dt, npcs)
  n.gaze = p
  n.emote = 'point'
  S.say('away', n)
  c.warned = (c.warned || 0) + dt * (p.aiming ? 1.5 : 0.7)
  // carrying one earns a warning, pointing it a star
  if (!p.aiming && c.warned > 3) { c.warned = 1; c.toldT = g.time + 40; n.emote = null }
  if (c.warned > 5) { c.warned = 0; g.wanted.crime(p, 1, { kind: 'armed', seen: true }) }
  return true
}

export const beatModes = {
  beat(S, n, c, dt, npcs) {
    n.aiming = false; n.crouch = false
    if (n.weapon) S.arm(n, null)
    if (gunInHand(S, n, c, dt, npcs)) return
    c.beatT = (c.beatT || 0) - dt
    if (c.do === 'walk') { n.emote = null; n.gaze = null; if (follow(n, c, 1.35, dt, npcs) || c.beatT <= 0) c.do = null; return }
    if (c.do === 'talk') {
      const o = c.pal
      if (!o || !o.alive || c.beatT <= 0 || o.ai.fleeT > 0) { c.do = null; c.pal = null; n.emote = null; n.gaze = null; return }
      const d = dist(o.pos, n.pos)
      if (d > 1.9) { n.emote = null; if (d > 14) c.do = null; else npcs.face(n, npcs.approach(n, o.pos.x, o.pos.z, 1.7, dt), dt); return }
      stop(n); turn(n, o.pos, dt, npcs)
      n.gaze = o
      n.emote = Math.sin(S.game.time * 0.9 + n.seed) > -0.2 ? 'talk' : null
      S.say('hello', n)
      return
    }
    // peds: a player talks to them (city/talk.js)
    if (c.do === 'hear') { stop(n); n.emote = c.beatT > c.hearT ? c.nod : null; n.gaze = c.pal; if (c.pal?.alive) turn(n, c.pal.pos, dt, npcs); if (c.beatT <= 0 || !c.pal?.alive || dist(c.pal.pos, n.pos) > 7) { c.do = null; c.pal = null; n.gaze = null; n.emote = null } return }
    if (c.do === 'watch') { stop(n); n.yaw += Math.sin(S.game.time * 0.6 + n.seed) * 0.35 * dt; if (c.beatT <= 0) { c.do = null; n.emote = null } return }
    const r = R(), pal = r < 0.35 ? near(S, n, 11) : null
    if (pal) { c.do = 'talk'; c.pal = pal; c.beatT = 7 + R() * 7; return }
    if (r > 0.82) { c.do = 'watch'; n.emote = R() < 0.4 ? 'watch' : R() < 0.5 ? 'drink' : null; c.beatT = 5 + R() * 8; return }
    // one path search at a time for all police
    if (S.game.time - (S.pathAt || 0) < 0.25) { stop(n); return }
    S.pathAt = S.game.time
    c.way = walkGrid(S.game).stroll(n.pos.x, n.pos.z, n.yaw + (R() - 0.5) * 0.8, 45 + R() * 40, PAVE, { turn: 0.25, offset: 0.4 })
    c.wayI = 1
    if (c.way) { c.do = 'walk'; c.beatT = 70 } else { c.do = 'watch'; c.beatT = 5 }
  },

  // somebody called: go there, look, ask, leave
  scene(S, n, c, dt, npcs) {
    const j = c.job
    n.aiming = false; n.crouch = false
    if (!j) { c.mode = 'home'; return }
    if (gunInHand(S, n, c, dt, npcs)) return
    c.stepT = (c.stepT || 0) + dt
    const next = () => { c.step = (c.step || 0) + 1; c.stepT = 0; n.emote = null; n.gaze = null }
    if (!c.step) {
      if (!c.spot) { const a = n.seed % 6.28; c.spot = { x: j.x + Math.sin(a) * (j.kind === 'crash' ? 5 : 2.6), z: j.z + Math.cos(a) * (j.kind === 'crash' ? 5 : 2.6) } }
      const d = dist(n.pos, c.spot)
      if (d < 1 || c.stepT > 28) { next(); return }
      npcs.face(n, npcs.approach(n, c.spot.x, c.spot.z, j.calm ? 2.2 : 4.2, dt), dt, 9)
      return
    }
    if (j.kind === 'crash') {
      // stand by the wreck and wave the traffic past
      stop(n)
      n.yaw += Math.sin(S.game.time * 0.8) * 0.5 * dt
      n.emote = c.stepT % 5 < 3 ? 'hail' : 'point'
      S.say('traffic', n)
      if (c.stepT > 22) { n.emote = null; c.job = null; c.spot = null; c.mode = 'home' }
      return
    }
    if (c.step === 1) { stop(n); n.crouch = c.stepT > 0.8 && c.stepT < 3.2 && j.kind !== 'shots'; turn(n, j, dt, npcs); if (c.stepT > 4.2) next(); return }
    if (c.step === 2) {
      if (!c.pal || c.stepT === 0) c.pal = c.pal || near(S, n, 18)
      const o = c.pal
      if (!o || !o.alive || c.stepT > 14) { c.pal = null; next(); return }
      if (dist(o.pos, n.pos) > 1.9) { n.emote = null; npcs.face(n, npcs.approach(n, o.pos.x, o.pos.z, 2.3, dt), dt); return }
      stop(n); turn(n, o.pos, dt, npcs); n.gaze = o
      n.emote = c.stepT % 4 < 2.3 ? 'talk' : 'read'
      S.say('ask', n)
      return
    }
    stop(n)
    n.emote = 'phone'
    if (c.stepT > 2.5) { S.say('clear', n); n.emote = null; c.job = null; c.spot = null; c.pal = null; c.step = 0; c.mode = 'home' }
  },

  // after somebody who is not a player
  collar(S, n, c, dt, npcs) {
    const o = c.suspect, g = S.game
    c.chaseT = (c.chaseT || 0) + dt
    if (!o || !g.npcs.byId.has(o.id) || c.chaseT > 45) { c.suspect = null; c.mode = 'home'; n.emote = null; return }
    const d = dist(o.pos, n.pos)
    if (!o.alive) { c.suspect = null; c.job = { x: o.pos.x, y: o.pos.y, z: o.pos.z, kind: 'body', calm: true }; c.step = 0; c.spot = null; c.mode = 'scene'; return }
    if (o.kind === 'enemy') { S.gunfight(n, c, dt, npcs, o, d, LEVELS[2]); return }
    n.aiming = false
    if (o.cuffed) {
      stop(n); turn(n, o.pos, dt, npcs)
      n.emote = 'point'
      if (o.cuffed === n) c.holdT = (c.holdT || 0) + dt
      if (o.cuffed === n && c.holdT > 5) {
        // into the nearest patrol car; without one he waits for it with them
        if (!c.called) { c.called = true; if (!c.unit) S.report({ x: o.pos.x, y: o.pos.y, z: o.pos.z, kind: 'pickup' }) }
        const u = S.units.find(u => !u.gone && !u.v.wrecked && Math.abs(u.v.speed) < 1 && dist(u.v.pos, o.pos) < 45 && u.v.def.seats.length > 3 && [2, 3].some(i => !u.v.occupants[i]))
        if (u) S.seat(o, u.v, [2, 3].find(i => !u.v.occupants[i]))
        else if (c.holdT < 50) { c.chaseT = 0; return }
      }
      if (o.cuffed !== n || c.holdT > 5) { n.emote = null; c.suspect = null; c.holdT = 0; c.called = false; c.mode = 'home' }
      return
    }
    n.emote = null
    if (d > 1.3) { if (d > 6) npcs.face(n, npcs.approach(n, o.pos.x, o.pos.z, 5.7, dt), dt, 10); else { const h = Math.atan2(o.pos.x - n.pos.x, o.pos.z - n.pos.z); npcs.face(n, h, dt, 10); npcs.move(n, Math.sin(h), Math.cos(h), 5.7, dt) } S.say('halt', n); return }
    S.tackle(n, o)
  },
}
