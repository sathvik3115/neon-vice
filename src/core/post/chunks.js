// Pieces of shader that every pass over the picture may use, and the uniforms they need (renderer.uniforms, shared by all).
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export const uniforms = {
  nvDepth: { value: null },                    // depth of this picture, as the graphics card keeps it
  nvSolid: { value: null },                    // half size: metres along the view axis, of the last finished picture
  nvLens: { value: new THREE.Vector4(1, 1, 0.1, 1000) },   // projection x and y, near, far
  nvEye: { value: new THREE.Matrix4() },       // camera to world
  nvWas: { value: new THREE.Matrix4() },       // world to the last finished picture
  nvTime: { value: 0 },
}

export const chunks = {
  // viewZ: metres along the view axis (the far plane where there is only sky). worldAt: what is seen at this spot.
  depth: `
uniform highp sampler2D nvDepth; uniform highp vec4 nvLens; uniform highp mat4 nvEye;
float viewZ( highp sampler2D depth, vec2 uv ) { highp float d = textureLod( depth, uv, 0.0 ).r; return nvLens.z * nvLens.w / ( nvLens.w - d * ( nvLens.w - nvLens.z ) ); }
vec3 viewRay( vec2 uv ) { return vec3( ( uv * 2.0 - 1.0 ) / nvLens.xy, -1.0 ); }
vec3 worldAt( vec2 uv ) { return ( nvEye * vec4( viewRay( uv ) * viewZ( nvDepth, uv ), 1.0 ) ).xyz; }
`,
  // for things in the scene itself (soft particles): how many metres of air lie between this spot and the solid thing
  // behind it, by the last finished picture; 1000 where that did not show the spot
  solid: `
uniform highp sampler2D nvSolid; uniform highp mat4 nvWas;
float airBehind( vec3 world ) {
  highp vec4 p = nvWas * vec4( world, 1.0 ); vec2 uv = p.xy / p.w * 0.5 + 0.5;
  if ( p.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return 1000.0;
  return textureLod( nvSolid, uv, 0.0 ).r - p.w;
}
`,
  // even noise that changes from pixel to pixel: for steps of a march and turned sample patterns
  noise: `
float grainAt( vec2 pixel ) { return fract( 52.9829189 * fract( dot( pixel, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`,
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'
export const quads = new Set()

// one pass over the whole target. fragment: the body with its own uniforms, vUv is there, write gl_FragColor.
export function quad({ name, fragment, uniforms: own = {}, defines, blending = THREE.NoBlending, screen = false }) {
  const material = new THREE.ShaderMaterial({ name, defines: defines || {}, uniforms: { ...uniforms, ...own }, vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragment, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending, transparent: blending !== THREE.NoBlending })
  const q = new FullScreenQuad(material), out = { material, uniforms: material.uniforms, screen, mesh: q._mesh, render: (three) => q.render(three), dispose() { quads.delete(out); material.dispose() } }
  quads.add(out)
  return out
}
