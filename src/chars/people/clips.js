// Recorded motions, kept as whole numbers and mixed by hand: a step cycle of several speeds at once costs less than two mixers.
import { J, COUNT, toward } from './skeleton.js'

const UNIT = 1 / 4095.9 // tools/people/build.mjs keeps 12 bits

export class Clips {
  constructor() { this.all = {} }

  add(file) {
    for (const [k, c] of Object.entries(file.clips)) {
      const bones = Int16Array.from(c.bones, (b) => J[b] ?? -1), still = Object.entries(c.still).filter(([b]) => b in J && !/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(b)).map(([b, q]) => [J[b] * 4, q])
      const clip = this.all[k] = { name: k, n: c.n, fps: c.fps, dur: (c.n - 1) / c.fps, speed: c.speed, loop: c.loop, bones, still, p: file.a['p_' + k], q: file.a['q_' + k], w: bones.length * 4, start: 0 }
      if (c.speed) clip.start = this._step(clip)
      clip.stride = clip.speed * clip.dur // in heights of the hips
    }
  }
  has(k) { return !!this.all[k] }

  // where in the cycle the left leg is furthest ahead: cycles are laid on top of each other there
  _step(c) {
    const l = c.bones.indexOf(J.LeftUpLeg) * 4, r = c.bones.indexOf(J.RightUpLeg) * 4
    if (l < 0 || r < 0) return 0
    let best = -9, at = 0
    for (let i = 0; i < c.n; i++) { const o = i * c.w, d = c.q[o + r] * Math.sign(c.q[o + r + 3] || 1) - c.q[o + l] * Math.sign(c.q[o + l + 3] || 1); if (d > best) { best = d; at = i } }
    return at / (c.n - 1)
  }

  // adds the clip at time u (0 to 1 over its length) with weight w to a pose: q (joints x 4) and hip (three numbers)
  // first: nothing is in the pose yet. A pose is the turn of every joint against the joint above it.
  put(c, u, w, q, hip, first) {
    if (c.loop) u -= Math.floor(u); else u = u < 0 ? 0 : u > 1 ? 1 : u
    const f = u * (c.n - 1), i = Math.min(c.n - 2, f | 0), t = f - i, a = i * c.w, b = a + c.w, s = c.q, P = c.p, h = i * 3
    if (first) for (let k = 0; k < COUNT * 4; k++) q[k] = (k & 3) === 3 ? 1 : 0
    for (let k = 0; k < 3; k++) { const v = P[h + k] + (P[h + 3 + k] - P[h + k]) * t; hip[k] = first ? v : hip[k] + (v - hip[k]) * w }
    for (let k = 0; k < c.bones.length; k++) {
      const o = c.bones[k] * 4, g = k * 4
      if (o < 0) continue
      for (let e = 0; e < 4; e++) _t[e] = (s[a + g + e] + (s[b + g + e] - s[a + g + e]) * t) * UNIT
      if (first) { q[o] = _t[0]; q[o + 1] = _t[1]; q[o + 2] = _t[2]; q[o + 3] = _t[3]; norm(q, o) } else toward(q, o, _t, 0, w)
    }
    for (const [o, v] of c.still) if (first) { q[o] = v[0]; q[o + 1] = v[1]; q[o + 2] = v[2]; q[o + 3] = v[3] } else toward(q, o, v, 0, w)
  }
}
const _t = new Float32Array(4)
const norm = (q, o) => { const l = 1 / Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]); q[o] *= l; q[o + 1] *= l; q[o + 2] *= l; q[o + 3] *= l }
