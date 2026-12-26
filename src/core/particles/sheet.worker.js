// Draws the particle sheet off the main thread: 4 x 4 pictures. Red and green hold the slope of the surface (for light
// from the side), blue holds heat or relief, alpha holds how much is there. Every picture is empty at its edge.
const P = new Uint8Array(512)
let s = 7
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
for (let i = 0; i < 256; i++) P[i] = i
for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t }
for (let i = 0; i < 256; i++) P[i + 256] = P[i]

const at = (x, y) => P[P[x & 255] + (y & 255)] / 255
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j
  f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10)
  const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1)
  return a + (b - a) * f + (c - a + (a - b - c + d) * f) * g
}
function fbm(x, y, n) { let v = 0, a = 0.5, k = 0; for (let i = 0; i < n; i++) { v += noise(x, y) * a; k += a; a *= 0.5; const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62 + 3.7; x = t + 9.1 } return v / k }
// round heads next to each other instead of waves: the look of smoke
function billow(x, y, n) { let v = 0, a = 0.5, k = 0; for (let i = 0; i < n; i++) { v += (1 - Math.abs(noise(x, y) * 2 - 1)) * a; k += a; a *= 0.52; x = x * 2.03 + 5.3; y = y * 2.03 + 1.9 } return v / k }
const step = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

// x and y from -1 to 1, y up; returns [amount, relief, heat]
const smoke = (o, f) => (x, y) => {
  const wx = x + (fbm(x * 1.5 + o, y * 1.5, 3) - 0.5) * 0.55, wy = y + (fbm(x * 1.5, y * 1.5 + o + 5, 3) - 0.5) * 0.55
  const r = Math.hypot(wx, wy), b = billow(wx * f + o * 3.1, wy * f + o, 5), body = 1 - r * 1.08
  const a = step(0, 0.5, body + (b - 0.62) * 0.75)
  return [a * (0.55 + 0.45 * b), Math.sqrt(Math.max(0, 1 - r * r)) * 0.9 + b * 0.55, b]
}
const wisp = (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 1.7 + 40, y * 3.2 + (x * 0.8), 5), a = step(0.4, 0.78, n + (1 - r) * 0.28) * step(1, 0.35, r); return [a * 0.85, n + (1 - r) * 0.5, n] }
const dust = (o) => (x, y) => { const r = Math.hypot(x, y * 1.15), n = fbm(x * 2.4 + o, y * 2.4 - o, 6), a = step(0.95, 0.1, r + (n - 0.5) * 0.9); return [a * (0.4 + 0.6 * n), (1 - r) * 0.6 + n * 0.7, n] }
const flame = (o) => (x, y) => {
  const u = (y + 1) / 2, w = (0.2 + 0.72 * Math.sqrt(Math.max(0, u * 1.25)) * Math.pow(Math.max(0, 1 - u), 0.75)) * 1.05
  const sx = x + (fbm(x * 1.2 + o, y * 2.1 - o, 4) - 0.5) * (0.35 + u * 0.95), d = 1 - Math.abs(sx) / Math.max(0.02, w)
  const n = fbm(sx * 3 + o * 2, y * 1.7, 4), a = step(0.02, 0.6, d + (n - 0.55) * (0.5 + u)) * step(-0.98, -0.72, y) * step(0.98, 0.45, y)
  return [a, d, clamp(a * (1.15 - u * 0.75) * (0.55 + 0.75 * n))]
}
const ball = (o) => { const f = smoke(o, 2.3); return (x, y) => { const v = f(x, y), r = Math.hypot(x, y), hot = step(0.42, 0.9, v[2]) * 0.75 + step(0.7, 0.05, r) * 0.5; return [v[0], v[1], clamp(hot * v[0] * 1.2)] } }
const dot = (x, y) => { const r = Math.hypot(x, y), a = Math.exp(-r * r * 9) * 0.55 + step(0.3, 0.12, r) * 0.45; return [a * step(1, 0.7, r), 1 - r, a] }
const specks = []
for (let i = 0; i < 110; i++) { const a = rnd() * 6.283, r = Math.pow(rnd(), 0.7) * 0.82; specks.push([Math.cos(a) * r, Math.sin(a) * r, (0.01 + rnd() * rnd() * 0.034) * (1.1 - r * 0.4)]) }
const spray = (x, y) => {
  let a = 0
  for (const [px, py, pr] of specks) { const d = ((x - px) ** 2 + (y - py) ** 2) / (pr * pr); if (d < 4) a = Math.max(a, step(2, 0.4, d)) }
  const r = Math.hypot(x, y), m = step(0.9, 0.1, r + (fbm(x * 3 + 8, y * 3, 5) - 0.5) * 1.3), n = fbm(x * 6 + 3, y * 6, 4)
  return [clamp(a * 0.6 + m * (0.25 + 0.75 * n) * 0.95), a * 0.3 + n * 0.6, a]
}
const crown = (x, y) => {
  // a ring of thin jets leaning outwards from the foot of the picture
  const u = (y + 1) / 2, lean = 0.22 + u * 0.62, k = x / lean, jets = 0.5 + 0.5 * Math.cos(k * 15 + noise(k * 3, 2) * 5)
  const top = 0.35 + 0.5 * noise(k * 4 + 3, 7), a = step(1.08, 0.86, Math.abs(k)) * step(top, top - 0.3, u) * step(0, 0.05, u) * (0.25 + 0.75 * jets)
  let d = 0
  for (let i = 0; i < 9; i++) { const px = (at(i, 3) - 0.5) * 1.5, py = at(i, 9) * 1.3 - 0.4, q = ((x - px) ** 2 + (y - py) ** 2) / 0.0022; d = Math.max(d, step(1.6, 0.4, q)) }
  return [clamp(a * 0.8 + d), a, a]
}
const leaf = (x, y) => { const w = 0.34 * Math.pow(Math.max(0, 1 - y * y * 1.25), 0.8) * (1 - y * 0.25), d = w - Math.abs(x + y * y * 0.12), rib = step(0.035, 0.01, Math.abs(x + y * y * 0.12)); return [step(0, 0.03, d), 0.5 + Math.abs(x) * 0.7 - rib * 0.2, 0.7 + 0.3 * noise(x * 9, y * 9) - rib * 0.25] }
const chip = (x, y) => { let d = 1; for (let i = 0; i < 5; i++) { const a = i * 1.257 + at(i, 77) * 0.7, r = 0.32 + at(i, 31) * 0.34; d = Math.min(d, r - (x * Math.cos(a) + y * Math.sin(a))) } return [step(0, 0.03, d), 0.4 + (x * 0.5 + y * 0.8) * 0.35, 0.6 + 0.4 * noise(x * 7, y * 7)] }
const veil = (x, y) => { const n = fbm(x * 1.3 + 71, y * 2.6, 5), r = Math.hypot(x, y); return [step(1, 0.15, r) * step(0.2, 0.75, n), n, n] }

const PICTURES = [smoke(3, 1.9), smoke(17, 2.2), smoke(29, 2.6), wisp, dust(11), dust(47), flame(5), flame(23), ball(9), ball(37), dot, spray, crown, leaf, chip, veil]

onmessage = ({ data: size }) => {
  const S = size / 4, out = new Uint8Array(size * size * 4), H = new Float32Array(S * S), A = new Float32Array(S * S), B = new Float32Array(S * S)
  PICTURES.forEach((f, n) => {
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S) * 2 - 1, y = ((j + 0.5) / S) * 2 - 1, v = f(x, y), q = j * S + i
      A[q] = clamp(v[0]) * step(1, 0.94, Math.max(Math.abs(x), Math.abs(y))); H[q] = v[1]; B[q] = clamp(v[2])
    }
    const ox = (n % 4) * S, oy = Math.floor(n / 4) * S, k = S * 0.11
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const q = j * S + i, l = H[j * S + Math.max(0, i - 1)], r = H[j * S + Math.min(S - 1, i + 1)], d = H[Math.max(0, j - 1) * S + i], u = H[Math.min(S - 1, j + 1) * S + i]
      let nx = (l - r) * k, ny = (d - u) * k; const m = Math.hypot(nx, ny, 1), o = ((oy + j) * size + ox + i) * 4
      out[o] = 127.5 + (nx / m) * 127; out[o + 1] = 127.5 + (ny / m) * 127; out[o + 2] = B[q] * 255; out[o + 3] = A[q] * 255
    }
  })
  postMessage(out, [out.buffer])
}
