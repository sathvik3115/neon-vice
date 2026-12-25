import * as THREE from 'three'
import { MASK } from '../world/Nav.js'

export const MODES = [
  { id: 'coop', name: 'Co-op', desc: 'One crew working together.' },
  { id: 'rivals', name: 'Rivals', desc: 'Two crews of up to five. Outscore or outlast the other side.' },
]

// Stage types: goto, kill, collect, deliver, survive. Coordinates are world metres, snapped to open ground at runtime.
const DEFS = [
  {
    id: 'freeroam', name: 'Free Roam', tagline: 'Vice City is yours', modes: ['coop', 'rivals'],
    desc: 'No objectives. Explore the whole city on foot or by car, find weapons and stay ahead of the police.',
    spawn: { x: 676, z: 1000, yaw: 3.14 }, spawnB: { x: 676, z: 760, yaw: 3.14 }, loadout: ['pistol'], stages: [],
    supplies: [[676, 1000, 60], [497, 952, 60], [-571, 305, 70], [-244, -1250, 90], [-1000, 700, 90], [0, 255, 70], [700, -700, 90], [-600, 1000, 90]],
  },
  {
    id: 'heat', name: 'Ocean Drive Heat', tagline: 'A deal goes bad on the strip', modes: ['coop', 'rivals'],
    desc: 'Meet the contact, survive the ambush, take the briefcase and get it to the safehouse with the police on your tail.',
    spawn: { x: 676, z: 1010, yaw: 3.14 }, spawnB: { x: 676, z: 740, yaw: 3.14 }, loadout: ['pistol', 'smg'],
    stages: [
      { type: 'goto', title: 'The Meet', text: 'Meet the contact at the crossroads behind Ocean Drive', at: [497, 952], r: 14 },
      { type: 'kill', title: 'Ambush', text: 'It is a set-up. Take out the Sharks', at: [497, 952], spread: 38, enemies: ['pistol', 'pistol', 'pistol', 'smg', 'smg', 'shotgun'], look: 'gang_a' },
      { type: 'collect', title: 'The Briefcase', text: 'Grab the briefcase the Sharks were guarding', items: [[501, 920]] },
      { type: 'deliver', title: 'Getaway', text: 'Take the briefcase to the safehouse. The police are coming', at: [356, 1215], r: 10, wanted: 2 },
    ],
    supplies: [[676, 1010, 30], [497, 952, 45]],
  },
  {
    id: 'runway', name: 'Runway Rumble', tagline: 'Three crates, one airport', modes: ['coop', 'rivals'],
    desc: 'Drive to Escobar International, lift three guarded crates off the apron, hold the hangar and bring the haul to the docks.',
    spawn: { x: -600, z: 440, yaw: 3.0 }, spawnB: { x: -670, z: 262, yaw: 3.0 }, loadout: ['pistol', 'smg'], cars: [['stallion', 0], ['regent', 1]],
    stages: [
      { type: 'goto', title: 'Wheels Up', text: 'Take a car to the airport apron', at: [-870, 640], r: 18 },
      { type: 'collect', title: 'Lost Luggage', text: 'Collect the three crates. They are guarded', items: [[-1010, 770], [-1191, 472], [-820, 800]], guards: ['pistol', 'smg'], look: 'guard' },
      { type: 'survive', title: 'Hold the Hangar', text: 'Their back-up is here. Stay alive on the apron by the hangar', at: [-1150, 140], r: 75, time: 75, waves: [['pistol', 'pistol', 'smg'], ['smg', 'smg', 'shotgun'], ['smg', 'rifle', 'rifle', 'shotgun']], look: 'gang_b' },
      { type: 'goto', title: 'Cash Out', text: 'Bring the haul to the Viceport warehouse', at: [-552, 1085], r: 16, wanted: 1 },
    ],
    supplies: [[-600, 440, 30], [-1150, 140, 50]],
  },
  {
    id: 'sting', name: 'Starfish Sting', tagline: 'The boss lives on the island', modes: ['coop', 'rivals'],
    desc: 'Cross to Starfish Island, storm the estate, take down the boss and his guards, empty the safe and escape across the bridge.',
    spawn: { x: -430, z: 215, yaw: -1.57 }, spawnB: { x: 300, z: 215, yaw: 1.57 }, loadout: ['pistol', 'shotgun'], cars: [['belmonte', 0], ['riptide', 1]],
    stages: [
      { type: 'goto', title: 'Island Life', text: 'Cross the bridge to the estate gates', at: [125, 259], r: 14 },
      { type: 'kill', title: 'House Call', text: 'Take down the boss and his guards', at: [60, 285], spread: 50, enemies: ['pistol', 'pistol', 'smg', 'smg', 'smg', 'shotgun', 'rifle', 'rifle'], boss: 'rifle', look: 'guard' },
      { type: 'collect', title: 'The Safe', text: 'Take the cash from around the estate', items: [[60, 290], [150, 350], [-105, 360]] },
      { type: 'goto', title: 'Clean Getaway', text: 'Escape to Ocean Beach before more guards arrive', at: [420, 700], r: 18, wanted: 3 },
    ],
    supplies: [[-430, 215, 25], [60, 270, 50]],
  },
  {
    id: 'lts', name: 'Last Crew Standing', tagline: 'No respawns. One crew walks away', modes: ['coop', 'rivals'], lts: true,
    desc: 'Two crews, one shrinking zone in Ocean Beach, no respawns. The last crew with someone standing wins. Solo and co-op play against a rival bot crew.',
    spawn: { x: 525, z: 878, yaw: 0 }, spawnB: { x: 480, z: 1097, yaw: Math.PI }, loadout: ['pistol'], center: [500, 985], radius: 230, minRadius: 60, time: 360, stages: [],
  },
]

export const MISSIONS = DEFS.map(d => ({ id: d.id, name: d.name, desc: d.desc, modes: d.modes }))

const BOT_NAMES = ['Rico', 'Vance', 'Lola', 'Diaz', 'Mercedes', 'Sonny', 'Candy', 'Umberto', 'Pepe', 'Ken']
const _v = new THREE.Vector3()

export function createMission(game, id, mode) {
  const def = DEFS.find(d => d.id === id) || DEFS[0]
  return def.lts ? new LastCrew(game, def, mode) : new Mission(game, def, mode)
}

class Mission {
  constructor(game, def, mode) {
    this.game = game
    this.def = def
    this.mode = mode
    this.rivals = mode === 'rivals'
    this.loadout = def.loadout
    this.stage = -1
    this.scores = { 1: 0, 2: 0 }
    this.stageKills = { 1: 0, 2: 0 }
    this.lives = 0
    this.timer = 0
    this.progress = ''
    this.markers = []
    this.carrier = null
    this.done = false
    this._sync = 0
    this._items = []
    this._wave = 0
    this.friendlyFire = false
  }

  snap(x, z, r0 = 0, r1 = 8, mask = MASK.walk) {
    const nav = this.game.nav
    const c = (r0 === 0 && nav.isOpen(x, z, mask)) ? { x, y: nav.heightAt(x, z), z } : nav.findNear(x, z, r0, r1, mask, Math.random, 60) || nav.findNear(x, z, 0, r1 * 3, MASK.land, Math.random, 80)
    return c || { x, y: nav.heightAt(x, z) ?? 2, z }
  }

  spawnFor(actor, respawn = false) {
    const d = this.def
    const s = this.rivals && actor.team === 2 && d.spawnB ? d.spawnB : d.spawn
    let base = s
    if (respawn && this.stage > 0 && !this.rivals) {
      // come back near the action, not on top of it
      const st = this.cur
      const at = st?.at || st?.items?.[0]
      if (at) { const c = this.game.nav.findNear(at[0], at[1], 45, 80, MASK.pave | MASK.road) || this.snap(at[0], at[1], 30, 70); return { ...c, yaw: Math.atan2(at[0] - c.x, at[1] - c.z) } }
    } else if (respawn && !d.stages.length) {
      const c = this.game.nav.findNear(actor.pos.x, actor.pos.z, 40, 90, MASK.pave)
      if (c) return { ...c, yaw: actor.yaw }
    }
    const c = this.game.nav.findNear(base.x, base.z, 0.5, 7, MASK.pave, Math.random, 40) || this.game.nav.findNear(base.x, base.z, 0.5, 20, MASK.pave | MASK.road, Math.random, 60) || this.snap(base.x, base.z, 0.5, 7)
    return { ...c, yaw: base.yaw }
  }

  get cur() { return this.def.stages[this.stage] || null }

  // host only
  start() {
    const g = this.game
    this.lives = 3 + g.playerList().length
    for (const s of this.def.supplies || []) {
      g.pickups.scatter(s[0], s[1], s[2], ['weapon:smg', 'weapon:shotgun', 'health', 'armor', 'ammo', 'weapon:rifle', 'health', 'cash', 'cash'], 'supply')
    }
    g.whenCars(() => {
      if (g.mission !== this) return
      for (const [car, team] of this.def.cars || []) {
        const s = team && this.def.spawnB ? this.def.spawnB : this.def.spawn
        const c = g.nav.findNear(s.x, s.z, 4, 60, MASK.road, Math.random, 80)
        const spot = c && g.vehicles.parkingSpot(c.x, c.z)
        if (spot) { const v = g.vehicles.spawn(car, spot.x, spot.y, spot.z, spot.yaw, { mission: true }); g.net?.sendVehicleSpawn(v) }
      }
    })
    if (this.def.stages.length) this._enter(0)
    else this.stage = 0
  }

  _clearStage() {
    for (const m of this.markers) m.remove()
    this.markers.length = 0
  }

  _marker(x, y, z, r, color = 0xffd23e) {
    const m = this.game.fx.marker(color, r).set(x, y, z)
    m.x = x; m.z = z
    this.markers.push(m)
    return m
  }

  _spawnEnemies(at, spread, weapons, look, group, opts = {}) {
    const g = this.game
    const out = []
    for (let i = 0; i < weapons.length; i++) {
      // a big roof can fill a nav block and pass for street level: keep to the height of the meeting point
      const y0 = g.nav.heightAt(at[0], at[1])
      let c = null
      for (let k = 0; k < 12 && !c; k++) { const q = g.nav.findNear(at[0], at[1], 3, spread, MASK.walk, Math.random, 50); if (q && q.y >= 0.2 && !(Math.abs(q.y - y0) > 4)) c = q }
      if (!c) continue
      out.push(g.npcs.spawn('enemy', c.x, c.y, c.z, { weapon: weapons[i], lookKind: look || 'gang_a', group, leash: spread + 20, ...opts }))
    }
    return out
  }

  _enter(i) {
    const g = this.game
    this._clearStage()
    this.stage = i
    this.stageKills = { 1: 0, 2: 0 }
    this.progress = ''
    this.timer = 0
    const st = this.cur
    if (!st) { this._finish(); return }
    const group = 'm' + i
    this.target = null
    if (st.at && st.type !== 'kill') {
      const c = this.snap(st.at[0], st.at[1], 0, 14, MASK.land)
      this.target = { x: c.x, y: c.y, z: c.z, r: st.r || 8 }
      this._marker(c.x, c.y, c.z, st.r)
    }
    if (st.type === 'kill') {
      this._spawnEnemies(st.at, st.spread, st.enemies, st.look, group)
      if (st.boss) { const b = this._spawnEnemies(st.at, 8, [st.boss], 'dealer', group, { hp: 260, acc: 1.2, name: 'The Boss' })[0]; if (b) b.boss = true }
    }
    if (st.type === 'collect') {
      this._items = []
      st.items.forEach((it, k) => {
        const c = this.snap(it[0], it[1], 0, 10)
        this._items.push(g.pickups.add('package', c.x, c.y, c.z, { tag: group }))
        if (st.guards) this._spawnEnemies([c.x, c.z], 14, st.guards, st.look, group + 'g' + k)
      })
    }
    if (st.type === 'survive') { this.timer = st.time; this._wave = 0; this._waveT = 2 }
    if (st.wanted) for (const p of g.playerList()) g.wanted.set(p, Math.max(g.wanted.stars(p.id), st.wanted))
    if (st.type === 'deliver' && !this.carrier) {
      // the package from the previous stage is carried by whoever took it; if nobody did, drop one at the start
      const c = this.snap(st.from?.[0] ?? g.player.pos.x, st.from?.[1] ?? g.player.pos.z, 0, 6)
      this._items = [g.pickups.add('package', c.x, c.y, c.z, { tag: group })]
    }
    this._announce(st)
    this._sync = 0
  }

  _announce(st) {
    this.game.ui.hud.banner(st.title, st.text, 'mission')
    this.game.audio?.play('objective')
    this.game.net?.broadcast({ t: 'banner', a: st.title, b: st.text, k: 'mission' })
  }

  _award(team, n = 1) { if (team) this.scores[team] = (this.scores[team] || 0) + n }

  _finish() {
    if (this.done) return
    this.done = true
    const g = this.game
    if (this.rivals) {
      const a = this.scores[1], b = this.scores[2]
      const winner = a === b ? (this._deaths(1) <= this._deaths(2) ? 1 : 2) : a > b ? 1 : 2
      g.endMatch({ title: winner === 1 ? 'Team Cyan wins' : 'Team Pink wins', subtitle: `${a} : ${b}`, winnerTeam: winner, stats: [{ label: 'Score', value: `${a} : ${b}` }] })
    } else {
      for (const p of g.playerList()) g.wanted.clear(p)
      g.endMatch({ title: 'Mission passed', subtitle: this.def.name, passed: true, stats: [{ label: 'Lives left', value: String(Math.max(0, this.lives)) }, { label: 'Reward', value: '$5,000' }] })
    }
  }

  _deaths(team) { let d = 0; for (const p of this.game.playerList()) if (p.team === team) d += p.deaths || 0; return d }

  _teamIn() {
    const t = this.target
    if (!t) return null
    for (const p of this.game.playerList()) if (p.alive && Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < t.r && Math.abs(p.pos.y - t.y) < 7) return p
    return null
  }

  update(dt) {
    const g = this.game
    if (!g.isHost || this.done) return
    const st = this.cur
    if (st) {
      if (st.type === 'goto') {
        const p = this._teamIn()
        if (p) { this._award(p.team); this._enter(this.stage + 1); return }
      } else if (st.type === 'kill') {
        let left = 0, total = 0
        for (const n of g.npcs.list) if (n.group === 'm' + this.stage) { total++; if (n.alive) left++ }
        this.progress = `${total - left}/${total}`
        if (total && !left) { this._award(this.stageKills[1] >= this.stageKills[2] ? 1 : 2); this._enter(this.stage + 1); return }
      } else if (st.type === 'collect') {
        const left = this._items.filter(p => g.pickups.byId.has(p.id)).length
        this.progress = `${st.items.length - left}/${st.items.length}`
        if (!left) { this._enter(this.stage + 1); return }
      } else if (st.type === 'deliver') {
        const c = this.carrier
        if (c && !c.alive) {
          // dropped where the carrier fell
          this._items = [g.pickups.add('package', c.pos.x, c.pos.y, c.pos.z, { tag: 'm' + this.stage })]
          this.carrier = null
        }
        this.progress = this.carrier ? (this.carrier.name || 'Carrier') : 'Briefcase dropped'
        if (this.carrier && Math.hypot(this.carrier.pos.x - this.target.x, this.carrier.pos.z - this.target.z) < this.target.r) { this._award(this.carrier.team, 2); this.carrier = null; this._enter(this.stage + 1); return }
      } else if (st.type === 'survive') {
        const inside = this._teamIn()
        if (inside) this.timer -= dt
        this.progress = inside ? '' : 'Get back to the apron'
        this._waveT -= dt
        if (this._waveT <= 0 && this._wave < st.waves.length) {
          this._waveT = st.time / st.waves.length
          const ws = this._spawnEnemies(st.at, st.r * 0.9, st.waves[this._wave], st.look, 'm' + this.stage, { aggressive: true, leash: 400 })
          for (const n of ws) { n.ai.state = 'combat'; n.ai.seen = g.time }
          this._wave++
        }
        if (this.timer <= 0) { this._award(1); this._award(2); for (const n of g.npcs.list) if (n.group === 'm' + this.stage) n.ai.aggressive = false; this._enter(this.stage + 1); return }
      }
    }
    this._sync -= dt
    if (this._sync <= 0) { this._sync = 0.5; g.net?.broadcast({ t: 'ms', s: this.state() }) }
  }

  // ---- events (host) ----
  onNpcKilled(npc, by) {
    if (by?.team && npc.group?.startsWith('m')) { this.stageKills[by.team]++; if (this.rivals) this.scores[by.team] += 0.1 }
  }

  onPlayerDeath(actor, by) {
    if (this.rivals) return { respawnIn: 8 }
    return { respawnIn: 6 }
  }

  // host: any player's death, used for the shared life pool
  playerDied(actor) {
    if (this.rivals || !this.def.stages.length || this.done) return
    this.lives--
    if (this.lives < 0) {
      this.done = true
      this.game.endMatch({ title: 'Mission failed', subtitle: 'Your crew ran out of lives', passed: false, stats: [] })
    }
  }

  canTakePackage(p, actor) { return true }

  onPickupTaken(p, actor) {
    if (p.kind !== 'package') return
    const st = this.cur
    if (this.rivals) this._award(actor.team)
    const next = this.def.stages[this.stage + 1]
    if (st?.type === 'deliver' || (st?.type === 'collect' && next?.type === 'deliver' && this._items.filter(q => q !== p && this.game.pickups.byId.has(q.id)).length === 0)) this.carrier = actor
    this.game.ui.hud.notify(`${actor.name || 'Someone'} has the package`, 'info')
    this.game.net?.broadcast({ t: 'note', m: `${actor.name || 'Someone'} has the package`, k: 'info' })
  }

  // ---- shared ----
  hud() {
    const st = this.cur
    if (!st) return null
    const o = this._o || (this._o = {})
    o.title = st.title
    o.text = st.text
    const lives = !this.rivals ? `Lives ${Math.max(0, this.lives)}` : `${Math.floor(this.scores[1])} : ${Math.floor(this.scores[2])}`
    o.progress = this.progress ? `${this.progress}  ·  ${lives}` : lives
    o.timer = st.type === 'survive' ? Math.max(0, this.timer) : null
    return o
  }

  teams() {
    if (!this.rivals) return null
    const t = this._t || (this._t = { a: { alive: 0, score: 0 }, b: { alive: 0, score: 0 }, mine: 1 })
    t.a.alive = 0; t.b.alive = 0
    for (const p of this.game.playerList()) if (p.alive) (p.team === 2 ? t.b : t.a).alive++
    t.a.score = Math.floor(this.scores[1]); t.b.score = Math.floor(this.scores[2])
    t.mine = this.game.player.team
    return t
  }

  blips() {
    const out = this._b || (this._b = [])
    out.length = 0
    const st = this.cur
    if (this.target) out.push({ x: this.target.x, z: this.target.z, kind: 'objective', label: st?.title })
    else if (st?.type === 'kill') out.push({ x: st.at[0], z: st.at[1], kind: 'objective', label: st.title })
    if (this.carrier && this.carrier !== this.game.player) out.push({ x: this.carrier.pos.x, z: this.carrier.pos.z, kind: 'objective', label: 'Package' })
    return out
  }

  state() { const t = this.target; return { i: this.stage, pr: this.progress, tm: Math.round(this.timer), sc: this.scores, lv: this.lives, cr: this.carrier?.id ?? null, tg: t ? [t.x, t.y, t.z, t.r] : null } }

  // clients mirror the host
  applyState(s) {
    if (s.i !== this.stage) {
      this._clearStage()
      this.stage = s.i
      this.target = s.tg ? { x: s.tg[0], y: s.tg[1], z: s.tg[2], r: s.tg[3] } : null
      if (this.target) this._marker(this.target.x, this.target.y, this.target.z, this.target.r)
    }
    this.progress = s.pr; this.timer = s.tm; this.scores = s.sc; this.lives = s.lv
    this.carrier = s.cr ? this.game.actorById(s.cr) : null
  }

  dispose() { this._clearStage() }
}

class LastCrew extends Mission {
  constructor(game, def, mode) {
    super(game, def, mode)
    this.police = false
    this.pedDensity = 0.35
    this.radius = def.radius
    this.timer = def.time
    this.friendlyFire = false
    this.outT = 0
  }

  start() {
    const g = this.game, d = this.def
    this.stage = 0
    g.pickups.scatter(d.center[0], d.center[1], 150, ['weapon:smg', 'weapon:smg', 'weapon:shotgun', 'weapon:shotgun', 'weapon:rifle', 'weapon:rifle', 'health', 'health', 'health', 'health', 'armor', 'armor', 'armor', 'ammo', 'ammo', 'ammo', 'ammo'], 'supply', 0)
    if (!this.rivals) {
      const humans = g.playerList().length
      const mates = Math.max(0, 3 - humans), foes = Math.min(5, Math.max(3, humans + 1))
      const guns = ['smg', 'pistol', 'shotgun', 'smg', 'rifle']
      let n = 0
      for (let i = 0; i < mates; i++) this._bot(1, d.spawn, guns[i % guns.length], BOT_NAMES[n++])
      for (let i = 0; i < foes; i++) this._bot(2, d.spawnB, guns[(i + 1) % guns.length], BOT_NAMES[n++])
    }
    this.wall = g.fx.marker(0xff3d7f, 1, false)
    this.wall.set(d.center[0], 0, d.center[1])
  }

  _bot(team, s, weapon, name) {
    const g = this.game
    const c = this.snap(s.x, s.z, 2, 14)
    g.npcs.spawn('enemy', c.x, c.y, c.z, { team, bot: true, name, weapon, lookKind: team === 1 ? 'gang_b' : 'gang_a', aggressive: true, leash: 1e6, hp: 100, acc: 0.8, sight: 400, yaw: s.yaw })
  }

  spawnFor(actor) {
    const s = actor.team === 2 ? this.def.spawnB : this.def.spawn
    return { ...this.snap(s.x, s.z, 1, 10), yaw: s.yaw }
  }

  alive(team) {
    let n = 0
    for (const p of this.game.playerList()) if (p.alive && p.team === team) n++
    for (const b of this.game.npcs.list) if (b.bot && b.alive && b.team === team) n++
    return n
  }

  update(dt) {
    const g = this.game, d = this.def
    if (this.done) return
    if (g.isHost) {
      this.timer -= dt
      this.radius = d.minRadius + (d.radius - d.minRadius) * Math.max(0, Math.min(1, (this.timer - 60) / (d.time - 60)))
    }
    if (this.wall) { this.wall.grp.scale.set(this.radius, 14, this.radius) }
    // the zone hurts anyone outside it; each client looks after its own player
    const p = g.player
    this.outside = p.alive && Math.hypot(p.pos.x - d.center[0], p.pos.z - d.center[1]) > this.radius
    if (this.outside) { this.outT += dt; if (this.outT > 1) { this.outT = 0; g.hurtLocal(7, null, null, 'torso', 'zone') } }
    if (!g.isHost) return
    this._botT = (this._botT || 0) - dt
    if (this._botT <= 0) {
      this._botT = 1
      for (const b of g.npcs.list) {
        if (!b.bot || !b.alive) continue
        const dist = Math.hypot(b.pos.x - d.center[0], b.pos.z - d.center[1])
        if (dist > this.radius) g._hurtNpc(b, 7, null, null, 'torso', 'zone')
        // bots drift towards the middle so the fight happens
        if (dist > this.radius * 0.7 && b.ai.state !== 'combat') { b.ai.home.set(d.center[0], b.pos.y, d.center[1]); b.ai.leash = this.radius * 0.5 }
      }
    }
    const a = this.alive(1), b = this.alive(2)
    if (g.time - (this._t0 ?? (this._t0 = g.time)) > 4 && (a === 0 || b === 0 || this.timer <= 0)) {
      this.done = true
      const winner = a === b ? (this._hp(1) >= this._hp(2) ? 1 : 2) : a > b ? 1 : 2
      g.endMatch({ title: winner === 1 ? 'Team Cyan stands' : 'Team Pink stands', subtitle: `${a} left standing against ${b}`, winnerTeam: winner, stats: [{ label: 'Survivors', value: `${a} : ${b}` }] })
      return
    }
    this._sync -= dt
    if (this._sync <= 0) { this._sync = 0.5; g.net?.broadcast({ t: 'ms', s: this.state() }) }
  }

  _hp(team) {
    let h = 0
    for (const p of this.game.playerList()) if (p.alive && p.team === team) h += p.hp
    for (const b of this.game.npcs.list) if (b.bot && b.alive && b.team === team) h += b.hp
    return h
  }

  onPlayerDeath() { return { respawnIn: null } }
  playerDied() {}
  onNpcKilled() {}
  onPickupTaken() {}

  hud() {
    const o = this._o || (this._o = {})
    const mine = this.game.player.team
    o.title = this.def.name
    o.text = this.outside ? 'Get back inside the zone' : 'Eliminate the rival crew'
    o.progress = `${this.alive(mine)} v ${this.alive(mine === 1 ? 2 : 1)}`
    o.timer = Math.max(0, this.timer)
    return o
  }

  teams() {
    const t = this._t || (this._t = { a: { alive: 0, score: 0 }, b: { alive: 0, score: 0 }, mine: 1 })
    t.a.alive = this.alive(1); t.b.alive = this.alive(2); t.mine = this.game.player.team
    return t
  }

  blips() {
    const out = this._b || (this._b = [])
    out.length = 0
    out.push({ x: this.def.center[0], z: this.def.center[1], kind: 'objective', label: 'Zone' })
    return out
  }

  state() { return { i: 0, tm: Math.round(this.timer), r: Math.round(this.radius) } }
  applyState(s) { this.timer = s.tm; this.radius = s.r; this.stage = 0; if (!this.wall) { this.wall = this.game.fx.marker(0xff3d7f, 1, false); this.wall.set(this.def.center[0], 0, this.def.center[1]) } }
  dispose() { this.wall?.remove(); super.dispose() }
}
