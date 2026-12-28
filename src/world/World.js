import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { BASES, fetchAsset } from '../core/assets.js'
import { Batches, plainBatch } from './Batches.js'
import { patchCity } from './materials/city.js'

export const SURF = { other: 0, road: 1, pave: 2, grass: 3, sand: 4, dirt: 5, water: 6, tarmac: 7 }

const _box = new THREE.Box3()
const _ray = new THREE.Ray()
const _v = new THREE.Vector3()
const _tri = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }

class WorkerPool {
  constructor(n) {
    this.workers = []
    this.pending = new Map()
    this.queue = []
    this.seq = 0
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worldWorker.js', import.meta.url), { type: 'module' })
      w.busy = 0
      w.onmessage = (e) => {
        const { id, ok, result, error } = e.data
        const p = this.pending.get(id)
        this.pending.delete(id)
        w.busy--
        if (p) ok ? p.resolve(result) : p.reject(new Error(error))
        this._pump()
      }
      this.workers.push(w)
    }
  }
  broadcast(type, payload) {
    return Promise.all(this.workers.map(w => new Promise((resolve, reject) => {
      const id = ++this.seq
      this.pending.set(id, { resolve, reject })
      w.busy++
      w.postMessage({ id, type, payload })
    })))
  }
  run(type, payload) {
    return new Promise((resolve, reject) => {
      this.queue.push({ type, payload, resolve, reject })
      this._pump()
    })
  }
  _pump() {
    while (this.queue.length) {
      const w = this.workers.reduce((a, b) => (a.busy <= b.busy ? a : b))
      if (w.busy >= 2) return
      const job = this.queue.shift()
      const id = ++this.seq
      this.pending.set(id, job)
      w.busy++
      w.postMessage({ id, type: job.type, payload: job.payload })
    }
  }
}

// kept for Game.js; the shader takes its night level from WORLD_FX.uNvNight
export const WORLD_GLOW = { value: 0 }

const tex1 = (data, format) => { const t = new THREE.DataTexture(data, 1, 1, format); t.needsUpdate = true; return t }

// Shared by every world material. Sky.js, src/systems/weather.js and src/systems/citylights.js drive these; the
// defaults leave the city dry, calm and dark, so nothing depends on those systems being there.
export const WORLD_FX = {
  uNvTime: { value: 0 },
  uNvNight: { value: 0 }, // 0 to 1: lamps, signs and windows are on
  uNvDark: { value: new THREE.Vector4(0, 0, 1, 0) }, // a block without power: x, z, radius, how dark (weatherEvents.js)
  uNvFx: { value: new THREE.Vector4(0, 0, 1, 1) }, // wetness, rain, share of windows still lit, detail (0 low, 1 full)
  uNvWind: { value: new THREE.Vector2(1.5, 0) }, // m/s along x and z
  uNvHorizon: { value: new THREE.Color(0.6, 0.7, 0.8) },
  uNvZenith: { value: new THREE.Color(0.2, 0.4, 0.8) },
  uNvSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uNvSunCol: { value: new THREE.Color(0, 0, 0) },
  uNvRect: { value: new THREE.Vector4(0, 0, 0, 0) }, // world x, z of the maps below and 1 / size
  uNvCover: { value: tex1(new Float32Array([-100]), THREE.RedFormat) }, // height of the top-most surface: what the rain hits
  uNvLamps: { value: tex1(new Uint8Array([0, 0, 0, 255]), THREE.RGBAFormat) }, // lamplight, ground height, tint
  uNvLayers: { value: tex1(new Uint8Array([0, 0, 0, 0]), THREE.RGBAFormat) }, // per texture layer, see tools/map/layers.mjs
  uNvMasks: { value: tex1(new Uint8Array([0]), THREE.RedFormat) }, // 32 x 32 pane numbers per facade texture
  // from here on for src/world/materials only, set by Surfaces.js there
  uNvDetail: { value: new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1) }, // fine relief, eight kinds
  uNvNoise: { value: tex1(new Uint8Array([128, 128, 128, 128]), THREE.RGBAFormat) }, // the clouds' noise, tiling
  uNvSky: { value: tex1(new Uint8Array([90, 120, 160, 255]), THREE.RGBAFormat) }, // the sky as a round picture
  uNvNeon: { value: tex1(new Uint8Array([0, 0, 0, 0]), THREE.RGBAFormat) }, // light of lamps and signs, height of the ground it falls on
  uNvTown: { value: tex1(new Uint8Array([0]), THREE.RedFormat) }, // height of the skyline / 200, soft
  uNvBulbs: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, // lamps near the eye: place and strength (Bulbs.js)
  uNvBulbC: { value: Array.from({ length: 16 }, () => new THREE.Color()) },
  uNvGust: { value: new THREE.Vector2() }, // how far the wind has carried its gusts
  uNvMirror: { value: tex1(new Uint8Array([0, 0, 0, 255]), THREE.RGBAFormat) },
  uNvMirrorM: { value: new THREE.Matrix4() },
  uNvMirrorK: { value: 0 }, // how much of it the sea shows
  uNvLast: { value: null }, uNvBehind: { value: null }, uNvWas: { value: new THREE.Matrix4() }, uNvSsr: { value: 0 }, // the picture before this one, for wet ground on high
}
WORLD_FX.uNvDetail.value.needsUpdate = true
// level 0: the plain shader below. 1, 2: the one in materials/city.js, in a version for night and one for rain so that a dry
// day does not carry them. Surfaces.js sets these.
export const SURFACE = { level: 0, night: false, wet: false, off: 0 } // off: parts left out, see PARTS in materials/city.js
WORLD_FX.uNvCover.value.type = THREE.FloatType

const FX_VERT_PARS = `
attribute float layer;
uniform highp sampler2D uNvLayers, uNvCover;
uniform float uNvStrip, uNvTime;
uniform vec2 uNvWind;
uniform vec4 uNvRect;
varying float vLayer;
varying vec3 vNvP, vNvN;
flat varying vec4 vNvA;
flat varying vec3 vNvB;`

const FX_VERT = `
vLayer = layer;
vNvA = vec4( 0.0, 0.0, 0.3, 0.0 );
vNvB = vec3( 0.0, 0.5, 0.0 );
if ( uNvStrip >= 0.0 ) {
  ivec2 nvC = ivec2( int( layer + 0.5 ), int( uNvStrip + 0.5 ) * 2 );
  vNvA = texelFetch( uNvLayers, nvC, 0 );
  vNvA.x = floor( vNvA.x * 255.0 + 0.5 );
  vec4 nvD = texelFetch( uNvLayers, nvC + ivec2( 0, 1 ), 0 ) * 255.0;
  // the last one: which wall this is, for its windows. Once per triangle, or walls right on the edge would flicker
  vec3 nvW0 = floor( normal * 4.0 + 0.5 );
  vNvB = vec3( floor( nvD.x + 0.5 ) + floor( nvD.y + 0.5 ) * 256.0, nvD.z / 255.0, floor( dot( normal, position ) * 0.25 + 0.3717 ) + nvW0.x * 7.0 + nvW0.z * 13.0 );
  if ( vNvA.x == 7.0 ) {
    // plants bend with the wind, more the further they are above the ground below them
    float nvUp = clamp( position.y - textureLod( uNvCover, ( position.xz - uNvRect.xy ) * uNvRect.zw, 0.0 ).r, 0.0, 11.0 );
    float nvF = length( uNvWind ) + 1.0;
    vec2 nvW = uNvWind / nvF;
    float nvPh = dot( position.xz, vec2( 0.21, 0.17 ) );
    float nvS = sin( uNvTime * ( 1.1 + nvF * 0.05 ) + nvPh ) * 0.6 + sin( uNvTime * 2.7 + nvPh * 2.3 ) * 0.3;
    float nvFl = sin( uNvTime * ( 5.0 + nvF * 0.25 ) + dot( position, vec3( 2.3, 1.7, 1.9 ) ) );
    transformed.xz += ( nvW * ( 0.35 + nvS ) + vec2( -nvW.y, nvW.x ) * nvFl * 0.3 ) * nvUp * nvF * 0.0032;
    transformed.y += nvFl * nvUp * nvF * 0.0008;
  }
}
vNvP = transformed;
vNvN = normal;`

const FX_FRAG_PARS = `
uniform highp sampler2DArray uArr;
uniform highp sampler2D uNvCover, uNvMasks;
uniform sampler2D uNvLamps;
uniform float uNvTime, uNvNight;
uniform vec2 uNvWind;
uniform vec4 uNvRect, uNvFx, uNvDark;
uniform vec3 uNvHorizon, uNvZenith, uNvSunDir, uNvSunCol;
varying float vLayer;
varying vec3 vNvP, vNvN;
flat varying vec4 vNvA;
flat varying vec3 vNvB;
float nvH( vec2 p ) { p = fract( p * vec2( 0.12334, 0.45621 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y * 7.31 ); }
float nvN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( nvH( i ), nvH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( nvH( i + vec2( 0.0, 1.0 ) ), nvH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
// one expanding ring per cell and beat: slope of the water it leaves behind
vec2 nvRing( vec2 p, float k ) {
  vec2 c = floor( p ); float t = uNvTime * 1.6 + nvH( c + k ) * 7.0;
  vec2 o = 0.3 + 0.4 * vec2( nvH( c + floor( t ) + 1.7 + k ), nvH( c.yx + floor( t ) + 4.1 + k ) );
  vec2 d = fract( p ) - o; float r = length( d ) + 1e-4, a = fract( t );
  return d / r * sin( ( r - a * 0.42 ) * 55.0 ) * smoothstep( 0.07, 0.0, abs( r - a * 0.42 ) ) * ( 1.0 - a );
}`

const FX_MAP = `
float nvOn = uNvNight * ( 1.0 - uNvDark.w * smoothstep( uNvDark.z, uNvDark.z * 0.86, distance( vNvP.xz, uNvDark.xy ) ) );
vec4 texel = texture( uArr, vec3( vMapUv, floor( vLayer + 0.5 ) ) );
float lum = dot( texel.rgb, vec3( 0.299, 0.587, 0.114 ) );
texel.rgb = max( mix( vec3( lum ), texel.rgb, 1.22 ), 0.0 );
vec2 nvUv = ( vNvP.xz - uNvRect.xy ) * uNvRect.zw;
float nvCell = max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 32.0;
float nvGlass = 0.0;
int nvKind = int( vNvA.x + 0.5 );
if ( nvKind > 0 && nvKind < 7 ) {
  vec3 nvE = vec3( 0.0 );
  if ( nvKind < 3 ) {
    int m = int( vNvB.x + 0.5 ) - 1;
    if ( m >= 0 ) {
      float lumS = sqrt( lum );
      float id = floor( texelFetch( uNvMasks, ivec2( m & 31, m >> 5 ) * 32 + ivec2( fract( vMapUv ) * 32.0 ), 0 ).r * 255.0 + 0.5 );
      nvGlass = step( 0.5, id ) * ( 1.0 - 0.8 * smoothstep( vNvB.y - 0.01, vNvB.y + 0.12, lumS ) );
      if ( nvOn > 0.001 ) {
        // each pane decides for itself, seeded by the wall it sits in, so no two fronts match
        vec2 t = floor( vMapUv );
        vec2 seed = vec2( id * 3.17 + t.x * 17.3 + vNvB.z * 1.71, t.y * 9.7 + floor( vLayer + 0.5 ) * 0.73 + id * 0.31 );
        float h = nvH( seed ), h2 = nvH( seed + 31.7 ), h3 = nvH( seed + 77.1 );
        float on = smoothstep( h2 * 0.7, h2 * 0.7 + 0.3, nvOn );
        vec3 warm = h3 < 0.55 ? vec3( 1.0, 0.66, 0.3 ) : h3 < 0.75 ? vec3( 1.0, 0.8, 0.5 ) : h3 < 0.9 ? vec3( 0.75, 0.9, 1.0 ) : vec3( 1.0, 0.45, 0.4 );
        if ( nvKind == 1 ) {
          float chance = vNvA.y * uNvFx.z;
          if ( h3 > 0.95 ) warm = vec3( 0.35, 0.55, 1.0 ) * ( 0.7 + 0.3 * nvH( vec2( floor( uNvTime * 5.0 ), h * 91.0 ) ) );
          vec3 one = warm * step( h, chance ) * nvGlass * ( 0.35 + 0.75 * h2 ) * ( 0.75 + 0.5 * texel.g );
          nvE = mix( one, vec3( 1.0, 0.72, 0.42 ) * chance * vNvA.w * 0.42, smoothstep( 1.5, 5.0, nvCell ) ) * on;
        } else {
          float open = step( h, 0.35 + 0.6 * uNvFx.z );
          nvE = ( texel.rgb * 2.2 + warm * 0.16 ) * mix( vec3( 1.0 ), warm, 0.4 ) * nvGlass * open * on;
        }
      }
    }
  } else if ( nvKind == 3 ) nvE = texel.rgb * ( 0.25 + 0.35 * nvOn );
  else if ( nvOn > 0.001 ) {
    if ( nvKind < 6 ) {
      vec2 spot = floor( vNvP.xz / 9.0 );
      float h = nvH( spot ), mode = floor( vNvA.w * 255.0 + 0.5 ), k = 1.0;
      if ( mode == 1.0 ) { float q = nvH( vec2( floor( uNvTime * 11.0 ), h * 57.0 ) ); k = nvN( vec2( uNvTime * 0.55, h * 31.0 ) ) > 0.62 ? step( 0.45, q ) * 0.9 + 0.1 : 1.0; }
      else if ( mode == 2.0 ) k = 0.12 + 0.88 * smoothstep( -0.15, 0.15, sin( uNvTime * 2.6 + h * 6.0 ) );
      else if ( mode == 3.0 ) k = 0.35 + 0.65 * step( 0.5, fract( vMapUv.x * 2.0 - uNvTime * 0.8 ) );
      float hi = max( texel.r, max( texel.g, texel.b ) );
      nvE = ( nvKind == 4 ? pow( texel.rgb / max( hi, 0.02 ), vec3( 1.7 ) ) * hi * 2.7 : texel.rgb * texel.rgb * vNvA.y * 2.4 ) * k * nvOn;
    }
    else nvE = ( texel.rgb * 0.5 + 0.5 ) * vec3( 1.0, 0.86, 0.62 ) * smoothstep( 0.1, 0.5, lum ) * 2.6 * nvOn;
  }
  totalEmissiveRadiance += nvE;
}
float nvWet = 0.0, nvPud = 0.0, nvRise = 0.0;
if ( uNvFx.x > 0.004 ) {
  float open = smoothstep( -2.2, -0.9, vNvP.y - texture( uNvCover, nvUv ).r );
  nvRise = smoothstep( 0.72, 0.95, vNvN.y );
  nvWet = uNvFx.x * open * vNvA.z * ( 0.35 + 0.65 * nvRise );
  if ( uNvFx.w > 0.5 && nvRise > 0.0 && vNvA.z > 0.6 ) {
    float n = nvN( vNvP.xz * 0.16 ) * 0.62 + nvN( vNvP.xz * 0.53 + 9.0 ) * 0.28 + nvN( vNvP.xz * 1.9 ) * 0.1;
    float lo = mix( 0.95, 0.52, uNvFx.x );
    nvPud = smoothstep( lo, lo + 0.07, n + ( 0.45 - lum ) * 0.12 ) * open * nvRise;
  }
  texel.rgb *= mix( 1.0, 0.5, nvWet ) * mix( 1.0, 0.62, nvPud );
}
diffuseColor *= texel;`

const FX_LIGHT = `
vec4 nvL = vec4( 0.0 );
if ( nvOn > 0.001 ) {
  // lamplight baked from lamps.json: a pool on the ground that climbs the walls next to it
  nvL = texture( uNvLamps, nvUv );
  float up = vNvP.y - nvL.g * 64.0 + 8.0;
  float reach = smoothstep( -3.5, -1.5, up ) * ( 1.0 - smoothstep( 3.0, 10.0, up ) );
  vec3 tint = mix( vec3( 1.0, 0.58, 0.24 ), vec3( 0.86, 0.92, 1.0 ), nvL.b );
  outgoingLight += diffuseColor.rgb * tint * nvL.r * reach * ( 0.3 + 0.7 * max( vNvN.y, 0.0 ) ) * 3.2 * nvOn * ( 1.0 - 0.55 * nvWet );
}
if ( nvWet * nvRise > 0.01 || nvGlass > 0.0 ) {
  vec3 v = normalize( cameraPosition - vNvP );
  vec3 n = normalize( vNvN );
  float dist = distance( cameraPosition, vNvP );
  if ( nvPud > 0.01 && uNvFx.y > 0.03 && dist < 34.0 ) {
    vec2 r = nvRing( vNvP.xz * 1.7, 0.0 ) + nvRing( vNvP.xz * 2.9 + 3.3, 9.0 );
    n.xz += r * 0.22 * uNvFx.y * ( 1.0 - dist / 34.0 );
  } else if ( nvWet > 0.01 && uNvFx.w > 0.5 ) n.xz += ( lum - 0.35 ) * 0.1 * ( 1.0 - nvPud );
  n = normalize( n );
  float f = pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 4.0 );
  vec3 r = reflect( -v, n );
  vec3 sky = mix( uNvHorizon, uNvZenith, clamp( r.y * 1.3, 0.0, 1.0 ) );
  float gloss = max( nvWet * nvRise * 0.8 * smoothstep( 0.45, 0.8, vNvA.z ), nvPud );
  vec3 sheen = sky * ( 0.05 + 0.75 * f ) + uNvSunCol * pow( max( dot( r, uNvSunDir ), 0.0 ), mix( 40.0, 400.0, nvPud ) ) * mix( 0.5, 3.0, nvPud );
  if ( nvOn > 0.001 && nvRise > 0.0 ) {
    // look the lamps up where the mirrored ray passes lamp height: long streaks on wet asphalt
    vec2 off = r.xz / max( r.y, 0.05 ) * uNvRect.zw;
    vec4 a = texture( uNvLamps, nvUv + off * 6.6 ), b = texture( uNvLamps, nvUv + off * 4.4 );
    float hot = smoothstep( 0.42, 0.74, a.r ) + 0.45 * smoothstep( 0.42, 0.74, b.r ) + 0.12 * a.r;
    sheen += mix( vec3( 1.0, 0.6, 0.27 ), vec3( 0.86, 0.92, 1.0 ), a.b ) * hot * ( 0.3 + 1.5 * f ) * nvOn / ( 1.0 + 5.0 * uNvHorizon.g );
  }
  outgoingLight = mix( outgoingLight, outgoingLight * ( 1.0 - 0.5 * f * nvPud ) + sheen, gloss );
  outgoingLight += sky * nvGlass * ( 0.04 + 0.5 * f ) * 0.5;
}
#include <opaque_fragment>`

// as: always this version, whatever SURFACE says (to have them all ready)
export function makeWorldMaterial(arrayTex, cutout, as = SURFACE) {
  const dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  dummy.needsUpdate = true
  // sheds, fences and awnings of the city are single sheets: seen from behind they have to be there, or one walks into nothing
  const mat = new THREE.MeshLambertMaterial({ map: dummy, side: THREE.DoubleSide, shadowSide: cutout ? null : THREE.BackSide })
  if (cutout) {
    mat.alphaTest = 0.45
    mat.side = THREE.DoubleSide
    mat.polygonOffset = true
    mat.polygonOffsetFactor = -1
    mat.polygonOffsetUnits = -2
  }
  mat.userData.uArr = { value: arrayTex }
  // stays at -1 (no layer data) until citylights.js has loaded layers.json and sets the strip number
  mat.userData.uStrip = { value: -1 }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, WORLD_FX, { uArr: mat.userData.uArr, uNvStrip: mat.userData.uStrip })
    plainBatch(shader)
    if (as.level > 0) return patchCity(shader, { ...as, cutout })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + FX_VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + FX_VERT)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + FX_FRAG_PARS)
      .replace('#include <map_fragment>', FX_MAP)
      .replace('#include <opaque_fragment>', FX_LIGHT)
  }
  mat.customProgramCacheKey = () => 'nv-world-' + (cutout ? 'c' : 'o') + (as.level ? `${as.level}${as.night ? 'n' : ''}${as.wet ? 'w' : ''}${as.off ? '-' + as.off : ''}` : '')
  return mat
}

const CELL = 96, SPOT = 24, EDGE = 7
// quick: does the stretch of the ray that matters lie wholly to one side of the box?
export function missed({ origin: o, direction: d }, len, { min, max }) {
  const x = o.x + d.x * len, z = o.z + d.z * len
  if ((x < min.x && o.x < min.x) || (x > max.x && o.x > max.x) || (z < min.z && o.z < min.z) || (z > max.z && o.z > max.z)) return true
  const y = o.y + d.y * len
  return (y < min.y && o.y < min.y) || (y > max.y && o.y > max.y)
}

export class World {
  constructor(scene, { baseUrl = 'world/', lowTextures = false, workers = 3 } = {}) {
    this.scene = scene
    this.baseUrl = baseUrl
    this.lowTextures = lowTextures
    this.group = new THREE.Group()
    this.group.name = 'world'
    scene.add(this.group)
    this.batches = new Batches(this.group)
    this.group.add(this.batches.shade)
    this.batches.shade.visible = false
    this.pool = new WorkerPool(workers)
    this.tiles = new Map()
    this.colliders = []
    this._spots = new Map(); this._ver = this._seen = 0
    this.strips = []
    this.loadRadius = 520
    this.unloadRadius = 680
    this.shadowRadius = 150
    this.maxAnisotropy = 4
    this.castShadows = false
    this.stats = { loaded: 0, loading: 0 }
    this.hiRes = false
    this._lastShadowUpdate = 0
  }

  async init() {
    this.manifest = await fetchAsset(this.baseUrl + 'manifest.json', { as: 'json' })
    const m = this.manifest
    await this.pool.broadcast('init', { bases: BASES, strips: m.strips.map(s => ({ solid: s.solid, surf: s.surf, cutout: !!s.cutout })) })
    this.strips = m.strips.map((s, id) => {
      const data = new Uint8Array(s.n * 4)
      for (let i = 0; i < s.n; i++) {
        data[i * 4] = s.avg[i] >> 16; data[i * 4 + 1] = (s.avg[i] >> 8) & 255; data[i * 4 + 2] = s.avg[i] & 255; data[i * 4 + 3] = 255
      }
      const tex = this._arrayTexture(data, 1, s.n)
      const material = makeWorldMaterial(tex, s.cutout)
      this.batches.sheet(id, material, s.cutout)
      return { id, def: s, material, state: 0, refs: 0 }
    })
    this.tileDefs = m.tiles.map(t => ({
      key: t.k,
      box: new THREE.Box3(new THREE.Vector3(t.b[0], t.b[1], t.b[2]), new THREE.Vector3(t.b[3], t.b[4], t.b[5])),
      strips: t.s,
      state: 0,
    }))
    return m
  }

  _arrayTexture(data, size, n) {
    const tex = new THREE.DataArrayTexture(data, size, size, n)
    tex.format = THREE.RGBAFormat
    tex.type = THREE.UnsignedByteType
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.magFilter = THREE.LinearFilter
    tex.minFilter = size > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
    tex.generateMipmaps = size > 1
    tex.anisotropy = size > 1 ? this.maxAnisotropy : 1
    tex.needsUpdate = true
    return tex
  }

  // Low-resolution sheet first (about 90 kB); the full one replaces it later when the line is idle.
  _loadStrip(strip, hi = false) {
    if (hi ? strip.state !== 2 : strip.state !== 0) return
    strip.state = hi ? 3 : 1
    const s = strip.def
    const size = hi ? s.size : s.size / 2
    const url = `${this.baseUrl}tex/s${strip.id}${hi ? '' : '_lo'}.webp?v=${this.manifest.v}`
    this.pool.run('strip', { url, size, cols: s.cols, n: s.n }).then((r) => {
      const old = strip.material.userData.uArr.value
      const tex = this._arrayTexture(r.data, r.size, r.n)
      tex.onUpdate = () => { tex.image.data = null }
      strip.material.userData.uArr.value = tex
      old.dispose()
      strip.state = hi ? 4 : 2
    }).catch((e) => { console.warn('[world] strip failed', strip.id, e.message); strip.state = hi ? 2 : 0 })
  }

  // one full-resolution sheet at a time, nearest tiles first, only while nothing else is downloading
  _upgradeStrip(focus) {
    if (!this.hiRes || this.lowTextures || this.stats.loading > 0 || this.pool.queue.length) return
    for (const st of this.strips) if (st.state === 1 || st.state === 3) return
    let best = null, bd = Infinity
    for (const t of this.tiles.values()) {
      const d = this._dist(t.def, focus.x, focus.z)
      if (d >= bd) continue
      for (const id of t.def.strips) if (this.strips[id].state === 2) { best = this.strips[id]; bd = d; break }
    }
    if (best) this._loadStrip(best, true)
  }

  _loadTile(def) {
    def.state = 1
    this.stats.loading++
    for (const s of def.strips) this._loadStrip(this.strips[s])
    const url = `${this.baseUrl}tiles/${def.key}.bin?v=${this.manifest.v}`
    this.pool.run('tile', { url, key: def.key }).then((r) => {
      this.stats.loading--
      if (def.state !== 1) return
      const t = { def, ...this.place(r) }
      this.tiles.set(def.key, t)
      this.onTile?.(def.key, t, true) // plants: src/systems/plants.js
      def.state = 2
      this.stats.loaded++
      this._lastShadowUpdate = 0
    }).catch((e) => {
      this.stats.loading--
      console.warn('[world] tile failed', def.key, e.message)
      def.state = 0
      def.retryAt = performance.now() + 3000
    })
  }

  // what a loaded tile adds to the picture and to what is solid
  place(r) {
    const drawn = this.batches.add(r)
    let collider = null
    if (r.collision) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(r.collision.pos, 3))
      const bvh = MeshBVH.deserialize({ roots: r.collision.roots, index: r.collision.index }, g, { setIndex: true })
      g.boundsTree = bvh
      const box = new THREE.Box3()
      bvh.getBoundingBox(box)
      collider = { bvh, geometry: g, box, surf: r.collision.surf, index: g.index.array, key: r.key }
      this.colliders.push(collider)
    }
    return { drawn, collider }
  }
  unplace(t) {
    this.batches.remove(t.drawn)
    if (t.collider) {
      const i = this.colliders.indexOf(t.collider)
      if (i >= 0) { this.colliders.splice(i, 1); this._ver++ }
      t.collider.geometry.dispose()
    }
  }

  _unloadTile(def) {
    const t = this.tiles.get(def.key)
    def.state = 0
    if (!t) return
    this.unplace(t)
    this.tiles.delete(def.key)
    this.onTile?.(def.key, t, false)
    this.stats.loaded--
  }

  _dist(def, x, z) {
    const b = def.box
    const dx = Math.max(b.min.x - x, 0, x - b.max.x), dz = Math.max(b.min.z - z, 0, z - b.max.z)
    return Math.hypot(dx, dz)
  }

  update(focus) {
    if (!this.tileDefs) return
    const now = performance.now()
    if (this.castShadows) this.batches.shadows(focus.x, focus.z, this.shadowRadius)
    // the list of tiles is only walked when somebody has moved or a loader has come free
    if (now - this._lookT < 200 && (focus.x - this._lookX) ** 2 + (focus.z - this._lookZ) ** 2 < 9 && this.stats.loading === this._lookN) return
    this._lookT = now; this._lookX = focus.x; this._lookZ = focus.z
    const want = []
    for (const def of this.tileDefs) {
      const d = this._dist(def, focus.x, focus.z)
      if (def.state === 0 && d < this.loadRadius && !(def.retryAt > now)) want.push([d, def])
      else if (def.state === 2 && d > this.unloadRadius) this._unloadTile(def)
      else if (def.state === 1 && d > this.unloadRadius * 1.3) def.state = 0
    }
    if (want.length && this.stats.loading < 5) {
      want.sort((a, b) => a[0] - b[0])
      for (let i = 0; i < want.length && this.stats.loading < 5; i++) this._loadTile(want[i][1])
    }
    if (now - this._lastShadowUpdate > 400) {
      this._lastShadowUpdate = now
      this._upgradeStrip(focus)
    }
    this._lookN = this.stats.loading
  }

  // true when every tile that could touch the given circle is loaded
  ready(x, z, r = 60) {
    if (!this.tileDefs) return false
    if (!this._cells) this._index()
    const x1 = Math.floor((x + r) / CELL), z1 = Math.floor((z + r) / CELL)
    for (let i = Math.floor((x - r) / CELL); i <= x1; i++) for (let j = Math.floor((z - r) / CELL); j <= z1; j++) {
      const l = this._cells.get(i * 4096 + j)
      if (l) for (const def of l) if (def.state !== 2 && this._dist(def, x, z) < r) return false
    }
    return true
  }

  // which tiles reach into each square of the map
  _index() {
    this._cells = new Map()
    for (const def of this.tileDefs) for (let i = Math.floor(def.box.min.x / CELL); i <= Math.floor(def.box.max.x / CELL); i++) for (let j = Math.floor(def.box.min.z / CELL); j <= Math.floor(def.box.max.z / CELL); j++) {
      const k = i * 4096 + j, l = this._cells.get(k)
      if (l) l.push(def); else this._cells.set(k, [def])
    }
  }

  // fraction of tiles within r that are loaded (for the loading bar)
  progress(x, z, r = 200) {
    let n = 0, ok = 0
    for (const def of this.tileDefs) if (this._dist(def, x, z) < r) { n++; if (def.state === 2) ok++ }
    return n ? ok / n : 1
  }

  // first hit along a ray; returns shared result object or null
  raycast(origin, dir, maxDist = 1000, out = {}) {
    _ray.origin.copy(origin)
    _ray.direction.copy(dir)
    let best = null, bestD = maxDist, bestC = null
    const ex = origin.x + dir.x * maxDist, ez = origin.z + dir.z * maxDist
    for (const c of this.near(Math.min(origin.x, ex), Math.min(origin.z, ez), Math.max(origin.x, ex), Math.max(origin.z, ez))) {
      if (this.bare && c.props) continue // only the city itself
      if (missed(_ray, bestD, c.box) || !_ray.intersectsBox(c.box)) continue
      const hit = c.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, bestD)
      if (hit && hit.distance < bestD) { best = hit; bestD = hit.distance; bestC = c }
    }
    if (!best) return null
    out.point = (out.point || new THREE.Vector3()).copy(best.point)
    out.normal = (out.normal || new THREE.Vector3()).copy(best.face.normal)
    if (out.normal.dot(dir) > 0) out.normal.negate()
    out.distance = best.distance
    out.surf = bestC.surf[bestC.index[best.faceIndex * 3]]
    return out
  }

  // ground below (x, fromY, z); returns { y, normal, surf } or null
  ground(x, z, fromY = 400, maxDrop = 1000, out = {}) {
    _v.set(x, fromY, z)
    const hit = this.raycast(_v, DOWN, maxDrop, out)
    if (!hit) return null
    out.y = hit.point.y
    return out
  }

  // Extra collision that is not part of the streamed city (interiors, large props). The geometry must be indexed
  // and already in world space; it is used for every raycast, capsule and sphere test from then on.
  addCollider(geometry, { surf = 0 } = {}) {
    const bvh = new MeshBVH(geometry, { maxLeafTris: 8 })
    geometry.boundsTree = bvh
    const box = new THREE.Box3()
    bvh.getBoundingBox(box)
    const c = { bvh, geometry, box, surf: new Uint8Array(geometry.attributes.position.count).fill(surf), index: geometry.index.array, key: 'extra', extra: true }
    this.colliders.push(c)
    this._ver++
    return c
  }

  removeCollider(c) {
    const i = this.colliders.indexOf(c)
    if (i >= 0) { this.colliders.splice(i, 1); this._ver++ }
  }

  // calls cb(collider) for colliders whose bounds intersect box
  forEachCollider(box, cb) {
    const a = box.min, b = box.max
    for (const c of this.near(a.x, a.z, b.x, b.z)) {
      const p = c.box.min, q = c.box.max
      if (a.x <= q.x && b.x >= p.x && a.z <= q.z && b.z >= p.z && a.y <= q.y && b.y >= p.y) cb(c)
    }
  }

  // The colliders that could matter inside this stretch of map. Small questions are answered from a list per square,
  // which is made when first asked for and thrown away whenever something is added to or taken from `colliders`.
  near(x0, z0, x1, z1) {
    const l = this.colliders, i = Math.floor((x0 + x1) / 2 / SPOT), j = Math.floor((z0 + z1) / 2 / SPOT)
    if (!(x0 >= i * SPOT - EDGE && x1 <= (i + 1) * SPOT + EDGE && z0 >= j * SPOT - EDGE && z1 <= (j + 1) * SPOT + EDGE)) return l
    if (this._of !== l || this._len !== l.length || this._last !== l[l.length - 1] || this._ver !== this._seen) { this._of = l; this._len = l.length; this._last = l[l.length - 1]; this._seen = this._ver; this._spots.clear() }
    const k = i * 65536 + j
    let s = this._spots.get(k)
    if (!s) {
      const a = i * SPOT - EDGE, b = a + SPOT + EDGE * 2, c = j * SPOT - EDGE, d = c + SPOT + EDGE * 2
      this._spots.set(k, s = l.filter((o) => o.box.min.x <= b && o.box.max.x >= a && o.box.min.z <= d && o.box.max.z >= c))
    }
    return s
  }

  dispose() {
    for (const def of this.tileDefs || []) if (def.state === 2) this._unloadTile(def)
    for (const w of this.pool.workers) w.terminate()
    this.batches.dispose()
    this.scene.remove(this.group)
  }
}

const DOWN = new THREE.Vector3(0, -1, 0)
export { _box, _tri }
