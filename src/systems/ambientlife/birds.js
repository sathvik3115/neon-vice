// Gulls circling over the shore, and small groups on the ground that take off when somebody comes too close.
// All movement happens in the vertex shader; the CPU only picks places.
import * as THREE from 'three'
import { SURF, WORLD_FX } from '../../world/World.js'
import { fetchAsset } from '../../core/assets.js'

const FLOCKS = 4, GROUPS = 4, PER_GROUP = 9
// where gulls hang about: x, z, radius. Beach line, piers, docks, lighthouse, bays
const HAUNTS = [
  [1090, 980, 60], [1110, 640, 70], [1190, 300, 70], [1260, 0, 70], [1330, -420, 70], [1330, -900, 70], [1290, -1380, 70],
  [830, 960, 45], [900, 1480, 55], [120, 1100, 50], [130, 900, 45], [-270, 1240, 60], [-420, 1330, 50], [-120, 420, 60],
  [420, 620, 50], [150, 330, 50], [-330, -140, 50], [330, -650, 55], [360, -1250, 45], [880, 700, 50], [960, 260, 50], [990, -300, 50], [1010, -900, 50],
]
const _c = new THREE.Vector3()

// a bird from the side of the shader: x across, z forward, flap = how far out on the wing a corner is (signed), part 0 body 1 wing
function birdGeometry(gull) {
  const v = [], col = [], part = []
  const white = gull ? [0.93, 0.94, 0.95] : [0.36, 0.39, 0.45], grey = gull ? [0.6, 0.65, 0.7] : [0.46, 0.5, 0.57], tip = gull ? [0.08, 0.08, 0.1] : [0.2, 0.22, 0.27], beak = gull ? [0.95, 0.68, 0.15] : [0.4, 0.38, 0.36], neck = gull ? white : [0.2, 0.42, 0.36]
  const tri = (a, b, c, k, w = 0) => { v.push(...a, ...b, ...c); for (const q of Array.isArray(k[0]) ? k : [k, k, k]) col.push(...q); part.push(w, w, w) }
  // body: a stretched diamond, tail and head
  const nose = [0, 0.03, 0.24], back = [0, 0.02, -0.2], T = [0, 0.085, 0.02], B = [0, -0.07, 0.03], L = [-0.075, 0.01, 0.03], R = [0.075, 0.01, 0.03]
  for (const [a, b] of [[T, R], [R, B], [B, L], [L, T]]) { tri(nose, b, a, [neck, a === T || b === T ? grey : white, white]); tri(back, a, b, white) }
  tri([0, 0.03, -0.14], [0.07, 0.03, -0.31], [-0.07, 0.03, -0.31], gull ? white : tip)
  tri([-0.03, 0.05, 0.2], [0.03, 0.05, 0.2], [0, 0.02, 0.34], beak); tri([0, 0.11, 0.2], [0.045, 0.04, 0.19], [0, 0.04, 0.29], neck); tri([-0.045, 0.04, 0.19], [0, 0.11, 0.2], [0, 0.04, 0.29], neck)
  for (const m of [1, -1]) {
    const a = [0.05 * m, 0.05, 0.13], b = [0.05 * m, 0.05, -0.08], c = [0.34 * m, 0.05, 0.17], d = [0.32 * m, 0.05, -0.05], e = [0.72 * m, 0.05, -0.05]
    tri(a, c, d, grey, 1); tri(a, d, b, grey, 1); tri(c, e, d, [grey, tip, grey], 1)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('wing', new THREE.Float32BufferAttribute(part, 1))
  g.setAttribute('rest', new THREE.Float32BufferAttribute(v.map((q, i) => (part[Math.floor(i / 3)] && i % 3 === 0 ? q * 0.14 : q)), 3))
  g.computeVertexNormals()
  return g
}

// the gull and the bird of the owner's packs (tools/animals/birds.mjs): spread, folded, and which part a corner belongs to
async function readShapes() {
  const raw = new Uint8Array(await new Response(new Blob([await fetchAsset('animals/birds.bin?v=3', { rounds: 2 })]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const l = new DataView(raw.buffer).getUint32(0, true), out = {}
  let o = 4 + l
  for (const [name, n, m] of JSON.parse(new TextDecoder().decode(raw.subarray(4, o)))) {
    const d = new DataView(raw.buffer, o), at = (k, size, f) => { const a = new Float32Array(n * size); for (let i = 0; i < n * size; i++) a[i] = f(Math.floor(i / size) * 20 + k, i % size); return new THREE.BufferAttribute(a, size) }
    out[name] = {
      position: at(0, 3, (q, i) => d.getInt16(q + i * 2, true) / 20000), rest: at(6, 3, (q, i) => d.getInt16(q + i * 2, true) / 20000), normal: at(12, 3, (q, i) => d.getInt8(q + i) / 127),
      wing: at(15, 1, (q) => d.getUint8(q)), color: at(16, 3, (q, i) => d.getUint8(q + i) / 255), index: new THREE.BufferAttribute(Uint16Array.from({ length: m }, (_, i) => d.getUint16(n * 20 + i * 2, true)), 1),
    }
    o += n * 20 + m * 2
  }
  return out
}

const COMMON = `
attribute vec3 color, rest; attribute float wing; // wing: 0 body, 1 wing, 2 leg
 attribute vec4 seed; // four random numbers, the first picks the flock
uniform float uTime, uSize; uniform vec4 uAt[ 4 ];
varying vec3 vC, vN; varying float vD;
vec3 vNor; uniform float uKind;
vec3 uTone( vec4 s ) { return uKind < 0.5 ? vec3( 1.0 ) : s.w < 0.12 ? vec3( 2.1, 1.95, 1.8 ) : s.w < 0.24 ? vec3( 1.25, 0.85, 0.62 ) : vec3( 0.85 + 0.3 * s.y ); }
vec3 bent( vec3 p, float flap, float fold ) {
  vNor = normal;
  if ( wing > 1.5 ) return p * fold;
  if ( wing < 0.5 ) return mix( p, rest, fold );
  float x = abs( p.x ), s = sign( p.x );
  float a = flap * mix( 1.0, 0.55, smoothstep( 0.3, 0.5, x ) );
  vec3 q = vec3( s * x * cos( a ), p.y + x * sin( a ) + 0.26 * sin( flap ) * smoothstep( 0.34, 0.46, x ), p.z );
  vNor = normalize( mix( vec3( normal.x * cos( a ) - s * normal.y * sin( a ), normal.y * cos( a ) + s * normal.x * sin( a ), normal.z ), vec3( s, 0.35, 0.0 ), fold ) );
  return mix( q, rest, fold );
}
void put( vec3 p, vec3 at, vec3 fwd, float bank ) {
  vec3 f = normalize( fwd ), r = normalize( cross( vec3( 0.0, 1.0, 0.0 ), f ) ), u = cross( f, r );
  vec3 r2 = r * cos( bank ) + u * sin( bank ), u2 = u * cos( bank ) - r * sin( bank );
  vec3 w = at + ( r2 * p.x + u2 * p.y + f * p.z ) * uSize;
  vN = r2 * vNor.x + u2 * vNor.y + f * vNor.z; vC = color * uTone( seed );
  vec4 mv = viewMatrix * vec4( w, 1.0 );
  vD = length( mv.xyz );
  gl_Position = projectionMatrix * mv;
}`
const AIR = COMMON + `
uniform vec2 uWind;
void main() {
  vec4 c = uAt[ int( seed.x * 4.0 ) ];
  float k = seed.y * 6.283, sp = 0.16 + 0.1 * seed.z, dir = seed.w > 0.3 ? 1.0 : -1.0;
  float a = k + uTime * sp * dir, R = 14.0 + seed.z * 34.0, wob = sin( uTime * 0.21 + k * 3.0 );
  vec3 at = vec3( c.x, c.y + 13.0 + seed.w * 20.0 + wob * 4.0, c.z ) + vec3( cos( a ) * R * ( 1.0 + 0.25 * wob ), 0.0, sin( a ) * R );
  at.xz += uWind * sin( uTime * 0.3 + k ) * 1.2;
  vec3 fwd = vec3( -sin( a ) * dir, 0.13 * cos( uTime * 0.21 + k * 3.0 ), cos( a ) * dir );
  // a few strokes, then a long glide
  float beat = smoothstep( 0.1, 0.5, sin( uTime * 0.7 + k * 5.0 ) + 0.15 );
  float flap = 0.16 + sin( uTime * 9.0 + k * 7.0 ) * 0.62 * beat;
  put( bent( position, flap, 0.0 ), at, fwd, -dir * 0.42 );
  if ( c.w < 0.02 + seed.z * 0.9 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`
// uAt.w: below 0 sitting, otherwise seconds since they were startled
const GROUND = COMMON + `
uniform float uUp;
void main() {
  int i = int( seed.x * 4.0 );
  vec4 c = uAt[ i ];
  float k = seed.y * 6.283, t = max( c.w, 0.0 ) - seed.z * 0.35, hop = floor( uTime * 0.35 + seed.w * 9.0 );
  float go = fract( uTime * 0.35 + seed.w * 9.0 );
  // they shuffle a little from spot to spot and peck in between
  vec2 a = vec2( sin( hop * 12.9 + k ), cos( hop * 7.3 + k ) ), b = vec2( sin( ( hop + 1.0 ) * 12.9 + k ), cos( ( hop + 1.0 ) * 7.3 + k ) );
  float walk = smoothstep( 0.7, 1.0, go );
  vec2 off = vec2( cos( k ), sin( k ) ) * ( 0.7 + seed.w * 2.6 ) + mix( a, b, walk ) * 0.45;
  vec3 fwd = vec3( b.x - a.x, 0.0, b.y - a.y ) + 0.001;
  float peck = c.w < 0.0 && walk < 0.01 ? max( sin( uTime * 7.0 + k * 3.0 ), 0.0 ) * step( 0.45, fract( k + hop * 0.37 ) ) : 0.0;
  vec3 at = vec3( c.x + off.x, c.y + uUp * uSize, c.z + off.y );
  float fold = 1.0, flap = 0.05;
  if ( t > 0.0 && c.w > 0.0 ) {
    fwd = normalize( vec3( cos( k + 0.6 * seed.z ), 0.75 - 0.05 * t, sin( k + 0.6 * seed.z ) ) );
    float d = t * 2.2 + t * t * 1.5;
    at += fwd * d + vec3( 0.0, 0.25 * d, 0.0 );
    fold = 1.0 - smoothstep( 0.0, 0.18, t );
    flap = 0.3 + sin( uTime * 26.0 + k * 5.0 ) * 0.95;
  } else fwd.y = -peck * 0.55 * length( fwd.xz );
  put( bent( position, flap, fold ), at, fwd, 0.0 );
  if ( c.y < -50.0 || t > 6.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`
const FRAG = `
uniform vec3 uSun, uSunCol, uSky, uFog; uniform vec2 uFogR; varying vec3 vC, vN; varying float vD;
void main() {
  vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  vec3 c = vC * vC * 0.68 * ( uSky * ( 0.75 + 0.25 * n.y ) + uSunCol * ( 0.35 + 0.65 * max( dot( n, uSun ), 0.12 ) ) * 0.3 );
  gl_FragColor = vec4( mix( c, uFog, smoothstep( uFogR.x, uFogR.y, vD ) ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export class Birds {
  constructor(game) {
    this.game = game
    const q = game.quality.name, per = q === 'low' ? 7 : q === 'high' ? 18 : 13
    this.low = q === 'low'
    this.flocks = this.low ? 2 : FLOCKS
    this.groups = this.low ? 2 : GROUPS
    this.group = new THREE.Group()
    const u = this.shared = {
      uTime: WORLD_FX.uNvTime, uWind: WORLD_FX.uNvWind, uSun: WORLD_FX.uNvSunDir, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
      uFog: { value: game.scene.fog.color }, uFogR: { value: new THREE.Vector2(100, 500) },
    }
    const make = (vertexShader, geo, count, slots, size, kind = 0) => {
      const at = Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0))
      const seed = new Float32Array(count * slots * 4)
      for (let i = 0; i < count * slots; i++) seed.set([(Math.floor(i / count) + 0.5) / 4, Math.random(), Math.random(), Math.random()], i * 4)
      geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
      geo.instanceCount = count * slots
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader, fragmentShader: FRAG, side: THREE.DoubleSide, fog: false, uniforms: { ...u, uAt: { value: at }, uSize: { value: size }, uUp: { value: 0.115 }, uKind: { value: kind } } }))
      mesh.frustumCulled = false
      this.group.add(mesh)
      return { mesh, at }
    }
    this.air = make(AIR, birdGeometry(true), per, this.flocks, 1.35)
    this.gulls = make(GROUND, birdGeometry(true), PER_GROUP, this.groups, 1.25)
    this.doves = make(GROUND, birdGeometry(false), PER_GROUP, this.groups, 0.95, 1)
    this.spots = Array.from({ length: this.groups }, () => ({ on: false, gull: false, x: 0, y: 0, z: 0, wait: Math.random() * 3, fled: -1 }))
    this.homes = Array.from({ length: this.flocks }, () => ({ i: -1, k: 0, x: 0, z: 0 }))
    this._t = 0
    setTimeout(() => readShapes().then((g) => this._dress(g)).catch((e) => console.warn('[birds]', e?.message || e)), 4000)
    game.scene.add(this.group)
    this.off = [
      game.events.on('shot', (e) => { const p = e.from || e.by?.pos; if (p) this.scare(p.x, p.z, 55) }),
      game.events.on('vehicleExploded', (e) => { const p = e?.vehicle?.pos || e?.pos; if (p) this.scare(p.x, p.z, 130) }),
      game.events.on('lightning', (e) => { if (e.distance < 300) this.scare(e.x, e.z, 250) }),
    ]
  }

  // the shapes of the packs in place of the simple ones
  _dress(g) {
    if (this.gone) return
    for (const [o, k, up] of [[this.air, 'far', 0], [this.gulls, 'gull', 0.19], [this.doves, 'dove', 0.14]]) {
      const old = o.mesh.geometry, n = new THREE.InstancedBufferGeometry()
      for (const a in g[k]) if (a === 'index') n.setIndex(g[k][a]); else n.setAttribute(a, g[k][a])
      n.setAttribute('seed', old.attributes.seed.clone()); n.instanceCount = old.instanceCount
      o.mesh.geometry = n; old.dispose(); o.mesh.material.uniforms.uUp.value = up
    }
  }

  scare(x, z, r) {
    for (const s of this.spots) if (s.on && s.fled < 0 && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r) {
      s.fled = 0
      this.game.audio?.play(s.gull ? 'gull' : 'pigeons', { pos: _c.set(s.x, s.y, s.z).clone(), volume: 0.8 })
    }
  }

  update(dt) {
    const g = this.game, sky = g.sky, wx = sky.wx, f = g._focus, u = this.shared
    // no bird flies in a downpour, and few after dark
    const mood = Math.max(0, 1 - wx.rain * 2.5) * (1 - 0.85 * sky.night) * (1 - 0.7 * wx.mist)
    u.uSunCol.value.copy(sky.sunColor).multiplyScalar(sky.sun.intensity)
    u.uSky.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.42)
    u.uFogR.value.set(g.scene.fog.near, g.scene.fog.far)

    this._t -= dt
    const pick = this._t <= 0
    if (pick) this._t = 0.4
    for (let i = 0; i < this.homes.length; i++) {
      const h = this.homes[i], at = this.air.at[i]
      if (pick) this._home(h, f)
      const want = h.want && h.i === h.next ? mood : 0
      h.k += THREE.MathUtils.clamp(want - h.k, -dt * 0.5, dt * 0.35)
      if (h.k <= 0.01 && h.next !== h.i) h.i = h.next
      if (h.i < 0) { at.w = 0; continue }
      const n = HAUNTS[h.i], t = sky.time * 0.013 + i * 2.1
      at.set(n[0] + Math.sin(t) * n[2], 0, n[1] + Math.cos(t * 1.3) * n[2], h.k)
    }
    this.air.mesh.visible = this.homes.some(some)

    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i]
      if (s.fled >= 0) { s.fled += dt; if (s.fled > 7) { s.on = false; s.fled = -1; s.wait = 6 + Math.random() * 14 } }
      else if (s.on) {
        if (pick && ((s.x - f.x) ** 2 + (s.z - f.z) ** 2 > 110 * 110 || mood < 0.12)) { if (mood < 0.12) s.fled = 0; else { s.on = false; s.wait = 0.5 } }
      } else if ((s.wait -= dt) <= 0) { s.wait = 1.2; if (mood > 0.4) this._settle(s, f) }
      const here = s.gull ? this.gulls.at[i] : this.doves.at[i], other = s.gull ? this.doves.at[i] : this.gulls.at[i]
      other.y = -99
      here.set(s.x, s.on ? s.y : -99, s.z, s.fled)
    }
    this.gulls.mesh.visible = this.spots.some(gullOn)
    this.doves.mesh.visible = this.spots.some(doveOn)
    if (pick) this._watch()
  }

  // the nearest haunts nobody has taken yet
  _home(h, f) {
    let best = -1, bd = 420 * 420
    for (let i = 0; i < HAUNTS.length; i++) {
      if (this._taken(i, h)) continue
      let d = (HAUNTS[i][0] - f.x) ** 2 + (HAUNTS[i][1] - f.z) ** 2
      if (i === h.i) d *= 0.6
      if (d < bd) { bd = d; best = i }
    }
    h.next = best
    h.want = best >= 0
  }

  _taken(i, h) { for (const o of this.homes) if (o !== h && (o.next === i || o.i === i)) return true; return false }

  _settle(s, f) {
    const nav = this.game.nav
    for (let n = 0; n < 6; n++) {
      const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 46, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d
      const c = nav.surfAt(x, z), y = nav.heightAt(x, z)
      if (y === null || y < 0.3 || (c !== SURF.sand && c !== SURF.pave) || Math.abs(y - f.y) > 5) continue
      let flat = true
      for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (Math.abs((nav.heightAt(x + ox, z + oz) ?? 99) - y) > 0.22 || nav.surfAt(x + ox, z + oz) !== c) flat = false
      if (!flat || this.spots.some(o => o.on && (o.x - x) ** 2 + (o.z - z) ** 2 < 14 * 14)) continue
      const y1 = this.game.world.ground(x, z, y + 1, 2.5)?.y
      s.x = x; s.z = z; s.y = Number.isFinite(y1) ? y1 : y
      s.gull = c === SURF.sand; s.on = true; s.fled = -1
      return
    }
  }

  // who is close enough to frighten them
  _watch() {
    const g = this.game
    for (const s of this.spots) {
      if (!s.on || s.fled >= 0) continue
      let near = false
      const seen = (p, r) => { if (!near && p && (p.x - s.x) ** 2 + (p.z - s.z) ** 2 < r * r) near = true }
      const list = g.playerList()
      for (let i = 0; i < list.length; i++) seen(list[i].pos, 6.5)
      for (const v of g.vehicles.list) if (Math.abs(v.speed || 0) > 1) seen(v.pos, 10)
      if (near) this.scare(s.x, s.z, 1)
    }
  }

  dispose() {
    this.gone = true
    for (const f of this.off) f()
    this.game.scene.remove(this.group)
    for (const m of this.group.children) { m.geometry.dispose(); m.material.dispose() }
  }
}
const some = (h) => h.k > 0.02
const gullOn = (s) => s.on && s.gull
const doveOn = (s) => s.on && !s.gull
