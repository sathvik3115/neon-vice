// Shafts of light: where the sky round the sun or the moon shows between houses and trees, it streaks across the air in
// front of them. Two short blurs towards the light over a small picture of that sky; only while the light is near the
// picture and some of the sky round it shows. Close things stay clear, there is little air before them.
import * as THREE from 'three'

const _p = new THREE.Vector3(), _d = new THREE.Vector3()
const TAPS = 7

export class Shafts {
  constructor(sky, nv) {
    this.sky = sky; this.nv = nv
    this.cam = null; this.k = 0
    this.at = new THREE.Vector2()
    this.sizes = new THREE.Vector2(1, 1)
    const at = { value: this.at }, wide = { value: 1.78 }
    this.wide = wide
    this.mask = nv.quad({
      name: 'shafts-sky', uniforms: { tScene: { value: null }, uAt: at, uWide: wide, uTint: { value: sky.sunColor } },
      fragment: `uniform highp sampler2D nvSolid; uniform sampler2D tScene; uniform vec2 uAt; uniform float uWide; uniform vec3 uTint;
        void main() {
          ivec2 p = ivec2( gl_FragCoord.xy ) * 2, end = textureSize( nvSolid, 0 ) - 1; float open = 0.0;
          for ( int i = 0; i < 4; i ++ ) open += smoothstep( 500.0, 1200.0, texelFetch( nvSolid, min( p + ivec2( i & 1, i >> 1 ), end ), 0 ).r ) * 0.25;
          vec2 q = ( vUv - uAt ) * vec2( uWide, 1.0 ); float r = dot( q, q );
          vec3 c = min( texture2D( tScene, vUv ).rgb, vec3( 2.5 ) ); c = mix( c, uTint * max( c.r, max( c.g, c.b ) ), 0.7 );
          gl_FragColor = vec4( c * open * ( exp( -r * 9.0 ) + 0.2 * exp( -r * 1.6 ) ), 1.0 );
        }`,
    })
    const blur = (name, span, fall) => nv.quad({
      name, uniforms: { tFrom: { value: null }, uAt: at },
      fragment: `uniform sampler2D tFrom; uniform vec2 uAt;
        void main() {
          vec2 by = ( uAt - vUv ) * ${(span / TAPS).toFixed(5)}, p = vUv; vec3 sum = vec3( 0.0 ); float w = 1.0, all = 0.0;
          for ( int i = 0; i < ${TAPS}; i ++ ) { sum += texture2D( tFrom, p ).rgb * w; all += w; w *= ${fall.toFixed(2)}; p += by; }
          gl_FragColor = vec4( sum / all, 1.0 );
        }`,
    })
    this.first = blur('shafts-near', 0.9 / TAPS, 1) // fills the gaps between the steps of the second
    this.second = blur('shafts-far', 0.9, 0.86)
    // both blurs are done small; only how much air lies before each thing is worked out finer
    this.last = nv.quad({
      name: 'shafts', uniforms: { tFrom: { value: null }, uPower: { value: 0 }, uAir: { value: 0.01 } },
      fragment: `uniform highp sampler2D nvSolid; uniform sampler2D tFrom; uniform float uPower, uAir;
        void main() {
          float z = textureLod( nvSolid, vUv, 0.0 ).r;
          // over open sky only a hint: that light is already there
          gl_FragColor = vec4( texture2D( tFrom, vUv ).rgb * uPower * ( z > 900.0 ? 0.12 : 1.0 - exp( -z * uAir ) ), 1.0 );
        }`,
    })
    const make = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.a = make(); this.b = make()
    this.layer = nv.layer({ name: 'rays', order: 20, scale: 0.5, blend: 'add', level: 1, cost: 0.6, draw: (r, x) => this._draw(r, x) })
    this.layer.on = false
    this.eye = () => this.cam || nv._eye
    // How much sky shows beside and above the light: 64 spots of the last picture, counted into one pixel that is read
    // back a few pictures later without waiting for it. (Asking "does anything show" would not do: walls have seams.)
    this.open = this.seen = 1; this.wait = 0; this.sync = this.pack = null; this.got = new Uint8Array(4)
    this.one = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
    this.count = nv.quad({
      name: 'shafts-count', uniforms: { uAt: at, uWide: wide, uTurn: { value: 0 } },
      fragment: nv.chunks.depth + `uniform vec2 uAt; uniform float uWide, uTurn;
        void main() {
          float n = 0.0, all = 0.0;
          for ( int i = 0; i < 64; i ++ ) {
            vec2 p = uAt + vec2( ( fract( float( i ) * 0.618034 + uTurn ) - 0.5 ) * 0.6 / uWide, ( float( i ) + uTurn ) / 64.0 * 0.38 - 0.07 );
            if ( p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 ) continue;
            all += 1.0; n += step( 500.0, viewZ( nvDepth, p ) );
          }
          gl_FragColor = vec4( all > 0.0 ? n / all : 1.0 );
        }`,
    })
    this.gl = sky.renderer.getContext()
  }

  update(dt) {
    const S = this.sky, w = S.wx, cam = this.eye(), L = S.byDay ? S.sunPos : S.moonPos
    this.layer.on = false
    if (!this.nv.effects.has('rays')) return
    if (S.indoor || !cam || L.y < -0.03) return
    this.lit = Math.min(1, S.sun.intensity / (S.byDay ? 1.6 : 0.85)) * (1 - Math.max(w.dark, w.mist * 0.8))
    if (this.lit < 0.02 || this._aim(cam, L) < 0.01) return
    this._ask()
    const want = Math.min(1, this.seen / 0.05) // a twentieth is enough for all of it
    this.open += Math.sign(want - this.open) * Math.min(Math.abs(want - this.open), dt * 2.5)
    this.layer.on = this.open > 0
  }

  // where the light is in the picture, and how much of it counts
  _aim(cam, L) {
    this.k = 0
    cam.getWorldDirection(_d)
    const ahead = _d.dot(L)
    if (ahead < 0.05) return 0
    _p.copy(L).multiplyScalar(1000).add(cam.position).project(cam)
    this.at.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5)
    // gone before the light is so far outside that nothing of its sky is left to draw from
    const out = Math.max(Math.abs(_p.x), Math.abs(_p.y)), k = this.lit * ramp(1.9, 1.05, out) * ramp(0.05, 0.3, ahead)
    return this.k = k * (this.sky.byDay ? 1 : 0.35)
  }

  _ask() {
    const gl = this.gl, r = this.sky.renderer
    if (gl.isContextLost()) return
    if (this.sync) {
      const state = gl.clientWaitSync(this.sync, 0, 0)
      if (state === gl.TIMEOUT_EXPIRED) return
      gl.deleteSync(this.sync); this.sync = null
      if (state === gl.WAIT_FAILED) return
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.got); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      this.seen = this.got[0] / 255
    }
    if (--this.wait > 0) return
    this.wait = 6
    const was = r.getRenderTarget(), u = this.count.uniforms.uTurn
    u.value = (u.value + 0.381966) % 1
    r.setRenderTarget(this.one); this.count.render(r)
    if (!this.pack) { this.pack = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ) } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    r.setRenderTarget(was)
  }

  // the graphics card forgot the question
  forget() { this.sync = this.pack = null; this.seen = 1; this.wait = 0 }

  dispose() {
    this.layer.remove()
    for (const x of [this.a, this.b, this.one, this.mask, this.first, this.second, this.last, this.count]) x.dispose()
    if (this.sync) this.gl.deleteSync(this.sync)
    if (this.pack) this.gl.deleteBuffer(this.pack)
    this.forget()
  }

  _draw(r, x) {
    this.cam = x.camera
    this._aim(x.camera, this.sky.byDay ? this.sky.sunPos : this.sky.moonPos)
    const w = Math.max(2, x.size.x >> 1), h = Math.max(2, x.size.y >> 1)
    if (this.a.width !== w || this.a.height !== h) { this.a.setSize(w, h); this.b.setSize(w, h) }
    this.wide.value = x.size.x / x.size.y
    this.mask.uniforms.tScene.value = x.scene
    r.setRenderTarget(this.a); this.mask.render(r)
    this.first.uniforms.tFrom.value = this.a.texture
    r.setRenderTarget(this.b); this.first.render(r)
    this.second.uniforms.tFrom.value = this.b.texture
    r.setRenderTarget(this.a); this.second.render(r)
    const u = this.last.uniforms, W = this.sky.wx
    u.tFrom.value = this.a.texture
    u.uPower.value = this.k * this.open * 0.42
    u.uAir.value = 0.011 + this.sky.atmo.low * 1.2 + W.rain * 0.01 + W.heat * 0.008
    r.setRenderTarget(x.target); this.last.render(r)
  }
}
const ramp = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
