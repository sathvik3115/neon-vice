// The kinds of stage. begin(R, s) sets the scene, tick(R, s, dt) is true when it is done, end(R, s) tidies.
// Options every kind knows: text, note, at, r, cut (a scene first), say (lines while playing), bring (cars that must last),
// with (people who must live), wanted (stars), limit (seconds), cp (checkpoint: true or a place), gun, enter, leave.
import { around } from './places.js'
import { WEAPONS } from '../../game/Weapons.js'

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const goal = (p, r, color = 'go') => ({ x: p.x, y: p.y, z: p.z, r, color })

export const STAGES = {
  // be somewhere. ride: 'van' or true (any car), foot, stop; into: building id (go inside), out: building id (come out)
  goto: {
    async begin(R, s) {
      const p = await R.place(s.into ? { door: s.into, out: 0.9 } : s.out ? { in: s.out, p: [0, 1.3] } : s.at)
      R.spot = p
      R.at = goal(p, s.r || (s.ride ? 7 : 3), 'go')
    },
    tick(R, s) {
      const I = R.game.interiors
      if (s.into) { const p = R.crew.find((q) => q.alive && I.placeAt(q.pos)?.id === s.into); if (p) { R.story.follow(p, s.into); return true } return false }
      if (s.out) return R.crew.every((q) => !q.alive || q.pos.y < 500)
      const p = R.who_(R.spot, R.at.r, s)
      R.note = null
      if (!p && (s.ride && s.ride !== true)) { const v = R.cars.get(s.ride); if (v && !R.crew.some((q) => q.vehicle === v)) { R.note = ['story.n.car']; R.blips = [{ x: v.pos.x, z: v.pos.z, kind: 'vehicle', label: ['story.b.car'], edge: true }] } else R.blips = null }
      if (p && s.together) for (const k of s.with || []) { const w = R.who.get(k); if (flat(w.n.pos, p.pos) > 16) { R.note = ['story.n.wait'] ; return false } }
      if (p) for (const k of s.drop || []) { const w = R.who.get(k); if (w?.aboard) w.leave({ x: R.spot.x + 3, z: R.spot.z + 3, vanish: true }); R.who.delete(k) }
      return !!p
    },
  },

  // get into a car of the mission (or any: car: true)
  board: {
    async begin(R, s) { if (s.car !== true) R.v = await R.car(s.car) },
    tick(R, s) {
      if (s.car === true) return R.crew.some((p) => p.alive && p.vehicle && p.seat === 0 && p.vehicle.kind !== 'boat' && p.vehicle.kind !== 'heli' && p.vehicle.kind !== 'plane')
      const v = R.v
      if (!R.game.vehicles.byId.has(v.id) || v.lost) { R.fail('car'); return false }
      R.at = { ...goal(v.pos, Math.max(2.2, v.halfLen * 0.8)), y: v.kind === 'boat' ? 0.4 : v.pos.y }
      return R.crew.some((p) => p.vehicle === v && p.seat === 0)
    },
  },

  // knock out everybody. foes: weapons, or waves: [[...], ...]; boss: { who | look, weapon, hp }
  kill: {
    async begin(R, s) {
      const c = R.spot = s.here ? R.caught : await R.place(s.at)
      R.wave = 0; R.big = null
      R.foes = R.foes.filter((n) => n.alive)
      this._send(R, s, (s.waves || [s.foes])[0])
      if (s.boss) {
        const q = s.inside ? c : around(R.game, c, 0.5, 7) || c
        R.big = R.foe(q, s.boss.weapon || 'smg', { hp: 320, acc: 1.1, look: s.look, leash: s.inside ? 6 : 30, ...s.boss, look: s.boss.who ? 'cast:' + s.boss.who : s.boss.look || s.look, seed: s.boss.who ? 0 : 3 })
      }
      if (s.friends) for (const w of s.friends) { const q = around(R.game, R.game.player.pos, 2, 9); if (q) R.mate(q, w) }
    },
    _send(R, s, list) {
      list.forEach((w, k) => {
        let q
        if (s.inside) { const p = s.posts[k % s.posts.length], y = s.y || 0; q = R.inside(s.inside, p[0], p[1], y); q.yaw = R.yawIn(s.inside, p[2] ?? 180) } else q = around(R.game, R.spot, R.wave ? 14 : 2, s.spread || 16, R.wave ? 16 : 7) || around(R.game, R.spot, 1, 30) || around(R.game, R.spot, 1, 60) || R.spot
        if (q) R.foe(q, w, { look: s.look, aggressive: !!s.hot || R.wave > 0, leash: s.inside ? 5 : s.leash || 26, sight: s.sight || (s.inside ? 22 : 48), yaw: q.yaw })
      })
    },
    tick(R, s) {
      const left = R.alive(), waves = s.waves
      if (waves && left <= (s.rest ?? 1) && R.wave < waves.length - 1) { R.wave++; this._send(R, s, waves[R.wave]); R.story.tellAll({ k: 'snd', n: 'objective' }) }
      R.note = waves ? ['story.n.waves', { n: R.wave + 1, of: waves.length, left }] : ['story.n.left', { n: left }]
      const far = R.game.playerList().every((p) => flat(p.pos, R.spot) > 45)
      R.at = far ? goal(R.spot, 8, 'hot') : null
      return !R.alive() && (!waves || R.wave === waves.length - 1)
    },
  },

  // stay in a place for a while, against waves. time, r, waves
  hold: {
    async begin(R, s) {
      R.spot = await R.place(s.at); R.at = goal(R.spot, s.r || 30, 'hot'); R.left = null; R.rest = s.time; R.wave = -1; R.next_ = 1
      if (s.friends) for (const w of s.friends) { const q = around(R.game, R.spot, 2, 9); if (q) R.mate(q, w) }
    },
    tick(R, s, dt) {
      const inside = !!R.who_(R.spot, R.at.r + 1)
      if (inside) { R.rest -= dt; R.lost = 0 } else if ((R.lost += dt) > 20) { R.fail('left'); return false }
      if ((R.next_ -= dt) <= 0 && R.wave < s.waves.length - 1 && R.rest > 4) { R.wave++; R.next_ = s.time / s.waves.length; for (const w of s.waves[R.wave]) { const q = around(R.game, R.spot, 24, 48, 18) || around(R.game, R.spot, 10, 45); if (q) R.foe(q, w, { look: s.look, aggressive: true, leash: 400 }) } }
      R.note = inside ? ['story.n.hold', { t: Math.max(0, Math.ceil(R.rest)) }] : ['story.n.back', { t: Math.ceil(20 - R.lost) }]
      return R.rest <= 0
    },
    end(R) { for (const n of R.foes) if (n.alive) { n.ai.aggressive = false; n.ai.leash = 10 } },
  },

  // do something at one or more spots: { at, label, prop, name }. hold: seconds, emote, any order
  use: {
    async begin(R, s) {
      R.spots = []
      for (const [i, q] of (s.spots || [{ at: s.at, label: s.label, labelKey: s.labelKey, prop: s.prop, name: s.name }]).entries()) {
        const p = await R.place(q.at)
        R.spots.push({ i, p, done: false, q })
      }
      this._show(R, s)
    },
    _show(R, s) {
      const left = R.spots.filter((q) => !q.done)
      R.uses = left.map((q) => ({ i: q.i, p: [q.p.x, q.p.y, q.p.z], l: [q.q.labelKey || s.labelKey || 'story.u.do'], h: s.hold || 0, r: s.reach || 1.7, e: s.emote || null }))
      R.props = left.filter((q) => q.q.prop).map((q) => ({ i: q.i, p: [q.p.x, q.p.y, q.p.z], m: q.q.prop }))
      if (R.spots.length > 1) R.list = R.spots.map((q) => [q.q.nameKey ? [q.q.nameKey] : ['story.n.spot', { n: q.i + 1 }], q.done])
      R.blips = left.slice(1).map((q) => ({ x: q.p.x, z: q.p.z, kind: 'job', label: q.q.nameKey ? [q.q.nameKey] : '' }))
      R.at = left[0] ? { ...goal(left[0].p, 1.1), beam: left[0].p.y < 500 } : null
    },
    used(R, s, i, by) {
      const q = R.spots?.find((o) => o.i === i && !o.done)
      if (!q || !by?.alive || flat(by.pos, q.p) > 4.5) return
      q.done = true
      s.used?.(R, i, by)
      R.story.tellAll({ k: 'snd', n: 'pickup' })
      this._show(R, s)
    },
    tick(R, s) { s.while?.(R); return R.spots.every((q) => q.done) },
  },

  // shake off the police
  lose: {
    begin(R) { R.calm = 0; R.at = null },
    tick(R, s, dt) {
      const n = Math.max(0, ...R.crew.map((p) => R.game.wanted.stars(p.id)))
      R.note = ['story.n.lose', { n }]
      R.calm = n ? 0 : R.calm + dt
      return R.calm > 1.5
    },
  },

  // follow a car at a distance. car, driver, goal (place), near, far
  tail: {
    async begin(R, s) {
      R.v = await R.car(s.car); R.spot = await R.place(s.goal); R.heat = 0; R.lost = 0; R.far = false
      R.D = R.drive(R.v, { driver: s.driver, crew: s.look }, s.n || 1, s.speed || 14); R.D.calm = true
      for (const a of R.D.crew) a.hp = a.maxHp = 1e6
      R.go = s.wait ?? 4
    },
    tick(R, s, dt) {
      const v = R.v, near = s.near || 15, far = s.far || 130
      if ((R.go -= dt) <= 0) R.D.go(R.spot.x, R.spot.z)
      let d = 1e9
      for (const p of R.crew) if (p.alive) d = Math.min(d, flat(p.pos, v.pos))
      // scratches from other traffic do not count, a hit from close by does
      if (v.wrecked || (v.hp < 930 && d < 25)) { R.fail('seen'); return false }
      if (v.hp < 960) v.hp = 1000
      R.heat = Math.max(0, Math.min(1, R.heat + (d < near ? 0.34 : d < near * 1.7 ? 0.05 : -0.09) * dt * (R.go > 0 ? 0.4 : 1)))
      R.lost = d > far ? R.lost + dt : Math.max(0, R.lost - dt * 2)
      if (R.heat >= 1) { R.fail('seen'); return false }
      if (R.lost > 12) { R.fail('lost'); return false }
      R.note = d > far ? ['story.n.far', { t: Math.ceil(12 - R.lost) }] : d < near * 1.7 ? ['story.n.close', { n: Math.round(R.heat * 100) }] : ['story.n.good', { d: Math.round(d / 5) * 5 }]
      R.at = { ...goal(v.pos, 2.5, d < near * 1.7 ? 'hot' : 'good'), mark: false }
      return R.D.arrived || flat(v.pos, R.spot) < 14
    },
  },

  // stop a car, or a convoy, before it gets away. car, look, guns, goal, escort: [{ car, guns }], keep (must not burn)
  chase: {
    async begin(R, s) {
      R.v = await R.car(s.car); R.spot = await R.place(s.goal); R.lost = 0; R.halt = 0; R.t = 0
      if (s.toughness) R.v.hp = s.toughness
      R.full = R.v.hp
      R.D = R.drive(R.v, { driver: s.driver, crew: s.look }, s.guns.length, s.speed || 24)
      R.pack = []
      for (const e of s.escort || []) { const v = await R.car(e.car), D = R.drive(v, { crew: s.look }, e.guns.length, (s.speed || 24) + 6); D.guns = e.guns; R.pack.push(D) }
      R.go = s.wait ?? 2
    },
    tick(R, s, dt) {
      const v = R.v, g = R.game
      if ((R.go -= dt) <= 0) { R.D.go(R.spot.x, R.spot.z); for (const D of R.pack) if (R.drivers.includes(D)) { if (flat(D.v.pos, v.pos) > 22) D.go(v.pos.x, v.pos.z); else D.go(R.spot.x, R.spot.z) } }
      let d = 1e9
      for (const p of R.crew) if (p.alive) d = Math.min(d, flat(p.pos, v.pos))
      if ((v.wrecked || v.sunk) && s.keep) { R.fail('car'); return false }
      // escorts get out and fight once somebody is close or shoots at them
      for (const D of R.pack) if (R.drivers.includes(D)) { let e = 1e9; for (const p of R.crew) if (p.alive) e = Math.min(e, flat(p.pos, D.v.pos)); if (D.v.wrecked) { D.free(); R.drivers.splice(R.drivers.indexOf(D), 1) } else if (D.v.hp < 820 || (e < 14 && Math.abs(D.v.speed) < 4) || R.halt > 0.6) R.spill(D, D.guns) }
      const k = Math.max(0, (v.hp - R.full * 0.45) / (R.full * 0.55))
      R.note = ['story.n.stop', { n: Math.round((1 - k) * 100) }]
      R.at = { ...goal(v.pos, 3, 'hot'), mark: false }
      R.lost = d > (s.far || 260) ? R.lost + dt : 0
      if (R.lost > 25) { R.fail('lost'); return false }
      if (flat(v.pos, R.spot) < 16 || R.D.arrived) { R.fail('away'); return false }
      R.halt = d < 11 && Math.abs(v.speed) < 2.2 && R.go < -4 ? R.halt + dt : 0
      if (v.wrecked || k <= 0 || R.halt > 2.5 || R.D.crew[0]?.alive === false) {
        const at = { x: v.pos.x, y: v.pos.y, z: v.pos.z }
        R.caught = at
        for (const D of R.pack) if (R.drivers.includes(D) && !D.v.wrecked) { if (flat(D.v.pos, at) < 90) R.spill(D, D.guns); else { D.free(); R.drivers.splice(R.drivers.indexOf(D), 1); for (const a of D.crew) if (g.npcs.byId.has(a.id)) { a.vehicle?.removeOccupant(a); g.npcs.remove(a) } } }
        if (!v.wrecked && s.keep) { v.dmg.limp(); v.hp = Math.max(v.hp, R.full * 0.4) } // damage (nv-peds): it has to drive on
        if (s.surrender && !v.wrecked) { R.D.halt(); R.spill(R.D, []); if (s.driver) { const p = R.person(s.driver.slice(5), null, g.world.ready(v.pos.x, v.pos.z, 5) ? { ...v.exitPoint(0, v.pos.clone()) } : at); p.mode = 'stay'; p.pose = 'handsup'; p.keep = false } } else R.spill(R.D, s.guns)
        return true
      }
      return false
    },
  },

  // pick up things on the water, on the road or in the air. points, r, ride: car, prop
  gather: {
    async begin(R, s) { R.pts = []; for (const [i, q] of s.points.entries()) { const p = s.sea ? { x: q[0], y: 0.35, z: q[1] } : s.air ? { x: q[0], y: q[2], z: q[1] } : await R.place(q); R.pts.push({ i, p, done: false }) } this._show(R, s) },
    _show(R, s) {
      const left = R.pts.filter((q) => !q.done)
      R.props = left.map((q) => ({ i: q.i, p: [q.p.x, q.p.y, q.p.z], m: s.prop || 'box', f: s.sea ? 1 : 0 }))
      R.note = ['story.n.got', { n: R.pts.length - left.length, of: R.pts.length }]
      R.blips = left.slice(1).map((q) => ({ x: q.p.x, z: q.p.z, kind: 'job', label: '' }))
      R.at = left[0] ? goal(left[0].p, s.r || 8, 'good') : null
    },
    tick(R, s) {
      for (const q of R.pts) if (!q.done && R.who_({ ...q.p, water: s.sea }, s.r || 8, { ride: s.ride, high: s.air ? 14 : undefined })) { q.done = true; R.story.tellAll({ k: 'snd', n: 'pickup' }); s.got?.(R, q.i); this._show(R, s) }
      return R.pts.every((q) => q.done)
    },
  },

  // somebody runs to your car and gets in. who, at, ride
  fetch: {
    async begin(R, s) {
      R.spot = await R.place(s.at); R.stand = s.from ? await R.place(s.from) : R.spot
      R.p = R.who.get(s.who) || R.person(s.who, null, R.stand)
      R.p.mode = 'stay'; R.p.home = { x: R.stand.x, z: R.stand.z }; R.p.pose = 'hail'; R.p.keep = false
      R.at = goal(R.spot, s.r || 7); R.called = false
    },
    tick(R, s) {
      const p = R.p, v = s.ride ? R.cars.get(s.ride) : null
      if (!p.alive) { R.fail('who', { name: s.who }); return false }
      if (p.aboard) { p.keep = true; p.lead = R.crew.find((q) => q.vehicle === p.n.vehicle) || R.game.player; return true }
      const by = R.who_(R.spot, R.at.r, { ride: s.ride, stop: true })
      const car = v || by?.vehicle
      if (by && car && p.mode !== 'board') { const seat = car.freeSeat(); if (seat > 0) { p.board(car, seat); if (!R.called) { R.called = true; if (s.shout) R.story.tellAll({ k: 'say', l: [{ who: s.who, key: s.shoutKey }] }) } } } else if (!by && p.mode === 'board') { p.mode = 'stay' }
      return false
    },
  },

  // win a race of the race system. track, pos
  race: {
    begin(R, s) { R.raced = null; R.begun = false; R.go = 1.2; R.at = null },
    tick(R, s, dt) {
      const g = R.game
      if (!R.begun) {
        if ((R.go -= dt) > 0) return false
        g.guide.hide('story')
        R.begun = !!g.races.begin(s.track)
        if (!R.begun) { R.go = 1.5; if ((R.tries = (R.tries || 0) + 1) > 6) R.fail('race') }
        return false
      }
      const r = R.raced
      if (!r) return false
      if (r.pos && r.pos <= (s.pos || 1)) { if (g.guide.owner === 'race-results') g.guide.hide('race-results'); return true }
      if (g.guide.owner === 'race-results') g.guide.hide('race-results')
      R.fail('race'); return false
    },
    end(R) { R.begun = false },
  },

  // keep somebody alive from a distance. who, at, waves, time
  guard: {
    end(R) { for (const n of R.foes) if (n.alive) n.brain = null },
    async begin(R, s) {
      const p = R.p = R.person(s.who, null, await R.place(s.at))
      p.n.hp = p.n.maxHp = s.hp || 340; p.mode = 'stay'; p.pose = 'argue'; p.keep = false
      R.spot = { x: p.n.pos.x, y: p.n.pos.y, z: p.n.pos.z }; p.home = { x: R.spot.x, z: R.spot.z }
      R.wave = -1; R.go = 5
    },
    tick(R, s, dt) {
      const p = R.p, g = R.game, prey = p?.n
      if (!p?.alive) { R.fail('who', { name: s.who }); return false }
      const left = R.alive()
      R.go -= dt
      if (R.wave < s.waves.length - 1 && (R.go <= 0 || (R.wave >= 0 && !left && R.go > 3 && (R.go = 3)))) {
        if (R.go <= 0) {
          R.wave++; R.go = s.every || 22; p.pose = 'cower'
          for (const w of s.waves[R.wave]) { const q = around(g, R.spot, 18, 34); if (q) { const n = R.foe(q, w, { look: s.look, hp: 80 }); n.brain = (a, d, npcs) => stalk(R, a, prey, d, npcs) } }
          R.story.tellAll({ k: 'snd', n: 'objective' })
        }
      }
      R.note = ['story.n.guard', { hp: Math.max(0, Math.round(p.n.hp / p.n.maxHp * 100)), left }]
      R.at = { ...goal(p.n.pos, 1.5, 'good'), beam: true }
      return R.wave === s.waves.length - 1 && !R.alive()
    },
  },

  // only a scene
  scene: { tick: () => true },
}

// the attacker of `guard`: walks up to the target and shoots; the player on the roof is nobody to them
function stalk(R, a, prey, dt, npcs) {
  const g = R.game, dx = prey.pos.x - a.pos.x, dz = prey.pos.z - a.pos.z, d = Math.hypot(dx, dz)
  if (!prey.alive) { a.vel.set(0, 0, 0); a.aiming = false; return }
  if (d > 11) { a.aiming = false; const h = npcs.approach(a, prey.pos.x, prey.pos.z, 2.9, dt); npcs.face(a, h, dt, 9); return }
  a.vel.set(0, 0, 0); npcs.face(a, Math.atan2(dx, dz), dt, 9); a.aiming = true; a.aimPitch = 0
  a.shootT = (a.shootT ?? 1.4) - dt
  if (a.shootT <= 0) { a.shootT = 0.8 + Math.random() * 0.8; g.npcShoot(a, prey, Math.random() < 0.55, WEAPONS[a.weapon] || WEAPONS.pistol) }
}
