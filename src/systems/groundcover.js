// Grass tufts, flowers, pebbles and what the sea leaves on the beach, around the camera on grass, dirt and sand. What
// grows where follows from the place alone (surface map, height, a hash), so every player sees the same. Two draws: cards
// for what grows, small stones for what lies. The processor only works when the camera reaches new ground.
// Not on low (quality.surface 0). Switch: ?fx=-groundcover.
import * as THREE from 'three'
import { SURF, WORLD_FX } from '../world/World.js'
import { fetchAsset } from '../core/assets.js'

// cells of two sizes: small ones close by, larger ones out to 40 m. n: how many cells each way, m: metres, k: plants in one
const RINGS = { 1: [{ n: 12, m: 2, k: 17, reach: 11.5 }, { n: 20, m: 4, k: 6, reach: 39 }], 2: [{ n: 14, m: 2, k: 32, reach: 13.5 }, { n: 20, m: 4, k: 11, reach: 39 }] }
const STONES = { 1: 2, 2: 4 } // in each small cell
const A = 8, B = 12, WORK = 22 // numbers per plant and per stone, cells written in one frame (each asks the city for its height once)
const SOFT = (s) => s === SURF.grass || s === SURF.sand || s === SURF.dirt
const hash = (x, y, n) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(n, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296 }
const smooth = (t) => t * t * (3 - 2 * t)
function noise(x, z, s) { x /= s; z /= s; const i = Math.floor(x), j = Math.floor(z), f = smooth(x - i), g = smooth(z - j), a = hash(i, j, 5), b = hash(i + 1, j, 5), c = hash(i, j + 1, 5), d = hash(i + 1, j + 1, 5); return a + (b - a) * f + (c - a + (a - b - c + d) * f) * g }

// four plants side by side; red: is there anything, green: light and dark, blue: petals
function plants() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S
  const x = c.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height)
  for (let p = 0; p < 4; p++) {
    x.save(); x.beginPath(); x.rect(p * S, 0, S, S); x.clip()
    const n = [26, 18, 11, 15][p]
    for (let i = 0; i < n; i++) {
      const foot = p * S + S * (0.5 + (r() - 0.5) * (p === 3 ? 0.16 : 0.5)), tall = S * (p === 2 ? 0.3 + r() * 0.3 : p === 3 ? 0.45 + r() * 0.5 : 0.24 + Math.pow(r(), 1.6) * 0.73), lean = (foot - (p + 0.5) * S) * (p === 3 ? 3.6 : 0.8) + (r() - 0.5) * S * (p === 3 ? 0.35 : 0.3), w = p === 3 ? 2.6 : 3 + r() * 3
      const tx = Math.max(p * S + 5, Math.min(p * S + S - 5, foot + lean)), ty = S - tall
      x.fillStyle = `rgb(255,${Math.round(110 + r() * 145)},0)`
      x.beginPath(); x.moveTo(foot - w / 2, S); x.quadraticCurveTo(foot - w / 2, S - tall * 0.6, tx, ty); x.quadraticCurveTo(foot + w / 2 + 0.8, S - tall * 0.55, foot + w / 2, S); x.fill()
    }
    if (p === 2) for (let i = 0; i < 4; i++) {
      const fx = p * S + S * [0.3, 0.52, 0.72, 0.44][i], fy = S * [0.42, 0.13, 0.36, 0.6][i]
      x.strokeStyle = 'rgb(255,150,0)'; x.lineWidth = 2; x.beginPath(); x.moveTo(p * S + S * (0.44 + 0.04 * i), S); x.quadraticCurveTo(fx, S * 0.7, fx, fy); x.stroke()
      for (let k = 0; k < 6; k++) { const a = k * 1.047; x.fillStyle = `rgb(255,${190 + (k % 2) * 60},255)`; x.beginPath(); x.ellipse(fx + Math.cos(a) * 6, fy + Math.sin(a) * 5, 5.5, 4, a, 0, 6.3); x.fill() }
      x.fillStyle = 'rgb(255,60,120)'; x.beginPath(); x.arc(fx, fy, 3.2, 0, 6.3); x.fill()
    }
    x.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4
  return t
}

const PARS = `
uniform sampler2D uNvLamps; uniform vec4 uNvRect, uNvFx; uniform float uNvNight;
varying vec3 vAtW;
vec3 lampLight() {
  vec4 L = texture2D( uNvLamps, ( vAtW.xz - uNvRect.xy ) * uNvRect.zw );
  return mix( vec3( 1.0, 0.6, 0.27 ), vec3( 0.86, 0.92, 1.0 ), L.b ) * L.r * uNvNight * smoothstep( 4.0, 1.0, abs( vAtW.y - L.g * 64.0 + 8.0 ) );
}`
const LIT = `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb * lampLight() * 0.85;`

export default class GroundCover {
  static id = 'groundcover'
  static order = 92

  constructor(game) {
    this.game = game; game.groundcover = this
    this.on = false; this.ms = 0; this.plane = { ok: false, x: 0, y: 0, z: 0, a: 0, b: 0 }
    this.level = 0
    this.u = { uEye: { value: new THREE.Vector3() }, uTime: WORLD_FX.uNvTime, uWind: WORLD_FX.uNvWind, uFoot: { value: new THREE.Vector4(0, -99, 0, 0.7) }, uNvLamps: WORLD_FX.uNvLamps, uNvRect: WORLD_FX.uNvRect, uNvFx: WORLD_FX.uNvFx, uNvNight: WORLD_FX.uNvNight }
    game.renderer.effects?.add('groundcover', { level: 1, cost: 0.35, change: (on) => { if (this.grown) this.grown.visible = this.lying.visible = on && !!this.show } })
    this.fit()
    game.events?.on('quality', () => this.fit())
  }

  // to the quality of the moment: nothing on low, denser on high. What the level before needed goes back.
  fit() {
    const game = this.game, level = Math.min(2, game.quality.surface | 0)
    if (level === this.level) return
    if (this.grown) {
      for (const m of [this.grown, this.lying]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose() }
      this.plants.dispose()
      this.grown = this.lying = this.plants = this.a = this.b = null
    }
    this.level = level
    if (!level) return
    this.plants = plants()
    this._tufts(this.plants)
    this.rings = RINGS[this.level].map((r) => ({ ...r, key: new Int32Array(r.n * r.n * 2).fill(0x7fffffff), from: 0 }))
    this.rings[1].from = this.rings[0].n ** 2 * this.rings[0].k
    this.grown = this._cards(this.rings[1].from + this.rings[1].n ** 2 * this.rings[1].k)
    this.lying = this._stones(this.rings[0].n ** 2 * STONES[this.level])
    for (const m of [this.grown, this.lying]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.visible = false; m.raycast = () => {}; game.scene.add(m) }
  }

  // the grass of the owner's plant pack over three of the four pictures; without it the drawn ones stay
  async _tufts(t) {
    try {
      const im = new Image(), url = URL.createObjectURL(await fetchAsset('plants/ground.webp?v=' + (this.game.manifest?.v || ''), { as: 'blob' }))
      im.src = url
      await im.decode()
      URL.revokeObjectURL(url)
      if (this.plants !== t) return
      const x = t.image.getContext('2d')
      for (const p of [0, 1, 3]) x.drawImage(im, p * 128, 0, 128, 128, p * 128, 0, 128, 128)
      t.needsUpdate = true
    } catch (e) { console.warn('[groundcover]', e?.message || e) }
  }

  start() { this.on = true; if (this.level) for (const r of this.rings) r.key.fill(0x7fffffff) }
  stop() { this.on = false; if (this.level) this.grown.visible = this.lying.visible = false }
  warm() { this.game.particles?.warm(); return [] } // both stand in the scene from the start; the hot air of the particles does not

  _buffer(g, count, size, names) {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(count * size), size, 1).setUsage(THREE.DynamicDrawUsage)
    names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4)))
    g.instanceCount = count
    return b
  }

  _cards(count) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.a = this._buffer(g, count, A, ['aAt', 'aWhat']) // place, height | seed, picture, tint, reach
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true })
    const u = { ...this.u, uPlants: { value: this.plants } }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aAt, aWhat; uniform vec3 uEye; uniform vec2 uWind; uniform vec4 uFoot; uniform float uTime; varying vec3 vAtW, vCard; varying vec2 vPlant;`)
        .replace('#include <begin_vertex>', `
        float far = distance( aAt.xz, uEye.xz ), show = 1.0 - smoothstep( aWhat.w * 0.74, aWhat.w, far );
        vec2 to = normalize( cameraPosition.xz - aAt.xz + 1e-3 ); float turn = ( aWhat.x - 0.5 ) * 1.5;
        to = vec2( to.x * cos( turn ) - to.y * sin( turn ), to.x * sin( turn ) + to.y * cos( turn ) );
        float tall = aAt.w * show, wide = aAt.w * ( aWhat.y > 2.5 ? 0.7 : aWhat.y > 1.5 ? 0.5 : 0.7 );
        vec3 transformed = aAt.xyz + vec3( to.y, 0.0, - to.x ) * position.x * wide + vec3( 0.0, position.y * tall, 0.0 );
        // gusts run over the meadow with the wind
        float blow = length( uWind ), wave = sin( dot( aAt.xz, uWind / max( blow, 0.1 ) ) * 0.55 - uTime * ( 1.4 + blow * 0.18 ) + aWhat.x * 1.7 );
        vec2 bend = uWind / max( blow, 0.1 ) * min( blow * 0.045, 0.85 ) * ( 0.55 + 0.45 * wave ) + vec2( sin( uTime * 2.3 + aWhat.x * 40.0 ), cos( uTime * 1.9 + aWhat.x * 51.0 ) ) * 0.04;
        vec2 step_ = aAt.xz - uFoot.xz; float near = 1.0 - smoothstep( 0.0, uFoot.w, length( step_ ) );
        bend += step_ / max( length( step_ ), 0.05 ) * near * ( 1.0 - smoothstep( 0.5, 1.2, abs( uFoot.y - aAt.y ) ) ) * 0.9;
        transformed.xz += bend * tall * position.y * position.y; transformed.y -= dot( bend, bend ) * 0.4 * tall * position.y;
        vAtW = transformed; vPlant = aWhat.xz;
        vCard = vec3( ( aWhat.y + 0.5 + position.x * ( aWhat.x > 0.5 ? 0.49 : - 0.49 ) ) * 0.25, position.y, aWhat.y );
        if ( aAt.w * show < 0.01 ) transformed = vec3( 0.0, -900.0, 0.0 );`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uPlants; varying vec3 vCard; varying vec2 vPlant;${PARS}`)
        .replace('#include <map_fragment>', `
        vec4 leaf = texture2D( uPlants, vCard.xy );
        // far off the small pictures get thinner than the plants are
        float cover = leaf.r * ( 1.0 + 0.3 * max( 0.0, log2( max( fwidth( vCard.y ) * 128.0, 1.0 ) ) ) );
        cover = clamp( ( cover - 0.45 ) / max( fwidth( cover ), 0.12 ) + 0.5, 0.0, 1.0 );
        if ( cover < 0.06 ) discard;
        vec3 low = vec3( 0.085, 0.115, 0.022 ), top = mix( vec3( 0.18, 0.24, 0.042 ), vec3( 0.3, 0.29, 0.075 ), vPlant.y );
        if ( vCard.z > 2.5 ) { low = vec3( 0.16, 0.14, 0.08 ); top = mix( vec3( 0.2, 0.22, 0.09 ), vec3( 0.42, 0.36, 0.19 ), vPlant.y ); }
        vec3 col = mix( low, top, smoothstep( 0.0, 0.75, vCard.y ) ) * ( 0.55 + 0.6 * leaf.g );
        float petal = leaf.b > leaf.r * 0.35 ? leaf.b : 0.0, hue = fract( vPlant.x * 7.3 );
        col = mix( col, ( hue < 0.4 ? vec3( 0.85, 0.8, 0.72 ) : hue < 0.7 ? vec3( 0.85, 0.55, 0.05 ) : hue < 0.87 ? vec3( 0.75, 0.13, 0.32 ) : vec3( 0.35, 0.2, 0.62 ) ) * leaf.g, petal );
        diffuseColor.rgb = col * ( 1.0 - 0.3 * uNvFx.x ); diffuseColor.a = cover;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
        .replace('#include <lights_fragment_end>', LIT)
    }
    m.customProgramCacheKey = () => 'nv-plants'
    const mesh = new THREE.Mesh(g, m)
    return mesh
  }

  _stones(count) {
    const g = new THREE.InstancedBufferGeometry(), o = new THREE.OctahedronGeometry(1, 0)
    g.setAttribute('position', o.attributes.position); g.setAttribute('normal', o.attributes.normal)
    this.b = this._buffer(g, count, B, ['aAt', 'aSize', 'aCol']) // place, turn | three sizes, lean | colour, -
    const m = new THREE.MeshLambertMaterial()
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAt, aSize, aCol; uniform vec3 uEye; varying vec3 vAtW, vTint; vec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned( normalize( normal / max( aSize.xyz, 1e-3 ) ) );')
        .replace('#include <begin_vertex>', `vec3 transformed = aAt.xyz + turned( position * aSize.xyz ) * ( 1.0 - smoothstep( ${(this.rings[0].reach * 0.74).toFixed(1)}, ${this.rings[0].reach.toFixed(1)}, distance( aAt.xz, uEye.xz ) ) );
        vAtW = transformed; vTint = aCol.rgb; if ( aSize.x < 1e-3 ) transformed = vec3( 0.0, -900.0, 0.0 );`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTint;${PARS}`)
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vTint * ( 1.0 - 0.35 * uNvFx.x );').replace('#include <lights_fragment_end>', LIT)
    }
    m.customProgramCacheKey = () => 'nv-stones' + this.level
    return new THREE.Mesh(g, m)
  }

  // The grid knows heights in steps of 12 cm only: a cell takes height and slope from one look at the real ground.
  _level(x, z) {
    const h = this.game.nav.heightAt(x, z), P = this.plane
    P.ok = P.miss = false
    if (h === null) return
    const r = this.game.world.ground(x, z, h + 0.6, 1.6, _hit)
    if (!r) { P.miss = true; return } // not loaded yet
    if (!(r.normal.y > 0.75)) return
    P.ok = true; P.x = x; P.z = z; P.y = r.y; P.a = -r.normal.x / r.normal.y; P.b = -r.normal.z / r.normal.y
  }

  // soft ground at this spot? Writes its height to this.y. Next to anything hard the outer half of a square stays empty,
  // since the edge runs somewhere between the two.
  _soil(x, z) {
    const n = this.game.nav, d = n.def, r = d.res, fx = (x - d.x0) / r, fz = (z - d.z0) / r, ix = Math.floor(fx), iz = Math.floor(fz)
    if (ix < 1 || iz < 1 || ix >= d.w - 1 || iz >= d.h - 1) return 0
    const i = iz * d.w + ix, s = n.surf[i]
    if (!SOFT(s)) return 0
    const sx = fx - ix - 0.5, sz = fz - iz - 0.5, dx = sx < 0 ? -1 : 1, dz = (sz < 0 ? -1 : 1) * d.w
    const a = i + dx, b = i + dz, c = i + dx + dz, h = n.h[i], one = 0.7 * d.yScale
    if (!SOFT(n.surf[a]) || !SOFT(n.surf[b]) || !SOFT(n.surf[c]) || Math.abs(n.h[a] - h) > one || Math.abs(n.h[b] - h) > one || Math.abs(n.h[c] - h) > one) return 0
    const P = this.plane
    this.y = P.y + (x - P.x) * P.a + (z - P.z) * P.b
    return this.y < 0.35 || Math.abs(this.y - h / d.yScale + d.yBias) > 0.3 ? 0 : s
  }

  // one cell of a ring
  _sow(ring, R, cx, cz, at) {
    const a = this.a.array, from = R.from + at * R.k
    this._level((cx + 0.5) * R.m, (cz + 0.5) * R.m)
    for (let i = 0; i < R.k; i++) {
      const o = (from + i) * A, x = (cx + hash(cx, cz, i * 7 + ring + 11)) * R.m, z = (cz + hash(cx, cz, i * 7 + ring + 12)) * R.m
      a[o + 3] = 0
      const s = this.plane.ok ? this._soil(x, z) : 0
      if (!s) continue
      const r = hash(cx, cz, i * 7 + ring + 13), q = hash(cx, cz, i * 7 + ring + 14), wild = noise(x, z, 9), t = hash(cx, cz, i * 7 + ring + 15)
      let tall, pic, tint = Math.min(1, noise(x + 90, z, 23) * 0.8 + t * 0.4)
      if (s === SURF.grass) {
        pic = r < 0.5 ? 0 : 1; tall = 0.13 + 0.13 * q + Math.max(0, wild - 0.5) * 0.75
        if (r > 0.93 && noise(x, z + 60, 14) > 0.55) { pic = 2; tall = 0.24 + 0.14 * q }
      } else if (s === SURF.sand) {
        if (wild < 0.72 || r > (wild - 0.68) * 3) continue
        pic = 3; tall = 0.3 + 0.35 * q
      } else {
        if (r > 0.12 + wild * 0.45) continue
        pic = q < 0.3 ? 3 : q < 0.9 ? 1 : 2; tall = 0.1 + 0.2 * q; tint = 0.5 + tint * 0.5
      }
      a[o] = x; a[o + 1] = this.y - 0.025; a[o + 2] = z; a[o + 3] = ring ? tall * 1.35 : tall
      a[o + 4] = t; a[o + 5] = pic; a[o + 6] = tint; a[o + 7] = R.reach
    }
    this.a.addUpdateRange(from * A, R.k * A); this.newA = true
    if (ring) return
    const b = this.b.array, n = STONES[this.level], start = at * n
    for (let i = 0; i < n; i++) {
      const o = (start + i) * B, x = (cx + hash(cx, cz, i * 5 + 501)) * R.m, z = (cz + hash(cx, cz, i * 5 + 502)) * R.m, r = hash(cx, cz, i * 5 + 503), q = hash(cx, cz, i * 5 + 504)
      b[o + 4] = 0
      const s = this.plane.ok ? this._soil(x, z) : 0
      if (!s || (s === SURF.grass && r > 0.12)) continue
      let w, h, l, c, k = 0.7 + q * 0.5
      if (s === SURF.sand && r > 0.72) {
        if (r < 0.88) { w = 0.03 + q * 0.03; h = w * 0.45; l = w * 0.8; c = q < 0.5 ? [0.72, 0.66, 0.58] : [0.7, 0.5, 0.42] } // shells
        else if (r < 0.96) { w = 0.1 + q * 0.16; h = 0.012; l = 0.03 + q * 0.03; c = [0.07, 0.075, 0.03] } // seaweed
        else { w = 0.16 + q * 0.22; h = 0.012; l = 0.012; c = [0.2, 0.16, 0.12] } // driftwood
      } else { w = 0.028 + q * q * 0.075; h = w * 0.55; l = w * (0.6 + r); const g = s === SURF.sand ? (r < 0.3 ? 0.13 : 0.42) * k : 0.2 * k; c = [g * 1.06, g, g * 0.88] }
      b[o] = x; b[o + 1] = this.y + h * 0.35; b[o + 2] = z; b[o + 3] = r * 40
      b[o + 4] = w; b[o + 5] = h; b[o + 6] = l; b[o + 8] = c[0]; b[o + 9] = c[1]; b[o + 10] = c[2]
    }
    this.b.addUpdateRange(start * B, n * B); this.newB = true
  }

  update() {
    if (!this.on || !this.level) return
    const g = this.game, cam = g.camera, fx = g.renderer.effects, seen = (!fx || fx.has('groundcover')) && !g.interiors?.current && !g.sky.indoor
    const h = seen ? g.nav.heightAt(cam.position.x, cam.position.z) : 0
    const show = seen && cam.position.y - Math.max(0, h ?? 0) < 45
    this.show = show; this.grown.visible = this.lying.visible = show
    if (!show) return
    const t0 = performance.now(), e = this.u.uEye.value
    cam.getWorldDirection(_d); _d.y = 0; _d.normalize()
    e.copy(cam.position).addScaledVector(_d, 5)
    const f = this.u.uFoot.value, p = g.player
    if (p?.pos) f.set(p.pos.x, p.pos.y, p.pos.z, p.vehicle ? 1.9 : 0.7)
    let left = WORK
    for (let k = 0; k < 2 && left > 0; k++) {
      const R = this.rings[k], half = R.n >> 1, x0 = Math.floor(e.x / R.m) - half, z0 = Math.floor(e.z / R.m) - half
      if (R.x === x0 && R.z === z0 && !R.rest && !(R.again < t0)) continue
      R.x = x0; R.z = z0; R.rest = false; R.again = Infinity
      for (let j = 0; j < R.n; j++) for (let i = 0; i < R.n; i++) {
        const cx = x0 + i, cz = z0 + j, at = (((cz % R.n) + R.n) % R.n) * R.n + ((cx % R.n) + R.n) % R.n
        if (R.key[at * 2] === cx && R.key[at * 2 + 1] === cz) continue
        if (left <= 0) { R.rest = true; continue }
        left--; R.key[at * 2] = cx; R.key[at * 2 + 1] = cz
        this._sow(k, R, cx, cz, at)
        if (this.plane.miss) { R.key[at * 2] = 0x7fffffff; R.again = t0 + 1500 }
      }
    }
    if (this.newA) { this.a.needsUpdate = true; this.newA = false }
    if (this.newB) { this.b.needsUpdate = true; this.newB = false }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }
}
const _d = new THREE.Vector3(), _hit = {}
