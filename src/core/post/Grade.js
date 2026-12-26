// The colours of the finished picture: exposure, white balance, contrast, saturation, a film curve and a small table of
// colours. Everything asked for with set() is reached over a second or two, so one hour or weather fades into the next.
// With picture effects this happens in the last pass; without them (low) three's own output step does a short version.
import * as THREE from 'three'

export const NEUTRAL = { exposure: 1, contrast: 1, saturation: 1.1, vibrance: 0, temperature: 0, tint: 0, lut: null, lutMix: 0 }

// Starting points. temperature: below 0 cooler, above 0 warmer; tint: below 0 greener, above 0 more magenta (both -1 to 1).
export const LOOKS = {
  day: { exposure: 1, contrast: 1.06, saturation: 1.08, vibrance: 0.18, temperature: 0.08, tint: 0, lut: 'day', lutMix: 0.6 },
  dusk: { exposure: 1.06, contrast: 1.03, saturation: 1.02, vibrance: 0.12, temperature: 0.1, tint: 0.04, lut: 'dusk', lutMix: 0.75 },
  night: { exposure: 1.06, contrast: 1.05, saturation: 1.1, vibrance: 0.22, temperature: -0.1, tint: 0.06, lut: 'night', lutMix: 0.75 },
  storm: { exposure: 0.98, contrast: 1.07, saturation: 0.94, vibrance: 0.05, temperature: -0.16, tint: -0.05, lut: 'storm', lutMix: 0.7 },
}

const N = 16
const KEYS = ['exposure', 'contrast', 'saturation', 'vibrance', 'temperature', 'tint']
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// shadows and highlights pushed towards a colour each; both given as what is added at full strength
const split = (dark, light, lift = 0) => (c) => {
  const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, d = (1 - step(0, 0.55, l)) * step(-0.05, 0.12, l), h = step(0.45, 1, l) * (1 - step(0.93, 1.02, l) * 0.6)
  for (let i = 0; i < 3; i++) c[i] = c[i] + dark[i] * d + light[i] * h + lift * (1 - l)
}
const TABLES = {
  day: split([-0.012, 0.002, 0.018], [0.02, 0.01, -0.018]),
  dusk: split([0.012, -0.012, 0.03], [0.035, 0.0, -0.012]),
  night: split([-0.012, -0.004, 0.034], [0.02, -0.004, 0.012]),
  storm: split([-0.008, 0.006, 0.012], [-0.01, 0.004, 0.006]),
}

export const TONE = `
vec3 nvFilm( vec3 c ) {
  // ACES as fitted by Stephen Hill, the curve three uses too
  c = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * ( c / 0.6 );
  c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
  return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * c, 0.0, 1.0 );
}
`

// Low: every material finishes its colours itself with the same curve; contrast and saturation follow in the copy to the
// screen (Plain in Renderer.js), once for every pixel.
export function teachLow() {
  const C = THREE.ShaderChunk
  if (C.tonemapping_pars_fragment.includes('nvFilm')) return
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', TONE + 'vec3 CustomToneMapping( vec3 color ) { return nvFilm( color * toneMappingExposure ); }')
}

export class Grade {
  constructor(effects) {
    this.effects = effects
    this.film = 1             // the setting: how far the look goes from neutral
    this.goal = { ...NEUTRAL }
    this.now = { ...NEUTRAL }
    this.seconds = 1.5
    this.fresh = true         // the first look is there at once
    this.looks = LOOKS
    this._tables = new Map()
    this.table = new Float32Array(N * N * N * 3)
    this._aim = null
    this._bytes = new Uint8Array(N * N * N * 4)
    const t = this.texture = new THREE.Data3DTexture(this._bytes, N, N, N)
    t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1
    this.balance = new THREE.Vector3(1, 1, 1)
    this._plain = this._make(null)
    this.table.set(this._plain); this._write()
    effects.add('grade', { level: 0, cost: 0.2, keep: true })
  }

  // a profile, or the name of a look, or only the values that change. seconds: how long it takes to get there
  set(profile, seconds) {
    const p = typeof profile === 'string' ? LOOKS[profile] : profile
    if (!p) return
    for (const k of KEYS) if (Number.isFinite(p[k])) this.goal[k] = p[k]
    if (p.lut !== undefined) this.goal.lut = p.lut
    if (Number.isFinite(p.lutMix)) this.goal.lutMix = p.lutMix
    if (seconds !== undefined) this.seconds = seconds
  }

  // a look between two others: blend('day', 'dusk', 0.3) gives a profile for set()
  blend(a, b, t) {
    const A = typeof a === 'string' ? LOOKS[a] : a, B = typeof b === 'string' ? LOOKS[b] : b, out = {}
    for (const k of KEYS) out[k] = A[k] + (B[k] - A[k]) * t
    out.lut = [A.lut, A.lutMix * (1 - t), B.lut, B.lutMix * t]
    return out
  }

  // a table of one's own: change(c) alters c, red, green and blue from 0 to 1 as on the screen
  teach(name, change) { TABLES[name] = change; this._tables.delete(name); this._key = '' }

  _make(name) {
    const out = new Float32Array(N * N * N * 3), f = name && TABLES[name], c = [0, 0, 0]
    for (let b = 0, i = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++, i += 3) {
      c[0] = r / (N - 1); c[1] = g / (N - 1); c[2] = b / (N - 1)
      f?.(c)
      out[i] = clamp(c[0]); out[i + 1] = clamp(c[1]); out[i + 2] = clamp(c[2])
    }
    return out
  }

  _goalTable() {
    const L = this.goal.lut, list = Array.isArray(L) ? L : [L, this.goal.lutMix], key = list.map((x) => (typeof x === 'number' ? Math.round(x * this._film * 200) : x)).join()
    if (key === this._key) return
    this._key = key
    const out = this._aim ??= new Float32Array(N * N * N * 3), I = this._plain
    out.set(I)
    for (let k = 0; k < list.length; k += 2) {
      if (!TABLES[list[k]] || !list[k + 1]) continue
      let T = this._tables.get(list[k])
      if (!T) this._tables.set(list[k], T = this._make(list[k]))
      const m = list[k + 1] * this._film
      for (let i = 0; i < out.length; i++) out[i] += (T[i] - I[i]) * m
    }
    this._moving = true
  }

  _write() {
    const T = this.table, B = this._bytes
    for (let i = 0, j = 0; i < T.length; i += 3, j += 4) { B[j] = T[i] * 255 + 0.5; B[j + 1] = T[i + 1] * 255 + 0.5; B[j + 2] = T[i + 2] * 255 + 0.5; B[j + 3] = 255 }
    this.texture.needsUpdate = true
  }

  update(dt) {
    const on = this.effects.has('grade'), film = this._film = on ? this.film : 0, n = this.now, g = this.goal, k = this.fresh || this.seconds <= 0 ? 1 : 1 - Math.exp(-3 * Math.min(dt, 0.1) / this.seconds)
    this.fresh = false
    for (const key of KEYS) { const want = key === 'exposure' ? (on ? g[key] : 1) : NEUTRAL[key] + (g[key] - NEUTRAL[key]) * film; n[key] += (want - n[key]) * k }
    const T = n.temperature, M = n.tint
    // keeps the brightness of grey
    const r = 1 + T * 0.22 + M * 0.06, gr = 1 + T * 0.02 - M * 0.1, b = 1 - T * 0.24 + M * 0.06, l = r * 0.2126 + gr * 0.7152 + b * 0.0722
    this.balance.set(r / l, gr / l, b / l)
    this._goalTable()
    if (!this._moving) return
    if ((this._tick = (this._tick || 0) + 1) & 1 && k < 1) return
    const A = this._aim, B = this.table, q = k === 1 ? 1 : 1 - (1 - k) ** 2
    let far = 0
    for (let i = 0; i < B.length; i++) { const d = A[i] - B[i]; B[i] += d * q; if (d > far) far = d; else if (-d > far) far = -d }
    if (far * (1 - q) < 0.0015) { B.set(A); this._moving = false }
    this._write()
  }
}
