// From the people library (~/Downloads/neon-vice-chars/lab); changes for the game are marked "game:".
import * as THREE from 'three'
// Shorter sleeves and trouser legs, bare limbs and gloves on the same body, plus "tucking" what is worn under a coat.
// Works on top of personMaterial without touching it. Limbs get a natural profile; the cut itself is exact per pixel.
const VS = /* glsl */`
uniform vec4 uCut; uniform vec4 uShoe; uniform vec3 uArm, uHipJ, uKneeJ, uAnkJ; uniform vec2 uSpan; uniform float uSize, uTuck, uSlim; uniform vec2 uHat; varying float vBare; float gLoose; attribute float hairV;
vec3 limbs(vec3 p, inout vec3 n) { gLoose = 1.; vBare = 0.;
  if (uHat.x > 0. && p.y > uHat.x && abs(p.x) < .2) { float k = smoothstep(uHat.x, uHat.x + .02, p.y); p.x *= 1. - .10 * k; p.z = mix(p.z, uHat.y, .10 * k); p.y = mix(p.y, uHat.x + (p.y - uHat.x) * .72, k); } // game: hair pressed in under a hat
  float ax = abs(p.x);
  if (ax > uCut.x && ax < uSpan.y && p.y > uArm.y - .2) { float t = (ax - uArm.x) / (uSpan.y - uArm.x); float R = uSize * mix(mix(.060, .046, smoothstep(0., .45, t)), .029, smoothstep(.56, 1., t)) + uSize * .006 * exp(-pow((t - .62) / .1, 2.)); vec2 d = p.yz - uArm.yz; float r = length(d) + 1e-5, k = 1.; if (r > R) { p.yz = mix(p.yz, uArm.yz + d / r * R, k); n = normalize(mix(n, vec3(0., d / r), .75 * k)); } vBare = 1.; gLoose = 0.; }
  if (uCut.x < 5. && ax >= uSpan.y && ax < uSpan.y + .055 && p.y > uArm.y - .2) { float R = uSize * mix(.0295, .050, (ax - uSpan.y) / .055); vec2 d = p.yz - uArm.yz; float r = length(d) + 1e-5; if (r > R) { p.yz = uArm.yz + d / r * R; n = normalize(mix(n, vec3(0., d / r), .6)); } gLoose = 0.; }
  if (p.y < uCut.y && p.y > uShoe.x - .03 && ax < .34) { vec3 h = uHipJ, m = uKneeJ, a = uAnkJ; float s = p.x < 0. ? -1. : 1.; h.x *= s; m.x *= s; a.x *= s; float up = smoothstep(m.y - .02, m.y + .02, p.y); vec3 c = mix(mix(a, m, clamp((p.y - a.y) / (m.y - a.y), 0., 1.)), mix(m, h, clamp((p.y - m.y) / (h.y - m.y), 0., 1.)), up);
    float u = clamp((p.y - a.y) / (m.y - a.y), 0., 1.), w = clamp((p.y - m.y) / (h.y - m.y), 0., 1.); float R = mix(mix(.036, .052, smoothstep(.12, .62, u)) + .003 * smoothstep(.8, 1., u), mix(.053, .086, w), up) * uSize; c.z -= .010 * uSize * exp(-pow((u - .66) / .24, 2.)) * (1. - up); vec2 d = p.xz - c.xz; float r = length(d) + 1e-5; if (r > R) { p.xz = c.xz + d / r * R; n = normalize(mix(n, vec3(d.x / r, 0., d.y / r), .75)); } vBare = 1.; gLoose = 0.; }
  if (uSlim > 0. && ax < uSpan.y && p.y > uArm.y - .2) p.yz = mix(p.yz, uArm.yz, .24 * smoothstep(uArm.x - .085, uArm.x + .02, ax) * (1. - smoothstep(uSpan.y - .06, uSpan.y, ax))); // game: shoulders come in with the coat (slim() in store.js)
  if (uTuck > 0. && hairV < .5 && ax < uSpan.y - .05 && p.y > uShoe.y && p.y < uShoe.z) { float open_ = (p.z > uArm.z + .01 && uShoe.w < .5) ? 1. - smoothstep(.050, .115, ax) : 0.; p -= n * uTuck * (1. - .85 * open_); gLoose = .1; }
  if (uSlim > 0. && hairV < .5 && p.y > uShoe.y && p.y < uShoe.z) { // game: what a sleeve or a back covers stays inside it, buckles and buttons too
    if (ax > uArm.x + .02 && ax < uSpan.y - .016 && p.y > uArm.y - .2) { float t = (ax - uArm.x) / (uSpan.y - uArm.x), R = uSlim * mix(.060, .030, t); vec2 d = p.yz - uArm.yz; float r = length(d) + 1e-5; if (r > R) p.yz = uArm.yz + d / r * R; }
    else if (ax < uArm.x && p.z < uArm.z) p.z = uArm.z + (p.z - uArm.z) * .84; }
  return p; }`
const FS = /* glsl */`
{ float ax = abs(vB.x); bool cloth_ = gId == 3 || gId == 4; float hem = 1.;
  if (ax < uSpan.y + .05 && (cloth_ || gId == 5 || gId == 6 || gId == 7) && ax > uCut.x && vB.y > uArm.y - .2) { gId = 1; diffuseColor.rgb = uBare; hem = smoothstep(uCut.x, uCut.x + .012, ax); }
  else if (uCut.y > 0. && ax < .34 && gId == 5 && vB.y < uShoe.x) { gId = 6; diffuseColor.rgb = uSole; }
  else if (uCut.y > 0. && ax < .34 && vB.y < uCut.y && (gId == 5 || gId == 7 || gId == 3 || gId == 4 || (gId == 6 && vB.y > uShoe.x))) { gId = 1; diffuseColor.rgb = uTights.a > 0. ? mix(uBare, uTights.rgb, uTights.a) : uBare; hem = smoothstep(uCut.y, uCut.y - .012, vB.y); }
  else if (cloth_ && ax > uCut.x - .02 && uCut.x < 5.) hem = .86 + .14 * smoothstep(.0, .0022, abs(ax - uCut.x + .017));
  else if (gId == 5 && vB.y < uCut.y + .024) hem = .84 + .16 * smoothstep(.0, .0022, abs(vB.y - uCut.y - .020));
  else if (gId == 1 && ax > uGlove.x && ax < uGlove.y && vB.y > uArm.y - .2) gId = 8;
  diffuseColor.rgb *= mix(.55, 1., hem); }`
export function limbUniforms(root, mesh, idImg, map) {
  const at = (n) => { const v = new THREE.Vector3(); for (let o = root.getObjectByName(n); o && o.isBone; o = o.parent) v.add(o.userData.rest || o.position); return v }, a = at('LeftArm'), w = at('LeftHand'), h = at('LeftUpLeg'), k = at('LeftLeg'), f = at('LeftFoot'), hip = at('Hips'), neck = at('Neck')
  const px = (img, n = 256) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, n, n); return x.getImageData(0, 0, n, n).data }, I = { get: (o) => idImg.data[Math.min(idImg.height - 1, (o >> 10) * idImg.height >> 8) * idImg.width + Math.min(idImg.width - 1, ((o >> 2) & 255) * idImg.width >> 8)] }, C = px(map), S = [[], [], []], N = [[], [], []], Q = [[], [], []]
  const P = mesh.geometry.attributes.position, U = mesh.geometry.attributes.uv; let shoe = 0; const ys = []
  for (let i = 0; i < P.count; i++) { const u = ((U.getX(i) % 1) + 1) % 1, v = ((U.getY(i) % 1) + 1) % 1, o = ((Math.min(255, v * 256 | 0)) * 256 + Math.min(255, u * 256 | 0)) * 4, id = Math.round(I.get(o) / 20), y = P.getY(i), x = Math.abs(P.getX(i)); if (id === 6 && y < 0.4) { ys.push(y); if (y > 0.05) for (let c = 0; c < 3; c++) Q[c].push(C[o + c]) } if (id === 1 && y > neck.y - 0.02 && y < neck.y + 0.05) for (let c = 0; c < 3; c++) N[c].push(C[o + c]); if (id === 1 && ((x > w.x - 0.12 && x < w.x + 0.06) || (y < 0.5 && y > 0.12))) for (let c = 0; c < 3; c++) S[c].push(C[o + c]) }
  ys.sort((p, q) => p - q); shoe = ys.length ? ys[Math.floor(ys.length * 0.93)] : 0.1
  const mid = (A) => A.map(s => s.sort((p, q) => p - q)[s.length * 0.55 | 0] ?? 170), nk = mid(N), hn = mid(S), far = Math.max(...hn.map((v, c) => Math.abs(v - nk[c]))), med = S[0].length < 60 || far > 45 ? nk : hn, sl = mid(Q), sole = new THREE.Color().setRGB(sl[0] / 255, sl[1] / 255, sl[2] / 255, THREE.SRGBColorSpace), bare = new THREE.Color().setRGB(med[0] / 255, med[1] / 255, med[2] / 255, THREE.SRGBColorSpace)
  const J = { a, w, h, k, f, hip, neck, shoe, elbow: at('LeftForeArm').x, tip: at('LeftHandMiddle3').x, knuckle: at('LeftHandMiddle1').x }
  return { J, u: { uCut: { value: new THREE.Vector4(9, -9, 0, 0) }, uShoe: { value: new THREE.Vector4(Math.min(shoe, 0.33), 0, 0, 0) }, uArm: { value: a.clone() }, uHipJ: { value: h }, uKneeJ: { value: k }, uAnkJ: { value: f }, uSpan: { value: new THREE.Vector2(a.x, w.x - 0.004) }, uSize: { value: hip.y / 0.95 }, uTuck: { value: 0 }, uSlim: { value: 0 }, uHat: { value: new THREE.Vector2() }, uSole: { value: new THREE.Vector3(sole.r, sole.g, sole.b) }, uBare: { value: new THREE.Vector3(bare.r, bare.g, bare.b) }, uTights: { value: new THREE.Vector4() }, uGlove: { value: new THREE.Vector2(9, 9) } } }
}
export function addLimbs(mat, depth, U) {
  const vs = (s) => { let v = s.vertexShader; Object.assign(s.uniforms, U); v = v.replace('#include <common>', '#include <common>\n' + VS).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 limbP = limbs(position, objectNormal);').replace('vBN = normal;', 'vBN = normal; transformed = limbP;').replace('objectNormal += clothN;', 'objectNormal += clothN * gLoose;').replace('transformed += clothO;', 'transformed += clothO * gLoose;'); s.vertexShader = v }
  const a = mat.onBeforeCompile, k = mat.customProgramCacheKey(), dk = depth.customProgramCacheKey(), b = depth.onBeforeCompile
  mat.onBeforeCompile = (s, r) => { a(s, r); vs(s); const m = s.fragmentShader.match(/^.*\bgId = int[^\n]*$/m)?.[0] || '@'; if (m === '@') console.error('limbs: marker missing'); s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform vec4 uCut, uShoe, uTights; uniform vec3 uArm, uBare, uSole; uniform vec2 uSpan, uGlove;\n#include <common>').replace(m, () => m + FS) }; mat.customProgramCacheKey = () => k + 'limbs'
  depth.onBeforeCompile = (s, r) => { b(s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <begin_vertex>', 'vec3 limbN = vec3(0., 0., 1.); vec3 transformed = limbs(position, limbN);').replace('transformed += clothO;', 'transformed += clothO * gLoose;') }; depth.customProgramCacheKey = () => dk + 'limbs'
}
export function cutLimbs(L, c = {}) { // sleeves: none, cap, short, elbow, three; legs: hot, short, knee, capri, skirt; gloves: full, half
  const { J, u } = L, len = J.w.x - J.a.x, S = { none: 0.10, cap: 0.20, short: 0.40, elbow: 0.52, three: 0.74 }[c.sleeves], leg = J.h.y - J.f.y, G = { hot: 0.74, short: 0.60, knee: 0.46, capri: 0.27, skirt: 0.76 }[c.legs]
  u.uCut.value.set(S == null ? 9 : J.a.x + len * S, G == null ? -9 : J.f.y + leg * G, 0, 0); u.uGlove.value.set(c.gloves ? J.w.x - 0.012 : 9, c.gloves === 'half' ? J.knuckle + 0.034 : 9); const t = c.tights ? new THREE.Color(c.tights) : null; u.uTights.value.set(t?.r || 0, t?.g || 0, t?.b || 0, t ? 0.9 : 0)
}
