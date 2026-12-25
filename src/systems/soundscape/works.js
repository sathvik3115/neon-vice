// Machines in the street: road works, sweepers, mixers, fire engines that pull out, cars in deep water, stalled ones that
// steam, and what stands or runs inside the bigger buildings (escalators, fountains, bay doors, officers' radios).
import { Held } from './held.js'

const R = Math.random, NEAR = 130
const BACK = new Set(['whisk', 'tumbler', 'flatfoot', 'burrow', 'gravelback', 'hauler'])
// where the water is, in the room's own metres
const FOUNTAIN = { mall: [0, 0.6, 22.6], mallSmall: [0, 0.6, 8.6] }

export class Works {
  constructor(S) { this.S = S; this.game = S.game; this.held = new Held(S); this.engines = new WeakMap(); this.backing = new Map(); this.hot = new WeakMap() }

  start(on) {
    this.scan = 0; this.talkT = 5; this.drill = { on: false, t: 0 }; this.doors = new Map(); this.sites = []
    on('interiorEntered', () => { this.scan = 0 })
    on('interiorLeft', () => { this.scan = 0 })
  }
  stop() { this.held.clear(); this.backing.clear(); this.doors?.clear() }

  update(dt) {
    const S = this.S, g = this.game
    for (const [v, t] of this.backing) if (t - dt <= 0) { this.backing.set(v, 0.95); S.play('reverseBeep', { pos: v.pos, volume: 0.7 }) } else this.backing.set(v, t - dt)
    if ((this.drill.t -= dt) <= 0) { this.drill.on = !this.drill.on; this.drill.t = this.drill.on ? 2 + R() * 5 : 0.8 + R() * 2.6 }
    if ((this.scan -= dt) > 0) return
    this.scan = 0.25
    const H = this.held
    H.begin()
    this._sites(); this._cars(); this._water(); this._rooms(); this._bays(); this._stalls()
    H.end()
    for (const v of this.backing.keys()) if (!this.back.has(v)) this.backing.delete(v)
    // an officer's set, two or three times a minute, wherever they are indoors
    if (g.interiors?.current && (this.talkT -= 0.25) <= 0) {
      this.talkT = 6 + R() * 12
      const p = g.player.pos, n = g.npcs.list.find((n) => n.alive && (n.kind === 'cop' || n.lookKind === 'cop') && Math.abs(n.pos.y - p.y) < 8 && Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 26)
      if (n) S.play(R() < 0.3 ? 'dispatch' : 'radio', { pos: n.pos, volume: 0.7 })
    }
  }

  // a compressor for the ones who dig, a kettle for the ones who pave, and the hammer itself in bursts
  _sites() {
    const g = this.game, W = g.roadworks?.works, h = g.sky?.hour
    if (!W?.list?.size || !(h > 7 && h < 17.5)) return
    for (const w of W.list.values()) {
      const n = w.noise
      if (!n || w.kind === 'lamp' || this.S.away(n) > NEAR) continue
      this.held.want('site' + w.id, w.kind === 'pave' ? 'tarMachine' : 'compressor', n)
      if (w.kind === 'pave' || !this.drill.on) continue
      const man = g.npcs.list.find((a) => a.alive && a.emote === 'sweep' && Math.hypot(a.pos.x - n.x, a.pos.z - n.z) < 24)
      if (man) this.held.want('drill' + w.id, 'jackhammer', man.pos)
    }
  }

  _cars() {
    const S = this.S, g = this.game, H = this.held, back = this.back = new Set()
    for (const v of g.vehicles.list) {
      const id = v.carId
      if (!id || v.wrecked) continue
      if (id === 'firetruck') { const was = this.engines.get(v), now = !!v.sirenOn; if (now && (was === false || (was === undefined && v.rail)) && S.away(v.pos) < 180) S.play('sirenStart', { pos: v.pos }); this.engines.set(v, now); continue }
      if (!BACK.has(id) || S.away(v.pos) > 90) continue
      const sp = v.speed || 0
      if (id === 'whisk' && Math.abs(sp) > 0.4) H.want('car' + v.id, 'sweeper', v.pos, 1, 0.92 + Math.min(0.2, Math.abs(sp) / 60))
      if (id === 'tumbler' && (v.occupants?.some(Boolean) || v.signal)) H.want('car' + v.id, 'mixerDrum', v.pos)
      // the body of a heavy truck beeps by itself once it rolls back with somebody at the wheel
      if ((v.reverse || sp < -0.4) && !(v.def?.heavy && v.driver && sp < -0.5)) { back.add(v); if (!this.backing.has(v)) this.backing.set(v, 0.05) }
    }
  }

  // wheels in a flooded street
  _water() {
    const g = this.game, E = g.weatherEvents, v = g.player.vehicle
    if (!v || !E?.active?.('flood') || v.kind === 'boat' || v.kind === 'heli') return
    const d = E.depthAt(v.pos), sp = Math.abs(v.speed || 0)
    if (d > 0.05 && sp > 1.5) this.held.want('wade', 'wading', v.pos, Math.min(1, 0.25 + sp / 16), 0.8 + Math.min(0.5, sp / 40))
  }
  _stalls() {
    // the bonnet hisses once when it gives up; this goes on after that
    let n = 0
    const now = this.game.time
    for (const s of this.game.weatherEvents?.stalls?.hot || []) {
      if (s.why !== 'heat' || n > 1 || this.S.away(s.v.pos) > 45) continue
      if (!this.hot.has(s)) this.hot.set(s, now)
      if (now - this.hot.get(s) < 2.5) continue
      n++
      this.held.want('steam' + s.v.id, 'steam', s.v.pos, 0.8)
    }
  }

  // stairs that move, falling water
  _rooms() {
    const I = this.game.interiors, here = I?.current, r = here && I.rooms.get(here.id)
    if (!r) { this.room = null; return }
    if (this.room !== r) {
      this.room = r
      this.belts = (r.links || []).filter((l) => l.belt).map((l) => r.out([(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2, (l.a[2] + l.b[2]) / 2]))
      const f = FOUNTAIN[here.type]
      this.pool = f ? r.out(f) : null
    }
    this.belts.forEach((p, i) => this.held.want('belt' + i, 'escalator', p, 1, 1 + i * 0.03))
    if (this.pool) this.held.want('pool', 'fountain', this.pool)
  }

  // opening is played by whoever opens; closing nobody says, so it is seen here
  _bays() {
    const F = this.game.interiors?.fronts, now = this.game.interiors?.time
    for (const f of F?.list || []) {
      const open = f.until > now, was = this.doors.get(f.id)
      this.doors.set(f.id, open)
      if (was && !open) { const pos = { x: f.at[0], y: f.at[1] + 2, z: f.at[2] }; if (this.S.away(pos) < 60) this.S.play(f.kind === 'mall' ? 'doorSlide' : 'bayDoor', { pos, volume: f.kind === 'mall' ? 0.35 : 0.75, pitch: 0.94 }) }
    }
  }
}
