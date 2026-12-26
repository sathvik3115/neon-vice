// What the city is made of. LAYERS (tools/map/materials.mjs) gives every texture layer a letter; this table says how
// each of those materials answers light. The rest is made here in code: small tiling detail maps, the light of the neon
// signs, and a flat picture of the sky that shiny things can look up with a single read.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { LAYERS } from './layers.js'
import { SIGNS } from './signs.js'

// rough: 0 mirror to 1 chalk. f0: how much it reflects head on (plain matter 0.04). bump: strength of the fine relief.
// map: which detail map. size: metres one tile of it covers. vary: how much tone and wear change over the city.
// streak: rain has run down it. weave: laid over itself at another size to hide the repeat (small letters only).
export const CLASSES = [
  /* A plaster  */ { rough: 0.86, f0: 0.04, bump: 0.4, map: 0, size: 2.6, vary: 0.45, streak: 0.38 },
  /* B asphalt  */ { rough: 0.8, f0: 0.045, bump: 0.5, map: 1, size: 1.25, vary: 1, streak: 0 },
  /* C concrete */ { rough: 0.82, f0: 0.04, bump: 0.5, map: 2, size: 2.4, vary: 0.8, streak: 0.6 },
  /* D grass    */ { rough: 0.92, f0: 0.025, bump: 1, map: 3, size: 1.5, vary: 1, streak: 0 },
  /* E sand     */ { rough: 0.94, f0: 0.03, bump: 0.45, map: 4, size: 2.3, vary: 0.45, streak: 0 },
  /* F dirt     */ { rough: 0.95, f0: 0.03, bump: 1, map: 4, size: 1.8, vary: 1, streak: 0 },
  /* G metal    */ { rough: 0.42, f0: 0.1, bump: 0.35, map: 5, size: 2.8, vary: 0.5, streak: 0.7 },
  /* H wood     */ { rough: 0.74, f0: 0.04, bump: 0.6, map: 6, size: 1.6, vary: 0.5, streak: 0.4 },
  /* I brick    */ { rough: 0.88, f0: 0.04, bump: 0.7, map: 2, size: 1.7, vary: 0.6, streak: 0.4 },
  /* J tile     */ { rough: 0.28, f0: 0.045, bump: 0.12, map: 7, size: 3, vary: 0.3, streak: 0 },
  /* K chrome   */ { rough: 0.2, f0: 0.5, bump: 0.15, map: 5, size: 3.4, vary: 0.2, streak: 0.2 },
  /* L cloth    */ { rough: 0.95, f0: 0.03, bump: 0.4, map: 0, size: 0.8, vary: 0.3, streak: 0.2 },
  /* M glass    */ { rough: 0.3, f0: 0.05, bump: 0.05, map: 7, size: 4, vary: 0.2, streak: 0.2 },
  /* N roof     */ { rough: 0.9, f0: 0.04, bump: 0.8, map: 2, size: 1.9, vary: 0.8, streak: 0.2 },
  /* O plant    */ { rough: 0.62, f0: 0.035, bump: 0.3, map: 3, size: 1.2, vary: 0.4, streak: 0 },
  /* P water    */ { rough: 0.1, f0: 0.03, bump: 0, map: 7, size: 4, vary: 0, streak: 0 },
]
export const PLANT = 14

const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)))
// two more rows per sheet in the layer map: [rough, f0, bump, map and class] and [1 / size, weave, vary, streak]
export function materialRows(px, W, from, count) {
  for (let s = 0; s < count; s++) for (let i = 0; i < W; i++) {
    const code = LAYERS[s]?.charCodeAt(i) || 65, weave = code >= 97, k = (weave ? code - 97 : code - 65), c = CLASSES[k] || CLASSES[0], a = ((from + s * 2) * W + i) * 4, b = a + W * 4
    px[a] = byte(c.rough); px[a + 1] = byte(c.f0); px[a + 2] = byte(c.bump); px[a + 3] = k * 16 + c.map
    px[b] = byte(1 / c.size / 2); px[b + 1] = weave ? 255 : 0; px[b + 2] = byte(c.vary); px[b + 3] = byte(c.streak)
  }
}

const quadVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'

// Eight tiles drawn by the graphics card itself in one go each: slope in red and green, height in blue, polish in alpha.
const DETAIL_FRAG = `
precision highp float;
uniform float uKind;
varying vec2 vUv;
vec2 h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.103, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
float h1( vec2 p ) { return h2( p ).x; }
float vn( vec2 p, float n ) { p *= n; vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h1( mod( i, n ) ), h1( mod( i + vec2( 1, 0 ), n ) ), f.x ), mix( h1( mod( i + vec2( 0, 1 ), n ) ), h1( mod( i + vec2( 1, 1 ), n ) ), f.x ), f.y ); }
float fb( vec2 p, float n ) { return vn( p, n ) * 0.5 + vn( p + 0.37, n * 2.0 ) * 0.27 + vn( p + 0.71, n * 4.0 ) * 0.15 + vn( p + 0.13, n * 8.0 ) * 0.08; }
// nearest and second nearest point of a scattered grid that closes on itself
vec3 cells( vec2 p, float n ) { p *= n; vec2 i = floor( p ), f = fract( p ); float a = 9.0, b = 9.0, id = 0.0;
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) { vec2 g = vec2( x, y ), c = mod( i + g, n ), o = h2( c + 3.0 ), d = g + o - f; float l = dot( d, d ); if ( l < a ) { b = a; a = l; id = h1( c + 9.0 ); } else if ( l < b ) b = l; }
  return vec3( sqrt( a ), sqrt( b ), id ); }
float crack( vec2 p, float n ) { p += ( vec2( vn( p, 9.0 ), vn( p + 0.5, 9.0 ) ) - 0.5 ) * 0.09; p = fract( p ); vec3 c = cells( p, n ); return smoothstep( 0.0, 0.035, c.y - c.x ); }
vec2 tile( vec2 p ) { // height, polish
  if ( uKind < 0.5 ) return vec2( fb( p, 16.0 ) * 0.7 + vn( p, 64.0 ) * 0.3, 0.45 + fb( p, 4.0 ) * 0.2 );
  if ( uKind < 1.5 ) { vec3 c = cells( p, 44.0 ), d = cells( p + 0.21, 90.0 ); float st = smoothstep( 0.62, 0.12, c.x ) * ( 0.45 + 0.55 * c.z ), sm = smoothstep( 0.6, 0.1, d.x ) * d.z; float k = crack( p, 3.0 );
    return vec2( ( max( st, sm * 0.7 ) * 0.62 + fb( p, 8.0 ) * 0.3 ) * mix( 0.45, 1.0, k ), 0.4 + 0.28 * c.z * st + 0.2 * fb( p, 4.0 ) ); }
  if ( uKind < 2.5 ) { vec3 c = cells( p, 22.0 ); float pit = smoothstep( 0.02, 0.13, c.x + step( 0.22, c.z ) ); return vec2( ( 0.45 + fb( p, 12.0 ) * 0.35 + vn( p, 80.0 ) * 0.15 ) * mix( 0.88, 1.0, pit ), 0.35 + fb( p, 5.0 ) * 0.4 ); }
  if ( uKind < 3.5 ) { float a = vn( vec2( p.x, p.y ), 20.0 ); vec2 q = p + vec2( a * 0.05, 0.0 ); float bl = vn( fract( vec2( q.x, q.y * 0.25 ) ), 64.0 ) * 0.6 + vn( fract( vec2( q.x * 0.25, q.y ) + 0.3 ), 64.0 ) * 0.4; return vec2( bl * 0.65 + fb( p, 7.0 ) * 0.4, 0.3 + bl * 0.4 ); }
  if ( uKind < 4.5 ) { float w = sin( ( p.y * 9.0 + vn( p, 5.0 ) * 1.6 + vn( p, 11.0 ) * 0.5 ) * 6.28318 ) * 0.5 + 0.5; vec3 c = cells( p, 60.0 ); return vec2( w * 0.28 + fb( p, 10.0 ) * 0.4 + smoothstep( 0.5, 0.1, c.x ) * step( 0.6, c.z ) * 0.35, 0.3 + vn( p, 128.0 ) * 0.4 ); }
  if ( uKind < 5.5 ) { float dent = fb( p, 3.0 ), sc = vn( fract( vec2( p.x * 0.125, p.y ) ), 128.0 ); return vec2( dent * 0.8 + sc * 0.06, 0.35 + fb( p, 6.0 ) * 0.35 + sc * 0.15 ); }
  if ( uKind < 6.5 ) { float g = vn( fract( vec2( p.x + vn( p, 4.0 ) * 0.02, p.y * 0.125 ) ), 64.0 ), k = vn( fract( vec2( p.x, p.y * 0.0625 ) + 0.4 ), 128.0 ); return vec2( g * 0.6 + k * 0.3, 0.35 + g * 0.35 ); }
  return vec2( fb( p, 4.0 ) * 0.5 + 0.25, 0.35 + fb( p, 7.0 ) * 0.35 + step( 0.985, vn( p + 0.6, 90.0 ) ) * 0.2 );
}
void main() {
  float e = 1.0 / 256.0; vec2 c = tile( vUv );
  float x = tile( fract( vUv + vec2( e, 0.0 ) ) ).x - tile( fract( vUv - vec2( e, 0.0 ) ) ).x, y = tile( fract( vUv + vec2( 0.0, e ) ) ).x - tile( fract( vUv - vec2( 0.0, e ) ) ).x;
  gl_FragColor = vec4( clamp( vec2( x, y ) * -1.1 + 0.5, 0.0, 1.0 ), c );
}`

export async function bakeDetail(r) {
  const size = 256, rt = new THREE.WebGLArrayRenderTarget(size, size, 8, { depthBuffer: false }), t = rt.texture, held = r.getRenderTarget()
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  const mat = new THREE.ShaderMaterial({ name: 'nv-detail', uniforms: { uKind: { value: 0 } }, vertexShader: quadVert, fragmentShader: DETAIL_FRAG, depthTest: false, depthWrite: false, toneMapped: false }), quad = new FullScreenQuad(mat)
  t.generateMipmaps = false
  // the shader is built beside the game, not in its way
  r.setRenderTarget(rt, 0)
  const ready = r.compileAsync(quad._mesh, new THREE.OrthographicCamera())
  r.setRenderTarget(held)
  await ready
  const now = r.getRenderTarget()
  for (let i = 0; i < 8; i++) { mat.uniforms.uKind.value = i; r.setRenderTarget(rt, i); quad.render(r) }
  r.setRenderTarget(now)
  // three makes the smaller copies of flat targets only
  const gl = r.getContext()
  r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(t).__webglTexture)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  r.state.unbindTexture()
  mat.dispose(); quad.dispose()
  return rt
}

// The light of all street lamps and neon signs on the city seen from above: colour (as its root, for the dark end),
// alpha the height of the ground it falls on ((y + 8) / 64).
// In small pieces, so that a match can go on meanwhile.
export async function bakeGlow(nav, lamps, LAMP, res = 3) {
  const d = nav.def, w = Math.ceil(d.w * d.res / res), h = Math.ceil(d.h * d.res / res), sum = new Float32Array(w * h * 3), best = new Float32Array(w * h), px = new Uint8Array(w * h * 4), lit = new Set()
  const put = (x, z, ground, R, power, c, fall) => {
    const cx = (x - d.x0) / res - 0.5, cz = (z - d.z0) / res - 0.5
    R /= res
    for (let j = Math.max(0, Math.ceil(cz - R)); j <= Math.min(h - 1, cz + R); j++) for (let i = Math.max(0, Math.ceil(cx - R)); i <= Math.min(w - 1, cx + R); i++) {
      const q = ((i - cx) ** 2 + (j - cz) ** 2) / (R * R)
      if (q >= 1) continue
      const v = power * (1 - q) ** 2 / (1 + q * fall), o = j * w + i, a = Math.max(1, Math.min(255, (ground + 8) * 4))
      // on two levels the stronger light owns the spot
      if (v > best[o]) { if (Math.abs(px[o * 4 + 3] - a) > 12) sum[o * 3] = sum[o * 3 + 1] = sum[o * 3 + 2] = 0; best[o] = v; px[o * 4 + 3] = a } else if (Math.abs(px[o * 4 + 3] - a) > 12) continue
      lit.add(o)
      for (let k = 0; k < 3; k++) sum[o * 3 + k] += c[k] * v
    }
  }
  let t0 = performance.now()
  const rest = async (n) => { if (n % 64 || performance.now() - t0 < 5) return; await new Promise((ok) => setTimeout(ok)); t0 = performance.now() }
  let n = 0
  for (const l of lamps) { await rest(n++); const [R, power, t] = LAMP[l.type]; put(l.x, l.z, l.foot, R, power * 0.52, [1 - 0.14 * t, 0.58 + 0.34 * t, 0.24 + 0.76 * t], 3) }
  for (const [x, y, z, colour, power] of SIGNS) { await rest(n++); const g = nav.heightAt(x, z), foot = g !== null && y - g < 12 ? Math.min(g, y - 2) : y - 4; put(x, z, foot, 7 + power * 11, power * 0.3, [1, 2, 3].map((i) => (parseInt(colour[i], 16) / 15) ** 1.6), 2.5) }
  for (const o of lit) { await rest(n++); for (let k = 0; k < 3; k++) px[o * 4 + k] = Math.min(255, Math.sqrt(sum[o * 3 + k]) * 255) }
  // the height carries on past the edge of the light, or it would dive to zero between two texels
  for (const o of lit) { await rest(n++); for (const e of [o - 1, o + 1, o - w, o + w]) if (e >= 0 && e < best.length && !px[e * 4 + 3]) px[e * 4 + 3] = px[o * 4 + 3] }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null }
  return t
}

// How high the city stands, coarse and soft (24 m a cell, 200 m is 1): the skyline that shows in water and glass.
export function bakeTown(nav, cell = 24) {
  const d = nav.def, n = Math.max(1, Math.round(cell / d.res)), w = Math.ceil(d.w / n), h = Math.ceil(d.h / n), px = new Uint8Array(w * h), k = 255 / 200 / d.yScale, low = d.yBias * 255 / 200
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let top = 0
    for (let z = j * n; z < Math.min(d.h, j * n + n); z += 3) for (let x = i * n; x < Math.min(d.w, i * n + n); x += 3) { const c = z * d.w + x; if (nav.surf[c] !== 255 && nav.h[c] > top) top = nav.h[c] }
    px[j * w + i] = Math.max(0, Math.min(255, top * k - low))
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RedFormat)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

// The upper half of the sky map as one round flat picture with smaller and smaller copies: the direction up is the
// middle, the horizon the rim. Rough things read a small copy. Drawn anew from scene.environment as that changes.
export class SkyPicture {
  constructor(size = 128) {
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.quad = new FullScreenQuad(null)
    this.key = ''
  }
  get texture() { return this.rt.texture }

  _material(env) {
    const cube = !env.isRenderTargetTexture && env.isCubeTexture, high = env.image?.height || 1024
    const key = cube ? 'cube' : env.mapping === THREE.CubeUVReflectionMapping ? 'uv' + high : 'round'
    if (key === this.key) return this.quad.material
    this.key = key
    const mip = Math.log2(high) - 2, defines = key === 'cube' ? { NV_CUBE: 1 } : key === 'round' ? {} : { ENVMAP_TYPE_CUBE_UV: 1, CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(2 ** mip, 112)), CUBEUV_TEXEL_HEIGHT: 1 / high, CUBEUV_MAX_MIP: mip.toFixed(1) }
    this.quad.material?.dispose()
    return this.quad.material = new THREE.ShaderMaterial({
      name: 'nv-sky-picture', defines, uniforms: { tEnv: { value: null } }, vertexShader: quadVert, depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `
        varying vec2 vUv;
        #include <common>
        #ifdef NV_CUBE
          uniform samplerCube tEnv;
        #else
          uniform sampler2D tEnv;
          #include <cube_uv_reflection_fragment>
        #endif
        void main() {
          vec2 q = ( vUv - 0.5 ) / 0.485; float l = min( dot( q, q ), 1.0 ); if ( dot( q, q ) > 1.0 ) q = normalize( q );
          vec3 d = normalize( vec3( 2.0 * q.x, 1.0 - l + 0.004, 2.0 * q.y ) );
          #ifdef NV_CUBE
            vec3 c = textureCube( tEnv, d ).rgb;
          #elif defined( ENVMAP_TYPE_CUBE_UV )
            vec3 c = textureCubeUV( tEnv, d, 0.0 ).rgb;
          #else
            vec3 c = texture2D( tEnv, vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830988 + 0.5 ) ).rgb;
          #endif
          gl_FragColor = vec4( min( c, vec3( 30.0 ) ), 1.0 );
        }`,
    })
  }

  dispose() { this.rt.dispose(); this.quad.material?.dispose(); this.quad.dispose() }

  draw(r, env) {
    const m = this._material(env), held = r.getRenderTarget()
    m.uniforms.tEnv.value = env
    r.setRenderTarget(this.rt)
    this.quad.render(r)
    r.setRenderTarget(held)
  }
}
