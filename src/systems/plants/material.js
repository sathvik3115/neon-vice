// The city's own cut-out material (world/World.js, world/materials/city.js) taught to stand plants: one drawing for all
// kinds, where each stands comes from a small texture. Wind, wet leaves, lamplight and haze are the city's.
import * as THREE from 'three'
import { makeWorldMaterial } from '../../world/World.js'
import { plainBatch } from '../../world/Batches.js'

export const ROW = 256, HEAD = 192 // texels in a row; numbers ahead of the first plant: where each version of a kind starts

const PARS = `
attribute vec4 sort; // which version of which kind, leaf or stem, a flat picture, shade
uniform highp sampler2D uPlants;
varying vec4 vPlant; // shade, tint, leaf, flat
vec3 nvPlantP, nvPlantN, nvFootP;
vec4 nvTexel( int i ) { return texelFetch( uPlants, ivec2( i % ${ROW}, i / ${ROW} ), 0 ); }
void nvPlant() {
  int s = int( sort.x + 0.5 ), at = ( int( nvTexel( s / 4 )[ s % 4 ] ) + gl_InstanceID ) * 2 + ${HEAD / 4};
  vec4 a = nvTexel( at ), b = nvTexel( at + 1 );
  vec3 p = position * b.x, n = normal;
  if ( b.z > 0.0 ) p.y += b.y * clamp( position.y / b.z, 0.0, 1.0 );
  if ( sort.z > 0.5 ) {
    vec2 to = normalize( cameraPosition.xz - a.xz + 1e-4 ), side = vec2( to.y, -to.x ) * ( fract( a.w * 7.31 ) < 0.5 ? 1.0 : -1.0 );
    n = normalize( vec3( to.x * 0.55, 0.62, to.y * 0.55 ) + vec3( side.x, 0.0, side.y ) * sign( p.x ) * 0.6 );
    p = vec3( side.x * p.x, p.y, side.y * p.x );
  } else {
    float c = cos( a.w ), d = sin( a.w );
    p.xz = vec2( p.x * c + p.z * d, p.z * c - p.x * d ); n.xz = vec2( n.x * c + n.z * d, n.z * c - n.x * d );
  }
  nvFootP = a.xyz; nvPlantP = a.xyz + p; nvPlantN = n;
  vPlant = vec4( sort.w / 254.0, b.w, sort.y, sort.z );
}
#define position nvPlantP
#define normal nvPlantN
`
const TEXEL = /vec4 texel = texture\( uArr, vec3\( vMapUv, floor\( vLayer \+ 0\.5 \) \) \);/
// Alpha starts at a tenth in the file. Small copies of a picture lose the thin parts of a leaf: they are given back.
const OPEN = (uv, layer) => `
vec4 texel = texture( uArr, vec3( ${uv}, floor( ${layer} + 0.5 ) ) );
{
  vec2 nvE = max( abs( dFdx( ${uv} ) ), abs( dFdy( ${uv} ) ) ) * float( textureSize( uArr, 0 ).x );
  texel.a = ( texel.a - 0.1 ) / 0.9 * ( 1.0 + 0.22 * clamp( log2( max( max( nvE.x, nvE.y ), 1.0 ) ), 0.0, 4.0 ) );
}`

// as: always this version of the city's shader, whatever the hour and the weather (to have them all ready)
export function plantMaterial(texture, uPlants, strip, as) {
  const m = makeWorldMaterial(texture, true, as), was = m.onBeforeCompile, key = m.customProgramCacheKey
  m.polygonOffset = false; m.alphaTest = 0.42
  m.userData.uStrip = strip // the row of the old leaves in the city's table: what a leaf is like
  m.onBeforeCompile = (s, r) => {
    was(s, r)
    s.uniforms.uPlants = uPlants; s.uniforms.uNvStrip = strip
    s.vertexShader = s.vertexShader.replace('void main() {', PARS + 'void main() {\nnvPlant();')
      .replaceAll('int( layer + 0.5 )', '0')
      .replace('textureLod( uNvCover, ( position.xz - uNvRect.xy ) * uNvRect.zw, 0.0 ).r', 'nvFootP.y').replace('textureLod( uNvCover, nvAt, 0.0 ).r', 'nvFootP.y')
      .replace('nvPh = dot( position.xz,', 'nvPh = dot( nvFootP.xz + nvPlantP.xz * 0.15,').replace('float nvFl = sin(', 'float nvFl = sort.y * sin(')
      .replace('nvFl * nvFq * 0.0013', 'nvFl * nvFq * 0.0028').replace('float nvBend = nvF * (', 'float nvBend = nvF * 1.35 * (') // whole crowns, not single pictures: they can take more
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPlant;')
      .replace(TEXEL, OPEN('vMapUv', 'vLayer') + '\ntexel.rgb *= vPlant.x * mix( vec3( 0.86, 0.93, 0.9 ), vec3( 1.12, 1.04, 0.88 ), vPlant.y );')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ), nonPerturbedNormal = normal;')
  }
  m.customProgramCacheKey = () => 'plants-' + key()
  return m
}

export function plantDepth(uArr, uPlants) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    plainBatch(s)
    Object.assign(s.uniforms, { uArr, uPlants })
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float layer; varying vec3 vLeafAt;\n' + PARS + 'void main() {\nnvPlant(); vLeafAt = vec3( uv, layer );')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform highp sampler2DArray uArr; varying vec3 vLeafAt;\nvoid main() {' + OPEN('vLeafAt.xy', 'vLeafAt.z') + '\nif ( texel.a < 0.42 ) discard;')
  }
  m.customProgramCacheKey = () => 'plants-depth'
  return m
}
