// Vehicles beyond a healthy engine: failing ones, alarms, locks, lids and pumps, and what the services carry with them.
import { serviceOf } from '../../audio/engine.js'
import { looseOf } from '../../audio/carlife.js'

const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const SMOKE = 400, HOT = 260, LOOPS = ['tyreFlap', 'engineKnock', 'scrape']
const hash = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) }

export class Cars {
  constructor(S) { this.S = S; this.game = S.game; this.slots = [0, 1].map(() => ({ v: null, held: {}, miss: 0, grind: 0 })); this.alarms = new Map(); this.beds = new Map() }

  start(on) {
    const S = this.S, g = this.game
    this.scan = 0; this.hornT = 5; this.talkT = 6
    on('vehicleEnter', ({ vehicle: v }) => this._latch(v)); on('vehicleExit', ({ vehicle: v }) => this._latch(v))
    on('vehicleHotwired', ({ vehicle: v }) => { S.swap('repair', 'hotwire', { pos: v.pos }); S.after(0.85, () => S.play('ignition', { pos: v.pos })) })
    on('refuel', ({ vehicle: v }) => S.swap('repair', 'fuelPump', { pos: v.pos }))
    on('fuelEmpty', ({ vehicle: v }) => S.play('sputter', { pos: v.pos }))
    on('vehicleLid', ({ vehicle: v, open }) => { S.swap('door', open ? 'lidOpen' : null, { pos: v.pos }); if (!open) S.after(0.34, () => S.swap('door', 'lidShut', { pos: v.pos, volume: 0.8 })) })
    // knocks that keep coming while moving along something are a scrape
    on('vehicleImpact', ({ vehicle: v }) => { if (g.time - (S.told.get(v) ?? -9) < 1) return; const s = this.slots.find(q => q.v === v) || (v === g.player?.vehicle && this.slots[0]); if (!s || Math.abs(v.speed) < 5) return; if (g.time - (s.knock ?? -9) < 0.7) s.grind = 0.45; s.knock = g.time })
  }
  stop() { for (const s of this.slots) this._free(s); for (const m of [this.alarms, this.beds]) { for (const h of m.values()) h?.stop?.(); m.clear() } }

  _latch(v) { if (!v || v.kind === 'boat' || v.kind === 'heli') return; this.S.play(v.kind === 'bike' ? 'kickstand' : 'carDoorOpen', { pos: v.pos, volume: v.def?.heavy ? 0.9 : 0.7, pitch: v.def?.heavy ? 0.78 : 1 }) }
  _free(s) { for (const k of LOOPS) { s.held[k]?.stop?.(); s.held[k] = null } s.v = null; s.grind = 0 }
  _hold(s, name, volume, pitch) {
    if (volume < 0.03) { if (s.held[name]) { s.held[name].stop?.(); s.held[name] = null } return }
    if (s.held[name]) s.held[name].set({ volume, pitch }); else s.held[name] = this.S.play(name, { loop: true, pos: s.v.pos, key: 'car:' + s.v.id + name, volume, pitch })
  }
  // flat tyres and hanging parts, by the old book-keeping or the new (physics/injury.js)
  _state(v) { return v.injury ? { flat: v.injury.tyre?.some((t) => t > 0.8) || v.injury.off?.some(Boolean), loose: looseOf(v) > 0.45 } : v.dmg || {} }
  _bad(v) { const D = this._state(v); return !v.wrecked && !v.sunk && (D.flat || D.loose || v.hp < SMOKE) && (Math.abs(v.speed) > 1 || (v.driver && v.hp < SMOKE)) }

  // every third of a second: who is broken, whose alarm sounds, which services are near
  _look() {
    const S = this.S, g = this.game, mine = g.player.vehicle, want = []
    let engine = null, squad = null
    if (mine && !mine.wrecked) want.push(mine)
    for (const v of g.vehicles.list) {
      if (!v.pos) continue
      const d = S.away(v.pos)
      if (v.alarm > 0 && !v.wrecked && d < 100 && hash(v.id) % 2 && !this.alarms.has(v) && this.alarms.size < 2) this.alarms.set(v, S.play('carAlarm', { loop: true, pos: v.pos, key: 'alarm:' + v.id, volume: 0.9 }))
      if (d < 45 && v !== mine && want.length < 2 && this._bad(v)) want.push(v)
      const k = v.beacon && !v.wrecked && v !== mine ? serviceOf(v) : null
      if (k === 'fire' && v.sirenOn && d < 220) engine = v
      if (k === 'police' && d < 22 && v.kind !== 'heli') squad = v
    }
    for (const [v, h] of this.alarms) if (!(v.alarm > 0) || v.wrecked || S.away(v.pos) > 120) { h?.stop?.(); this.alarms.delete(v) }
    for (const s of this.slots) if (s.v && !want.includes(s.v)) this._free(s)
    for (const v of want) if (!this.slots.some(s => s.v === v)) { const s = this.slots.find(q => !q.v); if (s) { s.v = v; s.miss = 0.5 + R() } }
    this.engine = engine; this.squad = squad
  }

  update(dt) {
    const S = this.S, g = this.game
    if ((this.scan -= dt) <= 0) { this.scan = 0.33; this._look() }
    for (const s of this.slots) {
      const v = s.v
      if (!v) continue
      const sp = Math.abs(v.speed || 0), d = this._state(v), wheels = v.kind !== 'boat' && v.kind !== 'heli' && v.grounded !== false, run = v.engineOn ? v.engineOn({ throttle: 0 }) > 0 : !v.wrecked, gas = v === g.player.vehicle ? Math.abs(g.carControl?.throttle || 0) : 0.4
      s.grind = Math.max(0, s.grind - dt)
      this._hold(s, 'tyreFlap', wheels && d.flat && sp > 1 ? clamp(sp / 13, 0.15, 1) : 0, clamp(sp / 11, 0.3, 2.4))
      this._hold(s, 'engineKnock', run && v.hp < HOT && v.kind !== 'heli' ? 0.45 + gas * 0.5 : 0, 0.7 + gas * 0.5 + sp / 70)
      // bare rims and loose panels at speed, or bodywork along a wall
      this._hold(s, 'scrape', s.grind > 0 && sp > 4 ? clamp(sp / 22, 0.2, 0.9) : wheels && sp > 7 && (d.flat || d.loose) ? clamp(sp / 60, 0.08, 0.4) : 0, 0.8 + sp / 80)
      if (run && v.hp < SMOKE && (v.driver || v.ai) && (s.miss -= dt * (0.35 + gas)) <= 0) { s.miss = 0.25 + R() * (0.5 + v.hp / 160); S.play('misfire', { pos: v.pos, volume: 0.5 + R() * 0.5 }) }
    }
    if (this.engine && (this.hornT -= dt) <= 0) { this.hornT = 7 + R() * 8; S.play('airHorn', { pos: this.engine.pos }) }
    // the set in a squad car carries across the pavement
    if (this.squad && !g.player.vehicle && (this.talkT -= dt) <= 0) { const w = g.player.wanted || 0; this.talkT = (7 + R() * 10) / (1 + w * 0.5); S.play(R() < 0.3 ? 'dispatch' : 'radio', { pos: this.squad.pos, volume: 0.8 }) }
    this._stretchers()
  }

  _stretchers() {
    const beds = this.game.systems?.get?.('emergency')?.gear?.beds
    if (!beds?.size && !this.beds.size) return
    for (const [id, o] of beds || []) {
      const p = o.position, l = o.userData, moved = l.wasX !== undefined && Math.hypot(p.x - l.wasX, p.z - l.wasZ) > 0.004
      l.wasX = p.x; l.wasZ = p.z
      l.roll = moved ? 0.3 : Math.max(0, (l.roll || 0) - 0.02)
      if (l.roll > 0 && !this.beds.has(id)) this.beds.set(id, this.S.play('stretcher', { loop: true, pos: p, key: 'bed:' + id })); else if (!l.roll && this.beds.has(id)) { this.beds.get(id)?.stop?.(); this.beds.delete(id) }
    }
    for (const [id, h] of this.beds) if (!beds?.has(id)) { h?.stop?.(); this.beds.delete(id) }
  }
}
