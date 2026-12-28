// Repairs recorded runs before they are packed (build.mjs, clips). The recordings of run_f and sprint sway: the trunk rolled 14 degrees one way
// and 8 the other, the head went 16 cm from side to side, the hands crossed the middle: a duck. What is done, per clip:
//   both steps become the same: the mean of the motion and of its mirror image half a cycle later
//   pelvis and chest roll and turn no further than given, the trunk leans forward as much as given, the head stays level and looks ahead
//   legs keep their direction in space, so the feet meet the ground as recorded; arms swing in planes that run more forwards than across
const D = 180 / Math.PI
export const RUNS = {
  //       roll and turn (half, degrees), lean of the trunk (mean), how much of the sway of the hips stays, arms: share of the swing across that stays,
  // pace: how fast a standing foot really goes, against the speed the recording was given
  jog: { pelvis: [3.5, 6], chest: [2.2, 10], lean: 10, sway: 0.7, across: 0.7 },
  run: { pelvis: [3.5, 7], chest: [2.2, 11], lean: 9, sway: 0.7, across: 0.7 },
  run_f: { pelvis: [4, 8], chest: [2.4, 13], lean: 11, sway: 0.6, across: 0.55, pace: 0.95 },
  sprint: { pelvis: [4, 9], chest: [2, 14], lean: 19, sway: 0.4, across: 0.45, pace: 0.932 },
}
const mul = (a, b) => [a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1], a[1] * b[3] + a[3] * b[1] + a[2] * b[0] - a[0] * b[2], a[2] * b[3] + a[3] * b[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const inv = (a) => [-a[0], -a[1], -a[2], a[3]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l) }
const mix = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return unit(a.map((v, i) => v * (1 - t) + b[i] * s * t)) }
const ID = [0, 0, 0, 1], flip = (q) => [q[0], -q[1], -q[2], q[3]], other = (b) => (b.startsWith('Left') ? 'Right' + b.slice(4) : b.startsWith('Right') ? 'Left' + b.slice(5) : b)
// turn (about up), lean (forwards), roll (to a side), in this order
const angles = ([x, y, z, w]) => [Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))), Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z))]
const turned = ([a, b, c]) => mul(mul([0, Math.sin(a / 2), 0, Math.cos(a / 2)], [Math.sin(b / 2), 0, 0, Math.cos(b / 2)]), [0, 0, Math.sin(c / 2), Math.cos(c / 2)])
const spin = (q, v) => { const r = mul(mul(q, [v[0], v[1], v[2], 0]), inv(q)); return [r[0], r[1], r[2]] }, ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const PARENT = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }

// c: a clip of motions.json; hip: n x 3; rows: n x bones x 4 as 16 bit numbers. Changes both, and c.bones when joints are added.
export function steady(name, c, hip, rows) {
  const K = RUNS[name], n = c.n, N = n - 1, B = c.bones, O = 1 / 32767
  if (!K) return { hip, rows, bones: B }
  const all = [...new Set([...B, 'LeftShoulder', 'RightShoulder', ...B.map(other)])], still = c.still
  const read = (i, b) => { const k = B.indexOf(b); if (k < 0) return still[b] || ID; const o = (i * B.length + k) * 4; return unit([rows[o] * O, rows[o + 1] * O, rows[o + 2] * O, rows[o + 3] * O]) }
  const F = Array.from({ length: n }, (_, i) => ({ q: Object.fromEntries(all.map((b) => [b, read(i, b)])), p: [hip[i * 3], hip[i * 3 + 1], hip[i * 3 + 2]] }))
  const at = (u) => { u -= Math.floor(u); const f = u * N, i = Math.min(N - 1, f | 0), t = f - i, A = F[i], E = F[i + 1]; return { q: Object.fromEntries(all.map((b) => [b, mix(A.q[b], E.q[b], t)])), p: A.p.map((v, k) => v + (E.p[k] - v) * t) } }
  const mean = [0, 1, 2].map((k) => F.slice(0, N).reduce((s, f) => s + f.p[k], 0) / N)
  const mirror = (f) => ({ q: Object.fromEntries(all.map((b) => [b, flip(f.q[other(b)] || ID)])), p: [2 * mean[0] - f.p[0], f.p[1], f.p[2]] })
  // the second step begins where the mirrored first one fits best
  const LEGS = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']; let best = [9e9, 0.5]
  for (let s = 0.4; s <= 0.6; s += 0.005) { let e = 0; for (let i = 0; i < 24; i++) { const a = at(i / 24), b = mirror(at(i / 24 + s)); for (const k of LEGS) e += 1 - Math.abs(a.q[k].reduce((x, v, j) => x + v * b.q[k][j], 0)) } if (e < best[0]) best = [e, s] }
  const s = best[1], warp = (u) => { u -= Math.floor(u); return u < 0.5 ? u * 2 * s : s + (u - 0.5) * 2 * (1 - s) }
  const G = Array.from({ length: N }, (_, i) => { const u = i / N, a = at(warp(u)), b = mirror(at(warp(u + 0.5))); return { q: Object.fromEntries(all.map((k) => [k, mix(a.q[k], b.q[k], 0.5)])), p: a.p.map((v, k) => (v + b.p[k]) / 2) } })
  // the trunk, in space
  const W = G.map((g) => { const w = { Hips: g.q.Hips }; for (const b of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) w[b] = mul(w[PARENT[b]], g.q[b] || ID); return w })
  const E = (b) => W.map((w) => angles(w[b])), half = (v) => (Math.max(...v) - Math.min(...v)) / 2, avg = (v) => v.reduce((x, y) => x + y, 0) / v.length
  const P = E('Hips'), C = E('Spine2'), H = E('Head'), cut = (v, most) => Math.min(1, most / (half(v) * D)), L = (P0, C0) => avg(P0) * 0.35 + avg(C0) * 0.65
  const col = (A, k) => A.map((a) => a[k]), kp = [cut(col(P, 0), K.pelvis[1]), cut(col(P, 2), K.pelvis[0])], kc = [cut(col(C, 0), K.chest[1]), cut(col(C, 2), K.chest[0])]
  const more = K.lean / D - L(col(P, 1), col(C, 1)), pm = avg(col(P, 1)), cm = avg(col(C, 1)), hm = avg(col(H, 1))
  const out = G.map((g, i) => {
    const q = { ...g.q }, w = W[i], pelvis = turned([P[i][0] * kp[0], P[i][1] + more * 0.8, P[i][2] * kp[1]]), chest = turned([C[i][0] * kc[0], cm + (C[i][1] - cm) * 0.8 + more * 1.1, C[i][2] * kc[1]]), head = turned([H[i][0] * 0.15, 0.05 + (H[i][1] - hm) * 0.4, H[i][2] * 0.15])
    q.Hips = pelvis; let up = pelvis
    for (const [b, t] of [['Spine', 0.36], ['Spine1', 0.7], ['Spine2', 1]]) { const v = mix(pelvis, chest, t); q[b] = mul(inv(up), v); up = v }
    const neck = mix(chest, head, 0.5); q.Neck = mul(inv(chest), neck); q.Head = mul(inv(neck), head)
    for (const sd of ['Left', 'Right']) {
      q[sd + 'UpLeg'] = mul(inv(pelvis), mul(w.Hips, g.q[sd + 'UpLeg'])) // where it pointed before
    }
    return { q, p: [mean[0] * 0 + (g.p[0] - mean[0]) * K.sway, g.p[1], g.p[2]] }
  })
  // arms: turned at the shoulder about the upright of the chest, as far as the hand goes across more than it should
  for (const [sd, x0] of [['Left', 1], ['Right', -1]]) {
    const hand = out.map((f) => { const A = mul(f.q[sd + 'Shoulder'] || ID, f.q[sd + 'Arm']), a = spin(A, [x0 * 0.28, 0, 0]), b = spin(mul(A, f.q[sd + 'ForeArm'] || ID), [x0 * 0.27, 0, 0]); return [a[0] + b[0], a[1] + b[1], a[2] + b[2]] })
    const mid = avg(hand.map((v) => v[0])), turn = hand.map(([x, , z]) => { const far = Math.hypot(x, z), to = mid + (x - mid) * K.across, w = ease(0.03, 0.16, Math.abs(z)); if (far < 0.05) return 0; const now = Math.atan2(x, Math.abs(z)), want = Math.asin(Math.max(-1, Math.min(1, to / far))); return Math.max(-0.5, Math.min(0.5, (want - now) * Math.sign(z))) * w })
    const soft = turn.map((v, i) => (turn[(i + N - 1) % N] + 2 * v + turn[(i + 1) % N]) / 4)
    out.forEach((f, i) => { const r = [0, Math.sin(soft[i] / 2), 0, Math.cos(soft[i] / 2)], S = f.q[sd + 'Shoulder'] || ID; f.q[sd + 'Arm'] = mul(inv(S), mul(r, mul(S, f.q[sd + 'Arm']))) })
  }
  const bones = all.filter((b) => out.some((f) => f.q[b].some((v, k) => Math.abs(v - out[0].q[b][k]) > 1e-4))), R = new Int16Array(n * bones.length * 4), Q = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const f = out[i % N]; for (let k = 0; k < 3; k++) Q[i * 3 + k] = f.p[k]; bones.forEach((b, j) => { let v = f.q[b]; if (i) { const o = ((i - 1) * bones.length + j) * 4; if (R[o] * v[0] + R[o + 1] * v[1] + R[o + 2] * v[2] + R[o + 3] * v[3] < 0) v = v.map((x) => -x) } for (let e = 0; e < 4; e++) R[(i * bones.length + j) * 4 + e] = Math.round(v[e] * 32767) }) }
  const rest = { ...still }; for (const b of all) if (!bones.includes(b)) rest[b] = out[0].q[b]; for (const b of bones) delete rest[b]
  return { hip: Q, rows: R, bones, still: rest, speed: c.speed * (K.pace || 1), note: `second step at ${s.toFixed(3)}, pelvis x ${kp.map((v) => v.toFixed(2))}, chest x ${kc.map((v) => v.toFixed(2))}, lean ${(L(col(P, 1), col(C, 1)) * D).toFixed(0)} to ${K.lean}` }
}
