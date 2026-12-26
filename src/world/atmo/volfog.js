// Fog that lies somewhere: over the sea and in low streets in the morning, in drifting banks, thick in mist, dark scud
// in a storm, and tinted by the street lamps at night. It is walked through along every view ray in a few stretches;
// how much of the thin layer lies in a stretch is worked out exactly, so few are enough. Where it runs, the materials
// leave the ground fog to it (AIR[21], atmo/haze.js), so nothing is counted twice; their haze stays.
// The walk is done over a quarter-size picture (half size on high) with a start that differs per pixel and per picture;
// the last pictures, moved to where the camera is now, make up for the few steps. Then it is brought to the size of the
// layer by the distances of the shared half-size depth, so it does not run over edges.
// On high the stretches also ask the shadow maps whether the sun reaches them: shafts from every side.
import * as THREE from 'three'
import { WORLD_FX } from '../World.js'
import { AIR, HAZE_GLSL } from './haze.js'

export class VolFog {
  constructor(sky, nv, deep) {
    this.sky = sky; this.nv = nv; this.deep = deep
    this.level = 0
    this.noise = new THREE.Vector4()   // how far two layers of the pattern have drifted
    const u = this.uniforms = {
      nvAir: { value: AIR }, uNoise: { value: sky.noise }, uNvLamps: WORLD_FX.uNvLamps, uNvRect: WORLD_FX.uNvRect, uShore: sky.atmo.uShore,
      uDrift: { value: this.noise }, uLow: { value: new THREE.Vector4() }, // per metre: everywhere, over the sea; height it thins over; how patchy
      uThin: { value: 0 }, uLampOn: { value: 0 }, uSun: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uShafts: { value: 0 }, uWall: { value: new THREE.Vector2(140, 520) }, uTurn: { value: 0 },
      uNvDark: WORLD_FX.uNvDark,
    }
    if (deep) Object.assign(u, { tNear: { value: null }, tFar: { value: null }, uToNear: { value: new THREE.Matrix4() }, uToFar: { value: new THREE.Matrix4() } })
    const steps = deep ? 10 : 4, less = this.less = deep ? 1 : 2
    // spot: the pixel of the half-size depth that a pixel of the small picture stands for; by turns a near and a far one
    // seen: the same for comparing; what the wall of the weather hides has no edges any more
    const spots = `uniform highp sampler2D nvSolid; uniform vec2 uWall;
      float seen( float z ) { return min( z, uWall.y * 0.72 ); }
      ivec2 spot( ivec2 p ) { return min( p * ${less}${deep ? '' : ' + ivec2( ( p.x + p.y ) & 1, 0 )'}, textureSize( nvSolid, 0 ) - 1 ); }
      float solidAt( ivec2 p ) { return max( texelFetch( nvSolid, spot( p ), 0 ).r, 0.05 ); }
      vec2 spotUv( ivec2 p ) { return ( vec2( spot( p ) ) + 0.5 ) / vec2( textureSize( nvSolid, 0 ) ); }
`
    this.march = nv.quad({
      name: 'ground-fog', uniforms: u,
      fragment: nv.chunks.depth + nv.chunks.noise + spots + `
        ${HAZE_GLSL}
        uniform sampler2D uNoise, uNvLamps, uShore; uniform vec4 uNvRect, uDrift, uLow, uNvDark; uniform vec3 uSun, uLit; uniform float uThin, uLampOn, uShafts, uTurn;
        ${deep ? `uniform highp sampler2DShadow tNear, tFar; uniform highp mat4 uToNear, uToFar;
        float sunAt( vec3 p ) {
          vec3 q = ( uToNear * vec4( p, 1.0 ) ).xyz; vec2 e = abs( q.xy - 0.5 );
          if ( max( e.x, e.y ) < 0.48 ) return texture( tNear, vec3( q.xy, q.z - 0.0006 ) );
          q = ( uToFar * vec4( p, 1.0 ) ).xyz; e = abs( q.xy - 0.5 );
          return max( e.x, e.y ) < 0.49 ? texture( tFar, vec3( q.xy, q.z - 0.001 ) ) : 1.0;
        }` : ''}
        void main() {
          ivec2 at = ivec2( gl_FragCoord.xy ); float z = solidAt( at ); vec3 ray = ( nvEye * vec4( viewRay( spotUv( at ) ), 0.0 ) ).xyz; float slope = length( ray );
          vec3 d = ray / slope; float len = min( z * slope, uWall.y ); len = mix( len, uWall.y, smoothstep( 0.5, 0.75, len / uWall.y ) ); // what is nearly gone in the wall gets the light of the wall
          float was = 0.0, grain = fract( grainAt( gl_FragCoord.xy ) + uTurn );
          vec3 light = vec3( 0.0 ), eye = nvEye[ 3 ].xyz; float left = 1.0, shaft = 0.0;
          float toSun = max( dot( d, nvAir[ 0 ].xyz ), 0.0 ), ahead = 0.25 + 0.75 * toSun * toSun + 1.6 * pow( toSun, 12.0 );
          vec3 body = nvAirColor( d ), own = uLit + uSun * ahead;
          for ( int i = 0; i < ${steps}; i ++ ) {
            float k = ( float( i ) + 0.6 + 0.4 * grain ) / ${steps}.0, to = i == ${steps - 1} ? len : len * k * k, by = to - was;
            vec3 a = eye + d * was, p = eye + d * ( was + by * 0.5 ); was = to;
            vec2 uv = ( p.xz - uNvRect.xy ) * uNvRect.zw; vec4 lamp = uLampOn > 0.01 ? texture2D( uNvLamps, uv ) : vec4( 0.0 );
            vec2 land = texture2D( uShore, uv ).rg;
            if ( max( abs( uv.x - 0.5 ), abs( uv.y - 0.5 ) ) > 0.499 ) { land = vec2( 1.0, 0.0 ); lamp.r = 0.0; }
            float sea = land.r, foot = land.g * 63.75;
            float n = uLow.x + uLow.y < 0.0004 ? 0.5 : texture2D( uNoise, p.xz * 0.0042 + uDrift.xy ).r * 0.65 + texture2D( uNoise, p.xz * 0.017 + uDrift.zw + p.y * 0.01 ).g * 0.35;
            float here = mix( uLow.x, uLow.y, smoothstep( 0.0, 0.4, sea ) ) * mix( 1.0, smoothstep( 0.3, 0.85, n ) * 2.2, uLow.w );
            // how much of it lies in this stretch; under the ground it counts as lying on it
            float up = a.y - foot, dip = d.y * by, lay = here * nvLayer( up, max( up, 0.0 ) + dip < 0.0 ? -max( up, 0.0 ) : dip, by, uLow.z );
            float thin = uThin * by * exp( -max( p.y - foot, 0.0 ) / 30.0 ), take = 1.0 - exp( -lay );
            vec3 glow = own;
            ${deep ? 'float sun = sunAt( eye + d * ( was - by * ( 1.0 - grain ) ) ); shaft += left * thin * sun * step( was, 420.0 ); glow = uLit + uSun * ahead * ( 0.25 + 0.75 * sun );' : ''}
            if ( uLampOn > 0.01 && lamp.r > 0.004 ) {
              float h = p.y - ( lamp.g * 63.75 - 8.0 ), on = uLampOn * ( 1.0 - uNvDark.w * step( distance( p.xz, uNvDark.xy ), uNvDark.z * 0.93 ) );
              vec3 tint = mix( vec3( 1.0, 0.56, 0.24 ), vec3( 0.8, 0.9, 1.0 ), lamp.b );
              light += left * tint * lamp.r * on * smoothstep( -1.0, 2.0, h ) * exp( -max( h - 5.0, 0.0 ) * 0.35 ) * ( 1.0 - smoothstep( uWall.x, uWall.y, was ) ) * ( take * 1.3 + ( 1.0 - exp( -thin ) ) * 2.4 );
            }
            light += left * take * ( body * 0.9 + glow );
            left *= 1.0 - take;
          }
          ${deep ? 'light += uSun * shaft * uShafts * ( 0.12 + 0.6 * toSun * toSun + 2.6 * pow( toSun, 10.0 ) );' : ''}
          // a broken number would stay in the pictures that are kept
          gl_FragColor = light.r + light.g + light.b + left < 1e4 ? vec4( light, 1.0 - left ) : vec4( 0.0 );
        }`,
    })
    this.before = new THREE.Matrix4()
    this.blend = nv.quad({
      name: 'ground-fog-blend', uniforms: { tNow: { value: null }, tPast: { value: null }, uBefore: { value: this.before }, uKeep: { value: 0 }, uWall: u.uWall },
      fragment: nv.chunks.depth + spots + `uniform sampler2D tNow, tPast; uniform highp mat4 uBefore; uniform float uKeep;
        void main() {
          ivec2 p = ivec2( gl_FragCoord.xy ), end = textureSize( tNow, 0 ) - 1; float far = solidAt( p ), z = seen( far );
          vec4 mid = texelFetch( tNow, p, 0 ), now = mid, low = mid, high = mid;
          // neighbours at another distance do not count
          for ( int i = 0; i < 4; i ++ ) {
            ivec2 q = clamp( p + ivec2( i & 1, i >> 1 ) * 2 - 1, ivec2( 0 ), end );
            vec4 c = mix( mid, texelFetch( tNow, q, 0 ), 1.0 - smoothstep( 0.05, 0.3, abs( seen( solidAt( q ) ) - z ) / z ) );
            now += c; low = min( low, c ); high = max( high, c );
          }
          now *= 0.2;
          vec3 there = nvEye[ 3 ].xyz + ( nvEye * vec4( viewRay( spotUv( p ) ), 0.0 ) ).xyz * min( far, uWall.y ) * 0.6;
          highp vec4 h = uBefore * vec4( there, 1.0 ); vec2 uv = h.xy / max( h.w, 0.01 ) * 0.5 + 0.5, out2 = abs( uv - 0.5 );
          // what was seen there may since have come into view or gone: it has to fit what is there now
          vec4 room = ( high - low ) * 0.25, past = clamp( texture2D( tPast, uv ), low - room, high + room );
          gl_FragColor = mix( now, past, h.w > 0.1 && max( out2.x, out2.y ) < 0.5 ? uKeep : 0.0 );
        }`,
    })
    this.join = nv.quad({
      name: 'ground-fog-join', uniforms: { tFrom: { value: null }, uWall: u.uWall },
      fragment: spots + (deep ? `uniform sampler2D tFrom; void main() { gl_FragColor = texture2D( tFrom, vUv ); }` : `uniform sampler2D tFrom;
        void main() {
          // smooth between the four pixels round this one, or, over an edge, the one whose distance fits best
          ivec2 size = textureSize( tFrom, 0 ), far = textureSize( nvSolid, 0 ) - 1, b = ivec2( floor( gl_FragCoord.xy * 0.5 - 0.5 ) ), c[ 4 ];
          float z = seen( textureLod( nvSolid, vUv, 0.0 ).r ); vec4 d; vec2 uv = gl_FragCoord.xy * 0.5 / vec2( size );
          for ( int i = 0; i < 4; i ++ ) { c[ i ] = clamp( b + ivec2( i & 1, i >> 1 ), ivec2( 0 ), size - 1 ); d[ i ] = abs( seen( texelFetch( nvSolid, min( c[ i ] * 2 + ivec2( ( c[ i ].x + c[ i ].y ) & 1, 0 ), far ), 0 ).r ) - z ); }
          if ( max( max( d.x, d.y ), max( d.z, d.w ) ) > 0.08 * z ) {
            float m = min( min( d.x, d.y ), min( d.z, d.w ) );
            uv = ( vec2( m == d.x ? c[ 0 ] : m == d.y ? c[ 1 ] : m == d.z ? c[ 2 ] : c[ 3 ] ) + 0.5 ) / vec2( size );
          }
          gl_FragColor = texture2D( tFrom, uv );
        }`),
    })
    const make = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.raw = make(); this.now = make(); this.past = make()
    this.eye = new THREE.Vector3(); this.turn = 0; this.dt = 0.016
    this.fresh = true // nothing kept from earlier pictures
    this.layer = nv.layer({ name: 'volfog', order: 10, scale: 0.5, blend: 'over', level: 2 /* high only: medium keeps the haze in the materials */, cost: 0.6, draw: (r, x) => this._draw(r, x) })
    this.layer.on = false
  }

  update(dt) {
    const S = this.sky, A = S.atmo, w = S.wx, u = this.uniforms, runs = !S.indoor && this.nv.effects.has('volfog')
    const f = w.wind, k = dt * 0.0042, N = this.noise
    N.x = (N.x - f.x * k * 0.55) % 1; N.y = (N.y - f.y * k * 0.55) % 1; N.z = (N.z - f.x * k * 3) % 1; N.w = (N.w - f.y * k * 3) % 1
    // lamps light even thin air, the damper the more
    const lamps = S.lights * (0.35 + 0.65 * S.night), thin = 0.0011 + w.mist * 0.006 + w.rain * 0.0032 + w.storm * 0.001
    // sunlight in the air shows when the sun is low or the air is damp or hot, not at a clear noon
    const damp = Math.max(ramp(0.55, 0.25, S.sunPos.y), w.mist, w.rain, w.heat * 0.6)
    const shafts = this.deep ? above(Math.min(1, S.sun.intensity) * (1 - w.dark) * damp, 0.05) : 0, lamp = above(lamps, 0.03)
    // The materials hand the ground fog over a little at a time, and take it back before the walk stops, so neither
    // shows. Switched off by the player or the governor, they have all of it at once.
    const need = runs && (A.low > (A.share < 1 ? 0.0002 : 0.0004) || lamp > 0 || shafts > 0), want = need ? 0 : 1
    A.share = runs ? A.share + Math.sign(want - A.share) * Math.min(Math.abs(want - A.share), dt * 1.5) : 1
    this.layer.on = runs && (need || (A.share < 1 && A.low > 0))
    if (!this.layer.on) { this.fresh = true; return }
    this.dt = dt
    const m = 1 - A.share
    u.uLow.value.set(A.low * (0.75 + 0.25 * w.mist) * m, A.low * mix(2.2, 1.1, w.mist) * m, A.lowFall * (1 + w.storm), 0.8 - 0.45 * w.mist)
    u.uThin.value = thin; u.uLampOn.value = lamp
    u.uSun.value.copy(A.uSunColor.value).multiplyScalar(0.16)
    u.uLit.value.copy(S.hemi.color).multiplyScalar(0.05 * S.hemi.intensity * (1 - 0.6 * w.storm))
    u.uWall.value.set(S.scene.fog.near, S.scene.fog.far)
    u.uShafts.value = shafts * (this.deep ? 2.2 : 0)
  }

  _draw(r, x) {
    if (this.deep && !this._shade()) return
    const w = Math.max(2, Math.ceil(x.size.x / this.less)), h = Math.max(2, Math.ceil(x.size.y / this.less)), cam = x.camera, b = this.blend.uniforms
    if (this.raw.width !== w || this.raw.height !== h) { this.raw.setSize(w, h); this.now.setSize(w, h); this.past.setSize(w, h); this.fresh = true }
    if (this.eye.distanceToSquared(_p.setFromMatrixPosition(cam.matrixWorld)) > 400) this.fresh = true // set down elsewhere
    this.eye.copy(_p)
    this.uniforms.uTurn.value = this.turn = (this.turn + 0.618034) % 1
    r.setRenderTarget(this.raw); this.march.render(r)
    const t = this.past; this.past = this.now; this.now = t
    b.tNow.value = this.raw.texture; b.tPast.value = this.past.texture
    b.uKeep.value = this.fresh ? 0 : Math.min(0.94, Math.max(0.6, Math.pow(0.9, this.dt * 60)))
    r.setRenderTarget(this.now); this.blend.render(r)
    this.before.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fresh = false
    this.join.uniforms.tFrom.value = this.now.texture
    r.setRenderTarget(x.target); this.join.render(r)
  }

  dispose() { this.layer.remove(); for (const x of [this.raw, this.now, this.past, this.march, this.blend, this.join]) x.dispose() }

  // the second and the last shadow map
  _shade() {
    const s = this.nv.shadows, u = this.uniforms, n = s?.used || 0
    if (!n) return false
    const a = s.maps[Math.min(1, n - 1)], b = s.maps[n - 1]
    u.tNear.value = a.target.depthTexture; u.tFar.value = b.target.depthTexture; u.uToNear.value.copy(a.M); u.uToFar.value.copy(b.M)
    return true
  }
}
const _p = new THREE.Vector3()
const mix = (a, b, t) => a + (b - a) * t
const ramp = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const above = (x, from) => Math.max(0, x - from) / (1 - from) // starts at nothing, not at a threshold
