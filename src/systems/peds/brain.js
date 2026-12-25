// The mind of one pedestrian: what they notice, what they make of it, and how they behave until it is over.
import * as THREE from 'three'
import { ARCHETYPES, dress, traits } from './archetypes.js'
import { FACTIONS } from '../gangs/factions.js'
import { angDiff, escape, faceTo, glide, halt, steer, threat, turn } from './move.js'
import { chatTick, choose, drop, run, start, tagAlong } from './tasks.js'

const _d = new THREE.Vector3(), _l = { x: 0, z: 0 }
const R = Math.random
const GUNS = { fist: 0, fists: 0, bat: 0, knife: 0 }
const armed = (o) => o.weapon && !(o.weapon in GUNS)
const local = (a, dx, dz) => { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); _l.x = dx * c - dz * s; _l.z = dx * s + dz * c; return _l }

export function prime(crowd, a) {
  const kind = FACTIONS[a.lookKind] ? 'gang' : ARCHETYPES[a.lookKind] ? a.lookKind : 'local'
  const p = a.ped = {
    crowd, kind, traits: traits(kind, a.seed | 0, a.look || dress(kind, a.seed | 0)), mode: 'calm', until: 0, tier: 0, acc: 0, thinkT: R() * 0.1, senseT: R() * 0.3, roundT: R() * 0.5,
    task: null, path: null, at: 0, gate: -1, kerbT: 0, crossing: false, rush: 0, did: 'stroll', fresh: true, napT: 0, lost: 0,
    probeT: R() * 0.3, barred: false, snag: 0, stuck: 0, paceT: 0, lastX: a.pos.x, lastZ: a.pos.z, okX: a.pos.x, okZ: a.pos.z, groundT: 0, floor: null, walked: 0,
    around: [], aroundT: 0, lead: null, side: 1, mates: 0, foe: null, fx: 0, fz: 0, hd: null, hdT: 0, aimT: 0, drawnT: 0, over: null, overT: 0, glanceT: 0, metT: 0, bumpT: 0,
    mem: null, shelterT: 0, phase: R() * 6.28, sayT: 0, blowT: 0, heading: a.yaw, saw: null,
  }
  a.fixed = false
  return p
}

// back on their feet after Game.knockDown: whatever they were busy with gets its time back
function upAgain(crowd, a, p, now) {
  p.down = false
  p.path = null; p.floor = null; p.groundT = 0; p.okX = a.pos.x; p.okZ = a.pos.z
  a.gaze = null; a.emote = null; a.crouch = false
  if (p.mode === 'flee' || p.mode === 'fight') p.until = Math.max(p.until, now + 6)
  else if (p.foe) setMode(a, p, 'stagger', 1.9)
  else setMode(a, p, 'calm', 0)
}

export function tick(crowd, a, dt) {
  const p = a.ped || prime(crowd, a), g = crowd.game
  const d = p.dist = crowd.nearest(a.pos.x, a.pos.z)
  p.tier = d < 45 ? 0 : d < 95 ? 1 : 2
  if (p.down) upAgain(crowd, a, p, g.time)
  // hurt, or thrown out of a car: other systems ask for flight through these two fields
  if (a.ai.fleeT > 0) {
    const h = a.ai.heading, s = a.ai.fleeT
    a.ai.fleeT = 0
    if (p.mode !== 'fight' && !a.gang) flee(crowd, a, p, a.pos.x - Math.sin(h) * 6, a.pos.z - Math.cos(h) * 6, s)
  }
  p.acc += dt
  p.thinkT -= dt
  if (p.thinkT <= 0) {
    const t = p.acc
    p.acc = 0
    p.thinkT = p.tier === 0 ? 0.028 : p.tier === 1 ? 0.1 : 0.4
    if (p.overT > 0 && (p.overT -= t) <= 0) p.over = null
    if (p.rush > 0) p.rush -= t
    if (p.shelterT > 0) p.shelterT -= t
    if ((p.aroundT -= t) <= 0 && p.tier < 2) { p.aroundT = 0.9; crowd.obstacles(a, p.around) }
    if (p.tier < 2) { p.senseT -= t; if (p.senseT <= 0) { const s = p.tier ? 0.4 : 0.14; p.senseT = s; sense(crowd, a, p, s) } }
    MODES[p.mode](crowd, a, p, t, g)
    if (p.over && p.mode === 'calm' && !a.sit) a.emote = p.over
  }
  glide(crowd, a, p, dt)
}

const setMode = (a, p, mode, secs) => { p.mode = mode; p.until = p.crowd.game.time + secs; p.barred = false; p.snag = 0 }

export function flee(crowd, a, p, x, z, secs = 8, delay = 0) {
  if (p.mode === 'flee') { p.fx = x; p.fz = z; p.until = Math.max(p.until, crowd.game.time + secs); return }
  drop(a, p)
  p.lead = null
  p.foe = null
  p.fx = x; p.fz = z; p.hd = null; p.hdT = 0; p.late = delay
  setMode(a, p, 'flee', secs)
}
export function cower(crowd, a, p, x, z, secs) { drop(a, p); p.fx = x; p.fz = z; setMode(a, p, 'cower', secs) }
export function fight(crowd, a, p, foe, secs = 20) { drop(a, p); p.lead = null; p.foe = foe; p.blowT = 0.4 + R() * 0.4; setMode(a, p, 'fight', secs) }

const runSpeed = (p, a) => (p.kind === 'pensioner' ? 2.7 : p.kind === 'drunk' ? 3.4 : p.kind === 'jogger' ? 6 : 4.7 + p.traits.curious * 0.9) * (a.limp ? 0.55 : 1)

const MODES = {
  calm(crowd, a, p, dt) {
    if (p.lead) { tagAlong(crowd, a, p, dt); return }
    const t = p.task
    if (t) { if (t.talk) chatTick(crowd, a, p); if (p.task) run(crowd, a, p, dt); return }
    halt(a)
    if ((p.napT -= dt) > 0) return
    choose(crowd, a, p)
  },

  flee(crowd, a, p, dt, g) {
    if (p.late > 0) { p.late -= dt; halt(a); turn(a, Math.atan2(p.fx - a.pos.x, p.fz - a.pos.z), dt, 8); return }
    p.hdT -= dt
    if (p.hdT <= 0 || p.barred) {
      p.hdT = 0.55 + R() * 0.3
      p.barred = false
      p.hd = escape(crowd, a, p.fx, p.fz, p.hd)
      if (p.hd === null) { cower(crowd, a, p, p.fx, p.fz, 5); return }
    }
    a.emote = null
    p.crossing = true
    a.ai.onRoad = crowd.grid.isRoad(crowd.grid.at(a.pos.x, a.pos.z))
    steer(crowd, a, p, a.pos.x + Math.sin(p.hd) * 5, a.pos.z + Math.cos(p.hd) * 5, runSpeed(p, a), dt)
    const d = Math.hypot(a.pos.x - p.fx, a.pos.z - p.fz)
    if (g.time > p.until && d > 22 || d > 75) {
      p.crossing = false; a.ai.onRoad = false
      drop(a, p)
      const saw = p.saw
      if (saw && !saw.told && p.traits.curious > 0.35 && !a.limp) { saw.told = true; p.call = saw; p.saw = null; setMode(a, p, 'call', 5) } else setMode(a, p, 'pant', 3 + R() * 4)
    }
  },

  // out of breath, looking back
  pant(crowd, a, p, dt, g) {
    halt(a)
    faceTo(a, { x: p.fx, z: p.fz }, dt, 3)
    if (g.time > p.until) { p.did = 'phone'; p.fresh = false; p.napT = 0; setMode(a, p, 'calm', 0) }
  },

  cower(crowd, a, p, dt, g) {
    halt(a)
    a.emote = 'cower'
    if (g.time > p.until) { a.emote = null; flee(crowd, a, p, p.fx, p.fz, 5) }
  },

  hands(crowd, a, p, dt, g) {
    halt(a)
    a.emote = 'handsup'
    const f = p.foe
    if (!f || !f.alive) { flee(crowd, a, p, p.fx, p.fz, 4); return }
    faceTo(a, f.pos, dt, 8)
    a.gaze = f
    p.fx = f.pos.x; p.fz = f.pos.z
    if (p.aimT > 0) { p.until = Math.max(p.until, g.time + 1.3); if (p.aimT > 9) { p.aimT = 0; cower(crowd, a, p, p.fx, p.fz, 7) } } else if (g.time > p.until) { a.gaze = null; flee(crowd, a, p, p.fx, p.fz, 7) }
  },

  fight(crowd, a, p, dt, g) {
    const f = p.foe, dx = f.pos.x - a.pos.x, dz = f.pos.z - a.pos.z, d = Math.hypot(dx, dz)
    if (!f.alive || f.vehicle || d > 20 || g.time > p.until || a.hp < a.maxHp * 0.36) {
      const won = !f.alive || a.hp >= a.maxHp * 0.36
      a.emote = null
      if (won) { setMode(a, p, 'calm', 0); start(a, p, 'proud', { yaw: a.yaw, acts: [['shrug', 1.8], [null, 1.5]] }); crowd.say(a, 'angry') } else { p.foe = null; flee(crowd, a, p, f.pos.x, f.pos.z, 8) }
      return
    }
    a.gaze = f
    // nobody hits a person who is down
    if (f.downT) { p.blowT = 0.8; a.emote = d < 3 ? 'argue' : null; halt(a); faceTo(a, f.pos, dt, 5); return }
    if (d > 1.15) { a.emote = null; steer(crowd, a, p, f.pos.x, f.pos.z, d > 3 ? 4.4 : 2, dt); return }
    halt(a)
    faceTo(a, f.pos, dt, 10)
    a.emote = null
    if ((p.blowT -= dt) <= 0) {
      p.blowT = 0.75 + R() * 0.7
      a.vis.punch?.()
      crowd.gesture(a, 'p')
      if (R() < 0.75) {
        _d.set(dx / (d || 1), 0, dz / (d || 1))
        g.hurt(f, 4 + R() * 4, { by: a, dir: _d, zone: 'torso', weapon: 'fist' })
        g.audio?.play('punch', { pos: a.pos })
      }
    }
  },

  // a car is about to hit them
  dodge(crowd, a, p, dt, g) {
    if (g.time < p.until) { a.vel.x = p.jx; a.vel.z = p.jz; if (!crowd.grid.at(a.pos.x + p.jx * 0.15, a.pos.z + p.jz * 0.15)) halt(a); return }
    halt(a)
    p.mode = 'calm'
    p.path && (p.gate = p.at, p.rush = 3)
    p.groundT = 0
    if (p.task?.step === 'act') drop(a, p)
    p.over = R() < 0.6 ? 'argue' : null; p.overT = 1.6
    crowd.say(a, p.why)
  },

  // knocked off balance, then a piece of their mind
  stagger(crowd, a, p, dt, g) {
    const left = p.until - g.time
    if (left > 1.9) { a.vel.x = p.jx * (left - 1.9); a.vel.z = p.jz * (left - 1.9); if (!crowd.grid.at(a.pos.x + p.jx * 0.2, a.pos.z + p.jz * 0.2)) halt(a); a.emote = null; return }
    halt(a)
    if (p.foe) { faceTo(a, p.foe.pos, dt, 7); a.gaze = p.foe }
    a.emote = left > 0.4 ? 'argue' : null
    if (left <= 0) { a.gaze = null; a.emote = null; p.foe = null; p.mode = 'calm'; if (p.task?.step === 'act') drop(a, p); else if (p.task?.path) { p.path = p.task.path } }
  },

  // hands low, steps backwards, eyes on the weapon
  back(crowd, a, p, dt, g) {
    const f = p.foe, dx = a.pos.x - f.pos.x, dz = a.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1
    faceTo(a, f.pos, dt, 8)
    a.gaze = f
    a.emote = null
    const x = dx / d, z = dz / d
    if (d < 6 && crowd.grid.at(a.pos.x + x * 0.8, a.pos.z + z * 0.8)) { a.vel.x = x * 1.25; a.vel.z = z * 1.25 } else halt(a)
    if (g.time > p.until) { a.gaze = null; halt(a); if (d < 9) flee(crowd, a, p, f.pos.x, f.pos.z, 3); else setMode(a, p, 'calm', 0) }
  },

  call(crowd, a, p, dt, g) {
    halt(a)
    a.emote = 'phone'
    faceTo(a, { x: p.fx, z: p.fz }, dt, 2)
    if (g.time > p.until - 3.4 && !p.call.said) { p.call.said = true; crowd.say(a, 'police') }
    if (g.time > p.until) {
      const c = p.call
      p.call = null
      g.events.emit('crimeWitnessed', { npc: a, kind: c.kind, pos: c.pos, suspect: c.suspect })
      a.emote = null
      setMode(a, p, 'calm', 0)
    }
  },
}

const calm = (p) => p.mode === 'calm'
const jump = (p, a, x, z) => { p.jx = x; p.jz = z }

function sense(crowd, a, p, dt) {
  const g = crowd.game
  // cars first: they kill
  if (p.mode !== 'dodge') {
    for (const v of crowd.fast) {
      const rx = a.pos.x - v.pos.x, rz = a.pos.z - v.pos.z, sp = v.vel.length()
      if (rx * rx + rz * rz > 900 || Math.abs(a.pos.y - v.pos.y) > 3) continue
      const fx = v.vel.x / sp, fz = v.vel.z / sp, f = rx * fx + rz * fz, s = rx * fz - rz * fx
      if (f < 0 || Math.abs(s) > v.def.width / 2 + 0.75) continue
      const t = (f - v.halfLen) / sp
      if (t > 0.95) { if (t < 3 && p.crossing && p.mode === 'calm') p.rush = 1.5; continue }
      const side = s >= 0 ? 1 : -1
      let jx = fz * side, jz = -fx * side
      if (!crowd.grid.at(a.pos.x + jx * 1.5, a.pos.z + jz * 1.5) && crowd.grid.at(a.pos.x - jx * 2.5, a.pos.z - jz * 2.5)) { jx = -jx; jz = -jz }
      if (a.sit) { drop(a, p) }
      const l = local(a, jx, jz)
      a.vis.dodge?.(l)
      crowd.gesture(a, 'd', l)
      jump(p, a, jx * 5.2, jz * 5.2)
      p.until = g.time + 0.42
      p.mode = 'dodge'; p.why = 'dodge'
      a.emote = null
      return
    }
  }
  if (p.mode === 'dodge' || p.mode === 'stagger') return
  let aimed = false
  for (const o of g.playerList()) {
    if (!o.alive) continue
    const dx = o.pos.x - a.pos.x, dz = o.pos.z - a.pos.z, d = Math.hypot(dx, dz)
    if (d > 30 || Math.abs(o.pos.y - a.pos.y) > 4) continue
    const mem = p.mem?.get(o.id), now = g.time
    if (mem && mem.fear > now && d < 17 && !o.vehicle && (calm(p) || p.mode === 'pant') && Math.abs(angDiff(Math.atan2(dx, dz), a.yaw)) < 1.7) {
      if (!a.stand && !(p.talkT > now) && now > (mem.next || 0) && recall(crowd, a, p, o, mem, d, now)) return
    }
    if (o.vehicle) continue
    const gun = armed(o)
    // looking down a barrel
    if (gun && o.aiming && d < 24) {
      const off = Math.abs(angDiff(Math.atan2(-dx, -dz), o.yaw))
      if (off < 0.05 + 0.55 / Math.max(1, d)) {
        aimed = true
        p.aimT += dt
        if (a.gang) { if (p.aimT > 0.7) { p.aimT = 0; crowd.game.gangs?.provoked(a, o); return } } else if (p.aimT > 0.2 && p.mode !== 'hands' && p.mode !== 'cower' && !(p.mode === 'flee' && d > 4)) {
          p.fx = o.pos.x; p.fz = o.pos.z
          p.saw = { kind: 'threat', pos: { x: a.pos.x, y: a.pos.y, z: a.pos.z }, suspect: o }
          if (p.traits.nerve > 0.92 && d < 3) { crowd.say(a, 'angry'); fight(crowd, a, p, o, 9) }
          else if (d > 13 && R() < 0.6) { crowd.say(a, 'scared'); flee(crowd, a, p, o.pos.x, o.pos.z, 7) }
          else if (p.traits.nerve < 0.18) { crowd.say(a, 'plead'); cower(crowd, a, p, o.pos.x, o.pos.z, 7) }
          else { drop(a, p); p.foe = o; crowd.say(a, 'plead'); setMode(a, p, 'hands', 4.5) }
          remember(p, o, 60)
          crowd.game.city?.memory.note(a, 'threat', o)
          return
        }
      }
    }
    if (p.mode !== 'calm') continue
    const sp = Math.hypot(o.vel.x, o.vel.z), closing = sp > 0.1 ? -(o.vel.x * dx + o.vel.z * dz) / (sp * (d || 1)) : 0
    // run into, or hit by somebody flying past
    if (d < (o.vis.ragdollActive ? 1.3 : 0.95) && sp > 1.9 && closing > 0.35) { bump(crowd, a, p, o, sp, false); return }
    if (a.sit) { if (d < 5 && now > p.glanceT) glance(crowd, a, p, o, now); continue }
    // somebody charging at them: out of the way
    if (sp > 3.8 && closing > 0.86 && d < 5.5 && d > 0.9) {
      const s = dx * o.vel.z - dz * o.vel.x, k = (s > 0 ? 1 : -1) / sp, jx = o.vel.z * -k, jz = -o.vel.x * -k
      if (crowd.grid.at(a.pos.x + jx, a.pos.z + jz) && !crowd.grid.isRoad(crowd.grid.at(a.pos.x + jx, a.pos.z + jz))) {
        const l = local(a, jx, jz)
        a.vis.dodge?.(l); crowd.gesture(a, 'd', l)
        jump(p, a, jx * 2.6, jz * 2.6)
        a.gaze = o
        p.mode = 'dodge'; p.why = 'annoyed'; p.until = now + 0.32
        return
      }
    }
    // a drawn weapon held in their face
    const facing = Math.abs(angDiff(Math.atan2(-dx, -dz), o.yaw)) < 0.6
    if (gun && !a.gang && !a.stand && !(p.talkT > now) && d < 3.6 && facing && sp < 2.5) {
      if ((p.drawnT += dt) > 0.9 && p.traits.nerve < 0.85) { p.drawnT = 0; drop(a, p); p.foe = o; crowd.say(a, R() < 0.5 ? 'scared' : 'plead'); setMode(a, p, 'back', 2.2); return }
    } else if (p.drawnT > 0) p.drawnT -= dt * 0.5
    if (d < 7 && now > p.glanceT) glance(crowd, a, p, o, now, mem)
  }
  if (!aimed && p.aimT > 0) p.aimT = Math.max(0, p.aimT - dt * 1.5)
  if (a.gaze && p.gazeT && g.time > p.gazeT && calm(p) && !p.task?.talk) { a.gaze = null; p.gazeT = 0 }
  if ((p.roundT -= dt) <= 0) { p.roundT = 0.7 + R() * 0.5; if (calm(p)) crowd.curious(a, p) }
}

// knocked by a player. shown: the other side has already played the stumble
export function bump(crowd, a, p, o, sp, shown) {
  const now = crowd.game.time
  if (a.downT || now < p.bumpT || p.mode === 'flee' || p.mode === 'fight') return
  p.bumpT = now + 1.2
  const m = remember(p, o, 0), hard = sp > 4.6, dx = a.pos.x - o.pos.x, dz = a.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 1, l = local(a, dx / d, dz / d)
  m.bumps++
  if (!shown) a.vis.stagger?.(l)
  crowd.gesture(a, 's', l)
  if (a.sit || p.mode !== 'calm') drop(a, p)
  jump(p, a, dx / d * (hard ? 4.2 : 2.2), dz / d * (hard ? 4.2 : 2.2))
  p.foe = o
  crowd.say(a, hard ? 'pain' : 'annoyed', true)
  // a sprinter at full speed, or somebody tumbling through the air, takes them off their feet
  if (o.vis.ragdollActive ? sp > 3 : sp > 5.6 && R() < (p.kind === 'pensioner' ? 0.95 : 0.65)) { crowd.floor(a, dx / d * sp * 0.55, 1.3, dz / d * sp * 0.55); return }
  if (hard && o.isPlayer) crowd.game.city?.memory.note(a, 'insulted', o)
  if (a.gang) { if (m.bumps > 1) { crowd.game.gangs?.provoked(a, o); return } } else if (m.bumps > 1 && p.traits.nerve > 0.62) { crowd.say(a, 'angry', true); fight(crowd, a, p, o, 14); return }
  setMode(a, p, 'stagger', 2.6)
  if (hard) crowd.later(0.9, () => { if (a.alive && a.ped === p && p.mode === 'stagger') crowd.say(a, 'annoyed', true) })
}

// somebody they have reason to dislike: most keep away, some shout, some ring the police and a few settle the score
function recall(crowd, a, p, o, mem, d, now) {
  mem.next = now + 16 + R() * 14
  const n = p.traits.nerve, bad = mem.s ?? -0.5, gun = armed(o)
  if (mem.heard) {
    if (d > 9) { mem.next = now + 1; return false }
    crowd.say(a, 'heard', true)
    p.foe = o; setMode(a, p, 'back', 2)
    return true
  }
  if (n > 0.66 && !gun && d < 8 && (mem.why === 'hit' || mem.why === 'robbed' || mem.why === 'insulted')) { crowd.say(a, 'payback', true); fight(crowd, a, p, o, 15); return true }
  if (d > 7 && bad < -0.5 && p.traits.curious > 0.55 && R() < 0.5) {
    crowd.say(a, 'recognise', true)
    drop(a, p); p.fx = o.pos.x; p.fz = o.pos.z
    p.call = { kind: 'assault', pos: { x: o.pos.x, y: o.pos.y, z: o.pos.z }, suspect: o }
    setMode(a, p, 'call', 5)
    return true
  }
  if (n > 0.45 && !gun && !a.sit) { crowd.say(a, 'insult', true); a.gaze = o; p.gazeT = now + 3; p.over = 'argue'; p.overT = 2.6; return true }
  crowd.say(a, 'recognise', true)
  flee(crowd, a, p, o.pos.x, o.pos.z, 7)
  return true
}

// a look at whoever comes by, now and then a word or a wave
function glance(crowd, a, p, o, now, mem) {
  const h = angDiff(Math.atan2(o.pos.x - a.pos.x, o.pos.z - a.pos.z), a.yaw)
  if (Math.abs(h) > 1.75) { p.glanceT = now + 0.5; return }
  p.glanceT = now + 6 + R() * 9
  if (p.task?.talk) return
  a.gaze = o
  p.gazeT = now + 1.4 + R() * 1.8
  if (mem?.grateful > now) { p.over = 'wave'; p.overT = 2.4; crowd.say(a, 'thanks', true); return }
  if (now > p.metT && R() < 0.1 + p.traits.friendly * 0.22) { p.metT = now + 60; if (p.traits.friendly > 0.75 && !a.sit) { p.over = 'wave'; p.overT = 1.8 } crowd.say(a, 'greet') }
}

export function remember(p, who, fear) {
  const now = p.crowd.game.time
  p.mem ??= new Map()
  let m = p.mem.get(who.id)
  if (!m) p.mem.set(who.id, m = { fear: 0, grateful: 0, bumps: 0 })
  if (fear) m.fear = Math.max(m.fear, now + fear)
  return m
}
