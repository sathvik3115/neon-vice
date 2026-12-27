// How a dog or cat carries itself: steps whose feet stand still on the ground, sitting, lying, sniffing, barking, a tail and a
// head with a mind of their own. Everything happens in the plane along the body; a positive angle turns the nose down.
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, tail: 6, fl: 9, fr: 12, hl: 15, hr: 19 }
const { sin, cos, abs, min, max, hypot, atan2, acos, PI } = Math
const TAU = PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (t) => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t
// when each foot lifts in one round: front left, front right, hind left, hind right
const GAITS = [{ at: [0.25, 0.75, 0, 0.5], duty: 0.64 }, { at: [0.5, 0, 0, 0.5], duty: 0.5 }, { at: [0.5, 0.62, 0, 0.12], duty: 0.3 }]

// measures of a model that never change
function measure(S) {
  if (S.m) return S.m
  const A = S.at, d = (a, b) => [A[b][1] - A[a][1], A[b][2] - A[a][2]], len = (v) => hypot(v[0], v[1]), ang = (v) => atan2(-v[1], -v[0]) // of a limb hanging down: 0, backwards positive
  const leg = (i, hind) => { const u = d(i, i + 1), l = d(i + 1, i + 2), end = S.end[i + (hind ? 3 : 2)], foot = hind ? [0.0, A[i + 3][2]] : [0, end[2]], f = [foot[0] - A[i + 2][1], foot[1] - A[i + 2][2]]; return { i, hind, u: len(u), l: len(l), ua: ang(u), la: ang(l), at: [A[i][1], A[i][2]], foot: foot[1], f, bend: ang(l) - ang(u) > 0 ? 1 : -1 } }
  const legs = [leg(B.fl, false), leg(B.fr, false), leg(B.hl, true), leg(B.hr, true)], t = A[B.tail], e = S.end[B.tail + 2], hip = legs[2].at, sh = legs[0].at
  return S.m = { legs, hip, sh, long: hypot(sh[0] - hip[0], sh[1] - hip[1]), lean: atan2(sh[0] - hip[0], sh[1] - hip[1]), tail: atan2(e[1] - t[1], t[2] - e[2]), H: S.H, chest: S.chest, curl: S.id.startsWith('basenji'), cat: S.id === 'cat' }
}

const quat = (b, pitch, yaw = 0, roll = 0) => { const x = sin(pitch / 2), cx = cos(pitch / 2), y = sin(yaw / 2), cy = cos(yaw / 2), z = sin(roll / 2), cz = cos(roll / 2); b.quaternion.set(x * cy * cz + cx * y * z, cx * y * cz - x * cy * z, cx * cy * z - x * y * cz, cx * cy * cz + x * y * z) }

export class Pose {
  constructor(seed) {
    this.seed = seed; this.phase = seed * 0.37 % 1; this.t = seed * 1.7 % 50
    this.at = GAITS[0].at.slice(); this.duty = GAITS[0].duty
    // shares of the postures, all moving softly
    this.sit = 0; this.lie = 0; this.sniff = 0; this.go = 0; this.run = 0
    this.look = 0; this.up = 0; this.wantLook = 0; this.wantUp = 0; this.idle = 0; this.turn = 0; this.tail = 0; this.wag = 0; this.wagT = 0; this.bark = 0
  }

  // s: { speed (m/s), rest: 0 stand 1 sit 2 lie 3 sniff, turn (rad/s), happy 0..1, scared, eyes: [yaw, pitch] or null }, k: size
  set(bones, S, s, k, dt) {
    const M = measure(S), H = M.H, u = s.speed / k, moving = u > 0.05, soft = (v, to, r) => v + (to - v) * min(1, dt * r)
    this.t += dt
    this.go = soft(this.go, moving ? 1 : 0, 9)
    this.sit = soft(this.sit, !moving && s.rest === 1 ? 1 : 0, 4.5); this.lie = soft(this.lie, !moving && s.rest === 2 ? 1 : 0, 3.2); this.sniff = soft(this.sniff, s.rest === 3 && u < 2.4 ? 1 : 0, 3.5)
    if (this.bark > 0) this.bark = max(0, this.bark - dt)
    // the gait that goes with the speed, small animals change sooner
    const fr = u * u / (9.8 * M.hip[0]), G = GAITS[fr < 0.32 ? 0 : fr < 2.4 ? 1 : 2]
    this.run = soft(this.run, moving && G === GAITS[2] ? 1 : 0, 7)
    for (let i = 0; i < 4; i++) { let d = G.at[i] - this.at[i]; d -= Math.round(d); this.at[i] += d * min(1, dt * 5) }
    this.duty = soft(this.duty, G.duty, 6)
    const reach = M.hip[0] * lerp(0.5 + 0.45 * min(1, u / (3 * M.hip[0])), 1.15, this.run)
    if (moving) this.phase = (this.phase + dt * min(5.5, u * this.duty / reach)) % 1
    const go = this.go, run = this.run, rest = max(this.sit, this.lie), w = this.phase * TAU
    // trunk: middle of the hips and how it leans
    let hy = M.hip[0], hz = M.hip[1], lean = 0
    const beat = (1 - run) * go * sin(w * 2) * 0.012 * H, leap = run * go * sin(w + 0.6)
    hy += beat + leap * 0.05 * H - go * 0.02 * H + sin(this.t * 1.7) * 0.0025 * H * (1 - go)
    lean = -leap * 0.13 + this.sniff * 0.26 * (1 - rest)
    const hop = this.bark > 0 ? max(0, sin(this.bark * 11)) : 0
    lean -= hop * 0.05
    if (this.sit > 0.001) { // the rump goes down to the ground, the chest stays up
      const y = M.cat ? 0.25 * H : M.legs[2].u * 0.36 + 0.08 * H, top = M.sh[0] * 1.03, a = Math.asin(clamp((top - y) / M.long, -0.96, 0.96)), z = M.sh[1] - cos(a) * M.long - 0.02 * H
      hy = lerp(hy, y, this.sit); hz = lerp(hz, z, this.sit); lean = lerp(lean, M.lean - a, this.sit)
    }
    if (this.lie > 0.001) { const drop = M.chest - (M.cat ? 0.07 : 0.055) * H; hy = lerp(hy, M.hip[0] - drop, this.lie); lean = lerp(lean, 0.02, this.lie) }
    const bend = clamp(this.turn = soft(this.turn, clamp(s.turn, -4, 4), 6), -3, 3) * 0.10, flex = run * go * sin(w + 1.9) * 0.24, sway = go * (1 - run) * sin(w) * 0.05
    const hips = lean + flex * 0.5, spine = lean, chest = lean - flex * 0.35 + this.sniff * 0.06
    const A = S.at, ph = A[B.hips], b0 = bones[0]
    // hips joint so that the hip sockets are where they should be
    const oy = ph[1] - M.hip[0], oz = ph[2] - M.hip[1], py = hy + oy * cos(hips) - oz * sin(hips), pz = hz + oy * sin(hips) + oz * cos(hips)
    b0.position.set(0, py, pz); quat(b0, hips, -sway - bend * 0.5, sway * 0.6)
    quat(bones[B.spine], spine - hips, sway + bend); quat(bones[B.chest], chest - spine, sway + bend)
    const sy = A[1][1] - ph[1], sz = A[1][2] - ph[2], spy = py + sy * cos(hips) - sz * sin(hips), spz = pz + sy * sin(hips) + sz * cos(hips)
    const cy0 = A[2][1] - A[1][1], cz0 = A[2][2] - A[1][2], cy = spy + cy0 * cos(spine) - cz0 * sin(spine), cz = spz + cy0 * sin(spine) + cz0 * cos(spine)
    // legs
    for (let n = 0; n < 4; n++) {
      const L = M.legs[n], par = L.hind ? hips : chest, bx = L.hind ? 0 : 2, ox = L.at[0] - A[bx][1], oz2 = L.at[1] - A[bx][2], jy = (L.hind ? py : cy) + ox * cos(par) - oz2 * sin(par), jz = (L.hind ? pz : cz) + ox * sin(par) + oz2 * cos(par)
      let p = (this.phase - this.at[n] + 2) % 1, fy = 0, fz = L.foot, tip = 0
      if (go > 0.01) {
        let x, y = 0, a = 0
        if (p < this.duty) { const q = p / this.duty; x = 0.5 - q; a = q > 0.7 ? (q - 0.7) * (L.hind ? 1.5 : 1.1) : 0 }
        else { const q = (p - this.duty) / (1 - this.duty); x = smooth(q) - 0.5; y = sin(q * PI); a = lerp(L.hind ? 0.45 : 0.33, 0, smooth(q)) + y * (L.hind ? 0.45 : 0.95) }
        fz += x * reach * go; fy = y * H * lerp(0.09, 0.17, run) * go; tip = a * go
      }
      const side = n & 1 ? 1 : -1
      if (this.sit > 0.001) { fz = lerp(fz, L.hind ? hz + L.u * 0.62 : jz + 0.04 * H, this.sit); fy = lerp(fy, 0, this.sit); tip = lerp(tip, L.hind ? -1.28 : 0, this.sit) }
      if (this.lie > 0.001) { fz = lerp(fz, L.hind ? hz + L.u * 0.75 : jz + (L.l + 0.1 * H) * 0.98 + side * 0.03 * H, this.lie); tip = lerp(tip, L.hind ? -1.3 : -1.02, this.lie); fy = lerp(fy, L.hind ? 0.01 * H : 0.03 * H, this.lie) }
      if (!L.hind && hop) { fy += hop * 0.03 * H }
      // the joint above the paw, from the ground up
      const c = cos(tip), q = sin(tip), wy = fy - (L.f[0] * c - L.f[1] * q), wz = fz - (L.f[0] * q + L.f[1] * c)
      let dy = wy - jy, dz = wz - jz, d = hypot(dy, dz), far = (L.u + L.l) * 0.995, near = abs(L.u - L.l) * 1.05 + 0.01 * H
      const e = clamp(d, near, far), to = atan2(-dz, -dy), in1 = acos(clamp((L.u * L.u + e * e - L.l * L.l) / (2 * L.u * e), -1, 1)), in2 = acos(clamp((L.l * L.l + e * e - L.u * L.u) / (2 * L.l * e), -1, 1))
      const up = to - in1 * L.bend - L.ua, low = to + in2 * L.bend - L.la, out = (this.sit * (L.hind ? 0.22 : 0) + this.lie * (L.hind ? 0.3 : 0.08)) * -side
      quat(bones[L.i], up - par, 0, out); quat(bones[L.i + 1], low - up); quat(bones[L.i + 2], tip - low)
      if (L.hind) quat(bones[L.i + 3], -tip + (go > 0.01 && p >= this.duty ? 0.25 * go : 0))
    }
    // head: looks at somebody, looks about, or follows a scent
    if ((this.idle -= dt) <= 0) { this.idle = 1.2 + (this.t * 7.3 % 3.5); const r = sin(this.t * 91.7 + this.seed); this.wantLook = moving ? r * 0.25 : r * 0.8; this.wantUp = sin(this.t * 37.1) * 0.12 }
    const eyes = this.sniff < 0.4 && s.eyes
    this.look = soft(this.look, eyes ? clamp(eyes[0], -1.25, 1.25) : this.wantLook, 5); this.up = soft(this.up, eyes ? clamp(eyes[1], -0.6, 0.6) : this.wantUp, 5)
    const smell = this.sniff * (1 - rest), search = smell * sin(this.t * 2.1) * 0.3, nod = (1 - run) * go * sin(w * 2 + 0.7) * 0.05, low = M.cat ? 1.2 : 1.7, level = -chest * 0.9
    const neck = level * 0.6 + smell * low + nod + run * 0.32 + (this.lie * -0.1) - hop * 0.12 + s.scared * 0.2, head = level * 0.4 - smell * (0.5 + sin(this.t * 9) * 0.05) - run * 0.22 - hop * 0.3 - this.up * (1 - smell) - this.sit * 0.02
    quat(bones[B.neck], neck, this.look * 0.45 * (1 - smell) + search - bend * 0.4); quat(bones[B.head], head, this.look * 0.55 * (1 - smell) + search, sin(this.t * 0.7 + this.seed) * 0.05 * (1 - go))
    const pant = M.cat ? 0 : max(run, s.happy * 0.8, 0.35 * (sin(this.t * 0.13 + this.seed) > 0.2 ? 1 : 0))
    quat(bones[B.jaw], this.bark > 0 ? hop * 0.42 : lerp(M.cat ? 0 : -0.16, 0.04 + sin(this.t * 14) * 0.03, pant))
    // tail: angle to the level it is held at, and its swing
    let hold = M.cat ? lerp(this.seed % 3 && !s.happy ? 0.3 : 1.2, -0.04, max(this.sit, this.lie)) : lerp(-0.75, 0.15, max(s.happy, go * 0.55)); if (s.scared) hold = M.cat ? 0.25 : -1.25; if (!M.cat && rest > 0.3) hold = lerp(-0.06, 0.12, s.happy)
    this.tail = soft(this.tail, hold, 4); this.wag = soft(this.wag, M.cat ? 0.28 : s.scared ? 0 : 0.1 + s.happy * 0.62, 4)
    this.wagT += dt * (M.cat ? 1.3 : 3 + s.happy * 13)
    const lift = M.curl ? 0 : clamp(this.tail - M.tail, -3, 1.6), up3 = M.cat ? sin(this.t * 0.9) * 0.18 : 0.1, y1 = sin(this.wagT) * this.wag
    quat(bones[B.tail], lift * 0.62 - hips * lerp(0.85, 1, rest), y1 * (M.curl ? 0.5 : 1)); quat(bones[B.tail + 1], lift * 0.23 + up3 * (1 - rest), sin(this.wagT - 0.7) * this.wag * (M.curl ? 0 : 0.6)); quat(bones[B.tail + 2], lift * 0.15 + up3 * (1 - rest), sin(this.wagT - 1.4) * this.wag * (M.curl ? 0 : 0.6))
    if (s.happy > 0.4 && !M.cat && !rest) b0.quaternion.y += sin(this.wagT) * 0.03 * s.happy
  }
}
