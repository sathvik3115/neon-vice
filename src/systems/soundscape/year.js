// The city's year and its weather: the markets and stages of the special days, a crowd that likes fireworks, the storm
// warning on the roofs, and the people at a food stand.
import { Held } from './held.js'

const R = Math.random, within = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b)
const HALL = new Set(['policeStation', 'fireStation', 'hospital'])
// day: [sound, where, hours, volume, how far it is worth starting]
const SPOTS = { holiday: ['holidayBells', [702, 6, 960], [8, 24], 1, 110], carshow: ['queueTalk', [726, 6, 800], [9, 21], 1, 60] }
const ROUTE = [695, 5, 890]

export class Year {
  constructor(S) { this.S = S; this.game = S.game; this.held = new Held(S) }

  start(on) {
    const S = this.S, g = this.game
    this.scan = 0; this.cheerT = 0; this.warnT = 0; this.warn = 0; this.eve = false
    on('firework', (e) => {
      // the first ones after a pause draw a cheer from whoever is watching
      if (g.time < this.cheerT || !(g.audio?.system?.world?.amb.crowd > 0.7) || S.away(e) > 520) return
      this.cheerT = g.time + 9 + R() * 10
      const p = g.player.pos
      S.after(0.5 + R(), () => S.play(R() < 0.75 ? 'crowdCheer' : 'crowdClap', { pos: { x: p.x + R() * 24 - 12, y: p.y + 1, z: p.z + R() * 24 - 12 }, volume: 0.7 }))
    })
    on('weatherEvent', ({ kind, phase }) => { if (kind !== 'hurricane') return; if (phase === 'start') this.warnT = 0; if (phase === 'end') { this.warn = 0; this.warnT = 1e9 } })
  }
  stop() { this.held.clear(); this.game.audio?.setDay?.(null) }

  update(dt) {
    this.warn = Math.max(0, this.warn - dt)
    if ((this.scan -= dt) > 0) return
    this.scan = 0.5
    const S = this.S, g = this.game, Y = g.seasons, h = g.sky?.hour ?? 12, H = this.held, is = (id) => !!Y?.is?.(id)
    g.audio?.setDay?.(is('holiday') ? 'holiday' : is('carnival') ? 'carnival' : null)
    H.begin()
    for (const id in SPOTS) if (is(id)) { const [name, [x, y, z], [a, b], volume, far] = SPOTS[id], p = { x, y, z }; if (within(h, a, b) && S.away(p) < far) H.want('day' + id, name, p, volume) }
    if (is('marathon') && within(h, 6.4, 11)) this._route()
    this._stand()
    this._storm()
    H.end()
    // midnight at the end of the year
    const eve = is('newyear') && h < 0.6
    if (eve && !this.eve) for (const [d, n] of [[0.2, 'crowdCheer'], [1.8, 'crowdClap'], [3.4, 'crowdCheer']]) S.after(d, () => S.play(n, { volume: 0.55 }))
    this.eve = eve
  }

  // the noise is where people clap, not where they run
  _route() {
    const g = this.game, c = g.camera.position
    let n = 0, x = 0, y = 0, z = 0
    for (const a of g.npcs.list) if (a.alive && !a.vehicle && (a.emote === 'clap' || a.emote === 'handsup' || a.emote === 'wave') && Math.hypot(a.pos.x - c.x, a.pos.z - c.z) < 90) { n++; x += a.pos.x; y += a.pos.y; z += a.pos.z }
    const p = n ? { x: x / n, y: y / n + 1.5, z: z / n } : { x: ROUTE[0], y: ROUTE[1], z: ROUTE[2] }
    if (this.S.away(p) < 130) this.held.want('route', 'marathonCheer', p, Math.min(1, 0.55 + n * 0.09))
  }

  // three or more people at the nearest stand talk among themselves
  _stand() {
    const g = this.game, s = g.vendors?.near?.(g.player.pos.x, g.player.pos.z, 30)
    if (!s?.manned) return
    let n = 0
    for (const a of g.npcs.list) if (a.alive && !a.vehicle && Math.abs(a.pos.x - s.x) < 5.5 && Math.abs(a.pos.z - s.z) < 5.5) n++
    if (n > 2) this.held.want('queue', 'queueTalk', { x: s.x, y: s.y + 1.5, z: s.z }, Math.min(1, 0.4 + n * 0.12))
  }

  // two rounds of the siren when the storm comes, and again every few minutes while it lasts
  _storm() {
    const g = this.game
    if (!g.weatherEvents?.active?.('hurricane')) { this.warnT = 0; this.warn = 0; return }
    if ((this.warnT -= 0.5) <= 0) { this.warnT = 170 + R() * 60; this.warn = 28; this.posts = null }
    if (!this.warn) return
    const L = g.camera.position, door = g.interiors?.current?.at, at = door ? { x: door[0], z: door[2] } : L
    this.posts ||= (g.interiors?.list || []).filter((p) => HALL.has(p.type)).map((p) => [Math.hypot(p.at[0] - at.x, p.at[2] - at.z), p.at]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((q) => q[1])
    // rooms lie far above the street, so indoors the roof is where it would be from the front door
    this.posts.forEach((p, i) => this.held.want('siren' + i, 'stormSiren', door ? { x: L.x + p[0] - door[0], y: L.y + 16, z: L.z + p[2] - door[2] } : { x: p[0], y: p[1] + 18, z: p[2] }, Math.min(1, this.warn / 4) * (i ? 0.7 : 1), i ? 0.97 : 1))
  }
}
