// What people do when nothing is the matter. A task: go somewhere, take up a position, do something for a while, leave.
//   { id, go: path | null, x, z, yaw (exact place to stand), emote, sit, dur, slot, acts: [[emote, seconds]...], walk: emote on the way, say }
import { SEAT_H } from '../../game/NPCs.js'
import * as THREE from 'three'
import { ARCHETYPES } from './archetypes.js'
import { G } from './grid.js'
import { angDiff, OPEN, faceTo, floorAt, follow, halt, steer, turn } from './move.js'

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _hit = {}, _h2 = {}
const R = Math.random, between = (a, b) => a + R() * (b - a), one = (l) => l[Math.floor(R() * l.length)]
const SAND = 1 << G.sand

// a wall to lean on or a window to look in, beside the walker: { x, z, nx, nz } or null
function wallNear(crowd, a, reach = 5) {
  const w = crowd.game.world
  if (!w.ready(a.pos.x, a.pos.z, 8)) return null
  const turnBy = R() < 0.5 ? 1 : -1
  for (const da of [1.57, -1.57, 0.8, -0.8]) {
    const h = a.yaw + da * turnBy
    _d.set(Math.sin(h), 0, Math.cos(h)); _o.set(a.pos.x, a.pos.y + 1.15, a.pos.z)
    if (!w.raycast(_o, _d, reach, _hit) || Math.abs(_hit.normal.y) > 0.2) continue
    let nx = _hit.normal.x, nz = _hit.normal.z
    const l = Math.hypot(nx, nz) || 1
    nx /= l; nz /= l
    if (nx * _d.x + nz * _d.z > 0) { nx = -nx; nz = -nz }
    const px = _o.x + _d.x * _hit.distance, pz = _o.z + _d.z * _hit.distance
    // flat and tall enough: the same distance at knee, hip and head, and a shoulder's width to both sides
    let flat = true
    _d.set(-nx, 0, -nz)
    for (const [s, y] of [[0, 0.45], [0, 1.85], [0.4, 1.1], [-0.4, 1.1]]) {
      _o.set(px + nx * 0.8 + nz * s, a.pos.y + y, pz + nz * 0.8 - nx * s)
      if (!w.raycast(_o, _d, 1.1, _h2) || Math.abs(_h2.distance - 0.8) > 0.08) { flat = false; break }
    }
    const y = flat ? floorAt(crowd.game, px + nx * 0.4, pz + nz * 0.4, a.pos.y) : null
    if (!flat || y === null || Math.abs(y - a.pos.y) > 0.3 || crowd.taken(px + nx * 0.5, pz + nz * 0.5, 1.3, a)) continue
    return { x: px, z: pz, nx, nz }
  }
  return null
}

const atWall = (w, off, extra) => ({ x: w.x + w.nx * off, z: w.z + w.nz * off, yaw: Math.atan2(w.nx, w.nz), hug: true, ...extra })

function atSlot(crowd, a, p, uses, r, extra) {
  const s = crowd.game.streetlife?.findSlot(a.pos.x, a.pos.z, r, uses, 0.6)
  if (!s || crowd.taken(s.x, s.z, 0.6, a)) return null
  const path = crowd.path(a, p, s.fx, s.fz)
  if (!path) return null
  s.by = a.id
  const e = typeof extra === 'function' ? extra(s) : extra
  return { path, x: s.x, z: s.z, y: s.y, yaw: s.yaw, sit: s.sit, slot: s, ...e }
}

const READ = [['read', 14], ['read', 11], [null, 4]], IDLE = [[null, 6], [null, 5]]
const seated = (p) => p.kind === 'pensioner' ? one([READ, READ, IDLE]) : p.kind === 'office' ? one([READ, [['phone', 11], [null, 5]], [['eat', 9], [null, 4]]]) : one([IDLE, [['drink', 9], [null, 6]], [['text', 9], [null, 5]], [['smoke', 14], [null, 4]], [['eat', 10], [null, 5]]])

// each maker returns a task or null when it cannot be done here
export const HABITS = {
  stroll: (c, a, p) => { const path = c.stroll(a, p); return path && { path, walk: p.kind === 'drunk' ? 'drink' : null } },
  phonewalk: (c, a, p) => { const path = c.stroll(a, p); return path && { path, walk: 'phone', say: 'phone' } },
  photo: (c, a, p) => { const y = c.view(a); return y === null ? null : { yaw: y, acts: [[null, 0.8], ['photo', between(4, 7)], [null, 1], ['photo', between(2, 4)]] } },
  point: (c, a) => { const y = c.view(a); return y === null ? null : { yaw: y, acts: [['point', 2.6], [null, 1.5], ['watch', 3]] } },
  window: (c, a) => { const w = wallNear(c, a); return w && atWall(w, 0.95, { yaw: Math.atan2(-w.nx, -w.nz), acts: [['watch', between(4, 9)], [R() < 0.4 ? 'point' : null, 2], [R() < 0.4 ? 'shrug' : null, 1.8]] }) },
  lean: (c, a) => { const w = wallNear(c, a); return w && atWall(w, 0.3, { acts: [['lean', between(14, 34)]] }) },
  smoke: (c, a) => { const w = wallNear(c, a); return { ...(w ? atWall(w, 0.55) : { yaw: a.yaw + between(-1, 1) }), acts: [['smoke', between(14, 26)]] } },
  corner: (c, a) => { const w = wallNear(c, a, 7); return w && atWall(w, 0.3, { acts: [['lean', between(16, 30)], [null, between(5, 10)], ['smoke', between(10, 18)], ['lean', between(16, 30)]], looks: true }) },
  watchpost: (c, a) => { const w = wallNear(c, a, 7); return w && atWall(w, 0.7, { acts: [[null, between(20, 40)], ['watch', 4], [null, between(12, 25)]], looks: true }) },
  slump: (c, a) => { const w = wallNear(c, a); return w && atWall(w, 0.32, { sit: 'ground', acts: [['drink', 8], [null, between(14, 30)]] }) },
  sweep: (c, a) => { const w = wallNear(c, a); return w && atWall(w, 1.5, { yaw: Math.atan2(w.nz, -w.nx), acts: [['sweep', between(18, 34)]], drift: 0.22 }) },
  sit: (c, a, p) => atSlot(c, a, p, ['sit'], 45, { acts: seated(p) }),
  cafe: (c, a, p) => atSlot(c, a, p, ['cafe'], 50, { acts: one([[['drink', 12], [null, 6], ['drink', 9]], [['eat', 12], ['drink', 8]], [['read', 16], ['drink', 6]]]) }),
  kiosk: (c, a, p) => { const j = c.game.vendors?.join(a, p); return j ? { ...j, id2: 'queue' } : HABITS.newsstand(c, a, p) },
  newsstand: (c, a, p) => atSlot(c, a, p, ['shop', 'newsbox', 'read'], 45, { acts: [[null, 1.5], ['point', 1.6], ['talk', 3], [null, 2]], then: () => ({ walk: one(['eat', 'drink']) }) }),
  read: (c, a, p) => atSlot(c, a, p, ['sit'], 45, { acts: READ }) || { yaw: a.yaw, acts: [['read', between(8, 15)]] },
  busstop: (c, a, p) => atSlot(c, a, p, ['bus'], 60, { acts: one([[[null, 12], ['watch', 4], [null, 12]], [['read', 22], [null, 5]], [['text', 12], [null, 9]]]) }),
  hail: (c, a) => { const h = c.kerbward(a); return h && { x: h.x, z: h.z, yaw: h.yaw, acts: [['hail', 3.4], [null, 2.5], ['hail', 3.4], ['shrug', 1.8]], say: 'hail' } },
  sun: (c, a, p) => atSlot(c, a, p, ['sun'], 80, { acts: [[null, between(45, 110)]] }),
  sand: (c, a, p) => atSlot(c, a, p, ['sand', 'sun'], 80, (s) => s.use === 'sand' ? { acts: [[null, between(25, 50)]] } : { sit: 'ground', acts: [['read', 15], [null, between(15, 30)]] }),
  breather: (c, a) => ({ yaw: a.yaw, acts: [[null, between(3, 6)]] }),
  phone: (c, a, p) => atSlot(c, a, p, ['phonebox'], 30, { acts: [['phone', between(12, 22)]], say: 'phone' }) || { yaw: a.yaw + between(-1, 1), acts: [['phone', between(9, 18)]], say: 'phone' },
  text: (c, a) => ({ yaw: a.yaw, acts: [['text', between(6, 13)]] }),
  eat: (c, a, p) => { const path = c.stroll(a, p); return path && { path, walk: 'eat' } },
  drink: (c, a) => ({ yaw: a.yaw + between(-1, 1), acts: [['drink', between(6, 12)]] }),
  dance: (c, a) => ({ yaw: a.yaw + between(-2, 2), acts: [['dance', between(8, 18)]] }),
  busk: (c, a, p) => atSlot(c, a, p, ['busk'], 90, { acts: [['dance', between(35, 60)], ['wave', 2]], show: true }),
  car: (c, a, p) => c.carFor(a, p),
  tag: (c, a) => { const g = c.game.gangs, w = a.gang && g?.free && !g.tags.list.some(q => q.f === a.gang && Math.hypot(q.x - a.pos.x, q.z - a.pos.z) < 16) ? wallNear(c, a, 8) : null; return w && atWall(w, 0.62, { yaw: Math.atan2(-w.nx, -w.nz), acts: [['watch', 1], ['point', 5.5], ['watch', 2]], spray: true, then: () => { if (g.on) g.paint(a, w) } }) },
}
const DARK = { read: 0.05, photo: 0.4, sun: 0, sand: 0.1, sweep: 0.2, window: 0.5, cafe: 0.5 }

export function choose(crowd, a, p) {
  if (!crowd.maySearch()) return false
  const rain = crowd.rain, night = crowd.game.sky.night, h = ARCHETYPES[p.kind].habits
  if (rain > 0.25 && !p.traits.umbrella && p.shelterT <= 0) { p.shelterT = 25; const s = crowd.shelter(a, p); if (s) return start(a, p, 'shelter', s) }
  // people do one thing, then walk on for a bit
  const again = p.did === 'stroll' || p.did === 'phonewalk' || p.did === 'eat'
  let id = 'stroll'
  if ((again || p.fresh) && !crowd.grid.isRoad(crowd.grid.at(a.pos.x, a.pos.z))) {
    let total = 0
    // a street where everybody sits looks dead: enough of them are resting already
    const full = crowd.resting > 0.3
    const weight = (k) => h[k] * (full && REST[k] ? 0.08 : 1) * (p.mates && !WITH_MATES[k] ? 0 : 1) * (k === 'stroll' ? 1 : (1 - night * (1 - (DARK[k] ?? 1))) * (rain > 0.25 ? (k === 'stroll' || k === 'busstop' || k === 'hail' ? 1 : 0.1) : 1))
    for (const k in h) total += weight(k)
    let x = R() * total
    for (const k in h) { x -= weight(k); if (x <= 0) { id = k; break } }
  }
  p.fresh = false
  const go = crowd.game.routines?.errand(a, p)
  if (go) { p.lost = 0; return start(a, p, 'errand', go) }
  if (!crowd.maySearch()) return false
  let t = HABITS[id](crowd, a, p)
  if (!t && id !== 'stroll') { p.did = 'stroll'; t = HABITS[id = 'stroll'](crowd, a, p) }
  if (!t) { p.napT = 1.5 + R() * 2; p.lost++; return false }
  p.lost = 0
  return start(a, p, t.id2 || id, t)
}
const REST = { sit: 1, cafe: 1, sun: 1, sand: 1, read: 1, busstop: 1, slump: 1 }
const WITH_MATES = { stroll: 1, photo: 1, window: 1, point: 1, smoke: 1, breather: 1, drink: 1, dance: 1, eat: 1, text: 1 }

export function start(a, p, id, t) {
  drop(a, p)
  t.id = id
  t.i = -1; t.actT = 0; t.sayT = 2 + R() * 4
  t.step = t.path ? 'go' : t.x !== undefined ? 'dock' : 'act'
  t.dockT = 0
  p.task = t
  p.path = t.path || null
  p.at = 1
  p.gate = -1; p.kerbT = 0; p.stuck = 0; p.snag = 0; p.paceT = 0
  p.lastX = a.pos.x; p.lastZ = a.pos.z
  a.emote = t.walk || null
  return true
}

// end whatever is going on, stand up and give the place back
export function drop(a, p) {
  const t = p.task
  if (t) {
    if (t.slot && t.slot.by === a.id) t.slot.by = null
    if (t.onEnd) t.onEnd()
    p.did = t.id
  }
  if (a.sit) {
    p.crowd.game.npcs.setSit(a, null)
    if (t?.slot) { a.pos.x = t.slot.fx; a.pos.z = t.slot.fz; p.groundT = 0 }
  }
  a.fixed = false
  a.emote = null
  a.crouch = false
  a.gaze = null
  p.task = null
  p.path = null
  if (p.crossing) { p.crossing = false; a.ai.onRoad = false }
}

// pushed off their spot for a moment: whoever queues or sells steps back, anybody else does something new
export function jolt(a, p) { const t = p.task; if (t?.step !== 'act') return; if (t.id === 'queue' || t.id === 'vend') { t.step = 'dock'; t.dockT = 0; a.fixed = false } else drop(a, p) }

function speak(crowd, a, t) { const s = crowd.game.city?.talk?.mono(a, t); if (s) t.sayT = s; else { t.sayT = 6 + R() * 8; crowd.say(a, t.say) } }
export function run(crowd, a, p, dt) {
  const t = p.task
  if (t.step === 'go') {
    const wet = crowd.rain > 0.3 && !a.umbrella ? 1.7 : 1
    const r = follow(crowd, a, p, p.traits.speed * wet * (t.pace || 1), dt)
    a.emote = r === 'wait' ? (t.walk === 'phone' ? 'phone' : null) : t.walk || null
    if (t.say && p.tier === 0 && (t.sayT -= dt) <= 0) { speak(crowd, a, t) }
    if (r === 'done') { if (t.x !== undefined) { t.step = 'dock'; t.dockT = 0 } else if (t.acts) t.step = 'act'; else finish(crowd, a, p) }
    else if (r === 'lost' && t.goal && t.goal.n-- > 0) { t.step = 'seek'; halt(a) }
    else if (r === 'lost') { drop(a, p); p.napT = 0.3 + R() * 0.8; p.lost++ }
    return
  }
  // the way is barred: now that this is known, look for another one
  if (t.step === 'seek') {
    if (!crowd.maySearch()) return
    const path = crowd.path(a, p, t.goal.x, t.goal.z, 900)
    if (!path) { drop(a, p); p.napT = 0.5; return }
    p.path = path; p.at = 1; p.gate = -1; p.kerbT = p.stuck = p.snag = p.paceT = 0; p.barred = false; p.lastX = a.pos.x; p.lastZ = a.pos.z
    t.step = 'go'
    return
  }
  if (t.slot?.gone) { drop(a, p); return }
  if (t.step === 'dock') {
    // the last steps go straight to the spot, then turn the right way round
    t.dockT += dt
    const tx = t.slot && t.sit ? t.slot.fx : t.x, tz = t.slot && t.sit ? t.slot.fz : t.z, d = Math.hypot(tx - a.pos.x, tz - a.pos.z)
    if (d > 0.14 && t.dockT < 6) { if (!steer(crowd, a, p, tx, tz, Math.min(p.traits.speed, 0.5 + d * 1.6, d / dt), dt, !!t.slot || !!t.free || d < 0.9) && p.snag > 1.2) { drop(a, p); p.napT = 0.5 } return }
    if (t.dockT >= 6) { drop(a, p); p.napT = 0.5; return }
    halt(a)
    const yaw = t.at ? Math.atan2(t.at.x - a.pos.x, t.at.z - a.pos.z) : t.yaw ?? a.yaw
    turn(a, yaw, dt, 7)
    if (Math.abs(angDiff(yaw, a.yaw)) > 0.12) return
    if (t.sit) { a.fixed = true; crowd.game.npcs.setSit(a, t.sit); t.fromX = a.pos.x; t.fromZ = a.pos.z; t.fromY = a.pos.y } else if (t.slot || t.hug) { a.fixed = true; a.pos.x = tx; a.pos.z = tz }
    t.step = 'act'
    t.setT = 0
    if (t.enter) { t.enter(); return }
    if (t.show) crowd.show(a, t)
  }
  // act
  halt(a)
  if (t.crouch) a.crouch = true
  if (t.sit && t.setT < 1) { t.setT = Math.min(1, t.setT + dt / 0.55); const k = t.setT * t.setT * (3 - 2 * t.setT), y = (t.y ?? t.fromY) + (SEAT_H[t.sit] || 0); a.pos.x = t.fromX + (t.x - t.fromX) * k; a.pos.z = t.fromZ + (t.z - t.fromZ) * k; a.pos.y = t.fromY + (y - t.fromY) * k }
  if (t.at) faceTo(a, t.at, dt, 4)
  else if (t.yaw !== undefined) turn(a, t.yaw + (t.looks ? Math.sin(crowd.game.time * 0.23 + p.phase) * 0.35 : 0), dt, 5)
  if (t.drift) { const s = Math.sin(crowd.game.time * 0.5 + p.phase) > 0 ? 1 : -1; a.vel.x = Math.sin(t.yaw) * t.drift * s; a.vel.z = Math.cos(t.yaw) * t.drift * s }
  if (t.say && p.tier === 0 && (t.sayT -= dt) <= 0) { speak(crowd, a, t) }
  if (t.spray && p.tier === 0 && a.emote === 'point' && (t.sprayT = (t.sprayT || 0) - dt) <= 0) { t.sprayT = 1.3; crowd.game.gangs?.hiss(a) }
  if ((t.actT -= dt) > 0) return
  if (++t.i >= t.acts.length) { finish(crowd, a, p); return }
  a.emote = t.acts[t.i][0]
  t.actT = t.acts[t.i][1] * (0.85 + R() * 0.3)
}

function finish(crowd, a, p) {
  const t = p.task, more = t.then?.()
  drop(a, p)
  if (more && crowd.maySearch()) { const path = crowd.stroll(a, p); if (path) start(a, p, 'stroll', { path, ...more }) }
}

// two or three people standing together; everybody keeps their place in the ring
export function chatPlan(crowd, x, z, members, secs, id = 'chat') {
  const n = members.length, base = R() * 6.28, r = n === 2 ? 0.62 : 0.8
  const until = crowd.game.time + secs, talk = { until, speaker: 0, next: 0, members }
  members.forEach((m, i) => {
    const h = base + i * Math.PI * 2 / n, px = x + Math.sin(h) * r, pz = z + Math.cos(h) * r
    start(m, m.ped, id, { x: px, z: pz, yaw: h + Math.PI, acts: [[null, secs + 4]], talk, me: i, heat: id === 'argue' })
  })
  return talk
}

export function chatTick(crowd, a, p) {
  const t = p.task, k = t.talk, now = crowd.game.time
  if (now > k.until || k.members.some(m => m !== a && (!m.alive || m.ped?.task?.talk !== k))) { drop(a, p); if (t.heat && k.brawl) crowd.brawl(k); return }
  if (t.step !== 'act') return
  if (now > k.next && !crowd.game.city?.talk?.turn(k, t.heat, now)) { k.next = now + (t.heat ? 1.4 : 2.2) + R() * 2.6; k.speaker = Math.floor(R() * k.members.length); k.gest = t.heat ? one(['argue', 'argue', 'point']) : one(['talk', 'talk', 'talk', 'shrug', 'point']); const s = k.members[k.speaker]; if (s.ped.tier === 0 && R() < 0.5) crowd.say(s, t.heat ? 'argue' : 'chat') } else if (k.spoke !== k.next && k.sc) { k.spoke = k.next; k.gest = t.heat ? one(['argue', 'argue', 'point']) : one(['talk', 'talk', 'talk', 'shrug', 'point']) }
  a.emote = k.speaker === t.me ? k.gest : null
  a.gaze = k.members[k.speaker === t.me ? (t.me + 1) % k.members.length : k.speaker]
}

// walk with somebody: beside them where there is room, behind them where there is not
export function tagAlong(crowd, a, p, dt) {
  const l = p.lead, q = l.ped, t = q?.task
  if (!q || !l.alive || q.mode !== 'calm' || l.vehicle) { p.lead = null; p.mates = 0; return }
  // friends talk on the way
  const now = crowd.game.time, pal = p.pal?.members[0] === l ? p.pal : p.pal = { members: [l, a], next: now + 2 + R() * 6, speaker: 0 }
  if (p.dist < 18 && now > pal.next) { if (!crowd.game.city?.talk?.turn(pal, false, now)) pal.next = now + 2; else if (!pal.sc) pal.next = now + 14 + R() * 26 }
  const s = Math.sin(l.yaw), c = Math.cos(l.yaw)
  const moving = l.vel.x !== 0 || l.vel.z !== 0
  if (t && t.step === 'act' && t.id === 'photo') {
    // somebody has to be in the picture
    const x = l.pos.x + s * 2.7 + c * p.side * 0.5, z = l.pos.z + c * 2.7 - s * p.side * 0.5
    const d = Math.hypot(x - a.pos.x, z - a.pos.z)
    if (d > 0.35 && crowd.grid.at(x, z) && !crowd.grid.isRoad(crowd.grid.at(x, z))) { a.emote = null; steer(crowd, a, p, x, z, Math.min(1.7, 0.4 + d), dt); return }
    halt(a); faceTo(a, l.pos, dt); a.emote = p.phase > 3 ? 'wave' : null; a.gaze = l
    return
  }
  let x = l.pos.x + c * p.side * 0.85 - s * 0.12, z = l.pos.z - s * p.side * 0.85 - c * 0.12
  const k = crowd.grid.at(x, z)
  if (!k || crowd.grid.edge(x, z) && crowd.grid.edge(l.pos.x, l.pos.z) || (crowd.grid.isRoad(k) && !q.crossing)) { x = l.pos.x - s * 1.05; z = l.pos.z - c * 1.05 }
  const d = Math.hypot(x - a.pos.x, z - a.pos.z)
  a.ai.onRoad = q.crossing
  p.crossing = q.crossing
  if (moving || d > 0.6) {
    a.emote = null
    if (d < 0.1) { a.vel.x = l.vel.x; a.vel.z = l.vel.z; turn(a, l.yaw, dt); return }
    const ls = Math.hypot(l.vel.x, l.vel.z)
    // aim ahead of the place beside them so that both walk in step
    if (!steer(crowd, a, p, x + s * ls * 0.9, z + c * ls * 0.9, Math.min(4.5, Math.max(0.3, ls + (((x - a.pos.x) * s + (z - a.pos.z) * c) > 0 ? d : -d) * 0.9)), dt) && p.snag > 2) { p.snag = 0; p.barred = false; if (d > 9) { p.lead = null; p.mates = 0 } }
    if (d > 25) { p.lead = null; p.mates = 0 }
    return
  }
  halt(a)
  faceTo(a, l.pos, dt, 4)
  a.gaze = l
  const u = (crowd.game.time + p.phase) % 7
  a.emote = u < 3 ? 'talk' : u < 3.6 ? 'shrug' : null
}

// busy with nothing that cannot wait
export const LOOSE = { smoke: 1, breather: 1, text: 1, window: 1, point: 1, photo: 1, drink: 1, phone: 1 }
