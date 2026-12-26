// Which colours the finished picture gets (core/post/Grade.js): by the hour, the weather, and plainer inside a building.
import { MathUtils } from 'three'

const KEYS = ['exposure', 'contrast', 'saturation', 'vibrance', 'temperature', 'tint'], smooth = MathUtils.smoothstep
const ROOM = { exposure: 1, contrast: 1.04, saturation: 1.08, vibrance: 0.1, temperature: 0.04, tint: 0 }

export class Looks {
  constructor(sky, grade) {
    this.sky = sky; this.grade = grade
    this.t = 0; this.was = null
    this.lut = ['day', 0, 'dusk', 0, 'night', 0, 'storm', 0]
    this.profile = { exposure: 1, contrast: 1, saturation: 1, vibrance: 0, temperature: 0, tint: 0, lut: this.lut }
  }

  // a few times a second is enough, the grade eases by itself
  update(dt) {
    const S = this.sky, G = this.grade, w = S.wx, room = !!S.indoor
    this.t -= dt
    if (this.t > 0 && room === this.was && Math.abs(S.hour - this.hour) < 0.1) return
    const jump = this.was !== null && (room !== this.was || Math.abs(S.hour - this.hour) > 0.5)
    this.t = 0.4; this.was = room; this.hour = S.hour
    const h = S.hour, L = G.looks, night = h > 12 ? smooth(h, 19.5, 20.8) : 1 - smooth(h, 4.6, 5.9)
    const warm = Math.max(smooth(h, 16.8, 18.9), 0.75 * (1 - smooth(h, 6.4, 8.4)) * (h < 12 ? 1 : 0)) * (1 - night)
    const grey = Math.min(1, Math.max(w.dark, w.mist * 0.7)) * (1 - 0.45 * night), flat = w.mist * (1 - 0.4 * night)
    const day = 1 - night - warm, k = 1 - grey, P = this.profile
    for (const n of KEYS) P[n] = room ? ROOM[n] : (L.day[n] * day + L.dusk[n] * warm + L.night[n] * night) * k + L.storm[n] * grey
    if (!room) { P.contrast -= flat * 0.05; P.temperature += w.heat * 0.08 * day * k }
    const T = this.lut, m = room ? 0 : k
    T[1] = L.day.lutMix * day * m; T[3] = L.dusk.lutMix * warm * m; T[5] = L.night.lutMix * night * m; T[7] = room ? 0 : L.storm.lutMix * grey
    G.set(P, room || jump ? 0.35 : 1.5)
  }
}
