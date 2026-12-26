// From the people library (~/Downloads/neon-vice-chars/lab); changes for the game are marked "game:".
import * as THREE from 'three'
import { personMaterial, dress } from './paint.js'
// Newly modelled garments (scripts/garments.py): own mesh on the same bones, own cloth, same fabrics and patterns as the body.
export const px = (v) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t }, WHITE = px(255), TOP = px(60)
// stitching along every edge, buttons on one front edge and pockets, all measured in metres on the garment itself
const STY = { coat: [1, 0.115, 0.0125, 2], jacket: [1, 0.075, 0.0095, 1], shirt: [1, 0.082, 0.0055, 0], puffer: [2, 0, 0, 1], mini: [0, 0, 0, 0], midi: [0, 0, 0, 0], maxi: [0, 0, 0, 0] }
// game: one shader for every kind of garment. uSew: middle of the body, hem, top of the front. uSty: front (0 none, 1 buttons, 2 zip),
// distance of the buttons, their size, pockets. uFit: width and length of the lapel, start of the buttons, height of the pockets; w < 0: slanted ones
function sew(m, name, d, spec, look) {
  const [front, gap, rad, pocket] = STY[name], old = m.onBeforeCompile, key = m.customProgramCacheKey(), coat = name === 'coat'
  const u = {
    uSew: { value: new THREE.Vector4(d.zc, d.lo, look.eye[2] - 0.36, front === 0 ? 0.016 : coat ? 0.008 : 0.005) }, uSty: { value: new THREE.Vector4(front, gap || 1, rad || 1, pocket) },
    uFit: { value: new THREE.Vector4(name === 'shirt' ? 0.045 : 0.06, coat ? 0.2 : 0.14, coat ? 0.3 : 0.05, coat ? 0.36 : -0.1) },
  }
  m.onBeforeCompile = (s, r) => {
    old(s, r); Object.assign(s.uniforms, u)
    s.vertexShader = 'uniform vec4 uSew;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 pn = projectionMatrix * vec4(mvPosition.xyz * (1. - uSew.w / length(mvPosition.xyz)), 1.); gl_Position.z = pn.z / pn.w * gl_Position.w; }`)
    const mk = s.fragmentShader.match(/^.*\bgId = int[^\n]*$/m)?.[0]
    if (!mk) return console.error('garment: marker missing')
    s.fragmentShader = 'uniform vec4 uSew, uSty, uFit;\n' + s.fragmentShader.replace(mk, () => mk + `
{ float e = vMapUv.x, run = (vB.x + vB.y * 1.3 + vB.z) * 260., px = max(fwidth(e), 1e-5), line = (1. - smoothstep(.0006, .0006 + px, abs(e - .0085))) * step(.35, fract(run)) * smoothstep(.0025, .0008, px); diffuseColor.rgb *= 1. - .38 * line; diffuseColor.rgb *= .80 + .20 * smoothstep(.0, .0035, e); if (!gl_FrontFacing) diffuseColor.rgb *= .42;
  float rad = uSty.z, ax = abs(vB.x);
  if (uSty.x == 1.) {
    float W = uFit.x * smoothstep(uSew.z - uFit.y, uSew.z + .05, vB.y) * step(ax, .17), q = e - W, w = max(px, .0007);
    if (W > .004) { diffuseColor.rgb *= 1. + .10 * step(q, 0.); diffuseColor.rgb *= 1. - .62 * (1. - smoothstep(0., .0016 + w, abs(q))); diffuseColor.rgb *= 1. - .30 * step(0., q) * (1. - smoothstep(0., .011, q)); }
    if (vB.z > uSew.x && vB.x > 0. && vB.x < .14 && vB.y > uSew.y + uFit.z && vB.y < uSew.z) { float y = (fract(vB.y / uSty.y) - .5) * uSty.y; vec2 c = vec2(e - .019, y); float l = length(c); vec3 b = mix(vec3(.09, .075, .06), vec3(.24, .2, .16), smoothstep(rad, rad * .6, l)); b *= 1. - .8 * step(length(abs(c) - rad * .22), rad * .13); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * (1. - smoothstep(rad, rad * 1.5, l))), b, 1. - smoothstep(rad - px, rad + px, l)); }
  } else if (uSty.x == 2. && vB.z > uSew.x && ax < .14 && e < .007) diffuseColor.rgb = mix(vec3(.03), vec3(.55), step(.5, fract(vB.y * 330.)) * step(e, .0045));
  if (uSty.w > 0. && vB.z > uSew.x) { vec2 p = vec2(ax - .125, vB.y - uSew.y - abs(uFit.w)); if (uFit.w < 0.) p.x += p.y * .35; vec2 a = abs(p) - (uSty.w > 1.5 ? vec2(.062, .018) : vec2(.010, .062)); float q = max(a.x, a.y), w = fwidth(q); diffuseColor.rgb *= 1. - .55 * (1. - smoothstep(.0009, .0009 + w, abs(q))); diffuseColor.rgb *= 1. - .10 * step(q, 0.); }
}`)
  }
  m.customProgramCacheKey = () => key + 'sewn'
}
export function detail(c, k) { if (c.level === k) return; if (c.level === 2) c.fresh = true; c.level = k; c.h = k ? 2 : 1 }
// the refined surface contains the coarser ones: corner points come first, so lighter versions are only shorter index lists
function lighter(d, idx) {
  const out = [{ i: idx, top: Infinity }]; let T = idx.slice(0, d.o * 3)
  for (let l = 0; l < d.lv; l++) { const m = T.length / 12, lo = (t) => Math.min(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]), rev = T[2] === lo(0), N = new Uint16Array(m * 3); let top = 0
    for (let t = 0; t < m; t++) { const a = lo(t), b = lo(t + m), c = lo(t + 2 * m); N[t * 3] = rev ? c : a; N[t * 3 + 1] = b; N[t * 3 + 2] = rev ? a : c; top = Math.max(top, a, b, c) } out.push({ i: N, top: top + 1 }); T = N }
  return out.map(o => ({ i: new THREE.BufferAttribute(o.i, 1), top: o.top }))
}
// game: g comes from store.js: { geo, lists, meta, cloth }
export { lighter }
export function wearGarment(g, body, look, name, spec, fabric, moving) {
  const pm = personMaterial({ map: WHITE, side: THREE.DoubleSide, alphaTest: 0 }, { ...look, id: '', cyl: null, med: new Array(9).fill(1.65), fz: 9 }, TOP, moving, null, true)
  dress(pm.u, { 3: fabric || 'cotton' }, { 3: spec }); sew(pm.m, name, g.meta, spec, look)
  return { pm, name }
}
