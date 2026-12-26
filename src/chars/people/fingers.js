// Finger poses, from the people library (~/Downloads/neon-vice-chars/lab/motion.js): degrees of curl, and a thumb that finds what it touches.
import * as THREE from 'three'
const D = Math.PI / 180
// degrees: curl of the three joints per finger, where the finger points sideways, and what the thumb tip touches
const POSE = {
  relax: { c: [[14, 20, 12], [20, 26, 15], [25, 30, 18], [28, 33, 20]], s: [5, 1, -3, -7], th: 'soft' },
  loose: { c: [[50, 62, 34], [56, 68, 38], [60, 72, 40], [62, 72, 42]], s: [2, 0, -2, -4], th: 'index' },
  fist: { c: [[80, 102, 66], [84, 104, 68], [86, 104, 68], [88, 102, 66]], s: [2, 0, -2, -4], th: 'over', wrist: 0.85 },
  pistol: { c: [[20, 30, 14], [66, 78, 40], [70, 80, 42], [72, 80, 42]], s: [3, 0, -1, -2], th: 'side' },
  support: { c: [[54, 58, 30], [58, 62, 32], [60, 64, 34], [62, 66, 34]], s: [2, 0, -2, -4], th: 'side' },
  bar: { c: [[62, 74, 38], [66, 76, 40], [68, 78, 40], [70, 78, 40]], s: [3, 0, -2, -4], th: 'index' },
  phone: { c: [[12, 34, 24], [14, 36, 26], [16, 38, 28], [20, 40, 30]], s: [4, 0, -3, -7], th: 'phone' },
  flat: { c: [[3, 5, 3], [3, 5, 3], [4, 6, 4], [6, 7, 5]], s: [4, 1, -2, -6], th: null },
}
const Y = new THREE.Vector3(0, 1, 0)
const aa = (ax, deg) => new THREE.Quaternion().setFromAxisAngle(ax, deg * D)
function bake(p, s, H) { // H: the finger joints of this very hand, relative to the wrist, in the T-pose (fingers along s X, palm down, thumb towards +Z)
  const out = [null, null, null], k = H[8].length() / 0.13, tip = []
  p.c.forEach((c, i) => {
    const o = 3 + i * 3, d = H[o + 2].clone().sub(H[o]).setY(0).normalize(), ax = new THREE.Vector3().crossVectors(Y, d).normalize(), yaw = Math.atan2(d.z, d.x * s) / D, turn = aa(Y, (yaw - p.s[i]) * s * 1)
    const sag = [H[o + 1].clone().sub(H[o]), H[o + 2].clone().sub(H[o + 1])].map(v => Math.asin(-v.normalize().y) / D), q = [turn.multiply(aa(ax, c[0] - sag[0] * 0.7)), aa(ax, c[1] - (sag[1] - sag[0]) * 0.7), aa(ax, c[2])]; out.push(...q)
    // forward kinematics, to know where the thumb has to go
    const a = H[o].clone(), r = q[0].clone(), b = a.clone().add(H[o + 1].clone().sub(H[o]).applyQuaternion(r)); r.multiply(q[1]); const e = b.clone().add(H[o + 2].clone().sub(H[o + 1]).applyQuaternion(r)); tip.push({ a, b, e, back: new THREE.Vector3(0, 1, 0).applyQuaternion(r) })
  })
  if (!p.th) return [aa(Y, 0), aa(Y, 0), aa(Y, 0), ...out.slice(3)]
  const [I, M] = tip, T = new THREE.Vector3(), mid = (f, t) => f.b.clone().lerp(f.e, t)
  if (p.th === 'over') T.copy(mid(M, 0.35)).addScaledVector(M.back, 0.019 * k).add(new THREE.Vector3(0, 0, 0.004 * k)); else if (p.th === 'index') T.copy(mid(I, 0.75)).addScaledVector(I.back, 0.013 * k).add(new THREE.Vector3(0, 0, 0.012 * k)); else if (p.th === 'side') T.copy(I.a).add(new THREE.Vector3(s * 0.012 * k, -0.026 * k, 0.016 * k)); else if (p.th === 'phone') T.copy(I.b).add(new THREE.Vector3(-s * 0.012 * k, -0.052 * k, 0.014 * k)); else T.copy(H[2]).add(new THREE.Vector3(s * 0.012 * k, -0.010 * k, -0.004 * k))
  const v1 = H[1].clone().sub(H[0]), v2 = H[2].clone().sub(H[1]), v3 = v2.clone().normalize().multiplyScalar(v2.length() * 0.95), t = v1.clone().normalize(), into = (dir) => { const m = new THREE.Vector3(0, -0.75, -0.65).addScaledVector(dir, -dir.dot(new THREE.Vector3(0, -0.75, -0.65))).normalize(); return m }, m = into(t), ax = new THREE.Vector3().crossVectors(t, m).normalize()
  const end = (b) => { const r = aa(ax, b * 0.75), e = v1.clone().add(v2.clone().applyQuaternion(r)); r.multiply(aa(ax, b)); return e.add(v3.clone().applyQuaternion(r)) }, want = T.clone().sub(H[0]); let b = 0; for (; b < 78; b += 1) if (end(b).length() <= want.length()) break
  const e = end(b).normalize(), w = want.normalize(), q = new THREE.Quaternion().setFromUnitVectors(e, w), hand = new THREE.Vector3(s * 0.05, -0.01, -0.03).multiplyScalar(k).sub(H[0]); // roll about the chord so that the thumb bows away from the fingers
  const bow = v1.clone().applyQuaternion(q), side = bow.addScaledVector(w, -bow.dot(w)), away = hand.addScaledVector(w, -hand.dot(w)).negate(); if (side.lengthSq() > 1e-7 && away.lengthSq() > 1e-7) { side.normalize(); away.normalize(); let g = Math.atan2(new THREE.Vector3().crossVectors(side, away).dot(w), side.dot(away)); g = Math.max(-0.6, Math.min(0.6, g)); q.premultiply(new THREE.Quaternion().setFromAxisAngle(w, g)) }
  out[0] = q; out[1] = aa(ax, b * 0.75); out[2] = aa(ax, b); return out
}

// H: finger joints of one hand relative to the wrist, T-pose. side: 1 left, -1 right. 15 turns per pose, as flat numbers.
export function handPoses(H, side) {
  const out = {}
  for (const k in POSE) { const q = bake(POSE[k], side, H), f = (out[k] = new Float32Array(60)); q.forEach((v, i) => { f[i * 4] = v.x; f[i * 4 + 1] = v.y; f[i * 4 + 2] = v.z; f[i * 4 + 3] = v.w }) }
  return out
}
