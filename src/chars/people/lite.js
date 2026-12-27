// The light coat of paint for people who are not close: same colours and patterns, none of the fine work.
import * as THREE from 'three'
import { COMMON, STEADY, PICTURE, covered } from './paint.js'

const COLOUR = `
gAA = 1.0; int k_ = 0; gId = int(texture2D(uId, vMapUv).r * 12.75 + .5);
if (gId > 0 && gId < 9) { vec4 tint = uTint[gId], pt = uPat[gId];
  if (tint.a > 0.) { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / max(uMed[gId], .002); l = mix(1., pow(clamp(l, .12, 2.6), .8), tint.a); vec3 c = tint.rgb;
    if (pt.a > 0.) { float two; gAA = .001; float k = pattern(pt.a, plane(), two); c = mix(mix(c, pt.rgb, k), uPatB[gId], two); } diffuseColor.rgb = c * l; } }`

// u: uniforms of dress() in person.js
export function liteMaterial(map, u, side = THREE.FrontSide, cloth = false) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, side })
  m.userData.u = u
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); covered(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; varying vec3 vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position; vBN = normal;')
    if (cloth) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 clothO; attribute vec3 clothN;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal += clothN;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += clothO;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON.replace('flat varying mat3 vBV; varying float vJaw;', '')).replace('#include <map_fragment>', PICTURE + COLOUR).replace('#include <normal_fragment_begin>', STEADY)
  }
  m.customProgramCacheKey = () => 'person-lite' + (cloth ? 'c' : '')
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.customProgramCacheKey = () => 'person-lite-d'
  return { m, depth, u }
}
// a band in the team's colour round the left upper arm, on skin, sleeves and coats alike. u: { uBand: colour and 1 or 0, uBandAt: from, to }
export function band(m, u) {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => {
    old(s, r); Object.assign(s.uniforms, u)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec4 uBand; uniform vec2 uBandAt;\n#include <common>').replace('#include <roughnessmap_fragment>', 'if (uBand.w > 0. && vB.x > uBandAt.x && vB.x < uBandAt.y) diffuseColor.rgb = uBand.rgb;\n#include <roughnessmap_fragment>')
  }
  m.customProgramCacheKey = () => key + 'band'
}
const v4 = () => Array.from({ length: 9 }, () => new THREE.Vector4())
export const liteUniforms = (ids, med) => ({ uId: { value: ids }, uTint: { value: v4() }, uPat: { value: v4() }, uPatB: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uMed: { value: med }, uFab: { value: new Array(9).fill(0) } })
