// Numbers out of a sound: loudness and pitch as an ear weighs them, not as a meter does.
export function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += l) { let r = 1, q = 0; for (let k = 0; k < l / 2; k++) { const x = i + k, y = x + l / 2, tr = re[y] * r - im[y] * q, ti = re[y] * q + im[y] * r; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; const t = r * wr - q * wi; q = r * wi + q * wr; r = t } } }
}
// A-weighting as a factor of power
export const ear = (f) => { const f2 = f * f, a = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return a * a * 1.585 }
export const BANDS = Array.from({ length: 22 }, (_, i) => 80 * Math.pow(2, i / 3))
// share of the energy in third-octave bands, weighted, over the whole sound
export function spectrum(x, sr, weigh = true) {
  const N = 2048, out = new Float64Array(BANDS.length)
  for (let s = 0; s < x.length; s += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N)
    for (let i = 0; i < N; i++) re[i] = (x[s + i] || 0) * (s === 0 && i < N / 2 ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
    fft(re, im)
    for (let k = 1; k < N / 2; k++) { const f = (k * sr) / N, b = Math.round(3 * Math.log2(f / 80)); if (b >= 0 && b < out.length) out[b] += (re[k] ** 2 + im[k] ** 2) * (weigh ? ear(f) : 1) }
  }
  return out
}
// what tells one stuff from another: where the energy lies, how wide, how long it rings, how tonal it is
export function features(x, sr) {
  const p = spectrum(x, sr), sum = p.reduce((a, b) => a + b, 0) || 1
  let c = 0; p.forEach((v, i) => { c += (v / sum) * i })
  let w = 0; p.forEach((v, i) => { w += (v / sum) * (i - c) ** 2 })
  // weighted envelope in 4 ms pieces
  const n = Math.floor(sr * 0.004), e = []
  let hp = 0, px = 0; const k = Math.exp((-2 * Math.PI * 300) / sr)
  for (let i = 0; i + n < x.length; i += n) { let s = 0; for (let j = 0; j < n; j++) { hp = k * (hp + x[i + j] - px); px = x[i + j]; s += hp * hp } e.push(s) }
  const total = e.reduce((a, b) => a + b, 0) || 1, top = Math.max(...e)
  let half = 0, acc = 0; while (acc < total * 0.9 && half < e.length) acc += e[half++]
  const on = e.filter((v) => v > top * 0.02).length
  // tonal: how far the strongest narrow lines stand above the rest
  const N = 4096, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[i] || 0
  fft(re, im); let a = 0, g = 0, m = 0; for (let q = 8; q < N / 2; q++) { const v = (re[q] ** 2 + im[q] ** 2) * ear((q * sr) / N) + 1e-12; a += v; g += Math.log(v); m++ }
  const flat = Math.exp(g / m) / (a / m)
  // rough: many separate events or one
  let turns = 0; for (let i = 2; i < e.length; i++) if (e[i] > e[i - 1] * 1.6 && e[i] > top * 0.03) turns++
  return { centre: 80 * Math.pow(2, c / 3), c, width: Math.sqrt(w), secs: half * 0.004, on: on * 0.004, flat: Math.log10(flat), turns, bands: p.map((v) => v / sum) }
}
// distance of two feature sets in steps that are clearly heard
export function apart(a, b) {
  let bd = 0; for (let i = 0; i < a.bands.length; i++) bd += (Math.sqrt(a.bands[i]) - Math.sqrt(b.bands[i])) ** 2
  return Math.hypot((a.c - b.c) / 1.5, (a.width - b.width) / 1.6, Math.log2((a.secs + 0.008) / (b.secs + 0.008)) / 0.8, (a.flat - b.flat) / 0.5, Math.log2((a.turns + 2) / (b.turns + 2)) / 1.2, Math.sqrt(bd) * 2.2)
}
export const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
