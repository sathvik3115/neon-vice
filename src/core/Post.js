// What happens to the picture after the city has been drawn: extra pictures laid over it (fog, light shafts, particles),
// glow round bright things, colours. The city is drawn into one smoothed buffer; all the rest is a chain of small passes
// and one last one straight to the screen. docs/RENDER.md says who hangs what onto it.
import * as THREE from 'three'
import { Behind } from './Behind.js'
import { Glow } from './post/Glow.js'
import { TONE } from './post/Grade.js'
import { BLUR, Lens } from './post/Lens.js'
import { chunks, quad, quads, uniforms } from './post/chunks.js'

// Layers are not drawn into the picture. They are laid over each other in one half-size picture, "air": rgb is the light
// they add, a how much of what stands behind still shines through. The glow and the last pass read that. The last pass
// takes it at the spot of the four round a pixel whose distance fits best, so that fog does not bleed over an edge.
class Mix {
  constructor() {
    this.none = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.none.needsUpdate = true
    this.air = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })
    const lay = (name, blend) => {
      const q = quad({ name, uniforms: { tLay: { value: null } }, blending: THREE.CustomBlending, fragment: 'uniform sampler2D tLay; void main() { gl_FragColor = texture2D( tLay, vUv ); }' })
      return Object.assign(q.material, { blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: blend, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: blend }), q
    }
    this.over = lay('air-over', THREE.OneMinusSrcAlphaFactor); this.add = lay('air-add', THREE.OneFactor)
    this.uniforms = { uLays: { value: 0 }, tAir: { value: this.air.texture } }
    this.near = 'uniform sampler2D tAir; uniform int uLays; vec3 mixLayers( vec2 uv, vec3 c ) { if ( uLays == 0 ) return c; vec4 l = texture2D( tAir, uv ); return c * l.a + l.rgb; }\n'
    this.glsl = chunks.depth + `
      uniform highp sampler2D nvSolid; uniform int uLays; uniform sampler2D tAir;
      vec3 mixLayers( vec2 uv, vec3 c ) {
        if ( uLays == 0 ) return c;
        ivec2 size = textureSize( nvSolid, 0 ), at = ivec2( floor( uv * vec2( size ) - 0.5 ) ), end = size - 1;
        ivec2 p0 = max( at, ivec2( 0 ) ), p3 = min( at + 1, end );
        float z = viewZ( nvDepth, uv );
        vec4 d = abs( vec4( texelFetch( nvSolid, p0, 0 ).r, texelFetch( nvSolid, ivec2( p3.x, p0.y ), 0 ).r, texelFetch( nvSolid, ivec2( p0.x, p3.y ), 0 ).r, texelFetch( nvSolid, p3, 0 ).r ) - z );
        vec2 spot = uv;
        if ( max( max( d.x, d.y ), max( d.z, d.w ) ) > 0.06 * z ) {
          float m = min( min( d.x, d.y ), min( d.z, d.w ) );
          spot = ( vec2( m == d.x ? p0 : m == d.y ? ivec2( p3.x, p0.y ) : m == d.z ? ivec2( p0.x, p3.y ) : p3 ) + 0.5 ) / vec2( size );
        }
        vec4 l = texture2D( tAir, spot );
        return c * l.a + l.rgb;
      }`
  }

  // list: the layers of this picture, the furthest back first
  lay(r, list) {
    this.uniforms.uLays.value = list.length
    if (!list.length) return
    r.setRenderTarget(this.air)
    r.getClearColor(_c); const a = r.getClearAlpha(), auto = r.autoClear
    r.setClearColor(0, 1); r.clear(true, false, false); r.setClearColor(_c, a)
    r.autoClear = false
    for (const l of list) { const q = l.blend === 'add' ? this.add : this.over; q.uniforms.tLay.value = l.target.texture; q.render(r) }
    r.autoClear = auto
  }
}

export class Post {
  constructor(renderer, samples, nv) {
    const { effects, grade } = nv
    this.nv = nv; this.r = renderer; this.effects = effects; this.grade = grade
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
    this.chunks = chunks; this.uniforms = uniforms
    uniforms.nvDepth.value = this.scene.depthTexture
    this.behind = new Behind(renderer, this.scene.depthTexture)
    this.bend = null // half size, shifts in pixels: made for the first layer that distorts
    this.layers = []
    this.shown = []
    this.solid = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    uniforms.nvSolid.value = this.solid.texture
    this.halve = quad({
      name: 'half-depth', uniforms: { uHalf: { value: new THREE.Vector2() } },
      // one of the four, nearest and farthest by turns, so that both sides of an edge are there to choose from
      fragment: chunks.depth + `uniform vec2 uHalf;
        void main() {
          ivec2 p = ivec2( gl_FragCoord.xy ), q = ivec2( floor( gl_FragCoord.xy * uHalf ) ), e = textureSize( nvDepth, 0 ) - 1; vec4 d;
          for ( int i = 0; i < 4; i ++ ) d[ i ] = texelFetch( nvDepth, min( q + ivec2( i & 1, i >> 1 ), e ), 0 ).r;
          float k = ( ( p.x + p.y ) & 1 ) == 0 ? min( min( d.x, d.y ), min( d.z, d.w ) ) : max( max( d.x, d.y ), max( d.z, d.w ) );
          gl_FragColor = vec4( nvLens.z * nvLens.w / ( nvLens.w - k * ( nvLens.w - nvLens.z ) ), 0.0, 0.0, 1.0 );
        }`,
    })
    this.mix = new Mix()
    this.bloom = new Glow(this.mix)
    effects.add('bloom', { level: 1, cost: 0.6, post: true, keep: true })
    this.ctx = { scene: this.scene.texture, depth: this.scene.depthTexture, half: this.solid.texture, halfDepth: this.solid.texture, camera: null, size: null, time: 0, target: null }
    this.vignette = 0.22
    this._dark = this._still = 0
    this.glow = 1; this.motion = 0.6 // the settings: how strong the glow and the blur of speed are
    this.hold = 9 // metres from the camera within which nothing blurs
    this.move = new THREE.Vector4() // how the camera travelled, in its own space, times the strength; w: nearer than this stays sharp
    this.lens = new Lens(this.mix, this.scene.texture)
    const made = (name, defines) => quad({
      name, screen: true, defines,
      uniforms: this.final?.uniforms || { ...this.mix.uniforms, tScene: { value: this.scene.texture }, tGlow: { value: null }, tTable: { value: grade.texture }, uGlow: { value: 1 }, uVignette: { value: 0.22 }, uHurt: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uTone: { value: new THREE.Vector4(1, 1.1, 0, 0) }, tBend: { value: null }, uBend: { value: 0 }, uMove: { value: this.move }, tSoft: { value: this.lens.result }, uFocus: { value: this.lens.at } },
      fragment: `uniform sampler2D tScene, tGlow; uniform mediump sampler3D tTable; uniform float uGlow, uVignette, uHurt; uniform vec3 uLight; uniform vec4 uTone, uMove, uFocus; uniform sampler2D tBend, tSoft; uniform float uBend;` + this.mix.glsl + TONE + chunks.noise + BLUR + `
        void main() {
          vec2 at = vUv;
          if ( uBend > 0.0 ) at += texture2D( tBend, vUv ).rg / vec2( textureSize( tScene, 0 ) );
          vec3 c = texture2D( tScene, at ).rgb;
          #ifdef MOTION
            // the way this spot came while the shutter was open. What is nearer than uMove.w travels along: the player's car.
            float far = viewZ( nvDepth, at ); vec3 p = viewRay( at ) * far, was = p + uMove.xyz;
            float k = smoothstep( uMove.w, uMove.w * 1.8, far ) * step( 0.5, -was.z );
            vec2 way = ( ( was.xy * nvLens.xy / max( -was.z, 0.5 ) ) * 0.5 + 0.5 - at ) * k; way *= min( 1.0, 0.035 / max( length( way ), 1e-5 ) );
            if ( dot( way, way ) > 4e-7 ) {
              float n = 1.0, grain = grainAt( gl_FragCoord.xy );
              for ( int i = 0; i < 4; i ++ ) {
                vec2 q = at + way * ( ( float( i ) + grain ) / 4.0 - 0.5 );
                float w = step( uMove.w, textureLod( nvSolid, q, 0.0 ).r );
                c += textureLod( tScene, q, 0.0 ).rgb * w; n += w;
              }
              c /= n;
            }
          #endif
          c = mixLayers( at, c );
          #ifdef FOCUS
            c = mix( c, texture2D( tSoft, at ).rgb, smoothstep( 0.02, 0.35, nvBlur( viewZ( nvDepth, at ), uFocus ) ) );
          #endif
          c += texture2D( tGlow, at ).rgb * uGlow;
          vec2 d = vUv - 0.5; float v = dot( d, d ), l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
          c = mix( c, vec3( l * 1.4, l * 0.15, l * 0.1 ), uHurt * smoothstep( 0.05, 0.5, v ) );
          c = max( c * uLight * ( 1.0 - uVignette * smoothstep( 0.12, 0.6, v ) ), 1e-6 );
          c = 0.18 * pow( c / 0.18, vec3( uTone.x ) );
          l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
          float high = max( c.r, max( c.g, c.b ) ), low = min( c.r, min( c.g, c.b ) );
          float pure = ( high - low ) / high;
          // more for pale colours, a little less for the purest: those would run into the edge of what a screen can show
          c = max( mix( vec3( l ), c, uTone.y * ( 1.0 + uTone.z * ( 1.0 - pure ) ) * ( 1.0 - uTone.w * pure * pure ) ), 0.0 );
          c = nvFilm( c );
          c = mix( c * 12.92, 1.055 * pow( max( c, 1e-6 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
          c = texture( tTable, c * ( 15.0 / 16.0 ) + 0.5 / 16.0 ).rgb;
          gl_FragColor = vec4( c + ( grainAt( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 );
        }`,
    })
    this.final = made('last')
    this.finalMotion = made('last-motion', { MOTION: 1 })
    this.finalFocus = made('last-focus', { FOCUS: 1 })
    this.final.uniforms.tGlow.value = this.bloom.result
    effects.add('motion', { level: 1, cost: 0.4, post: true })
    effects.add('focus', { level: 1, cost: 0, post: true, keep: true }) // staged moments only: nobody is playing then
  }

  // the last finished picture before colours and glow, as long as the next one is still being drawn
  get last() { return this.scene.texture }
  // world to that picture's screen (clip space), and what stood in it at half size, in metres: see solidDepth
  get lastView() { return uniforms.nvWas.value }
  // four kinds of soft noise, repeating, made by the sky
  get noise() { return this.nv.noise }

  dispose() {
    for (const l of [...this.layers]) l.remove()
    for (const t of [this.scene, this.solid, this.mix.air, this.bend, ...this.bloom.targets]) t?.dispose()
    this.scene.depthTexture.dispose()
    this.lens.dispose(); this.behind.dispose(); this.mix.none.dispose()
    for (const q of [this.halve, this.mix.over, this.mix.add, this.bloom.first, this.bloom.down, this.bloom.up, this.final, this.finalMotion, this.finalFocus]) q.dispose()
    uniforms.nvDepth.value = null; uniforms.nvSolid.value = CLEAR
  }

  // Half-size distance of what stood in the last finished picture, for particles that fade where they touch something.
  // Asking for it switches it on. In the shader use chunks.solid.
  get solidDepth() { this.wantSolid = true; return this.solid.texture }

  layer({ name, order = 0, scale = 0.5, blend = 'over', draw, level = 1, cost = 0.5, keep = false, format = null, rest = null }) {
    if (!this.effects.list.has(name)) this.effects.add(name, { level, cost, post: true, keep })
    const l = { name, order, scale, blend, draw, on: true, target: null, size: new THREE.Vector2(), format, rest, idle: 0, remove: () => { const i = this.layers.indexOf(l); if (i >= 0) this.layers.splice(i, 1); l.target?.dispose(); l.target = null } }
    this.layers.push(l)
    this.layers.sort((a, b) => a.order - b.order)
    return l
  }

  setSize(w, h) {
    if (this.scene.width === w && this.scene.height === h) return
    this.scene.setSize(w, h)
    this.solid.setSize(w >> 1 || 1, h >> 1 || 1)
    this.mix.air.setSize(w >> 1 || 1, h >> 1 || 1)
    this.bend?.setSize(w >> 1 || 1, h >> 1 || 1)
    this.lens?.setSize(w, h)
    this.bloom.setSize(w, h)
  }

  render(scene, camera, dt, hurt) {
    const r = this.r, U = uniforms, P = camera.projectionMatrix.elements, x = this.ctx
    U.nvTime.value = x.time = (x.time + dt) % 3600
    r.setRenderTarget(this.scene)
    r.render(scene, camera)
    this.behind.capture(camera)
    U.nvLens.value.set(P[0], P[5], camera.near, camera.far); U.nvEye.value.copy(camera.matrixWorld)
    x.camera = camera
    this.shown.length = 0
    for (const l of this.layers) if (l.on && this.effects.has(l.name)) this.shown.push(l)
    if (this.shown.length || this.wantSolid) {
      this.halve.uniforms.uHalf.value.set(this.scene.width / this.solid.width, this.scene.height / this.solid.height)
      r.setRenderTarget(this.solid); this.halve.render(r)
    }
    U.nvWas.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this._tidy()
    let bent = 0
    for (const l of this.shown) if (l.blend === 'distort') this._bend(l, bent++); else this._draw(l)
    if (bent) this.shown = this.shown.filter((l) => l.blend !== 'distort')
    this.mix.lay(r, this.shown)
    const sharp = this.lens.update(dt, this.effects.has('focus')), moving = sharp && this._travel(camera, dt)
    if (!sharp) this.lens.draw(r)
    const u = this.final.uniforms, g = this.grade, n = g.now, glow = this.glow > 0 && this.bloom.enabled && this.effects.has('bloom')
    if (glow) { this.bloom.draw(r, this.scene.texture); this._dark = 0 } else if (++this._dark === REST) for (const t of this.bloom.targets) t.dispose()
    u.uGlow.value = glow ? this.bloom.strength * this.glow : 0
    u.uHurt.value = hurt; u.uVignette.value = this.vignette
    u.uLight.value.copy(g.balance).multiplyScalar(r.toneMappingExposure * n.exposure)
    u.uTone.value.set(n.contrast, n.saturation, n.vibrance, 0.2 * Math.min(1, g._film))
    u.tBend.value = bent ? this.bend.texture : this.mix.none; u.uBend.value = bent
    r.setRenderTarget(null)
    ;(sharp ? moving ? this.finalMotion : this.final : this.finalFocus).render(r)
  }

  // Blur from travelling only, not from looking round, and only when fast: from 65 km/h, full at 130
  _travel(camera, dt) {
    const e = camera.matrixWorld.elements, x = _m.set(e[12], e[13], e[14]), was = this._at ??= x.clone(), v = this._speed ??= new THREE.Vector3()
    x.sub(was).divideScalar(Math.max(dt, 0.001)); was.set(e[12], e[13], e[14])
    if (x.lengthSq() > 40000) { v.set(0, 0, 0); return false } // a cut
    v.lerp(x, Math.min(1, dt * 12))
    const s = v.length(), k = this.motion * THREE.MathUtils.smoothstep(s, 18, 36)
    if (k < 0.02 || !this.effects.has('motion')) return false
    const m = this.move, t = k * 0.6 / 60
    m.set((v.x * e[0] + v.y * e[1] + v.z * e[2]) * t, (v.x * e[4] + v.y * e[5] + v.z * e[6]) * t, (v.x * e[8] + v.y * e[9] + v.z * e[10]) * t, this.hold)
    return true
  }

  // Layers that bend what stands behind them share one picture and add up: red and green are the shift in pixels
  _bend(l, n) {
    const r = this.r, x = this.ctx, B = this.bend ??= new THREE.WebGLRenderTarget(this.solid.width, this.solid.height, { type: THREE.HalfFloatType, depthBuffer: false })
    r.setRenderTarget(B)
    if (!n) { r.getClearColor(_c); const a = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(_c, a) }
    x.size = l.size.set(B.width, B.height); x.target = B
    const auto = r.autoClear
    r.autoClear = false; l.draw(r, x); r.autoClear = auto
  }

  // a buffer nobody has drawn into for some seconds goes; it is made again at the next use
  _tidy() {
    let bent = false
    for (const l of this.layers) {
      if (l.on && this.effects.has(l.name)) { l.idle = 0; if (l.blend === 'distort') bent = true } else if (++l.idle === REST) { l.target?.dispose(); l.target = null; l.rest?.() }
    }
    if (bent) this._still = 0; else if (this.bend && ++this._still >= REST) { this.bend.dispose(); this.bend = null }
  }

  _draw(l) {
    const r = this.r, x = this.ctx, w = Math.max(1, Math.round(this.scene.width * l.scale)), h = Math.max(1, Math.round(this.scene.height * l.scale))
    l.target ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...l.format })
    if (l.target.width !== w || l.target.height !== h) l.target.setSize(w, h)
    r.setRenderTarget(l.target)
    r.getClearColor(_c); const a = r.getClearAlpha()
    r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(_c, a)
    x.size = l.size.set(w, h); x.target = l.target
    const auto = r.autoClear
    r.autoClear = false
    l.draw(r, x)
    r.autoClear = auto
  }

  // shaders of all passes, before play: the ones onto the screen are other programs than the ones into a buffer
  compile(camera) {
    const r = this.r, box = new THREE.Group()
    for (const screen of [false, true]) {
      for (const q of quads) if (q.screen === screen) box.add(q.mesh)
      r.setRenderTarget(screen ? null : this.solid)
      r.compile(box, camera)
      box.clear()
    }
  }
}
const REST = 300 // pictures
const _c = new THREE.Color(), _m = new THREE.Vector3()
// what particles read where there is no depth picture (low): nothing near
const CLEAR = new THREE.DataTexture(new Float32Array([10000]), 1, 1, THREE.RedFormat, THREE.FloatType)
CLEAR.needsUpdate = true
