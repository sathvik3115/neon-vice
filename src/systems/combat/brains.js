// The minds of armed enemies, and the search for cover the police share. Host only; runs as npc.brain for everybody of kind
// 'enemy' that has none. On guard they still think with NPCs._fighter; here is what happens once they fight:
//   open -> move -> hide <-> peek, with flank, close, back (hurt), search (lost the target), run (a grenade), brawl (no gun)
import * as THREE from 'three'
import { WEAPONS } from '../../game/Weapons.js'
import { MASK } from '../../world/Nav.js'
import { difficulty } from '../police/levels.js'
import { addStrings, t as tr } from '../../ui/i18n.js'
import { clear, carBetween } from './ballistics.js'
import { aimThrow } from './throwing.js'
import { probe } from './cover.js'

const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const FIRE = {
  pistol: { min: 6, max: 18, acc: 0.44, burst: [1, 3], pause: [0.5, 1.1] },
  smg: { min: 5, max: 16, acc: 0.3, burst: [4, 7], pause: [0.7, 1.4] },
  shotgun: { min: 3, max: 9, acc: 0.6, burst: [1, 1], pause: [0.8, 1.5] },
  rifle: { min: 10, max: 30, acc: 0.38, burst: [3, 5], pause: [0.7, 1.5] },
}
const BLOW = { fist: { dmg: 7, reach: 1.5, gap: 0.95 }, bat: { dmg: 14, reach: 1.9, gap: 1.3 } }
const LINES = {
  help: [['I am hit! Get over here!', 'Ik ben geraakt! Kom hier!'], ['Cover me! I am bleeding!', 'Dek me! Ik bloed!']],
  flank: [['Going round the side!', 'Ik ga eromheen!'], ['Keep them busy, I will go left!', 'Hou ze bezig, ik ga links!']],
  nade: [['Grenade!', 'Granaat!'], ['Let us smoke them out!', 'We jagen ze eruit!']],
  lost: [['Where did they go?', 'Waar zijn ze heen?'], ['They cannot be far.', 'Ze kunnen niet ver weg zijn.']],
  run: [['Get down!', 'Bukken!'], ['Run! Grenade!', 'Rennen! Granaat!']],
}
const en = { 'combat.gangster': 'Gangster' }, nl = { 'combat.gangster': 'Gangster' }
for (const k in LINES) LINES[k].forEach(([a, b], i) => { en[`combat.l.${k}.${i}`] = a; nl[`combat.l.${k}.${i}`] = b })
addStrings('en', en); addStrings('nl', nl)

const _a = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = {}
const RAYS = 6        // for the search for cover, per frame for everybody together
const TRIES = 26

export class Brains {
  constructor(C) { this.C = C; this.game = C.game; this.rays = 0; this.think = this.think.bind(this); this.still = new Map(); this.stats = { cover: 0, peek: 0, flank: 0, nade: 0, back: 0, search: 0 } }
  start() { this.nadeT = 0; this.sayT = 0; this.flankT = 0; this.still.clear(); this.off = this.game.events.on('gangFight', (e) => { if (!e.on) this.release(e.npc) }) }
  stop() { this.still.clear(); this.off?.(); this.off = null }

  // back to an ordinary life (gangs lend their people for as long as a fight lasts): nothing of the fight stays behind
  release(n) {
    if (!n.mind) return
    this._drop(n)
    n.mind = n.scan = n.gaze = null
    n.crouch = n.aiming = false
  }

  update() {
    this.rays = 0
    const g = this.game
    if (!g.isHost) return
    for (const n of g.npcs.list) if (n.kind === 'enemy' && !n.brain && n.alive) { n.brain = this.think; n.mind = { mode: null, t: 0, spot: null, shotT: 0, burst: 0, pause: 0, visT: R() * 0.25, nades: R() < 0.4 ? 1 : 0, rounds: 0, seed: R(), warm: 0 } }
    for (const n of g.npcs.list) if (n.legHurt && g.time > n.legHurt && n.kind !== 'ped') { n.legHurt = 0; g.npcs.setLimp(n, false) }
    // how long has each player been in one place?
    for (const p of g.playerList()) {
      let s = this.still.get(p.id)
      if (!s) this.still.set(p.id, s = { x: 0, z: 0, at: 0 })
      if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 3.5) { s.x = p.pos.x; s.z = p.pos.z; s.at = g.time }
    }
  }

  // ---- held from behind
  hold(n, by, seconds) {
    if (!n.alive || n.vehicle) return
    const g = this.game, until = g.time + seconds, brain = n.brain
    this.C.act(n, 'held')
    n.brain = (a, dt, npcs) => {
      a.vel.set(0, 0, 0); a.aiming = false
      if (g.time > until) { a.brain = brain; if (a.ai.state === 'guard' && by.alive) { a.ai.state = 'combat'; a.ai.seen = g.time; a.ai.lastSeen.copy(by.pos) } }
    }
  }

  // does this person take the blow on the arms?
  guards(n, by, w) {
    if (!n.guardUntil || this.game.time > n.guardUntil || !by?.pos) return false
    return Math.abs(wrap(Math.atan2(by.pos.x - n.pos.x, by.pos.z - n.pos.z) - n.yaw)) < 1.1
  }

  hurt(n, by, amount, zone, weapon) {
    const m = n.mind
    if (by?.pos) { m.hitBy = by; m.hitT = this.game.time }
    if (m.mode === 'peek' && m.spot && R() < 0.65) this.go(n, m, 'hide')
  }

  // ---- cover -------------------------------------------------------------------------------------
  // Looks for a place near n that hides from t. Spread over frames: undefined while still looking, then a spot or null.
  // spot: { x, z, low, sx, sz }: where to hide, and for a corner where to step out to
  cover(n, t, { max = 13, pref = 0, min = 5, away = false, leash = null } = {}) {
    const g = this.game
    let s = n.scan
    if (!s || s.t !== t || g.time - s.at > 3) s = n.scan = { t, at: g.time, i: 0, best: null, score: 1e9, a: R() * 6.28 }
    while (s.i < TRIES && this.rays < RAYS) { this._try(n, t, s, max, pref || flat(n.pos, t.pos), min, away, leash); s.i++ }
    if (s.i < TRIES) return undefined
    n.scan = null
    return s.best
  }

  _try(n, t, s, max, pref, min, away, leash) {
    const g = this.game, i = s.i
    let x, z
    if (i < 7) {
      const v = g.vehicles.list[Math.floor((i + s.a) * 7.3) % (g.vehicles.list.length || 1)]
      if (!s.cars) { s.cars = []; for (const c of g.vehicles.list) if (c !== t.vehicle && Math.abs(c.speed || 0) < 1 && c.kind !== 'bike' && flat(c.pos, n.pos) < max + 3) s.cars.push(c) }
      const c = s.cars[i]
      if (!c || !v) return
      const dx = c.pos.x - t.pos.x, dz = c.pos.z - t.pos.z, l = Math.hypot(dx, dz)
      if (l < min) return
      const ux = dx / l, uz = dz / l, a = c.yaw - Math.atan2(ux, uz), e = Math.min(c.halfLen / Math.max(0.05, Math.abs(Math.cos(a))), c.def.width / 2 / Math.max(0.05, Math.abs(Math.sin(a)))) + 0.65
      x = c.pos.x + ux * e; z = c.pos.z + uz * e
    } else { const a = s.a + i * 2.399, r = 1.5 + (max - 1.5) * Math.sqrt((i - 6) / (TRIES - 6)); x = n.pos.x + Math.cos(a) * r; z = n.pos.z + Math.sin(a) * r }
    if (!g.nav.isOpen(x, z, MASK.land, 0.9)) return
    const y = g.nav.heightAt(x, z), dt = Math.hypot(x - t.pos.x, z - t.pos.z), dn = Math.hypot(x - n.pos.x, z - n.pos.z)
    if (y === null || Math.abs(y - n.pos.y) > 2.2 || dt < min || (leash && Math.hypot(x - leash.x, z - leash.z) > leash.r)) return
    const score = dn * (away ? 0.5 : 1) + (away ? -dt * 0.8 : Math.abs(dt - pref) * 0.6)
    if (score > s.score) return
    for (const o of g.npcs.list) if (o !== n && o.alive && ((o.mind?.spot && flat(o.mind.spot, { x, z }) < 1.4) || (o.cop?.cover && flat(o.cop.cover, { x, z }) < 1.4))) return
    const ux = (t.pos.x - x) / dt, uz = (t.pos.z - z) / dt
    this.rays++
    const p = probe(g, x, y + 0.72, z, ux, uz, 2.3, _q)
    if (!p) return
    const ty = t.pos.y + (t.vehicle ? 1 : 1.3)
    this.rays += 2
    if (clear(g, x, y + 1.6, z, t.pos.x, ty, t.pos.z, true, p.car, t.vehicle)) { s.score = score; s.best = { x, y, z, low: true, sx: x, sz: z }; return }
    this.rays++
    if (!probe(g, x, y + 1.5, z, ux, uz, 2.3, _q)) return       // something further away is in the line: no use
    for (const k of i & 1 ? [1, -1] : [-1, 1]) {
      const sx = x + uz * k * 1.25, sz = z - ux * k * 1.25
      if (!g.nav.isOpen(sx, sz, MASK.land, 0.9)) continue
      this.rays += 2
      if (clear(g, sx, y + 1.5, sz, t.pos.x, ty, t.pos.z, true, null, t.vehicle)) { s.score = score + 1; s.best = { x, y, z, low: false, sx, sz }; return }
    }
    if (away) { s.score = score + 3; s.best = { x, y, z, low: false, sx: x, sz: z } }
  }

  // ---- thinking -----------------------------------------------------------------------------------
  go(n, m, mode) { m.mode = mode; m.t = 0; n.crouch = false; if (mode === 'peek') this.stats.peek++; else if (mode === 'flank') this.stats.flank++ }

  think(n, dt, npcs) {
    const g = this.game, ai = n.ai, m = n.mind
    if (n.reelT > g.time) { n.vel.set(0, 0, 0); n.aiming = false; return }
    if (ai.state === 'guard') {
      m.mode = null; n.crouch = false; m.spot = null
      if (n.guard) this._drop(n)
      this._watch(n, m, dt, npcs)
      return
    }
    const t = npcs._pickTarget(n), d = ai.targetDist
    if (!t) { this._calm(n, m); return }
    ai.target = t
    m.t += dt
    const old = m.target; m.target = t
    if (old !== t) n.scan = null
    if ((m.visT -= dt) <= 0) {
      m.visT = 0.22
      ai.vis = d < ai.sight * 1.6 && this._sees(n, t)
      if (ai.vis) { ai.seen = g.time; m.seenV = { x: t.vel?.x || 0, z: t.vel?.z || 0 } }
    }
    if (ai.vis || ai.aggressive) ai.lastSeen.copy(t.pos)
    // the group knows what one of them sees
    if (ai.vis && (m.tellT = (m.tellT || 0) - dt) <= 0) { m.tellT = 0.8; npcs._alertGroup(n); for (const o of npcs.list) if (o !== n && o.mind && o.alive && n.group && o.group === n.group && o.ai.state === 'combat' && !o.ai.vis) { o.ai.lastSeen.copy(t.pos); if (flat(o.pos, n.pos) < 35) o.ai.seen = Math.max(o.ai.seen, g.time - 1.5) } }

    const nade = this.C.grenades.near(n.pos, 6)
    if (nade && m.mode !== 'run') { this.go(n, m, 'run'); m.from = nade; if (R() < 0.6) this.say(n, 'run') }
    if (!m.mode) this.go(n, m, 'open')
    const gun = FIRE[n.weapon]
    if (m.mode === 'run') return this._run(n, m, dt, npcs)
    if (!gun) return this._brawl(n, m, t, d, dt, npcs)
    // too close for a gun: the butt of it
    if (ai.vis && d < 1.55 && t.isPlayer && !t.vehicle && (m.buttT = (m.buttT || 0) - dt) <= 0) { m.buttT = 1.7; this._strike(n, m, t, { dmg: 9, reach: 1.7, gap: 1.5 }) }
    this._blow(n, m, dt)
    const cfg = gun, know = ai.vis || ai.aggressive, lost = g.time - ai.seen
    n.gaze = ai.vis ? t : null

    // hurt badly: once, get out of the line and call the others
    if (!m.fled && n.hp < n.maxHp * 0.38 && m.mode !== 'back') { m.fled = true; m.spot = null; n.scan = null; this.go(n, m, 'back'); this.stats.back++; this.say(n, 'help'); npcs._alertGroup(n); g.events.emit('enemyCall', { npc: n, what: 'help' }) }
    if (lost > (ai.aggressive ? 1e9 : 5) && m.mode !== 'search') { this.go(n, m, 'search'); m.spot = null; this.stats.search++; m.look = 0; if (R() < 0.5) this.say(n, 'lost') }

    if (this._throwsNade(n, m, t, d, npcs)) return
    this[m.mode](n, m, t, d, cfg, dt, npcs, know)
  }

  // on guard: eyes in front, ears all round. NPCs._fighter does the rest; without a sense of the target its sight is nil
  _watch(n, m, dt, npcs) {
    const g = this.game, ai = n.ai, still = n.vel.x === 0 && n.vel.z === 0
    if ((m.senseT = (m.senseT || 0) - dt) <= 0) {
      m.senseT = 0.15
      m.sense = ai.aggressive || ai.alertT > 0
      if (!m.sense) {
        const t = npcs._pickTarget(n), d = ai.targetDist
        if (t && d < ai.sight) {
          const off = Math.abs(wrap(Math.atan2(t.pos.x - n.pos.x, t.pos.z - n.pos.z) - n.yaw)), v = Math.hypot(t.vel?.x || 0, t.vel?.z || 0)
          m.sense = off < 1.25 ? d < ai.sight * (t.crouch ? 0.55 : 1) : t.vehicle ? d < 22 : d < (t.crouch ? 0 : v > 5.5 ? 13 : v > 2.4 ? 7 : 1.2)
        }
      }
    }
    // they look about, so waiting for the right moment pays
    if (still && !ai.look) { if ((m.gazeT = (m.gazeT ?? 2 + R() * 5) - dt) <= 0) { m.gazeT = 3 + R() * 6; m.base ??= n.yaw; m.turn = m.base + (R() < 0.4 ? 0 : (R() - 0.5) * 2.6) } if (m.turn !== undefined) npcs.face(n, m.turn, dt, 2.5) }
    const sight = ai.sight
    if (!m.sense) ai.sight = 0
    npcs._fighter(n, dt)
    ai.sight = sight
  }

  _calm(n, m) { n.ai.state = 'guard'; n.ai.target = null; n.aiming = false; n.crouch = false; n.gaze = null; m.mode = null; m.spot = null; this._drop(n) }

  _sees(n, t) {
    const y = n.pos.y + (n.crouch ? 1.1 : 1.62)
    return clear(this.game, n.pos.x, y, n.pos.z, t.pos.x, t.pos.y + (t.vehicle ? 1 : t.crouch ? 0.95 : 1.4), t.pos.z, !!t.crouch, null, t.vehicle)
  }

  _leash(n) { const ai = n.ai; return ai.aggressive || ai.leash > 500 ? null : { x: ai.home.x, z: ai.home.z, r: ai.leash + 6 } }
  _speed(n, s) { return n.limp ? s * 0.62 : s }
  _stand(n) { n.vel.x = 0; n.vel.z = 0 }
  _to(n, x, z, s, dt, npcs) {
    const dx = x - n.pos.x, dz = z - n.pos.z, d = Math.hypot(dx, dz)
    if (d < 0.18) { this._stand(n); return d }
    s = this._speed(n, s)
    // round parked cars: the map of paths does not know them
    const m = n.mind
    if ((m.carT = (m.carT || 0) - dt) <= 0) {
      m.carT = 0.25
      const h = Math.atan2(dx, dz), l = Math.min(2.4, d)
      m.round = null
      if (this._car(n, h, l)) for (const o of m.side > 0 ? [0.8, 1.45, -0.8, -1.45, 2] : [-0.8, -1.45, 0.8, 1.45, -2]) if (!this._car(n, h + o, 2)) { m.round = h + o; m.side = Math.sign(o); m.carT = 0.4; break }
    }
    if (m.round !== null && m.round !== undefined) { if (npcs.move(n, Math.sin(m.round), Math.cos(m.round), s, dt)) { npcs.face(n, m.round, dt, 11); return d } m.round = null }
    if (d < 7 && n.ai.stuck < 0.3) { if (npcs.move(n, dx / d, dz / d, Math.min(s, d * 7), dt)) npcs.face(n, Math.atan2(dx, dz), dt, 11) } else npcs.face(n, npcs.approach(n, x, z, s, dt), dt, 10)
    return d
  }
  _car(n, h, l) {
    const s = Math.sin(h), c = Math.cos(h)
    _d.set(s, 0, c)
    // two feelers, a body apart
    for (const k of [0.3, -0.3]) { _a.set(n.pos.x + c * k, n.pos.y + 0.6, n.pos.z - s * k); if (carBetween(this.game, _a, _d, l)) return true }
    return false
  }
  _face(n, p, dt, npcs) { const y = Math.atan2(p.x - n.pos.x, p.z - n.pos.z); npcs.face(n, y, dt, 10); return Math.abs(wrap(y - n.yaw)) }

  // ---- fighting in the open while looking for something better
  open(n, m, t, d, cfg, dt, npcs, know) {
    const ai = n.ai
    n.crouch = false
    if (!know || d > cfg.max * 1.5) return this.go(n, m, 'close')
    if (!(m.noCover > this.game.time)) {
      const s = this.cover(n, t, { pref: (cfg.min + cfg.max) / 2, leash: this._leash(n) })
      if (s) { m.spot = s; m.rounds = 0; this.stats.cover++; return this.go(n, m, 'move') }
      if (s === null) m.noCover = this.game.time + 3 + R() * 3
    }
    const y = Math.atan2(t.pos.x - n.pos.x, t.pos.z - n.pos.z)
    npcs.face(n, y, dt, 10)
    if ((m.strafeT = (m.strafeT || 0) - dt) <= 0) { m.strafeT = 0.7 + R() * 1.5; m.strafe = R() < 0.25 ? 0 : R() < 0.5 ? 1 : -1 }
    const fx = Math.sin(y), fz = Math.cos(y)
    let mx = 0, mz = 0, sp = 0
    if (d > cfg.max) { mx = fx; mz = fz; sp = 3.4 } else if (d < cfg.min) { mx = -fx; mz = -fz; sp = 2.4 } else if (m.strafe) { mx = fz * m.strafe; mz = -fx * m.strafe; sp = 2.2 }
    const h = this._leash(n)
    if (h && Math.hypot(n.pos.x + mx - h.x, n.pos.z + mz - h.z) > h.r) sp = 0
    if (sp) { if (!npcs.move(n, mx, mz, this._speed(n, sp), dt)) m.strafe = -m.strafe } else this._stand(n)
    this._fire(n, m, t, d, cfg, dt)
    if (m.t > 5 && R() < dt * 0.5) this._flankMaybe(n, m, t)
  }

  // running to the spot
  move(n, m, t, d, cfg, dt, npcs) {
    const s = m.spot
    n.aiming = false; n.crouch = false
    if (!s || m.t > 7) return this.go(n, m, 'open')
    if (this._to(n, s.x, s.z, 5.2, dt, npcs) < 0.45) { this.go(n, m, 'hide'); m.hideT = 0.5 + R() * 0.8 }
  }

  hide(n, m, t, d, cfg, dt, npcs, know) {
    const s = m.spot, ai = n.ai
    n.aiming = false
    if (!s) return this.go(n, m, 'open')
    const away = this._to(n, s.x, s.z, 3.4, dt, npcs)
    if (away > 0.4 && m.t < 1.5) return
    this._stand(n)
    n.crouch = s.low
    this._face(n, ai.lastSeen, dt, npcs)
    if (!(m.hideT > 0)) m.hideT = 0.8 + R() * 1.4
    if ((m.checkT = (m.checkT || 0) - dt) <= 0) {
      m.checkT = 0.4
      // seen from here or outflanked: this place is no good any more
      if (d < 4 || (know && clear(this.game, n.pos.x, n.pos.y + (s.low ? 0.75 : 1.4), n.pos.z, t.pos.x, t.pos.y + 1.3, t.pos.z, true, null, t.vehicle))) { m.spot = null; return this.go(n, m, 'open') }
    }
    if (m.t < m.hideT) return
    m.hideT = 0
    if ((m.mag = (m.mag ?? 14 + R() * 20)) <= 0) { m.mag = 20 + R() * 20; this.C.act(n, 'reload'); m.hideT = 1.6; m.t = 0; return }
    if (m.rounds >= 2 + m.seed * 3) { if (this._flankMaybe(n, m, t)) return; if (d > cfg.max || R() < 0.4) { m.spot = null; m.rounds = 0; m.noCover = 0; return this.go(n, m, d > cfg.max ? 'close' : 'open') } }
    this.go(n, m, 'peek'); m.peekT = 1.5 + R() * 1.3; m.warm = 0; m.pause = 0.12
  }

  peek(n, m, t, d, cfg, dt, npcs) {
    const s = m.spot, ai = n.ai
    if (!s) return this.go(n, m, 'open')
    n.crouch = false
    if (!s.low && flat(n.pos, { x: s.sx, z: s.sz }) > 0.25 && m.t < 1) { const dx = s.sx - n.pos.x, dz = s.sz - n.pos.z, l = Math.hypot(dx, dz); npcs.move(n, dx / l, dz / l, this._speed(n, 3.4), dt); this._face(n, ai.lastSeen, dt, npcs) } else { this._stand(n); this._face(n, ai.vis ? t.pos : ai.lastSeen, dt, npcs) }
    if (ai.vis) this._fire(n, m, t, d, cfg, dt)
    else { n.aiming = true; n.aimPitch = 0; if (m.t > 0.9 && this.game.time - ai.seen < 6 && R() < dt * 3) this._suppress(n, m, t, cfg) }
    if (m.t > m.peekT) { m.rounds++; this.go(n, m, 'hide'); m.hideT = 0.8 + R() * 1.4 }
  }

  // round the side while the others keep the target busy
  _flankMaybe(n, m, t) {
    const g = this.game
    if (g.time < this.flankT || n.limp || m.fled) return false
    let mates = 0
    for (const o of g.npcs.list) if (o !== n && o.alive && o.mind && o.ai.state === 'combat' && o.mind.target === t) { mates++; if (o.mind.mode === 'flank') return false }
    if (!mates && !n.ai.aggressive) return false
    const a = Math.atan2(n.pos.x - t.pos.x, n.pos.z - t.pos.z), r = 11 + R() * 4, side = R() < 0.5 ? 1 : -1, l = this._leash(n)
    for (const k of [side, -side]) for (const w of [1.5, 1.15, 1.9]) {
      const x = t.pos.x + Math.sin(a + w * k) * r, z = t.pos.z + Math.cos(a + w * k) * r
      if (!g.nav.isOpen(x, z, MASK.land, 0.9) || Math.abs(g.nav.heightAt(x, z) - t.pos.y) > 4 || (l && Math.hypot(x - l.x, z - l.z) > l.r + 8)) continue
      const ha = a + w * k * 0.5, hr = Math.max(r, flat(n.pos, t.pos)) + 5, hx = t.pos.x + Math.sin(ha) * hr, hz = t.pos.z + Math.cos(ha) * hr
      m.way = g.nav.isOpen(hx, hz, MASK.land, 0.9) ? [{ x: hx, z: hz }, { x, z }] : [{ x, z }]
      m.spot = null; this.flankT = g.time + 7
      this.go(n, m, 'flank'); this.say(n, 'flank')
      return true
    }
    return false
  }
  flank(n, m, t, d, cfg, dt, npcs) {
    n.aiming = false
    const w = m.way?.[0]
    if (!w || m.t > 12) { m.noCover = 0; return this.go(n, m, 'open') }
    if (m.way.length === 1 && n.ai.vis && d < cfg.max && m.t > 2) { m.noCover = 0; return this.go(n, m, 'open') }
    if (this._to(n, w.x, w.z, 5.4, dt, npcs) < 1.6) m.way.shift()
  }

  close(n, m, t, d, cfg, dt, npcs) {
    const ai = n.ai, l = this._leash(n)
    n.aiming = false
    if (ai.vis && d < cfg.max * 1.05) { m.noCover = 0; return this.go(n, m, 'open') }
    if (l && Math.hypot(n.pos.x - l.x, n.pos.z - l.z) > l.r - 2) { this._stand(n); this._face(n, ai.lastSeen, dt, npcs); if (ai.vis) this._fire(n, m, t, d, cfg, dt); return }
    this._to(n, ai.lastSeen.x, ai.lastSeen.z, 4.8, dt, npcs)
  }

  back(n, m, t, d, cfg, dt, npcs) {
    n.aiming = false
    if (!m.spot) {
      const s = this.cover(n, t, { max: 18, away: true, min: 7 })
      if (s) { m.spot = s; m.t = 0 } else {
        const a = Math.atan2(n.pos.x - t.pos.x, n.pos.z - t.pos.z)
        npcs.face(n, a, dt, 10)
        if (!npcs.move(n, Math.sin(a), Math.cos(a), this._speed(n, 4.6), dt)) this._stand(n)
        if (s === null || m.t > 3) { m.t = 0; this.go(n, m, 'open') }
        return
      }
    }
    if (this._to(n, m.spot.x, m.spot.z, 5.2, dt, npcs) < 0.5 || m.t > 7) { m.rounds = 0; this.go(n, m, 'hide'); m.hideT = 3 + R() * 2.5 }
  }

  // where they were last, a few corners further, and then back to the post
  search(n, m, t, d, cfg, dt, npcs) {
    const ai = n.ai, g = this.game
    n.crouch = false
    if (ai.vis) { m.noCover = 0; m.at = null; return this.go(n, m, 'open') }
    n.aiming = m.look > 0
    if (m.t > 24 || g.time - ai.seen > 30) { m.at = null; return this._calm(n, m) }
    if (!m.at) { m.at = { x: ai.lastSeen.x, z: ai.lastSeen.z }; m.hops = 0; m.look = 0 }
    if (m.look > 0) {
      m.look -= dt; this._stand(n)
      npcs.face(n, m.lookYaw + Math.sin(m.look * 2.2) * 1.3, dt, 5)
      if (m.look > 0) return
      if (++m.hops > 3) { m.at = null; return this._calm(n, m) }
      const v = m.seenV || _v, a = Math.hypot(v.x, v.z) > 0.5 && m.hops === 1 ? Math.atan2(v.x, v.z) : R() * 6.28, c = g.nav.findNear(m.at.x + Math.sin(a) * 11, m.at.z + Math.cos(a) * 11, 0, 7, MASK.land, R, 14)
      if (c && Math.abs(c.y - n.pos.y) < 4) m.at = { x: c.x, z: c.z }
    }
    if (this._to(n, m.at.x, m.at.z, 3.3, dt, npcs) < 1.8 || ai.stuck > 1.5) { m.look = 1.6 + R(); m.lookYaw = n.yaw; ai.stuck = 0 }
  }

  _run(n, m, dt, npcs) {
    const o = m.from
    n.aiming = false; n.crouch = false
    if (!o || o.done || m.t > 3) { m.spot = null; return this.go(n, m, 'open') }
    const a = Math.atan2(n.pos.x - o.p.x, n.pos.z - o.p.z)
    npcs.face(n, a, dt, 12)
    if (!npcs.move(n, Math.sin(a), Math.cos(a), this._speed(n, 5.8), dt)) npcs.move(n, Math.cos(a), -Math.sin(a), this._speed(n, 5), dt)
  }

  // ---- firing
  _fire(n, m, t, d, cfg, dt) {
    const g = this.game, ai = n.ai, w = WEAPONS[n.weapon]
    n.aiming = ai.vis && d < cfg.max * 1.8
    n.aimPitch = Math.atan2(t.pos.y + (t.crouch ? 0.8 : 1.2) - (n.pos.y + 1.4), Math.max(1, d))
    m.warm = n.aiming ? Math.min(1, m.warm + dt * 1.6) : 0
    m.shotT -= dt
    if (m.pause > 0) { m.pause -= dt; return }
    if (!n.aiming || m.shotT > 0 || Math.abs(wrap(Math.atan2(t.pos.x - n.pos.x, t.pos.z - n.pos.z) - n.yaw)) > 0.3) return
    m.shotT = Math.max(w.rate, 0.11)
    if (!(m.burst > 0)) m.burst = cfg.burst[0] + Math.floor(R() * (cfg.burst[1] - cfg.burst[0] + 1))
    if (--m.burst <= 0) m.pause = cfg.pause[0] + R() * (cfg.pause[1] - cfg.pause[0])
    m.mag = (m.mag ?? 20) - 1
    const v = t.vel ? Math.hypot(t.vel.x, t.vel.z) : 0, own = Math.hypot(n.vel.x, n.vel.z) > 1 ? 0.8 : 1
    const chance = cfg.acc * ai.acc * difficulty(g).acc * (0.45 + 0.55 * m.warm) * own * clamp(1.25 - d / (cfg.max * 1.9), 0.15, 1) * (v > 4 ? 0.5 : v > 1 ? 0.8 : 1) * (t.vehicle ? 0.5 : 1) * (t.crouch ? 0.8 : 1)
    g.npcShoot(n, t, R() < chance, w)
  }
  // shots at the place where the target went into cover
  _suppress(n, m, t, cfg) { if (n.weapon === 'shotgun' || m.shotT > 0) return; m.mag = (m.mag ?? 20) - 1; this.game.npcShoot(n, t, false, WEAPONS[n.weapon]) }

  _throwsNade(n, m, t, d, npcs) {
    const g = this.game, s = this.still.get(t.id)
    if (!m.nades || g.time < this.nadeT || d < 8 || d > 24 || t.vehicle || !s || g.time - s.at < (t.inCover || t.crouch ? 4.5 : 8) || g.time - n.ai.seen > 8 || m.mode === 'flank' || m.mode === 'back') return false
    for (const o of npcs.list) if (o !== n && o.alive && o.kind === n.kind && flat(o.pos, t.pos) < 7) return false
    _a.set(n.pos.x, n.pos.y + 1.8, n.pos.z)
    const at = { x: n.ai.lastSeen.x + (R() - 0.5) * 2.4, y: t.pos.y + 0.2, z: n.ai.lastSeen.z + (R() - 0.5) * 2.4 }
    if (!aimThrow(_a, at, _v) || !clear(g, _a.x, _a.y, _a.z, _a.x + _v.x * 0.35, _a.y + _v.y * 0.35 - 0.8, _a.z + _v.z * 0.35)) { this.nadeT = g.time + 1; return false }
    m.nades--; this.nadeT = g.time + 15; this.stats.nade++
    n.yaw = Math.atan2(_v.x, _v.z)
    this.C.act(n, 'punch')
    this.say(n, 'nade')
    this.C.grenades.launch(m.seed < 0.35 ? 'molotov' : 'grenade', _a, _v, n)
    m.pause = 1
    return true
  }

  // ---- without a gun -----------------------------------------------------------------------------
  _brawl(n, m, t, d, dt, npcs) {
    const g = this.game, ai = n.ai, b = BLOW[n.weapon] || BLOW.fist
    n.aiming = false; n.crouch = false
    if (g.time - ai.seen > 9 && !ai.aggressive) return this._calm(n, m)
    this._blow(n, m, dt)
    if (!ai.vis || d > 3.2 || t.vehicle) { this._drop(n); m.wait = 0.25; this._to(n, ai.lastSeen.x, ai.lastSeen.z, 5, dt, npcs); return }
    this._face(n, t.pos, dt, npcs)
    // they see it coming: arms up, and hit back when it is over
    const swing = t === g.player ? g.local.melee.move && !g.local.melee.landed && g.local.melee.lock === n : t.vis?.act?.type === 'punch' || t.vis?.act?.type === 'swing'
    if (swing && !m.swung) { m.swung = true; if (R() < 0.42 && !m.hitIn) { n.guardUntil = g.time + 0.75; m.counter = g.time + 0.5; if (!n.guard) { n.guard = true; this.C.act(n, 'guard') } } else if (R() < 0.2) { this.C.act(n, R() < 0.5 ? 'dodgeL' : 'dodgeR'); m.slip = 0.3 } } else if (!swing) m.swung = false
    if (n.guard && g.time > n.guardUntil) this._drop(n)
    if (m.slip > 0) { m.slip -= dt; npcs.move(n, -Math.sin(n.yaw), -Math.cos(n.yaw), 3.4, dt); return }
    if (m.counter && g.time > m.counter) { m.counter = 0; m.wait = 0; this._drop(n) }
    m.wait = (m.wait ?? 0.4) - dt
    if ((m.strafeT = (m.strafeT || 0) - dt) <= 0) { m.strafeT = 0.6 + R() * 1.2; m.strafe = R() < 0.5 ? 1 : -1 }
    const fx = Math.sin(n.yaw), fz = Math.cos(n.yaw), want = m.wait <= 0 ? b.reach - 0.35 : b.reach + 0.5
    if (d > want + 0.15) npcs.move(n, fx, fz, this._speed(n, 3.6), dt)
    else if (d < want - 0.35) npcs.move(n, -fx, -fz, 1.8, dt)
    else npcs.move(n, fz * m.strafe, -fx * m.strafe, 0.9, dt)
    if (m.wait <= 0 && d < b.reach && !m.hitIn && !n.guard) { m.wait = b.gap * (0.7 + R() * 0.8); this._strike(n, m, t, b) }
  }
  _drop(n) { if (n.guard) { n.guard = false; n.guardUntil = 0; this.C.act(n, 'open') } }
  _strike(n, m, t, b) { m.hitIn = n.weapon === 'bat' ? 0.27 : 0.16; m.hitWho = t; m.hitB = b; this.C.act(n, R() < 0.2 && n.weapon !== 'bat' ? 'kick' : 'punch') }
  _blow(n, m, dt) {
    if (!m.hitIn || (m.hitIn -= dt) > 0) return
    m.hitIn = 0
    const g = this.game, t = m.hitWho, b = m.hitB, dx = t.pos.x - n.pos.x, dz = t.pos.z - n.pos.z, d = Math.hypot(dx, dz) || 1
    if (!t.alive || t.vehicle || d > b.reach + 0.35 || Math.abs(wrap(Math.atan2(dx, dz) - n.yaw)) > 0.8) return
    const id = n.weapon === 'bat' ? 'bat' : 'fist', hp = t.hp
    _a.set(dx / d, 0, dz / d)
    g.hurt(t, b.dmg * difficulty(g).dmg, { by: n, dir: _a.clone(), zone: 'torso', weapon: id })
    if (t !== g.player || t.hp < hp) { g.audio?.play('punch', { pos: t.pos }); if (R() < (id === 'bat' ? 0.45 : 0.2)) this.C.effect(t, 'reel', dx / d, dz / d) }
  }

  // ---- shouting: heard and read on every machine
  say(n, key) {
    const g = this.game
    if (g.time < this.sayT || !g.playerList().some(p => p.pos.distanceToSquared(n.pos) < 34 * 34)) return
    this.sayT = g.time + 2.6
    const m = { k: 'y', i: n.id, l: key, n: Math.floor(R() * LINES[key].length), v: Math.floor((n.mind?.seed || 0) * 24) }
    this.hear(m); this.C.tell(m)
  }
  hear(m) {
    const g = this.game, n = g.npcs.byId.get(m.i)
    if (!n || !LINES[m.l] || !g.player || n.pos.distanceToSquared(g.player.pos) > 34 * 34) return
    g.audio?.play('bark', { pos: n.pos, kind: 'angry', voice: m.v })
    g.ui.hud.subtitle?.(tr('combat.gangster'), tr(`combat.l.${m.l}.${m.n}`), 2.2)
  }
}
