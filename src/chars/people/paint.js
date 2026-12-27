// From the people library (~/Downloads/neon-vice-chars/lab); changes for the game are marked "game:".
import * as THREE from 'three'
// One material for a whole person: moving cloth, garment recolouring and patterns, fabric detail, drawn eyes, mouth and brows.
const S = 512
function tile() { // R twill, G knit, B leather grain, A pores and weave noise; every channel repeats
  const d = new Uint8Array(S * S * 4), rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }, N = 26, cell = S / N, pts = []
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) pts.push([(x + 0.15 + rnd(y * N + x) * 0.7) * cell, (y + 0.15 + rnd(y * N + x + 999) * 0.7) * cell])
  const noise = new Float32Array(S * S); for (let i = 0; i < S * S; i++) noise[i] = rnd(i * 1.37)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, tw = 0.5 + 0.5 * Math.sin((x * 32 + y * 32) / S * Math.PI * 2), th = 0.5 + 0.5 * Math.sin(y * 64 / S * Math.PI * 2)
    const kx = (x * 16 / S) % 1, ky = (y * 20 / S + (kx < 0.5 ? kx : 1 - kx) * 0.9) % 1, kn = Math.sin(Math.min(kx % 0.5, 0.5 - kx % 0.5) * 4 * Math.PI / 2) * (0.45 + 0.55 * Math.sin(ky * Math.PI))
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let a = 1e9, b = 1e9
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((cy + j + N) % N) * N + (cx + i + N) % N]; let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy); const q = Math.hypot(dx, dy); if (q < a) { b = a; a = q } else if (q < b) b = q }
    const at = (i, j) => noise[((y + j + S) % S) * S + (x + i + S) % S], n = (at(0, 0) * 2 + at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) / 6
    d[o] = 255 * Math.min(1, tw * 0.75 + th * 0.12 + n * 0.13); d[o + 1] = 255 * Math.max(0, kn); d[o + 2] = 255 * Math.min(1, (b - a) / cell * 2.2); d[o + 3] = 255 * n
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
let shared
export const FABRIC = { none: 0, skin: 1, hair: 2, cotton: 3, denim: 4, leather: 5, knit: 6, fur: 7, metal: 8, suit: 9 }
export const PATTERN = { none: 0, stripes: 1, plaid: 2, pin: 3, floral: 4, camo: 5, bands: 6 }
export const COMMON = /* glsl */`
varying vec3 vB; varying vec3 vBN; uniform sampler2D uId, uTile; uniform float uFab[9]; uniform vec4 uTint[9]; uniform vec4 uPat[9]; uniform vec3 uPatB[9]; uniform float uMed[9];
uniform vec3 uEye; uniform vec2 uEh; uniform vec3 uMouth; uniform vec3 uLid, uIris, uLip; uniform vec4 uFace; uniform vec2 uGaze; uniform float uFz;
uniform sampler2D uHead, uHeadN; uniform vec4 uCyl; uniform float uPaint; uniform vec3 uLine; flat varying mat3 vBV; varying float vJaw; float gHead; float gMx, gMl, gMd, gMv; uniform float uRound, uStrand; vec3 gHN; float gHair, gStr; float gHR;
float gFab; float gEye; int gId; float gH; float gKey; float gAA; uniform float uBrow;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float idAt(vec2 uv) { // four texels vote with their distance, so garment borders run diagonal instead of in steps
  ivec2 z = textureSize(uId, 0); vec2 fw = fwidth(uv) * vec2(z); if (max(fw.x, fw.y) > 1.3) return texture2D(uId, uv).r * 12.75; vec2 p = fract(uv) * vec2(z) - .5, f = fract(p); ivec2 i = ivec2(floor(p)), m = z - 1; float a = texelFetch(uId, clamp(i, ivec2(0), m), 0).r, b = texelFetch(uId, clamp(i + ivec2(1, 0), ivec2(0), m), 0).r, c = texelFetch(uId, clamp(i + ivec2(0, 1), ivec2(0), m), 0).r, d = texelFetch(uId, clamp(i + 1, ivec2(0), m), 0).r;
  vec4 v = vec4(a, b, c, d), w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y); vec4 s = vec4(dot(w, step(abs(v - a), vec4(.01))), dot(w, step(abs(v - b), vec4(.01))), dot(w, step(abs(v - c), vec4(.01))), dot(w, step(abs(v - d), vec4(.01)))); float k = max(max(s.x, s.y), max(s.z, s.w)); return (k == s.x ? a : k == s.y ? b : k == s.z ? c : d) * 12.75; }
vec2 plane() { vec3 a = abs(vBN); return a.x > a.z && a.x > a.y ? vB.zy : a.y > a.z ? vB.xz : vB.xy; }
float flower(vec2 p, out float leaf) { // big petals on a loose grid, leaves behind them
  float f = 0.; leaf = 0.; p *= 9.; vec2 c = floor(p);
  for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 g = c + vec2(i, j), o = vec2(h21(g), h21(g + 7.7)), d = p - g - .25 - o * .5; float r = length(d), a = atan(d.y, d.x) + o.x * 6.3;
    leaf = max(leaf, smoothstep(.62, .56, r / (.35 + .65 * pow(abs(cos(a * 1.5)), .6)) * .9) * smoothstep(.0, .06, abs(sin(a * 1.5 + r * 9.)) + .25)); f = max(f, smoothstep(.36, .32, r / (.62 + .38 * abs(cos(a * 2.5))))); f *= 1. - .85 * smoothstep(.09, .05, r); }
  return f; }
float pattern(float k, vec2 p, out float two) { two = 0.; float w = gAA * 2.;
  if (k < 1.5) return smoothstep(-.1, .1, sin(p.x * 6.2832 * 28.) ) * step(w, .03);
  if (k < 2.5) { vec2 s = smoothstep(.25, .35, abs(fract(p * 13.) - .5)); two = max(smoothstep(.46, .48, abs(fract(p.x * 13. + .5) - .5)), smoothstep(.46, .48, abs(fract(p.y * 13. + .5) - .5))) * .8; return (s.x + s.y) * .5; }
  if (k < 3.5) return smoothstep(.44, .47, abs(fract(p.x * 45.) - .5)) * .75;
  if (k < 4.5) { float l; float f = flower(p, l); two = f; return l * (1. - f); }
  if (k < 5.5) { float n = vn(p * 17.) * .6 + vn(p * 39.) * .4; two = smoothstep(.6, .62, n); return smoothstep(.46, .48, n) * (1. - two); }
  return smoothstep(-.06, .06, sin(p.y * 6.2832 * 9.)); }
vec4 eyeball(vec2 p, vec3 lid, vec3 skin, out float wet) { // p in metres from the centre, colour and cover
  wet = 0.; float hw = uEh.x, hh = uEh.y, x = p.x / hw, open = 1. - uFace.x; float c = max(0., 1. - x * x); float up = hh * pow(c, .55), lo = -hh * .72 * pow(c, .8), lidY = mix(lo + .0004, up, open);
  float aa = gAA, inside = smoothstep(-aa, aa, p.y - lo) * smoothstep(-aa, aa, lidY - p.y) * step(abs(x), 1.);
  float under = smoothstep(-aa, aa, p.y - lo) * smoothstep(-aa, aa, up + .0012 - p.y) * step(abs(x), 1.);
  vec2 g = p - vec2(uGaze.x * hw * .32, hh * .08 + uGaze.y * hh * .4); float r = length(g) / (hh * 1.16);
  vec3 sc = mix(vec3(.60, .575, .55), vec3(.50, .33, .29), smoothstep(.62, 1., abs(x)) * .7) * (1. - .28 * x * x); vec3 ir = uIris * (.40 + .6 * vn(vec2(atan(g.y, g.x) * 9., r * 3.))) * (1. - .55 * smoothstep(.6, .95, r)); ir = mix(ir * 1.25, ir, smoothstep(-.6, .5, g.y / hh)); vec3 col = mix(ir, sc, smoothstep(.90, 1.0, r)); col = mix(vec3(.004), col, smoothstep(.36, .44, r));
  col *= mix(.38, 1., smoothstep(0., hh * .75, lidY - p.y)); col += uIris * 1.3 * smoothstep(.95, .5, r) * smoothstep(.40, .55, r) * smoothstep(.1, -.7, g.y / hh); col = mix(col, vec3(.62, .52, .48), smoothstep(.0009, .0002, abs(p.y - lo - .0003)) * inside * .55); col += vec3(.85) * smoothstep(.17, .09, length(g / hh - vec2(-.32, .38))) * open; wet = inside;
  vec3 L = skin * (.92 - .30 * smoothstep(lo - .0002, up, p.y)); vec3 o = mix(L, col, inside); float la = min(aa, .0012); float lash = smoothstep(.0009 + la, .0004, abs(p.y - lidY - .0003)) * step(abs(x), 1.04) * min(1., .0011 / aa + .15); o = mix(o, vec3(.012, .009, .008), lash * .92); float a = max(under, lash);
  float ring = smoothstep(1.35, .9, length(vec2(x / 1.02, (p.y - hh * .1) / (hh * 1.55)))); o = mix(skin * .74, o, a); return vec4(o, max(a, ring * .8)); }
vec3 bump(vec3 N, vec3 P, float h) { vec3 a = dFdx(P), b = dFdy(P), r1 = cross(b, N), r2 = cross(N, a); float det = dot(a, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - g); }
`
const COLOUR = /* glsl */`
gHead = 0.; gHR = .5; gMx = (vB.x - uMouth.x) / (uMouth.z * (1. - .28 * uRound)); gMl = uMouth.y + uLine.z + gMx * (uLine.y + gMx * uLine.x); gMd = abs(gMx) < 1. ? uFace.y * .0094 * pow(1. - gMx * gMx, .55) : 0.; gMv = vB.y - vJaw - gMl; if (vB.z < uFz - .055 || vB.y < uMouth.y - .06 || vB.y > gMl + .006) gMd = 0.; float hy = vB.y; if (gMd > 0. && gMv < 0.) hy = mix(vB.y, gMl + min(gMv + gMd, 0.), smoothstep(-.045, -.012, vB.y - gMl)); // the lower lip keeps its picture and moves as one
vec3 bx = dFdx(vB), by = dFdy(vB);
float idv = idAt(vMapUv); gId = int(idv + .5); float logo = step(.25, abs(idv - float(gId)));
if (uCyl.w > .5 && vB.y > uCyl.y + .01 && abs(vB.x) < .17 && (gId == 1 || (gId == 2 && uPaint > .5))) { // the head has its own sharp picture on a cylinder
  vec2 c = vec2(vB.x, vB.z - uCyl.x); float r2 = dot(c, c) + 1e-6; vec2 huv = vec2(atan(c.x, c.y) / 6.2831853 + .5, (hy - uCyl.y) / uCyl.z), gx = vec2((bx.x * c.y - bx.z * c.x) / r2 / 6.2831853, bx.y / uCyl.z), gy = vec2((by.x * c.y - by.z * c.x) / r2 / 6.2831853, by.y / uCyl.z);
  gHead = smoothstep(uCyl.y + .01, uCyl.y + .05, vB.y); diffuseColor.rgb = mix(diffuseColor.rgb, textureGrad(uHead, huv, gx, gy).rgb, gHead); vec3 q = textureGrad(uHeadN, huv, gx, gy).rgb; gHR = q.b; q.xy = q.xy * 2. - 1.; float r = sqrt(r2);
  gHN = vec3(c.x, 0., c.y) / r * sqrt(max(.0, 1. - dot(q.xy, q.xy))) + vec3(c.y, 0., -c.x) / r * q.x + vec3(0., q.y, 0.); if (gId == 2) gId = 1; }
gHair = gId == 2 ? 1. : gHead * smoothstep(.62, .74, gHR); gStr = .5;
if (gId == 2) { vec2 q = uStrand < 1.5 ? vMapUv * vec2(950., 9.) : vec2(atan(vB.x, vB.z - uCyl.x) * 230., vB.y * 26. + 1.5 * sin(vB.x * 60.)); float fd = smoothstep(.9, .3, fwidth(q.x)); if (fd > .01) { gStr = mix(.5, vn(q) * .65 + vn(q * vec2(.31, .7) + 9.) * .35, fd); diffuseColor.rgb *= .80 + .40 * gStr; } }
vec3 skinC = diffuseColor.rgb; gFab = 0.; gEye = 0.; gH = 0.; gKey = float(gId); gAA = fwidth(vB.y) + 1e-5;
{ vec3 a = abs(vBN); gKey += a.x > a.z && a.x > a.y ? 10. : a.y > a.z ? 20. : 30.; }
if (gId > 0 && gId < 9) {
  float fab = uFab[gId]; vec4 tint = uTint[gId], pt = uPat[gId]; float med = uMed[gId]; gFab = fab; vec2 pl = plane();
  if (tint.a > 0.) { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / max(med, .002); l = pow(clamp(l, .12, 2.6), .8); l = mix(1., l, tint.a * (1. - logo)); vec3 c = tint.rgb; if (pt.a > 0.) { float two; float k = pattern(pt.a, pl, two); c = mix(c, pt.rgb, k); c = mix(c, uPatB[gId], two); } diffuseColor.rgb = c * l; }
  vec4 t = texture2D(uTile, pl * 22.), t2 = texture2D(uTile, pl * 7.);
  if (fab > 8.5) { gH = t.a * .00005 + t.r * .00004; diffuseColor.rgb *= .93 + .14 * t.a; }
  else if (fab > 7.5) gH = 0.;
  else if (fab > 6.5) { gH = t2.a * .0012; diffuseColor.rgb *= .75 + .5 * t2.a; }
  else if (fab > 5.5) { gH = t.g * .0005; diffuseColor.rgb *= .78 + .32 * t.g; }
  else if (fab > 4.5) { gH = t.b * .00022 + vn(pl * 60.) * .0004; diffuseColor.rgb *= .88 + .16 * t.b; }
  else if (fab > 3.5) { gH = t.r * .00016; diffuseColor.rgb *= .80 + .38 * t.r * (.7 + .6 * t2.a); }
  else if (fab > 2.5) { gH = t.a * .00009 + t.r * .00005; diffuseColor.rgb *= .92 + .16 * t.a; }
  else if (fab > 1.5) { gH = 0.; }
  else if (fab > .5) { gH = t.a * .00005 + t2.b * .00004; diffuseColor.rgb *= mix(.95 + .10 * t2.a, 1., gHead); }
  if (gId == 1 && vBN.z > -.6 && vB.z > uFz - .055) { gKey += 100.;
    float ex = vB.x < 0. ? uEye.x : uEye.y; vec2 e = vec2(vB.x - ex, vB.y - uEye.z);
    if (abs(e.x) < uEh.x * 1.5 && abs(e.y) < uEh.y * 2.2) { float wet; vec4 c = eyeball(e, skinC, skinC, wet); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb, c.a); gEye = wet; gH = max(gH * smoothstep(1.02, 1.45, length(vec2(e.x / uEh.x, e.y / (uEh.y * 1.5)))), 1e-7); }
    if (uBrow > 0.) { float q = (abs(vB.x - (uEye.x + uEye.y) * .5) - .018) / .042, yb = vB.y - uEye.z - .0225 - .009 * sin(clamp(q, 0., 1.) * 2.3), th = .0042 * (1. - .75 * clamp(q, 0., 1.)); float k = smoothstep(th + .0012, th - .0012, abs(yb)) * smoothstep(-.06, .08, q) * smoothstep(1.02, .85, q); diffuseColor.rgb = mix(diffuseColor.rgb, mix(uLid * .8, vec3(.02, .013, .01), k * (.75 + .25 * vn(vB.xy * vec2(900., 260.)))), max(k, uBrow * smoothstep(.0085, .006, abs(yb)) * step(-.02, q) * step(q, 1.05) * .8)); }
    if (gMd > .0004 && gMv < .0006 && gMv > -gMd - .0006) { float aa = max(gAA, .0003), in_ = smoothstep(aa * .5, -aa * .5, gMv) * smoothstep(-aa * .5, aa * .5, gMv + gMd) * smoothstep(.0004, .0014, gMd), tw = vB.x / .0072, gap = smoothstep(.0, .10, abs(fract(tw) - .5) * 2. * .5 + .02);
      vec3 mc = mix(vec3(.030, .006, .006), vec3(.17, .040, .038), smoothstep(.006, .001, gMv + gMd)); float up = smoothstep(-.0052 - .0002 * sin(tw * 6.283), -.0044, gMv) * smoothstep(1., .72, abs(gMx)); mc = mix(mc, vec3(.34, .305, .25) * (1. - .8 * gMx * gMx) * mix(.80, 1., gap), up); mc *= smoothstep(.0008, -.0024, gMv) * .8 + .2;
      diffuseColor.rgb = mix(diffuseColor.rgb, mc, in_); gEye = max(gEye, in_ * .35); gH = 1e-7; gKey += 400.; }
}
}`
const ROUGH = /* glsl */`
{ float f = gFab; if (f > 8.5) roughnessFactor = .82; else if (f > 7.5) { roughnessFactor = .28; metalnessFactor_ = .9; } else if (f > 6.5) roughnessFactor = .95; else if (f > 5.5) roughnessFactor = .92; else if (f > 4.5) roughnessFactor = .42; else if (f > 3.5) roughnessFactor = .88; else if (f > 2.5) roughnessFactor = .84; else if (f > 1.5) roughnessFactor = .74; else if (f > .5) roughnessFactor = mix(.52, gHR, gHead); roughnessFactor = mix(roughnessFactor, .09, gEye); }`
const MOVE = /* glsl */`
{ vec3 b = position; float front = smoothstep(uFz - .10, uFz - .03, b.z) ; float dy = b.y - uMouth.y;
  float xn = min(1.6, abs(b.x - uMouth.x) / uMouth.z), dj = uFace.y * front * smoothstep(.0005, -.006, dy) * smoothstep(-.085, -.045, dy) * mix(mix(.30, 1., pow(max(0., 1. - xn * xn), .55)), 1., smoothstep(-.012, -.034, dy)) * .0115; vJaw = dj; transformed += vec3(0., -dj, -dj * .3);
  { float lipz = exp(-dy * dy / .00013) * front * smoothstep(1.7, .6, xn); transformed += vec3(-(b.x - uMouth.x) * .26, 0., .0035) * lipz * uRound; }
  vec2 c = vec2(abs(b.x - uMouth.x) - uMouth.z, dy); float cor = exp(-dot(c, c) / .00016) * front; transformed += vec3(sign(b.x - uMouth.x) * .002, .0042, -.0008) * cor * uFace.z;
  float br = smoothstep(uEh.y, uEh.y + .006, b.y - uEye.z) * smoothstep(.05, .022, b.y - uEye.z) * front * smoothstep(.07, .05, abs(b.x)); transformed += vec3(0., .0042, 0.) * br * uFace.w;
  float inn = smoothstep(uEh.y, uEh.y + .006, b.y - uEye.z) * smoothstep(.045, .020, b.y - uEye.z) * front * smoothstep(.034, .010, abs(b.x)); transformed += vec3(-sign(b.x) * .0018, -.0046, .0008) * inn * uAnger; }`
// game: garments need neither face nor hair, and a short shader is ready much sooner
const PLAIN = 'gHead = 0.; gHR = .5; gHair = 0.; gStr = .5;\ngId = int(3);\nfloat logo = 0.;\n' + COLOUR.slice(COLOUR.indexOf('vec3 skinC'), COLOUR.indexOf('  if (gId == 1 && vBN.z')) + '}'
// game: idTex and the head pictures come ready from store.js
// The picture, never coarser than 32nds of itself: at a seam it seems to rush past, and the coarsest version is the average of everything
// on the sheet, which shows as light specks along dark trousers.
export const PICTURE = `{ vec2 ga = dFdx(vMapUv), gb = dFdy(vMapUv); float gk = min(1., .03 / sqrt(max(dot(ga, ga), dot(gb, gb)) + 1e-12)); diffuseColor *= textureGrad(map, vMapUv, ga * gk, gb * gk); }
`
// On the edge of a triangle the middle of the pixel may lie outside it, and there the sheet holds another scrap of picture: read it where
// the pixel is covered instead.
export function covered(s) { for (const k of ['vertex', 'fragment']) s[k + 'Shader'] = s[k + 'Shader'].replace(`#include <uv_pars_${k}>`, THREE.ShaderChunk['uv_pars_' + k].replace('varying vec2 vMapUv', 'centroid varying vec2 vMapUv')) }
// Where two corners of a triangle face opposite ways there is a point between them that faces nowhere: divided by nothing, and the bloom
// makes a lamp of it. There the triangle itself says which way is out.
export const STEADY = THREE.ShaderChunk.normal_fragment_begin.replace('vec3 normal = normalize( vNormal );', 'float vnl = dot( vNormal, vNormal ); vec3 normal = vnl > .03 ? vNormal / sqrt( vnl ) : faceDirection * normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) + vec3( 0., 0., 1e-9 ) );')
export function personMaterial(src, look, idTex, cloth, head = null, plain = false) {
  shared ??= tile()
  const v4 = () => Array.from({ length: 9 }, () => new THREE.Vector4()), u = {
    uId: { value: idTex }, uTile: { value: shared }, uFab: { value: new Array(9).fill(0) }, uTint: { value: v4() }, uPat: { value: v4() }, uPatB: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uMed: { value: look.med },
    uEye: { value: new THREE.Vector3(...look.eye) }, uEh: { value: new THREE.Vector2(...look.eh) }, uMouth: { value: new THREE.Vector3(...look.mouth) }, uLid: { value: new THREE.Vector3(...look.lid) }, uIris: { value: new THREE.Vector3(0.05, 0.03, 0.015) }, uLip: { value: new THREE.Vector3(look.lid[0] * 0.8, look.lid[1] * 0.5, look.lid[2] * 0.55) },
    uFace: { value: new THREE.Vector4(0, 0, 0, 0) }, uGaze: { value: new THREE.Vector2() }, uFz: { value: look.fz }, uBrow: { value: 0 }, uHead: { value: null }, uHeadN: { value: null }, uRound: { value: 0 }, uStrand: { value: look.id === '14' ? 2 : look.id === '13' || look.id === '17' ? 3 : look.id === '04' || look.id === '09' ? 2 : 1 }, uAnger: { value: 0 }, uCyl: { value: new THREE.Vector4(...(look.cyl || [0, 0, 1]), 0) }, uPaint: { value: look.paint || 0 }, uLine: { value: look.line ? new THREE.Vector3(look.line[0], look.line[1], look.line[2] - (look.mouth[1] - look.eye[2]) * 1000).multiplyScalar(0.001) : new THREE.Vector3() } }
  if (look.cyl && head) { u.uHead.value = head[0]; u.uHeadN.value = head[1]; u.uCyl.value.w = 1 }
  const m = new THREE.MeshStandardMaterial({ map: src.map, roughness: 0.8, metalness: 0, side: src.side, alphaTest: src.alphaTest, transparent: false }); m.userData.u = u
  const vert = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${cloth ? 'attribute vec3 clothO; attribute vec3 clothN;' : ''} varying vec3 vB; varying vec3 vBN; uniform vec3 uEye, uMouth; uniform vec2 uEh; uniform vec4 uFace; uniform float uFz, uRound, uAnger; flat varying mat3 vBV; varying float vJaw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvB = position; vBN = normal;\n${plain ? '' : MOVE}`).replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>\nvBV = normalMatrix * mat3(skinMatrix);\n${cloth ? 'objectNormal += clothN;' : ''}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${cloth ? 'transformed += clothO;' : ''}`)
  }
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); vert(s); covered(s)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <normal_fragment_begin>', STEADY).replace('#include <map_fragment>', PICTURE + (plain ? PLAIN : COLOUR))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat metalnessFactor_ = 0.;' + ROUGH).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, metalnessFactor_);')
      .replace('#include <lights_fragment_end>', plain ? '#include <lights_fragment_end>' : `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (gFab > .5 && gFab < 1.5 && gEye < .5) { float nl = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(.062, .017, .010) * smoothstep(-.4, .05, nl) * smoothstep(.55, .05, nl); }
if (gHair > .01) { // light runs along the strands: a pale band and a wider one in the hair's own colour
  vec3 lc = directionalLights[0].color, L = directionalLights[0].direction, V = normalize(vViewPosition), T; float nl = dot(normal, L), sh = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g * lc.g * .3183 * max(nl, .06), 1e-4), 0., 1.);
  if (gId == 2 && uStrand < 1.5) { vec3 a = dFdx(vViewPosition), b = dFdy(vViewPosition); T = a * dFdy(vMapUv.x) - b * dFdx(vMapUv.x); } else T = vBV * (uStrand > 2.5 ? vec3(0., -.3, -1.) : vec3(0., -1., -.15)); T -= normal * dot(T, normal); T = normalize(T + 1e-6); vec3 H = normalize(L + V); float n = (gStr - .5) * .5, a1 = dot(normalize(T + normal * (n - .06)), H), a2 = dot(normalize(T + normal * (n + .14)), H);
  float k = gHair * sh * smoothstep(-.1, .5, nl); reflectedLight.directSpecular += lc * k * (vec3(.012) * pow(max(0., 1. - a1 * a1), 26.) + diffuseColor.rgb * .20 * pow(max(0., 1. - a2 * a2), 9.)); }
#endif`)
      .replace('#include <normal_fragment_maps>', plain ? '#include <normal_fragment_maps>\nif (gH > 0. && fwidth(gKey) < .5) normal = bump(normal, -vViewPosition, gH);' : '#include <normal_fragment_maps>\nif (gHead > 0. && gEye < .5) normal = normalize(mix(normal, normalize(vBV * gHN), max(max(smoothstep(.35, .75, dot(gHN, normalize(vBN))) * smoothstep(.82, .60, abs(gHN.y)), smoothstep(.036, .030, abs(abs(vB.x) - .034)) * smoothstep(.026, .020, abs(vB.y - uEye.z - .008)) * step(uFz - .06, vB.z)), smoothstep(.052, .040, abs(vB.x)) * smoothstep(-.036, -.028, vB.y - uMouth.y) * smoothstep(.030, .020, vB.y - uMouth.y) * step(uFz - .06, vB.z)) * smoothstep(uEye.z - .125, uEye.z - .10, vB.y)));\nif (gH > 0. && fwidth(gKey) < .5) normal = bump(normal, -vViewPosition, gH);') }
  m.customProgramCacheKey = () => 'person' + (cloth ? 1 : 0) + (plain ? 'p' : '')
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${cloth ? 'attribute vec3 clothO;' : ''}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${cloth ? 'transformed += clothO;' : ''}`) }; depth.customProgramCacheKey = () => 'persond' + (cloth ? 1 : 0)
  return { m, depth, u }
}
const col = (h) => new THREE.Color(h)
export function dress(u, fabrics, outfit = {}) { // fabrics {id: name}; outfit {id: [colour, keep-shading, pattern?, colour2?, colour3?, fabric?]}
  for (let i = 0; i < 9; i++) {
    const o = outfit[i]; u.uFab.value[i] = FABRIC[(o && o[5]) || fabrics[i]] ?? 0; u.uTint.value[i].set(0, 0, 0, 0); u.uPat.value[i].set(0, 0, 0, 0)
    if (o) { const c = col(o[0]); u.uTint.value[i].set(c.r, c.g, c.b, o[1] ?? 0.8); if (o[2]) { const p = col(o[3]), q = col(o[4] || o[3]); u.uPat.value[i].set(p.r, p.g, p.b, PATTERN[o[2]]); u.uPatB.value[i].set(q.r, q.g, q.b) } }
  }
}
// Blinks, glances and small expressions that never stop; talk() moves the mouth.
export class Face {
  constructor(u, seed = Math.random()) { this.u = u; this.t = seed * 9; this.next = 1 + seed * 3; this.blink = 0; this.look = new THREE.Vector2(); this.to = new THREE.Vector2(); this.lt = 0; this.talking = 0; this.mood = 0; this.jaw = 0; this.brow = 0; this.smile = 0; this.closed = 0 }
  talk(sec) { this.talking = sec }
  express(name = 'none') { this.mode = name; this.mood = name === 'smile' ? 1 : 0 } // none, smile, anger, surprise
  viseme(name) { this.vis = name || null } // closed, wide, round, open; null gives the mouth back to talk()
  update(dt) {
    this.t += dt; const f = this.u.uFace.value
    if ((this.next -= dt) < 0) { this.blink = 0.26; this.next = Math.random() < 0.15 ? 0.3 : 1.8 + Math.random() * 4 }
    this.blink = Math.max(0, this.blink - dt); const b = this.blink ? Math.sin((1 - this.blink / 0.26) ** 0.7 * Math.PI) : 0; f.x = Math.max(b, this.closed)
    if ((this.lt -= dt) < 0) { this.to.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.7).multiplyScalar(Math.random() < 0.5 ? 0.15 : 1); this.lt = 0.6 + Math.random() * 2.4 }
    this.look.lerp(this.to, 1 - Math.exp(-dt * 28)); this.u.uGaze.value.copy(this.look)
    let j = 0, w = 0, rd = 0; if (this.talking > 0) { this.talking -= dt; const t = this.t; j = Math.max(0, 0.42 + 0.4 * Math.sin(t * 13.1) * Math.sin(t * 4.3 + 1) + 0.28 * Math.sin(t * 21.7)) * (0.55 + 0.45 * Math.sin(t * 1.9)); w = 0.35 * Math.sin(t * 2.3); rd = Math.max(0, Math.sin(t * 5.7 + 2) * Math.sin(t * 3.1)) * 0.8 }
    const V = { closed: [0, 0, 0], wide: [0.35, 0.8, 0], round: [0.55, 0, 1], open: [1, 0, 0] }[this.vis]; let sm = Math.max(0, this.mood), an = 0; if (this.mode === 'anger') { an = 1; w = -0.4 } else if (this.mode === 'surprise') { w = 1.3; j = Math.max(j, 0.55); rd = Math.max(rd, 0.35) } if (V) { j = V[0]; sm = Math.max(sm, V[1]); rd = V[2] }
    const k = 1 - Math.exp(-dt * 24); this.jaw += (j - this.jaw) * k; this.brow += (w + this.mood * 0.3 - this.brow) * k * 0.3; this.smile += (sm - this.smile) * k * (V ? 0.8 : 0.2); this.round = (this.round || 0) + (rd - (this.round || 0)) * k; this.anger = (this.anger || 0) + (an - (this.anger || 0)) * k * 0.3; this.u.uRound.value = this.round; this.u.uAnger.value = this.anger; f.y = this.jaw; f.z = this.smile; f.w = this.brow
  }
}
