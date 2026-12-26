// The city's shader from medium up: one Lambert material whose light is worked out by what a texture shows (see
// index.js). NV_SURF is 1 or 2. Level 0 is the plain shader in World.js. NV_NIGHT and NV_WET leave out what a dry day has
// no use for: small graphics chips pay for the size of a shader, not only for what it does. Leaves and fences have a short one of their own.
import * as THREE from 'three'

export const VERT_PARS = `
attribute float layer;
uniform highp sampler2D uNvLayers, uNvCover;
uniform highp sampler2D uNvNoise;
uniform float uNvStrip, uNvTime;
uniform vec2 uNvWind, uNvGust;
uniform vec4 uNvRect;
varying float vLayer;
varying vec3 vNvP, vNvN;
flat varying vec4 vNvA, vNvC, vNvD;
flat varying vec3 vNvB;`

export const VERT = `
vLayer = layer;
vNvA = vec4( 0.0, 0.0, 0.3, 0.0 );
vNvB = vec3( 0.0, 0.5, 0.0 );
vNvC = vec4( 0.86, 0.04, 0.4, 0.0 );
vNvD = vec4( 0.4, 0.0, 0.5, 0.0 );
if ( uNvStrip >= 0.0 ) {
  ivec2 nvC = ivec2( int( layer + 0.5 ), int( uNvStrip + 0.5 ) * 2 ), nvM = ivec2( nvC.x, nvC.y + textureSize( uNvLayers, 0 ).y / 2 );
  vNvA = texelFetch( uNvLayers, nvC, 0 );
  vNvA.x = floor( vNvA.x * 255.0 + 0.5 );
  vec4 nvD = texelFetch( uNvLayers, nvC + ivec2( 0, 1 ), 0 ) * 255.0;
  // the last one: which wall this is, for its windows. Once per triangle, or walls right on the edge would flicker
  vec3 nvW0 = floor( normal * 4.0 + 0.5 );
  vNvB = vec3( floor( nvD.x + 0.5 ) + floor( nvD.y + 0.5 ) * 256.0, nvD.z / 255.0, floor( dot( normal, position ) * 0.25 + 0.3717 ) + nvW0.x * 7.0 + nvW0.z * 13.0 );
  vNvC = texelFetch( uNvLayers, nvM, 0 );
  vNvC.w = floor( vNvC.w * 255.0 + 0.5 );
  vNvD = texelFetch( uNvLayers, nvM + ivec2( 0, 1 ), 0 );
  if ( vNvA.x == 7.0 || floor( vNvC.w / 16.0 ) == 14.0 ) {
    // Plants bend with the wind: the height above the ground says how far, and the wind itself comes in gusts that run
    // over the city. Stem and leaves of one plant follow the same bend; only leaves flutter.
    vec2 nvAt = ( position.xz - uNvRect.xy ) * uNvRect.zw;
    float nvUp = clamp( position.y - textureLod( uNvCover, nvAt, 0.0 ).r, 0.0, 14.0 );
    if ( nvUp > 0.0 ) {
      float nvF = length( uNvWind ), nvPh = dot( position.xz, vec2( 0.21, 0.17 ) );
      vec2 nvW = uNvWind / max( nvF, 0.1 );
      float nvG = textureLod( uNvNoise, ( position.xz - uNvGust ) * 0.0062, 0.0 ).r;
      nvF = ( nvF + 0.7 ) * ( 0.45 + 1.1 * nvG * nvG );
      float nvS = sin( uNvTime * 1.25 + nvPh ) * 0.5 + sin( uNvTime * 2.9 + nvPh * 2.3 ) * 0.22;
      float nvBend = nvF * ( nvUp * 0.0012 + nvUp * nvUp * 0.00034 );
      transformed.xz += ( nvW * ( 0.75 + nvS ) + vec2( -nvW.y, nvW.x ) * nvS * 0.35 ) * nvBend;
      if ( vNvA.x == 7.0 ) {
        float nvFl = sin( uNvTime * 6.3 + dot( position, vec3( 2.3, 1.7, 1.9 ) ) ), nvFq = min( nvUp, 5.0 ) * min( nvF, 16.0 );
        transformed += vec3( -nvW.y, 0.55, nvW.x ) * nvFl * nvFq * 0.0013;
      }
    }
  }
}
vNvP = transformed;
vNvN = normal;`

export const FRAG_PARS = `
uniform highp sampler2DArray uArr;
uniform mediump sampler2DArray uNvDetail;
uniform highp sampler2D uNvCover, uNvMasks;
uniform sampler2D uNvNoise, uNvSky, uNvNeon, uNvTown;
#if NV_SURF > 1
uniform sampler2D uNvLast;          // the picture before this one, its distances and where they were
uniform highp sampler2D uNvBehind;
uniform highp mat4 uNvWas;
uniform float uNvSsr;
#endif
uniform float uNvTime, uNvNight;
uniform vec4 uNvRect, uNvFx, uNvDark;
uniform highp vec4 uNvBulbs[ 16 ];
uniform vec3 uNvBulbC[ 16 ];
uniform vec3 uNvHorizon, uNvZenith, uNvSunDir, uNvSunCol;
varying float vLayer;
varying vec3 vNvP, vNvN;
flat varying vec4 vNvA, vNvC, vNvD;
flat varying vec3 vNvB;
float nvRough = 0.9, nvLeaf = 0.0;
vec3 nvF0 = vec3( 0.04 ), nvGloss = vec3( 0.0 );
float nvH( vec2 p ) { p = fract( p * vec2( 0.12334, 0.45621 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y * 7.31 ); }
// one expanding ring per cell and beat: slope of the water it leaves behind
vec2 nvRing( vec2 p, float k ) {
  vec2 c = floor( p ); float t = uNvTime * 1.6 + nvH( c + k ) * 7.0;
  vec2 o = 0.3 + 0.4 * vec2( nvH( c + floor( t ) + 1.7 + k ), nvH( c.yx + floor( t ) + 4.1 + k ) );
  vec2 d = fract( p ) - o; float r = length( d ) + 1e-4, a = fract( t );
  return d / r * sin( ( r - a * 0.42 ) * 55.0 ) * smoothstep( 0.07, 0.0, abs( r - a * 0.42 ) ) * ( 1.0 - a );
}
// the sky in a direction, softer the rougher the surface
vec3 nvSkyAt( vec3 r, float rough ) { r.y = abs( r.y ); return textureLod( uNvSky, r.xz / ( 1.0 + r.y ) * 0.485 + 0.5, rough * 6.0 ).rgb; }
// a tiling map read from the one copy that fits the distance: half the work of blending two
vec4 nvTile( sampler2D t, vec2 p, float px ) { return textureLod( t, p, max( floor( log2( px ) + 0.5 ), 0.0 ) ); }
// Does the ray get past the roofs? Feels its way over the height map of the city: 1 open sky, 0 a house in the way.
float nvOpen( vec3 p, vec3 r ) {
  vec2 a = ( p.xz - uNvRect.xy ) * uNvRect.zw, d = r.xz * uNvRect.zw;
  #if NV_SURF > 1
  vec4 h = vec4( texture2D( uNvCover, a + d * 7.0 ).r, texture2D( uNvCover, a + d * 18.0 ).r, texture2D( uNvTown, a + d * 42.0 ).r * 200.0, texture2D( uNvTown, a + d * 95.0 ).r * 200.0 );
  h = ( h - p.y - r.y * vec4( 7.0, 18.0, 42.0, 95.0 ) ) / vec4( 1.6, 2.6, 7.0, 12.0 );
  #else
  vec4 h = vec4( ( vec2( texture2D( uNvTown, a + d * 16.0 ).r, texture2D( uNvTown, a + d * 48.0 ).r ) * 200.0 - 1.0 - p.y - r.y * vec2( 16.0, 48.0 ) ) / vec2( 4.0, 8.0 ), 0.0, 0.0 );
  #endif
  return 1.0 - clamp( max( max( h.x, h.y ), max( h.z, h.w ) ), 0.0, 1.0 );
}
#if NV_SURF > 1
// where a mirrored ray meets something that stood in the last picture: its colour, and how sure that is
vec4 nvLastAt( highp vec3 p, highp vec3 r ) {
  highp vec4 a = uNvWas * vec4( p, 1.0 ), b = uNvWas * vec4( r, 0.0 );
  float t = 0.25 + 0.25 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), was = 0.0;
  for ( int i = 0; i < 16; i++ ) {
    highp vec4 q = a + b * t; vec2 u = q.xy / q.w * 0.5 + 0.5;
    if ( q.w < 0.2 || u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0 ) return vec4( 0.0 );
    float in0 = q.w - textureLod( uNvBehind, u, 0.0 ).r;
    if ( in0 > 0.0 && in0 < 0.5 + ( t - was ) * 1.3 ) {
      float lo = was, hi = t;
      for ( int k = 0; k < 4; k++ ) { float m = ( lo + hi ) * 0.5; q = a + b * m; if ( q.w > textureLod( uNvBehind, q.xy / q.w * 0.5 + 0.5, 0.0 ).r ) hi = m; else lo = m; }
      q = a + b * hi; u = q.xy / q.w * 0.5 + 0.5;
      vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.09 ), min( u, 1.0 - u ) );
      return vec4( min( textureLod( uNvLast, u, 0.0 ).rgb, vec3( 12.0 ) ), e.x * e.y * ( 1.0 - smoothstep( 60.0, 110.0, hi ) ) );
    }
    was = t; t = t * 1.42 + 0.12;
  }
  return vec4( 0.0 );
}
#endif
#if NV_NIGHT && NV_WET && NV_STREAKS
// Lamps as streaks: the highlight of each lamp on a wet surface. n: normal, e: towards the eye.
vec3 nvStreaks( vec3 p, vec3 n, vec3 e, float rough ) {
  vec3 sum = vec3( 0.0 );
  float a = max( rough * rough, 0.004 ) + 0.012, a2 = a * a, ne = dot( n, e ), k = 1.0 - clamp( ne, 0.0, 1.0 ), k2 = k * k;
  // a fixed number of lamps and one root for each, no halfway vector: with a loop that may end early this was the dearest
  // thing in a wet street
  for ( int i = 0; i < ( NV_SURF > 1 ? 16 : 8 ); i++ ) {
    vec4 b = uNvBulbs[ i ];
    vec3 l = b.xyz - p; float d2 = dot( l, l ), q = inversesqrt( d2 ), nl = dot( n, l ) * q, nh = max( nl, 0.0 ) + ne;
    float d = nh * nh / ( 2.0 + 2.0 * dot( l, e ) * q + 1e-4 ) * ( a2 - 1.0 ) + 1.0;
    sum += uNvBulbC[ i ] * ( min( a2 / ( d * d ) * 0.042 / ( 0.06 + a ), 7.0 ) * step( 0.0, nl ) * b.w / ( 1.0 + d2 * 0.0016 ) );
  }
  return sum * ( 0.03 + 0.97 * k2 * k2 * k );
}
#endif
// share of light a surface throws back in a direction (Karis' fit)
vec3 nvSheen( vec3 f0, float rough, float nv ) {
  vec4 r = rough * vec4( -1.0, -0.0275, -0.572, 0.022 ) + vec4( 1.0, 0.0425, 1.04, -0.04 );
  float a = min( r.x * r.x, exp2( -9.28 * nv ) ) * r.x + r.y;
  return f0 * ( -1.04 * a + r.z ) + ( 1.04 * a + r.w );
}
// the highlight of one light. e: towards the eye, c: what arrives of it
vec3 nvSunL = vec3( 0.0, 1.0, 0.0 ), nvSunC = vec3( 0.0 );
vec3 nvShine( vec3 l, vec3 e, vec3 n, vec3 c ) {
  vec3 h = normalize( l + e );
  float nh = saturate( dot( n, h ) ), lh = saturate( dot( l, h ) ), a = nvRough * nvRough, a2 = a * a, d = nh * nh * ( a2 - 1.0 ) + 1.0, k = 1.0 - lh, k2 = k * k;
  // a leaf is no mirror at a low angle: flat pictures of leaves would flash as one plane against the sun
  float leaf = step( 0.001, nvLeaf );
  // light and shadow of the fine grains folded into one short term
  return c * min( a2 / ( 4.0 * 3.14159 * d * d * max( 0.1 + 0.5 * leaf, lh * lh ) * ( nvRough + 0.5 ) ), 60.0 ) * ( nvF0 + ( 1.0 - nvF0 ) * k2 * k2 * k * ( 1.0 - leaf ) );
}`

// three's Lambert, with a highlight (from every light on high, from the sun on medium) and leaves that let the sun through
export const LIGHTS_PARS = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `
	if ( nvLeaf > 0.0 ) irradiance += directLight.color * nvLeaf * saturate( 0.25 - dot( geometryNormal, directLight.direction ) );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#if ! NV_GLINT
	#elif NV_SURF > 1
	if ( dotNL > 0.0 && nvRough < 0.85 ) nvGloss += nvShine( directLight.direction, geometryViewDir, geometryNormal, irradiance );
	#else
	nvSunL = directLight.direction; nvSunC = irradiance; // the sun comes last and is the one that counts
	#endif`)

export const MAP = `
#if NV_NIGHT
float nvOn = uNvNight * ( 1.0 - uNvDark.w * smoothstep( uNvDark.z, uNvDark.z * 0.86, distance( vNvP.xz, uNvDark.xy ) ) );
#else
const float nvOn = 0.0;
#endif
vec3 nvNg = normalize( vNvN ), nvEye = cameraPosition - vNvP;
float nvDist = length( nvEye );
nvEye /= nvDist;
#ifdef DOUBLE_SIDED
nvNg *= gl_FrontFacing ? 1.0 : -1.0;
#endif
vec4 texel = texture( uArr, vec3( vMapUv, floor( vLayer + 0.5 ) ) );
// flat on the ground, upright on walls: metres along the surface, whatever the picture on it does
bool nvFlat = abs( nvNg.y ) > 0.7, nvSide = abs( nvNg.x ) > abs( nvNg.z );
vec2 nvQ = nvFlat ? vNvP.xz : nvSide ? vNvP.zy : vNvP.xy;
float nvPx = nvDist * 0.0016 / max( abs( dot( nvNg, nvEye ) ), 0.12 ); // metres one pixel covers
vec4 nvWide = textureLod( uNvNoise, nvQ * 0.0117, 0.0 );
// stains on the ground; on walls the same map drawn out into what rain has carried down
#if NV_WEAR
vec4 nvNear = nvTile( uNvNoise, nvFlat ? nvQ * 0.071 + 0.31 : vec2( nvQ.x * 0.23, nvQ.y * 0.017 + nvWide.g * 0.1 ), nvPx * ( nvFlat ? 18.0 : 40.0 ) );
#else
vec4 nvNear = vec4( 0.5 );
#if NV_WET
if ( nvFlat && vNvA.z > 0.6 ) nvNear = nvTile( uNvNoise, nvFlat ? nvQ * 0.071 + 0.31 : vec2( nvQ.x * 0.23, nvQ.y * 0.017 + nvWide.g * 0.1 ), nvPx * ( nvFlat ? 18.0 : 40.0 ) ); // puddles lie where it says
#endif
#endif
int nvClass = int( vNvC.w / 16.0 );
#if NV_REPEAT
if ( vNvD.y > 0.5 ) {
  // the same picture again, larger and turned, in drifting patches
  vec3 b = texture( uArr, vec3( vec2( vMapUv.y, -vMapUv.x ) * 0.43 + 0.37, floor( vLayer + 0.5 ) ) ).rgb;
  texel.rgb = mix( texel.rgb, b, smoothstep( 0.3, 0.7, nvNear.r * 0.6 + nvWide.g * 0.4 ) );
}
#endif
float lum = dot( texel.rgb, vec3( 0.299, 0.587, 0.114 ) );
texel.rgb = max( mix( vec3( lum ), texel.rgb, 1.22 ), 0.0 );
if ( nvClass == 4 ) texel.rgb *= vec3( 1.05, 0.98, 0.84 ); // sand is warmer than its picture
// fine grain only where a pixel can show it
vec4 nvDt = vec4( 0.5 );
#if NV_GRAIN
float nvFine = 1.0 - smoothstep( 0.03, 0.06, nvPx );
if ( nvFine > 0.0 ) nvDt = mix( nvDt, textureLod( uNvDetail, vec3( nvQ * vNvD.x * 2.0, mod( vNvC.w, 16.0 ) ), max( floor( log2( nvPx * vNvD.x * 512.0 ) + 0.5 ), 0.0 ) ), nvFine );
#endif
vec2 nvUv = ( vNvP.xz - uNvRect.xy ) * uNvRect.zw;
float nvCell = max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 32.0;
float nvGlass = 0.0, nvPane = 0.0;
nvRough = vNvC.x + ( nvDt.a - 0.5 ) * 0.3 + ( nvNear.g - 0.5 ) * 0.16 * vNvD.z;
nvF0 = vec3( vNvC.y );
if ( nvClass == 10 ) nvF0 = texel.rgb * 0.75 + 0.1; // bare metal colours what it reflects
nvLeaf = vNvA.x == 7.0 ? 0.55 : 0.0;
// wear: broad tones, patches, and what rain has carried down the walls
float nvTone = 1.0 + vNvD.z * ( ( nvWide.r - 0.5 ) * 0.3 + ( nvNear.g - 0.5 ) * 0.2 ) + ( nvDt.b - 0.5 ) * vNvC.z * 0.6;
if ( vNvD.w > 0.0 && !nvFlat ) {
  float run = nvNear.g;
  nvTone *= 1.0 - vNvD.w * smoothstep( 0.52, 0.98, run ) * 0.36 * ( 0.4 + nvWide.r );
}
if ( nvClass == 1 && nvFlat ) {
  float oil = smoothstep( 0.74, 0.93, nvNear.r ) * smoothstep( 0.35, 0.75, nvWide.g );
  nvTone *= 1.0 - 0.28 * oil; nvRough -= 0.22 * oil;
}
texel.rgb *= nvTone * mix( vec3( 1.0 ), mix( vec3( 1.045, 1.0, 0.93 ), vec3( 0.96, 1.0, 1.05 ), nvWide.g ), vNvD.z );
int nvKind = int( vNvA.x + 0.5 );
if ( nvKind > 0 && nvKind < 7 ) {
  vec3 nvE = vec3( 0.0 );
  if ( nvKind < 3 ) {
    int m = int( vNvB.x + 0.5 ) - 1;
    if ( m >= 0 ) {
      float lumS = sqrt( lum );
      float id = floor( texelFetch( uNvMasks, ivec2( m & 31, m >> 5 ) * 32 + ivec2( fract( vMapUv ) * 32.0 ), 0 ).r * 255.0 + 0.5 );
      nvGlass = step( 0.5, id ) * ( 1.0 - 0.8 * smoothstep( vNvB.y - 0.01, vNvB.y + 0.12, lumS ) );
      if ( nvGlass > 0.0 ) {
        // each pane decides for itself, seeded by the wall it sits in, so no two fronts match
        vec2 t = floor( vMapUv );
        vec2 seed = vec2( id * 3.17 + t.x * 17.3 + vNvB.z * 1.71, t.y * 9.7 + floor( vLayer + 0.5 ) * 0.73 + id * 0.31 );
        float h = nvH( seed ), h2 = nvH( seed + 31.7 );
        nvPane = h2;
        #if NV_NIGHT
        if ( nvOn > 0.001 ) {
          float h3 = nvH( seed + 77.1 ), on = smoothstep( h2 * 0.7, h2 * 0.7 + 0.3, nvOn );
          vec3 warm = h3 < 0.42 ? vec3( 1.0, 0.6, 0.25 ) : h3 < 0.62 ? vec3( 1.0, 0.78, 0.48 ) : h3 < 0.8 ? vec3( 0.72, 0.88, 1.0 ) : h3 < 0.87 ? vec3( 1.0, 0.4, 0.36 ) : h3 < 0.93 ? vec3( 0.75, 0.45, 1.0 ) : vec3( 1.0, 0.68, 0.34 );
          if ( nvKind == 1 ) {
            float chance = vNvA.y * uNvFx.z;
            // a television: jumps of blue light that never repeat
            if ( h3 > 0.93 ) { float q = floor( uNvTime * 4.0 + h * 40.0 ); warm = mix( vec3( 0.3, 0.5, 1.0 ), vec3( 0.75, 0.7, 0.95 ), nvH( vec2( q, h * 17.0 ) ) ) * ( 0.45 + 0.75 * nvH( vec2( q, h * 91.0 ) ) ); }
            float far = smoothstep( 1.5, 5.0, nvCell );
            vec3 one = warm * step( h, chance ) * nvGlass * ( 0.4 + 1.9 * h2 * h2 ) * ( 0.75 + 0.5 * texel.g );
            #if NV_ROOMS
            if ( far < 1.0 ) {
              // a room behind the glass: the ceiling light, a curtain or two, dark shapes that shift as one walks by
              float side = nvSide ? nvEye.z / max( abs( nvEye.x ), 0.25 ) : nvEye.x / max( abs( nvEye.z ), 0.25 );
              float high = fract( vNvP.y * 0.3 + h * 0.2 ), room = texture2D( uNvNoise, vec2( nvQ.x - side * 1.6, nvQ.y * 0.6 ) * 0.085 + h * 7.0 ).r;
              one *= mix( 1.0, ( 0.6 + 0.75 * high ) * mix( 0.5, 1.2, smoothstep( 0.1, 0.85, room + high * 0.2 ) ), 1.0 - far );
            }
            #endif
            nvE = mix( one, vec3( 1.0, 0.72, 0.42 ) * chance * vNvA.w * 0.62, far ) * on;
          } else {
            float open = step( h, 0.35 + 0.6 * uNvFx.z );
            nvE = ( texel.rgb * 3.4 + warm * 0.22 ) * mix( vec3( 1.0 ), warm, 0.4 ) * nvGlass * open * on;
          }
        }
        #endif
      }
    }
  } else if ( nvKind == 3 ) nvE = texel.rgb * ( 0.25 + 0.35 * nvOn );
  #if NV_NIGHT
  else if ( nvOn > 0.001 ) {
    if ( nvKind < 6 ) {
      vec2 spot = floor( vNvP.xz / 9.0 );
      float h = nvH( spot ), mode = floor( vNvA.w * 255.0 + 0.5 ), k = 1.0;
      if ( mode == 1.0 ) { float q = nvH( vec2( floor( uNvTime * 11.0 ), h * 57.0 ) ); k = texture2D( uNvNoise, vec2( uNvTime * 0.011, h ) ).r > 0.7 ? step( 0.45, q ) * 0.9 + 0.1 : 1.0; }
      else if ( mode == 2.0 ) k = 0.12 + 0.88 * smoothstep( -0.15, 0.15, sin( uNvTime * 2.6 + h * 6.0 ) );
      else if ( mode == 3.0 ) k = 0.35 + 0.65 * step( 0.5, fract( vMapUv.x * 2.0 - uNvTime * 0.8 ) );
      float hi = max( texel.r, max( texel.g, texel.b ) );
      nvE = ( nvKind == 4 ? pow( texel.rgb / max( hi, 0.02 ), vec3( 1.7 ) ) * hi * 5.0 : texel.rgb * texel.rgb * vNvA.y * 3.2 ) * k * nvOn;
    }
    else nvE = ( texel.rgb * 0.5 + 0.5 ) * vec3( 1.0, 0.82, 0.56 ) * smoothstep( 0.1, 0.5, lum ) * 4.5 * nvOn;
  }
  #endif
  totalEmissiveRadiance += nvE;
}
// water: a film that darkens and polishes what is open to the sky, and puddles where the ground is low and flat
float nvRise = smoothstep( 0.72, 0.95, nvNg.y );
#if NV_WET
float nvWet = 0.0, nvPud = 0.0;
{
  float open = smoothstep( -2.2, -0.9, vNvP.y - texture2D( uNvCover, nvUv ).r );
  nvWet = uNvFx.x * open * vNvA.z * ( 0.35 + 0.65 * nvRise );
  if ( nvRise > 0.0 && vNvA.z > 0.6 ) {
    float n = nvWide.r * 0.36 + nvNear.r * 0.6 + ( 0.5 - nvDt.b ) * 0.16;
    float lo = mix( 0.86, 0.53, uNvFx.x );
    nvPud = smoothstep( lo, lo + 0.1, n + ( 0.45 - lum ) * 0.12 ) * open * smoothstep( 0.93, 0.995, nvNg.y );
  }
  // porous things drink the water and turn dark, the rest only shines
  float drink = smoothstep( 0.3, 0.8, vNvC.x );
  texel.rgb *= mix( 1.0, mix( 0.85, 0.48, drink ), nvWet ) * mix( 1.0, 0.66, nvPud );
  nvRough = mix( mix( nvRough, 0.2 + nvDt.a * 0.16, nvWet * ( 0.3 + 0.7 * nvRise ) * step( 0.45, vNvA.z + 0.2 * drink ) ), 0.03, nvPud );
  nvF0 = mix( nvF0, vec3( 0.028 ), max( nvPud, nvWet * nvRise * 0.7 ) );
}
#else
const float nvWet = 0.0, nvPud = 0.0;
#endif
nvRough = clamp( nvRough, 0.045, 1.0 );
// glass keeps most of its own colour to itself: what one sees in it is the other side of the street
if ( nvGlass > 0.0 ) { nvRough = mix( nvRough, 0.07, nvGlass ); nvF0 = mix( nvF0, vec3( 0.09 ), nvGlass ); texel.rgb *= 1.0 - 0.35 * nvGlass; }
diffuseColor *= texel;`

export const NORMAL = `
vec3 nvN = nvNg;
{
  vec2 dn = ( nvDt.rg - 0.5 ) * vNvC.z * 2.2 * ( 1.0 - 0.85 * nvWet ) * ( 1.0 - nvPud ) * ( 1.0 - nvGlass );
  // big glass is never quite flat: every pane leans a little its own way
  if ( nvGlass > 0.0 ) dn += ( vec2( nvPane, fract( nvPane * 7.3 ) ) - 0.5 ) * 0.045 + ( nvNear.ba - 0.5 ) * 0.02;
  #if NV_WET
  if ( nvPud > 0.01 ) {
    dn += ( texture2D( uNvNoise, vNvP.xz * 0.21 - uNvTime * 0.013 ).ba - 0.5 ) * 0.035 * nvPud;
    #if NV_RIPPLES
    if ( uNvFx.y > 0.03 && nvDist < 34.0 ) dn += ( nvRing( vNvP.xz * 1.7, 0.0 ) + nvRing( vNvP.xz * 2.9 + 3.3, 9.0 ) ) * 0.2 * uNvFx.y * ( 1.0 - nvDist / 34.0 ) * nvPud;
    #endif
  }
  #endif
  nvN += nvFlat ? vec3( dn.x, 0.0, dn.y ) : nvSide ? vec3( 0.0, dn.y, dn.x ) : vec3( dn.x, dn.y, 0.0 );
  #if NV_SURF > 1
  if ( nvDist < 45.0 && nvClass != 14 ) {
    // relief from the picture itself: bright stands out, joints lie deep
    vec2 dx = dFdx( vMapUv ), dy = dFdy( vMapUv );
    const vec3 L = vec3( 0.299, 0.587, 0.114 );
    float l0 = dot( texture( uArr, vec3( vMapUv, floor( vLayer + 0.5 ) ) ).rgb, L );
    vec2 dh = vec2( dot( textureGrad( uArr, vec3( vMapUv + dx, floor( vLayer + 0.5 ) ), dx, dy ).rgb, L ), dot( textureGrad( uArr, vec3( vMapUv + dy, floor( vLayer + 0.5 ) ), dx, dy ).rgb, L ) ) - l0;
    vec3 px = dFdx( vNvP ), py = dFdy( vNvP ), r1 = cross( py, nvNg ), r2 = cross( nvNg, px );
    float det = dot( px, r1 );
    vec3 g = sign( det ) * ( dh.x * r1 + dh.y * r2 ) / max( abs( det ), 1e-8 );
    nvN -= clamp( g * 0.03, -0.7, 0.7 ) * ( 1.0 - nvDist / 45.0 ) * ( 1.0 - max( nvPud, nvGlass ) );
  }
  #endif
  nvN = normalize( nvN );
}
normal = normalize( ( viewMatrix * vec4( nvN, 0.0 ) ).xyz );`

export const LIGHT = `
vec3 nvSpec = vec3( 0.0 );
{
  float nv = clamp( dot( nvN, nvEye ), 0.02, 1.0 );
  vec3 r = reflect( -nvEye, nvN ), sheen = nvSheen( nvF0, nvRough, nv ), seen;
  // grass and leaves shade themselves: no shine at a low angle
  if ( nvClass == 3 || nvClass == 14 || nvClass == 11 ) sheen = min( sheen, vec3( 0.06 ) );
  if ( nvRise > 0.5 ) r.y = abs( r.y );
  bool shiny = nvRough < 0.5;
  #if NV_REFLECT
  if ( shiny ) {
    float open = nvOpen( vNvP, r );
    vec3 town = mix( uNvHorizon * 0.34, uNvHorizon * 0.2, smoothstep( 0.0, 0.5, r.y ) );
    // lit windows across the street
    #if NV_NIGHT
    if ( nvOn > 0.001 && nvRough < 0.13 ) {
      vec2 w = vec2( atan( r.z, r.x ) * 26.0, r.y * 17.0 ), c = smoothstep( 0.0, 0.3, 0.5 - abs( fract( w ) - 0.5 ) );
      town += vec3( 1.0, 0.68, 0.38 ) * step( 0.86, nvH( floor( w ) ) ) * c.x * c.y * 0.24 * nvOn * ( 1.0 - nvRough / 0.13 );
    }
    #endif
    vec3 sky = nvSkyAt( r, nvRough );
    if ( r.y < 0.0 ) { sky = uNvHorizon * 0.24; open = 1.0; }
    seen = mix( town, sky, open );
    #if NV_SURF > 1
    // wet ground and polished floors show what stands on them
    if ( uNvSsr > 0.0 && nvRise > 0.5 && nvRough < 0.34 && nvDist < 70.0 ) {
      vec4 l = nvLastAt( vNvP, r );
      seen = mix( seen, l.rgb, l.a * uNvSsr * smoothstep( 0.34, 0.12, nvRough ) * ( 1.0 - smoothstep( 45.0, 70.0, nvDist ) ) );
    }
    #endif
  } else
  #endif
  seen = mix( uNvHorizon * 0.42, uNvZenith, clamp( r.y * 0.9 + 0.25, 0.0, 1.0 ) );
  nvSpec = seen * sheen * ( nvClass == 11 ? 0.3 : 1.0 );
  #if NV_NIGHT
  if ( nvOn > 0.001 ) {
    // light of lamps and signs baked into one map: pools on the ground that climb the walls next to them
    vec4 L = texture2D( uNvNeon, nvUv );
    float up = vNvP.y - L.a * 64.0 + 8.0, reach = smoothstep( -3.5, -1.5, up ) * ( 1.0 - smoothstep( 3.0, 10.0, up ) );
    vec3 lit = L.rgb * L.rgb * reach * ( 0.3 + 0.7 * max( nvN.y, 0.0 ) ) * 6.0;
    outgoingLight += diffuseColor.rgb * lit * nvOn;
    #if NV_WET && NV_STREAKS
    if ( shiny && nvRise > 0.0 ) {
      // near by every lamp has its own streak, further off they come out of the light maps, where the mirrored ray
      // passes their height; signs are wide enough to come from there always
      vec2 off = r.xz / max( r.y, 0.045 ) * uNvRect.zw;
      float film = max( nvPud, nvWet * nvRise ), away2 = NV_SURF > 1 ? smoothstep( 55.0, 100.0, nvDist ) : smoothstep( 35.0, 65.0, nvDist );
      vec3 one = texture2D( uNvNeon, nvUv + off * 4.6 ).rgb;
      one *= one * ( 1.4 + 3.6 * away2 );
      nvSpec += one * ( sheen * 1.5 + 0.04 * film ) * nvRise * nvOn;
      if ( film > 0.02 && away2 < 1.0 ) nvSpec += nvStreaks( vNvP, nvN, nvEye, nvRough ) * film * ( 1.0 - away2 );
    }
    #endif
  }
  #endif
}
#if NV_GLINT && NV_SURF < 2
if ( nvRough < 0.85 && nvSunC.g > 0.0 ) nvGloss += nvShine( nvSunL, normalize( vViewPosition ), normal, nvSunC );
#endif
outgoingLight += nvSpec + nvGloss;
#include <opaque_fragment>`

// Leaves, fences and railings: thin, many on top of each other, never wet enough to mirror anything.
const CUT_VERT = `
vec4 nvWide = textureLod( uNvNoise, ( position.xz + position.y * 0.7 ) * 0.031, 0.0 );
vNvN = ( 1.0 + vNvD.z * ( nvWide.r - 0.5 ) * 0.4 ) * mix( vec3( 1.05, 1.0, 0.9 ), vec3( 0.95, 1.0, 1.04 ), nvWide.g );`
const CUT_MAP = `
#if NV_NIGHT
float nvOn = uNvNight * ( 1.0 - uNvDark.w * smoothstep( uNvDark.z, uNvDark.z * 0.86, distance( vNvP.xz, uNvDark.xy ) ) );
#endif
vec4 texel = texture( uArr, vec3( vMapUv, floor( vLayer + 0.5 ) ) );
if ( texel.a < alphaTest ) discard;
int nvKind = int( vNvA.x + 0.5 );
float lum = dot( texel.rgb, vec3( 0.299, 0.587, 0.114 ) );
texel.rgb = max( mix( vec3( lum ), texel.rgb, 1.22 ), 0.0 );
#if NV_LEAVES
texel.rgb *= vNvN; // their tone, from the corners
nvLeaf = nvKind == 7 ? 0.55 : 0.0;
#endif
nvRough = vNvC.x; nvF0 = vec3( vNvC.y );
#if NV_NIGHT
if ( nvKind == 4 || nvKind == 5 ) { float hi = max( texel.r, max( texel.g, texel.b ) ); totalEmissiveRadiance += ( nvKind == 4 ? pow( texel.rgb / max( hi, 0.02 ), vec3( 1.7 ) ) * hi * 5.0 : texel.rgb * texel.rgb * vNvA.y * 3.2 ) * nvOn; }
else if ( nvKind == 6 ) totalEmissiveRadiance += ( texel.rgb * 0.5 + 0.5 ) * vec3( 1.0, 0.82, 0.56 ) * smoothstep( 0.1, 0.5, lum ) * 4.5 * nvOn;
#endif
#if NV_WET
{
  float nvWet = uNvFx.x * vNvA.z * smoothstep( -2.2, -0.9, vNvP.y - texture2D( uNvCover, ( vNvP.xz - uNvRect.xy ) * uNvRect.zw ).r );
  texel.rgb *= 1.0 - 0.3 * nvWet; nvRough = mix( nvRough, 0.34, nvWet * 0.8 );
}
#endif
diffuseColor *= texel;`
const CUT_LIGHT = `
{
  #if NV_LEAVES
  float nv = saturate( dot( normal, normalize( vViewPosition ) ) );
  nvGloss += mix( uNvHorizon * 0.42, uNvZenith, 0.6 ) * ( nvLeaf > 0.0 ? vec3( 0.045 ) : nvSheen( nvF0, nvRough, max( nv, 0.05 ) ) );
  #endif
  #if NV_NIGHT
  vec4 L = texture2D( uNvNeon, ( vNvP.xz - uNvRect.xy ) * uNvRect.zw );
  float up = vNvP.y - L.a * 64.0 + 8.0;
  outgoingLight += diffuseColor.rgb * L.rgb * L.rgb * smoothstep( -3.5, -1.5, up ) * ( 1.0 - smoothstep( 3.0, 10.0, up ) ) * 3.4 * nvOn;
  #endif
}
outgoingLight += nvGloss;
#include <opaque_fragment>`

// what can be left out, each as if it had never been written; off: one bit for each in this order
export const PARTS = ['grain', 'wear', 'repeat', 'glint', 'reflect', 'streaks', 'ripples', 'rooms', 'leaves']

export function patchCity(shader, { level, night, wet, off = 0, cutout }) {
  const define = `\n#define NV_SURF ${level}\n#define NV_NIGHT ${night ? 1 : 0}\n#define NV_WET ${wet ? 1 : 0}\n` + PARTS.map((n, i) => `#define NV_${n.toUpperCase()} ${off >> i & 1 ? 0 : 1}\n`).join('')
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>' + VERT_PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>' + (cutout ? VERT.replace('vNvN = normal;', CUT_VERT) : VERT))
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + define + FRAG_PARS)
    .replace('#include <lights_lambert_pars_fragment>', LIGHTS_PARS)
    .replace('#include <map_fragment>', cutout ? CUT_MAP : MAP)
    .replace('#include <normal_fragment_maps>', cutout ? '' : NORMAL)
    .replace('#include <opaque_fragment>', cutout ? CUT_LIGHT : LIGHT)
}
