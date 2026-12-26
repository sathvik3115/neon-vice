import { KINDS } from './kinds.js'

// Where a particle is follows from its age alone: start, speed, weight, drag and the wind it was let go in.
const MOVE = `
attribute vec4 a0, a1, a2, a3, a4; // place, birth | speed, life | size, growth, weight, drag | colour | ground, kind + seed, wind
uniform float uNow; uniform vec4 uKind[ ${KINDS.length * 3} ];
varying vec2 vUv; varying vec4 vCol; varying vec4 vMix; // tear, heat, height above the ground in sizes, thinness
#ifdef NV_SOFT
varying vec3 vAt;
#endif
#include <fog_pars_vertex>
vec4 kA, kB, kC; float seed, age, life, size, floorY, young;
vec3 place, speed;

bool move() {
  float id = floor( a4.y ); int row = int( id ) * 3;
  kA = uKind[ row ]; kB = uKind[ row + 1 ]; kC = uKind[ row + 2 ];
  seed = fract( a4.y ); age = uNow - a0.w; life = a1.w; floorY = a4.x;
  if ( age < 0.0 || age >= life ) return false;
  young = age / life;
  size = max( 0.0, a2.x + a2.y * age * ( 1.0 - 0.3 * young ) );
  float g = a2.z, k = max( a2.w, 0.05 ), hop = kA.w;
  vec3 wind = vec3( a4.z, 0.0, a4.w );
  if ( hop > 0.0 ) {
    // free fall, three hops, rest
    g = max( g, 0.5 );
    float h = max( a0.y - floorY, 0.0 ), u = sqrt( a1.y * a1.y + 2.0 * g * h ), T = ( a1.y + u ) / g, y = 0.0, vy = 0.0, way = T, slow = 0.6, left = age - T;
    if ( left < 0.0 ) { y = h + a1.y * age - 0.5 * g * age * age; vy = a1.y - g * age; way = age; slow = 1.0; }
    else {
      float e = u * hop; bool lies = true;
      for ( int i = 0; i < 3; i ++ ) {
        float D = 2.0 * e / g;
        if ( left < D ) { y = e * left - 0.5 * g * left * left; vy = e - g * left; way += slow * left; lies = false; break; }
        left -= D; way += slow * D; e *= hop; slow *= 0.55;
      }
      if ( lies ) slow = 0.0;
    }
    place = vec3( a0.x + a1.x * way, floorY + y + size * 0.2, a0.z + a1.z * way );
    speed = vec3( a1.x * slow, vy, a1.z * slow );
  } else {
    float x = exp( - k * age ), E = ( 1.0 - x ) / k;
    vec3 push = wind * k - vec3( 0.0, g, 0.0 );
    place = a0.xyz + a1.xyz * E + push * ( ( age - E ) / k );
    speed = a1.xyz * x + push * E;
    if ( kB.x > 0.0 ) { vec3 q = age * kB.y * vec3( 1.0, 1.31, 0.87 ) + seed * vec3( 41.0, 73.0, 113.0 ); place += ( sin( q ) + 0.5 * sin( q.yzx * 1.9 ) ) * vec3( 1.0, 0.55, 1.0 ) * kB.x * ( 1.0 - exp( - age * 1.3 ) ) * min( 1.0, 0.25 + size ); }
    if ( hop < 0.0 ) { if ( place.y < floorY ) return false; }
    else if ( kC.z != 1.0 ) place.y = max( place.y, floorY + size * 0.22 );
  }
  return true;
}

// the four corners, turned to the camera; returns the place in view space
vec4 corner( out vec2 turnTo ) {
  vec2 c = position.xy * size * 0.5; float w = 0.0, a;
  #ifdef NV_HEAT
    c.x *= kA.y;
  #endif
  vec4 mv; vec2 off;
  turnTo = vec2( 1.0, 0.0 );
  if ( kC.z == 1.0 ) {
    a = seed * 6.283 + kC.x * age; turnTo = vec2( cos( a ), sin( a ) );
    vec3 q = place + vec3( c.x * turnTo.x - c.y * turnTo.y, 0.0, c.x * turnTo.y + c.y * turnTo.x );
    mv = viewMatrix * vec4( q, 1.0 ); w = 1.0;
  } else {
    if ( kA.z > 0.0 ) {
      vec2 d = ( viewMatrix * vec4( speed, 0.0 ) ).xy; float l = length( d );
      d = l > 1e-3 ? d / l : vec2( 0.0, 1.0 );
      off = d * position.y * ( size * 0.5 + l * kA.z * 0.5 ) + vec2( d.y, - d.x ) * c.x;
      turnTo = vec2( d.y, - d.x );
    } else {
      if ( kC.z == 2.0 ) { c.y += size * 0.5; a = 0.0; }
      else if ( kC.z == 3.0 ) a = ( seed - 0.5 ) * 0.5;
      else a = ( seed * 6.283 + kC.x * age * ( seed > 0.5 ? 1.0 : - 1.0 ) );
      turnTo = vec2( cos( a ), sin( a ) );
      off = vec2( c.x * turnTo.x - c.y * turnTo.y, c.x * turnTo.y + c.y * turnTo.x );
    }
    mv = viewMatrix * vec4( place, 1.0 );
    mv.xy += off;
    w = floorY > - 900.0 ? clamp( ( place.y + dot( viewMatrix[ 1 ].xy, off ) - floorY ) / ( 0.04 + size * 0.3 ), 0.0, 1.0 ) : 1.0;
  }
  float pic = kA.x + floor( fract( seed * 7.31 ) * kA.y * 0.9999 );
  vec2 flip = kC.z > 1.0 && fract( seed * 13.7 ) > 0.5 ? vec2( - 1.0, 1.0 ) : vec2( 1.0 );
  vUv = ( vec2( mod( pic, 4.0 ), floor( pic * 0.25 ) ) + 0.5 + position.xy * flip * 0.496 ) * 0.25;
  if ( flip.x < 0.0 ) turnTo.x = - turnTo.x;
  vMix = vec4( kB.w * young * young, 0.0, w, kC.w );
  #ifdef NV_SOFT
    vAt = cameraPosition + ( vec4( mv.xyz, 0.0 ) * viewMatrix ).xyz;
  #endif
  return mv;
}
`

export const CLOUD_VERT = `
uniform highp sampler2D uNvCover; uniform sampler2D uNvLamps; uniform vec4 uNvRect; uniform float uNvNight;
uniform vec3 uSun, uSunTo, uSkyUp, uSkyDown, uGlowCol, uBeamTo; uniform vec4 uGlowAt, uBeam;
varying vec3 vSky, vSunCol, vSunTo;
${MOVE}
void main() {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  vUv = vec2( 0.0 ); vCol = vec4( 0.0 ); vMix = vec4( 0.0 ); vSky = vSunCol = vec3( 0.0 ); vSunTo = vec3( 0.0, 0.0, 1.0 );
  if ( ! move() ) return;
  vec2 t; vec4 mvPosition = corner( t );
  gl_Position = projectionMatrix * mvPosition;
  float depth = - mvPosition.z;
  // appears, stays, thins out; nothing large stands right in front of the eyes
  float a = smoothstep( 0.0, max( kB.z, 1e-3 ), young ) * ( 1.0 - smoothstep( kA.w > 0.0 ? 0.85 : 0.35, 1.0, young ) );
  a *= smoothstep( 0.15 + min( size, 4.0 ) * 0.3, 0.4 + min( size, 4.0 ) * 1.1, depth );
  vCol = vec4( a3.rgb, a3.a * a );
  if ( vCol.a < 0.003 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
  // sunlight that gets past the houses, three looks at the height map on the way to the sun
  float sun = 1.0;
  if ( uSun.r + uSun.g > 0.02 ) for ( int i = 0; i < 3; i ++ ) {
    vec3 q = place + uSunTo * ( i == 0 ? 2.5 : i == 1 ? 9.0 : 26.0 );
    sun *= smoothstep( - 1.6, 0.6, q.y - textureLod( uNvCover, ( q.xz - uNvRect.xy ) * uNvRect.zw, 0.0 ).r );
  }
  vSunCol = uSun * sun;
  vSky = mix( uSkyDown, uSkyUp, 0.62 ); vSky = mix( vec3( dot( vSky, vec3( 0.3, 0.59, 0.11 ) ) ), vSky, 0.6 );
  if ( uNvNight > 0.01 ) {
    vec4 L = textureLod( uNvLamps, ( place.xz - uNvRect.xy ) * uNvRect.zw, 0.0 );
    float up = place.y - L.g * 64.0 + 8.0;
    vSky += mix( vec3( 1.0, 0.58, 0.24 ), vec3( 0.86, 0.92, 1.0 ), L.b ) * L.r * uNvNight * smoothstep( - 3.5, - 1.0, up ) * ( 1.0 - smoothstep( 5.0, 13.0, up ) ) * 0.9;
  }
  if ( uGlowAt.w > 0.0 ) { vec3 d = uGlowAt.xyz - place; vSky += uGlowCol * uGlowAt.w / ( 1.0 + dot( d, d ) ); }
  if ( uBeam.w > 0.0 ) { vec3 d = place - uBeam.xyz; float l = max( length( d ), 1.0 ); vSky += vec3( 1.0, 0.93, 0.78 ) * uBeam.w * smoothstep( 0.8, 0.95, dot( d / l, uBeamTo ) ) / pow( l, 1.2 ); }
  // the sun as seen by the picture, which may lie turned
  vec3 s = ( viewMatrix * vec4( uSunTo, 0.0 ) ).xyz;
  vSunTo = vec3( s.x * t.x + s.y * t.y, - s.x * t.y + s.y * t.x, s.z );
  vMix.y = kC.y * ( 1.0 - smoothstep( 0.0, kC.y > 2.0 ? 0.62 : 0.3, young ) );
  #include <fog_vertex>
}`

const SOFT = `
// the distance picture holds near and far by turns, like a chess board: two neighbours together give an even edge
float softAt( float from, float to ) {
  highp vec4 p = nvWas * vec4( vAt, 1.0 ); vec2 uv = p.xy / p.w * 0.5 + 0.5;
  if ( p.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return 1.0;
  ivec2 e = textureSize( nvSolid, 0 ), q = min( ivec2( uv * vec2( e ) ), e - ivec2( 2, 1 ) );
  return 0.5 * ( smoothstep( from, to, texelFetch( nvSolid, q, 0 ).r - p.w ) + smoothstep( from, to, texelFetch( nvSolid, q + ivec2( 1, 0 ), 0 ).r - p.w ) );
}
`

const FIRE = `
vec3 fire( float h ) { h = clamp( h, 0.0, 1.0 ); return vec3( smoothstep( 0.06, 0.5, h ) , smoothstep( 0.1, 0.9, h ) * 0.66, smoothstep( 0.5, 1.15, h ) * 0.42 ) * smoothstep( 0.0, 0.42, h ); }`

export const CLOUD_FRAG = `
uniform sampler2D uSheet;
varying vec2 vUv; varying vec4 vCol, vMix; varying vec3 vSky, vSunCol, vSunTo;
#include <fog_pars_fragment>
#ifdef NV_SOFT
varying vec3 vAt;
NV_SOLID
${SOFT}
#endif
${FIRE}
void main() {
  vec4 s = texture2D( uSheet, vUv );
  float a = smoothstep( vMix.x * 0.8, vMix.x + 0.75, s.a ) * vCol.a * smoothstep( 0.0, 1.0, vMix.z );
  #ifdef NV_SOFT
    if ( a > 0.004 ) a *= softAt( 0.0, 0.55 );
  #endif
  if ( a < 0.004 ) discard;
  vec3 n = vec3( s.rg * 2.0 - 1.0, 0.0 ); n.z = sqrt( max( 0.0, 1.0 - dot( n.xy, n.xy ) ) ); n = normalize( n * vec3( 0.7, 0.7, 1.0 ) + vec3( 0.0, 0.0, 0.05 ) );
  float face = dot( n, vSunTo ), lit = mix( max( face, 0.0 ), face * 0.35 + 0.65, 0.35 + vMix.w * 0.65 );
  // looking into the sun, thin edges light up
  float through = vMix.w * pow( max( 0.0, - vSunTo.z ), 6.0 ) * ( 1.0 - s.a * 0.7 ) * 1.6;
  vec3 c = vCol.rgb * ( vSky * ( 0.78 + 0.22 * n.y ) * ( 0.82 + 0.18 * s.b ) + vSunCol * ( lit * ( 0.75 + 0.25 * s.b ) + through ) );
  if ( vMix.y > 0.0 ) c += fire( s.b * min( 1.0, vMix.y ) * 1.25 ) * vMix.y;
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

export const GLOW_VERT = `
${MOVE}
void main() {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  vUv = vec2( 0.0 ); vCol = vec4( 0.0 ); vMix = vec4( 0.0 );
  if ( ! move() ) return;
  vec2 t; vec4 mvPosition = corner( t );
  gl_Position = projectionMatrix * mvPosition;
  float a = smoothstep( 0.0, max( kB.z, 1e-3 ), young ) * ( 1.0 - smoothstep( 0.4, 1.0, young ) ) * smoothstep( 0.1, 0.3 + min( size, 2.0 ) * 0.5, - mvPosition.z );
  vCol = vec4( a3.rgb * a3.a * a, a );
  if ( kA.w > 0.0 ) vCol.rgb *= mix( vec3( 1.0 ), vec3( 0.8, 0.3, 0.08 ), young ); // metal cools as it flies
  vMix.y = kC.y * a3.a * ( 1.0 - 0.55 * young );
  #include <fog_vertex>
}`

export const GLOW_FRAG = `
uniform sampler2D uSheet;
varying vec2 vUv; varying vec4 vCol, vMix;
#include <fog_pars_fragment>
#ifdef NV_SOFT
varying vec3 vAt;
NV_SOLID
${SOFT}
#endif
${FIRE}
void main() {
  vec4 s = texture2D( uSheet, vUv );
  float a = smoothstep( vMix.x, vMix.x + 0.6, s.a );
  vec3 c = vCol.rgb * s.a;
  if ( vMix.y > 0.0 ) c = fire( s.b * ( 0.45 + 0.8 * vCol.a ) ) * vMix.y * a * vCol.a * ( 0.55 + 0.45 * vCol.rgb );
  #ifdef NV_SOFT
    c *= softAt( - 0.05, 0.3 );
  #endif
  if ( max( c.r, c.g ) < 0.004 ) discard;
  // haze takes light away and must not add its own colour a second time: what it does to black is subtracted
  gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
  {
    #include <fog_fragment>
  }
  vec3 dark = gl_FragColor.rgb;
  gl_FragColor.rgb = c;
  {
    #include <fog_fragment>
  }
  gl_FragColor.rgb = max( gl_FragColor.rgb - dark, 0.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Hot air and shock rings, for the layer that shifts the finished picture: red to the right, green upwards, in pixels.
export const HEAT_VERT = `
uniform float uHigh;
varying vec4 vHeat; varying vec3 vAir;
${MOVE}
void main() {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vUv = vec2( 0.0 ); vCol = vMix = vHeat = vec4( 0.0 ); vAir = vec3( 0.0 );
  if ( ! move() ) return;
  vec2 t; vec4 mvPosition = corner( t );
  float depth = - mvPosition.z;
  if ( depth < 0.3 ) return;
  gl_Position = projectionMatrix * mvPosition;
  float a = smoothstep( 0.0, max( kB.z, 1e-3 ), young ) * ( 1.0 - smoothstep( 0.3, 1.0, young ) );
  // no more shift than the thing is large on the screen
  float shown = size * projectionMatrix[ 1 ][ 1 ] * 540.0 / depth;
  vHeat = vec4( position.xy, depth, a3.a * a * min( 1.0, shown / 24.0 ) * uHigh / 1080.0 );
  vAir = vec3( seed * 17.0 + position.x * kA.y * 0.06, position.y * 0.05 - uNow * 0.11, kA.x );
}`

export const HEAT_FRAG = `
uniform sampler2D uNoise; uniform vec2 uSize;
varying vec4 vHeat; varying vec3 vAir;
NV_DEPTH
void main() {
  float r = length( vHeat.xy );
  if ( r > 1.0 ) discard;
  vec2 shift = vAir.z > 0.5 ? vHeat.xy / max( r, 0.05 ) * smoothstep( 0.5, 0.86, r ) * smoothstep( 1.0, 0.88, r )
    : ( texture2D( uNoise, vAir.xy ).rg + texture2D( uNoise, vAir.xy * 1.7 + 0.37 ).gr - 1.0 ) * 1.6 * smoothstep( 1.0, 0.25, r );
  // bends only what stands behind it
  vec2 at = gl_FragCoord.xy / uSize;
  shift *= vHeat.w * smoothstep( 0.05, 0.8, viewZ( nvDepth, at ) - vHeat.z );
  // nor does it fetch from what stands before it
  shift *= smoothstep( 0.05, 0.8, viewZ( nvDepth, at + shift / vec2( textureSize( nvDepth, 0 ) ) ) - vHeat.z );
  gl_FragColor = vec4( shift, 0.0, 0.0 );
}`
