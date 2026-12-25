import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const BODY = ['paint', 'trim', 'glass', 'lights']
const LEVELS = [BODY, ['lod1'], ['lod2']]
const GROUPS = LEVELS.flat()
const CH = { hl: 1, hr: 2, tl: 3, tr: 4, ifl: 5, ifr: 6, irl: 7, irr: 8, rvl: 9, rvr: 10, red: 11, blue: 12, sign: 13, brake: 14 }
const ZONES = ['front', 'rear', 'left', 'right', 'roof']
const GLASS = ['windscreen', 'rear', 'left', 'right']
const WHEEL_ORDER = { 4: ['fl', 'fr', 'rl', 'rr'], 2: ['f', 'r'], 0: [] }
const BEND = [{ edge: 0.2, max: 38000 }, { edge: 0.5, max: 5600 }, { edge: 1.2, max: 1500 }]

const templates = new Map()
let catalog = []
let loading = null
let shared = null
let seeds = 0

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// ---------------------------------------------------------------- materials

const NOISE = `
float carHash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float carNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(carHash(i), carHash(i + vec3(1,0,0)), f.x), mix(carHash(i + vec3(0,1,0)), carHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(carHash(i + vec3(0,0,1)), carHash(i + vec3(1,0,1)), f.x), mix(carHash(i + vec3(0,1,1)), carHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`
const VERT_HEAD = `
uniform vec4 uCar;
varying vec3 vCar;
`
const VERT_BODY = `
#include <begin_vertex>
vCar = position * uCar.w + uCar.xyz;
`

function wearShader(shader, m, dents) {
  Object.assign(shader.uniforms, m.userData.fx)
  if (m.userData.far) farShader(shader)
  shader.vertexShader = VERT_HEAD + (dents ? 'attribute float dent;\nvarying float vDent;\n' : '') + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY + (dents ? 'vDent = dent;' : ''))
  shader.fragmentShader = 'uniform float uDirt;\nuniform float uBurnt;\nvarying vec3 vCar;\n' + (dents ? 'varying float vDent;\n' : '') + NOISE + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float grime = 0.0, char_ = 0.0, scuff = 0.0;
      ${dents ? `if (vDent > 0.02) {
        float s1 = carNoise(vCar * vec3(7.0, 85.0, 7.0)), s2 = carNoise(vCar * 6.0 + 7.0), s3 = carNoise(vCar * vec3(3.0, 160.0, 3.0) + 11.0);
        scuff = smoothstep(0.80, 0.90, vDent * 0.34 + s1 * 0.34 + s2 * 0.34) * (0.45 + 0.55 * s3);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.12 * vDent), vec3(0.09, 0.09, 0.095), scuff * 0.8);
      }` : ''}
      if (uDirt > 0.0) {
        float n = carNoise(vCar * 3.1) * 0.5 + carNoise(vCar * 11.0) * 0.3 + carNoise(vCar * 34.0) * 0.2;
        float low = 1.0 - smoothstep(0.15, 1.25, vCar.y);
        grime = clamp(uDirt * (low * 1.35 + 0.22) * (0.15 + 1.15 * n) * ${dents ? '1.0' : '0.55'}, 0.0, 0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.155, 0.112, 0.07) * (0.75 + 0.5 * n), grime);
      }
      if (uBurnt > 0.0) {
        float a = carNoise(vCar * 2.6) * 0.5 + carNoise(vCar * 8.0) * 0.3 + carNoise(vCar * 25.0) * 0.2, b = carNoise(vCar * 13.0 + 3.0) * 0.6 + carNoise(vCar * 45.0) * 0.4;
        vec3 soot = mix(vec3(0.007, 0.0065, 0.006), vec3(0.05, 0.047, 0.045), b * b * b);
        vec3 rust = vec3(0.075, 0.034, 0.018) * (0.4 + 0.9 * b);
        char_ = uBurnt;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(soot, rust, smoothstep(0.5, 0.8, a) * 0.8), uBurnt);
      }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, max(max(grime, char_), scuff * 0.5));')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - max(grime, char_ * 0.9);')
}

// distance levels carry paint, lamps and glass in one material
function farShader(shader) {
  shader.fragmentShader = 'uniform float uLamp[16];\nuniform float uGlass[5];\nuniform vec3 uPaint;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      int ch = int(vMapUv.y * 32.0);
      bool isPaint = ch == 15;
      float lampLevel = ch < 15 ? uLamp[ch] : 0.0;
      if (isPaint) diffuseColor.rgb = uPaint;
      else if (lampLevel < 0.0) diffuseColor.rgb *= 0.1;
      else if (ch > 15) { float g = uGlass[min(ch - 16, 4)]; if (g > 1.5) diffuseColor.rgb = vec3(0.006); else if (g > 0.5) diffuseColor.rgb = vec3(0.17, 0.19, 0.2); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (isPaint) roughnessFactor = 0.35;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (isPaint) metalnessFactor = 0.6;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (lampLevel > 0.0) totalEmissiveRadiance = diffuseColor.rgb * diffuseColor.rgb * lampLevel;')
}

const wear = (m, car, dents) => {
  m.userData.fx = { uCar: { value: car }, uDirt: { value: 0 }, uBurnt: { value: 0 } }
  m.onBeforeCompile = s => wearShader(s, m, dents)
  m.customProgramCacheKey = () => (dents ? 'car-paint' : 'car-trim')
  return m
}

const paintMaterial = (t) => wear(new THREE.MeshStandardMaterial({ name: 'paint', metalness: 0.6, roughness: 0.35, vertexColors: t.colored }), t.car, true)
const trimMaterial = car => wear(new THREE.MeshStandardMaterial({ name: 'trim', map: shared.map, metalnessMap: shared.orm, roughnessMap: shared.orm, metalness: 1, roughness: 1 }), car, false)

function farMaterial(t, paint, lights) {
  const m = new THREE.MeshStandardMaterial({ name: 'far', map: shared.map, metalnessMap: shared.orm, roughnessMap: shared.orm, metalness: 1, roughness: 1 })
  wear(m, t.car, false)
  m.userData.far = true
  Object.assign(m.userData.fx, { uPaint: { value: paint.color }, uLamp: lights ? lights.userData.lamp : { value: new Float32Array(16) }, uGlass: { value: [0, 0, 0, 0, 0] } })
  m.customProgramCacheKey = () => 'car-far'
  return m
}

function glassMaterial(t) {
  const m = shared.glass.clone()
  m.userData.fx = { uCar: { value: t.car }, uGlass: { value: [0, 0, 0, 0, 0] }, uHit: { value: t.hits.map(v => v.clone()) } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.fx)
    s.vertexShader = VERT_HEAD + 'varying float vZone;\n' + s.vertexShader.replace('#include <begin_vertex>', VERT_BODY + 'vZone = uv.x * 8.0;')
    s.fragmentShader = 'uniform float uGlass[5];\nuniform vec2 uHit[5];\nvarying vec3 vCar;\nvarying float vZone;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      int zone = int(clamp(vZone, 0.0, 4.0));
      float state = uGlass[zone];
      if (state > 1.5) discard;
      if (state > 0.5) {
        vec2 q = (zone == 2 || zone == 3 ? vCar.zy : vec2(vCar.x, vCar.z * 0.75 - vCar.y * 0.65)) - uHit[zone];
        float r = length(q), crack = 0.0;
        for (int k = 0; k < 2; k++) {
          vec2 d = q - (k == 0 ? vec2(0.0) : vec2(0.31, -0.12));
          float l = length(d), a = atan(d.y, d.x) / 6.28318 + 0.5;
          float wob = carNoise(vec3(d * 9.0, 2.0 + float(k)));
          float spokes = k == 0 ? 15.0 : 9.0, sp = a * spokes + wob * 0.55, id = floor(sp);
          float reach = 0.18 + 0.75 * carHash(vec3(id, float(k), 5.0));
          float radial = smoothstep(0.0055 + l * 0.004, 0.0, abs(fract(sp) - 0.5) / spokes * 6.28318 * l) * step(l, k == 0 ? reach : reach * 0.6);
          float ph = l * 13.0 + wob * 1.6 + carHash(vec3(id, 3.0, 1.0)) * 0.9;
          float ring = smoothstep(0.075, 0.0, abs(fract(ph) - 0.5)) * smoothstep(0.42, 0.05, l);
          crack = max(crack, max(radial, ring * 0.85));
          crack = max(crack, smoothstep(0.055, 0.02, l));
        }
        float frost = smoothstep(0.34, 0.0, r) * 0.22;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.86), clamp(crack + frost, 0.0, 1.0));
        diffuseColor.a = max(diffuseColor.a, clamp(crack * 0.9 + frost + 0.55, 0.0, 0.92));
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (state > 0.5) roughnessFactor = 0.3;')
  }
  m.customProgramCacheKey = () => 'car-glass'
  return m
}

function lightMaterial() {
  const m = new THREE.MeshStandardMaterial({ name: 'lights', map: shared.map, metalnessMap: shared.orm, roughnessMap: shared.orm, metalness: 1, roughness: 1 })
  m.userData.lamp = { value: new Float32Array(16) }
  m.onBeforeCompile = s => {
    s.uniforms.uLamp = m.userData.lamp
    s.fragmentShader = 'uniform float uLamp[16];\n' + s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lampLevel = uLamp[int(clamp(vMapUv.y * 32.0, 0.0, 15.0))];\nif (lampLevel < 0.0) diffuseColor.rgb = diffuseColor.rgb * 0.1 + 0.004;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (lampLevel < 0.0) roughnessFactor = 0.85;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (lampLevel > 0.0) totalEmissiveRadiance = diffuseColor.rgb * diffuseColor.rgb * lampLevel;')
  }
  m.customProgramCacheKey = () => 'car-lights'
  return m
}

// ---------------------------------------------------------------- geometry

function packed(attr, size) {
  const src = attr.isInterleavedBufferAttribute ? attr.data.array : attr.array, stride = attr.isInterleavedBufferAttribute ? attr.data.stride : attr.itemSize, off = attr.isInterleavedBufferAttribute ? attr.offset : 0
  const out = new src.constructor(attr.count * size)
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < Math.min(size, attr.itemSize); k++) out[i * size + k] = src[i * stride + off + k]
  return out
}

const attribute = (array, size, normalized) => new THREE.BufferAttribute(array, size, normalized)

// joins the shell and every part of one material into a single buffer, each part a contiguous index range
function mergeSet(pieces) {
  const count = pieces.reduce((s, p) => s + p.geo.attributes.position.count, 0), total = pieces.reduce((s, p) => s + p.geo.index.count, 0)
  const attrs = {}, ranges = new Map(), index = new Uint16Array(total)
  for (const [name, size] of [['position', 4], ['normal', 4], ['uv', 2], ['color', 4]]) {
    const first = pieces[0].geo.attributes[name]
    if (!first) continue
    const parts = pieces.map(p => packed(p.geo.attributes[name], size)), all = new parts[0].constructor(count * size)
    let o = 0
    for (const a of parts) { all.set(a, o); o += a.length }
    attrs[name] = attribute(all, name === 'color' ? 4 : size, first.normalized)
    if (name === 'color') { const one = first.normalized ? (all instanceof Uint8Array ? 255 : 65535) : 1; for (let i = 3; i < all.length; i += 4) all[i] = one }
  }
  let v = 0, i = 0
  for (const p of pieces) {
    const idx = p.geo.index.array
    ranges.set(p.part, [i, idx.length])
    for (let k = 0; k < idx.length; k++) index[i + k] = idx[k] + v
    i += idx.length; v += p.geo.attributes.position.count
  }
  return { attrs, topo: topology(index, ranges) }
}

const topology = (index, ranges) => ({ index, ranges, masks: new Map(), parts: new Map() })

function maskIndex(topo, mask, bits) {
  let a = topo.masks.get(mask)
  if (a) return a
  if (!mask) a = topo.index
  else {
    const keep = [...topo.ranges].filter(([p]) => !p || !(mask & bits[p])), n = keep.reduce((s, [, r]) => s + r[1], 0)
    a = new topo.index.constructor(n)
    let o = 0
    for (const [, [s, c]] of keep) { a.set(topo.index.subarray(s, s + c), o); o += c }
  }
  a = new THREE.BufferAttribute(a, 1)
  topo.masks.set(mask, a)
  return a
}

function partIndex(topo, part) {
  let a = topo.parts.get(part)
  if (!a) { const [s, c] = topo.ranges.get(part); topo.parts.set(part, a = new THREE.BufferAttribute(topo.index.slice(s, s + c), 1)) }
  return a
}

function view(set, key, index, sphere) {
  let g = set.views.get(key)
  if (!g) {
    g = new THREE.BufferGeometry()
    for (const n in set.attrs) g.setAttribute(n, set.attrs[n])
    g.setIndex(index)
    g.boundingSphere = sphere
    set.views.set(key, g)
  }
  return g
}

const shellView = (rt, group, mask) => view(rt.sets[group], mask, maskIndex(rt.sets[group].topo, mask, rt.t.bits), rt.t.sphere)
function partView(rt, group, part) {
  const set = rt.sets[group]
  if (!set.topo.ranges.has(part)) return null
  return view(set, part, partIndex(set.topo, part), rt.t.partSphere[part])
}

const releaseSet = set => { for (const g of set.views.values()) g.dispose(); set.views.clear() }

// ---------------------------------------------------------------- templates

const scaled = (v, k) => (Array.isArray(v) ? v.map(n => scaled(n, k)) : v * k)
const LENGTHS = ['length', 'width', 'bodyWidth', 'height', 'wheelRadius', 'wheelRadiusRear', 'wheelBase', 'track', 'doorSide', 'engine', 'seats', 'waterline', 'draught', 'rotorRadius', 'tailRotor', 'mainRotor', 'propeller', 'bed', 'hull', 'skidHeight', 'deck', 'headlight', 'handlebar', 'pegs', 'ladder', 'spotlight', 'tailRotorRadius']

function scaleDef(def, k) {
  const d = { ...def }
  for (const f of LENGTHS) if (d[f] !== undefined) d[f] = scaled(d[f], k)
  if (def.wheels) d.wheels = Object.fromEntries(Object.entries(def.wheels).map(([n, v]) => [n, scaled(v, k)]))
  if (def.parts) d.parts = Object.fromEntries(Object.entries(def.parts).map(([n, p]) => [n, { ...p, pivot: scaled(p.pivot, k) }]))
  return d
}

function prepare(raw, scene, scale = 1) {
  const root = scene.children.length === 1 ? scene.children[0] : scene, def = scale === 1 ? raw : scaleDef(raw, scale)
  root.removeFromParent()
  root.position.set(0, 0, 0)
  root.updateMatrixWorld(true)
  const pieces = {}, moving = []
  const take = (o, part) => (pieces[o.material.name] ??= []).push({ part, geo: o.geometry, matrix: o.matrixWorld.clone() })
  for (const o of [...root.children]) {
    if (o.isMesh && GROUPS.includes(o.name)) take(o, '')
    else if (raw.parts?.[o.name]) o.children.forEach(c => take(c, o.name))
    else moving.push(o)
  }
  const first = Object.values(pieces)[0][0].matrix.elements
  const t = { raw, def, scale, pieces: null, sets: {}, moving, bits: {}, names: Object.keys(raw.parts || {}), partSphere: {}, matrix: new THREE.Matrix4().fromArray(first), car: new THREE.Vector4(first[12], first[13], first[14], first[0]) }
  t.names.forEach((n, i) => { t.bits[n] = 1 << i })
  if (!shared) {
    const src = Object.values(pieces).flat().length && [...root.children].find(o => o.isMesh && o.material.name === 'trim')
    const glass = new THREE.MeshStandardMaterial({ name: 'glass', color: new THREE.Color(0.02, 0.028, 0.035), opacity: 0.55, transparent: true, metalness: 0.1, roughness: 0.06, depthWrite: false })
    shared = { map: src.material.map, orm: src.material.metalnessMap, glass }
  }
  for (const g of GROUPS) if (pieces[g]) {
    const list = pieces[g].sort((a, b) => (a.part < b.part ? -1 : 1))
    if (list.some(p => p.matrix.elements.some((x, i) => Math.abs(x - first[i]) > 1e-4))) throw new Error(`${raw.id}: ${g} pieces use different quantisation`)
    t.sets[g] = { ...mergeSet(list), views: new Map() }
  }
  t.colored = !!t.sets.paint?.attrs.color
  t.trim = trimMaterial(t.car)
  const box = new THREE.Box3(), v = new THREE.Vector3(), boxes = {}
  for (const g of BODY) if (t.sets[g]) {
    const { attrs, topo } = t.sets[g]
    for (const [part, [s, c]] of topo.ranges) for (let i = s; i < s + c; i++) { v.fromBufferAttribute(attrs.position, topo.index[i]); box.expandByPoint(v); if (part) (boxes[part] ??= new THREE.Box3()).expandByPoint(v) }
  }
  t.sphere = box.getBoundingSphere(new THREE.Sphere())
  t.sphere.radius *= 1.05
  t.partBox = {}
  for (const p in boxes) { t.partSphere[p] = boxes[p].getBoundingSphere(new THREE.Sphere()); t.partSphere[p].radius *= 1.3; t.partBox[p] = boxes[p].clone().applyMatrix4(t.matrix) }
  t.box = box.clone().applyMatrix4(t.matrix)
  for (const o of moving) o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = m.material.name !== 'glass'; if (m.material.name === 'glass') { m.material = shared.glass; m.renderOrder = 1 } else if (m.material.name === 'paint') m.userData.paint = true; else if (m.material.name === 'lights') m.userData.lights = true; else m.material = t.trim } })
  t.wheelKeys = WHEEL_ORDER[Object.keys(raw.wheels || {}).length] ?? []
  lampAnchors(t)
  glassAnchors(t)
  t.frame = frameOf(t)
  return t
}

const metre = (t, attr, i, out) => out.fromBufferAttribute(attr, i).applyMatrix4(t.matrix)

function lampAnchors(t) {
  const L = t.sets.lights, boxes = {}, v = new THREE.Vector3()
  if (L) for (let i = 0; i < L.attrs.uv.count; i++) {
    const ch = Math.floor(L.attrs.uv.getY(i) * 32)
    metre(t, L.attrs.position, i, v)
    ;(boxes[ch] ??= new THREE.Box3()).expandByPoint(v)
  }
  const at = ch => { const b = boxes[ch]; if (!b) return null; const c = b.getCenter(new THREE.Vector3()); c.z = c.z > 0 ? b.max.z : b.min.z; return c.multiplyScalar(t.scale) }
  t.channels = Object.keys(boxes).map(Number)
  t.lampBox = boxes
  t.headlights = [at(CH.hl), at(CH.hr)].filter(Boolean)
  if (!t.headlights.length && t.raw.headlight) t.headlights = [new THREE.Vector3(...t.raw.headlight).multiplyScalar(t.scale)]
  t.taillights = [at(CH.tl), at(CH.tr)].filter(Boolean)
}

function glassAnchors(t) {
  const G = t.sets.glass, b = Array.from({ length: 5 }, () => new THREE.Box3()), v = new THREE.Vector3()
  if (G) for (let i = 0; i < G.attrs.uv.count; i++) b[Math.min(4, Math.floor(G.attrs.uv.getX(i) * 8))].expandByPoint(metre(t, G.attrs.position, i, v))
  t.glassBox = b
  t.hits = b.map((q, i) => {
    if (q.isEmpty()) return new THREE.Vector2()
    const c = q.getCenter(new THREE.Vector3()), s = q.getSize(new THREE.Vector3())
    return i === 2 || i === 3 ? new THREE.Vector2(c.z + s.z * 0.12, c.y) : new THREE.Vector2(c.x + s.x * 0.17, c.z * 0.75 - c.y * 0.65)
  })
}

// body proportions the damage field works in, unscaled metres
function frameOf(t) {
  const w = t.raw.kind === 'bike' ? t.raw.width / 2 : 0
  const xs = [], p = t.sets.paint, v = new THREE.Vector3(), hist = []
  if (p) for (let i = 0; i < p.attrs.position.count; i++) { metre(t, p.attrs.position, i, v); xs.push(Math.abs(v.x)); hist.push(v.y) }
  xs.sort((a, b) => a - b); hist.sort((a, b) => a - b)
  const half = w || xs[Math.floor(xs.length * 0.965)] || t.raw.width / 2
  const H = hist[Math.floor(hist.length * 0.992)] || t.raw.height, y0 = Math.max(0, hist[0] || 0), L = t.box.max.z - t.box.min.z
  const roof = [1e9, -1e9]
  if (p) for (let i = 0; i < p.attrs.position.count; i++) { metre(t, p.attrs.position, i, v); if (v.y > y0 + (H - y0) * 0.86) { roof[0] = Math.min(roof[0], v.z); roof[1] = Math.max(roof[1], v.z) } }
  return { half, H, y0, z0: t.box.min.z, z1: t.box.max.z, L, zone: Math.min(1.35, L * 0.28), roof }
}

// ---------------------------------------------------------------- deformation

const LAT = new Float32Array(4096)
for (let i = 0, s = 1234567; i < LAT.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; LAT[i] = s / 0x7fffffff }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy)
  const h = (a, b) => LAT[(a * 73 + b * 151) & 4095]
  const p = h(i, j), q = h(i + 1, j), r = h(i, j + 1), s = h(i + 1, j + 1)
  return p + (q - p) * u + (r - p) * w + (p - q - r + s) * u * w
}
const fold = x => Math.abs(x - Math.floor(x) - 0.5) * 4 - 1

const O = [0, 0, 0]
function field(F, d, s, x, y, z) {
  let X = x, Y = y, Z = z
  const up = clamp((y - F.y0) / (F.H - F.y0)), sx = x / F.half
  for (let e = 0; e < 2; e++) {
    const a = e ? d.rear : d.front
    if (!a) continue
    const dz = e ? z - F.z0 : F.z1 - z
    if (dz >= F.zone) continue
    const w = smooth(0, 1, 1 - dz / F.zone), dir = e ? 1 : -1, mid = 4 * w * (1 - w), k = s + e * 17
    const n = noise(x * 1.9 + k, y * 2.3 + k), m = noise(x * 4.5 + k, z * 4.5 + y * 3)
    const skew = 1 + 0.35 * sx * (((k * 7) | 0) % 2 ? 1 : -1)
    Z += dir * a * w * F.zone * (0.17 + 0.24 * n) * skew
    const lid = smooth(0.42, 0.62, up)
    Y += a * mid * lid * (0.075 * fold(dz * 2.7 + 0.5 * n + sx * 0.18) + a * 0.17 * (1 - sx * sx * 0.8) * (0.6 + 0.8 * m))
    Z += dir * a * w * 0.09 * (1 - lid) * fold(x * 2.1 + k) * up
    Y -= a * w * w * 0.05 * lid
    X += a * w * (0.12 * (m - 0.5) * 2 - 0.05 * sx * (1 - up)) + a * mid * 0.045 * Math.sign(x) * smooth(0.6, 0.95, Math.abs(sx)) * fold(dz * 3.4 + 0.5 + y * 0.6)
  }
  for (let e = 0; e < 2; e++) {
    const a = e ? d.right : d.left, side = e ? -1 : 1
    if (!a || x * side <= F.half * 0.2) continue
    const w = smooth(0.22, 0.88, x * side / F.half), c = (z - (F.z0 + F.z1) / 2) / (F.L / 2), wz = 1 - smooth(0.55, 0.95, Math.abs(c)), wy = smooth(-0.35, 0.3, up) * (1 - 0.72 * smooth(0.55, 1, up)), k = s + 31 + e * 13
    const n = noise(z * 1.35 + k, y * 1.1 + k), m = noise(z * 3.1 + k, y * 3.4 + k)
    X -= side * a * w * wz * wy * (0.05 + 0.34 * n * n + 0.09 * m * m + 0.034 * fold(y * 2.6 + 0.9 * n + z * 0.5))
  }
  if (d.roof) {
    const w = smooth(0.5, 0.97, up)
    if (w > 0) {
      const zc = (F.roof[0] + F.roof[1]) / 2, zr = (F.roof[1] - F.roof[0]) / 2 + 0.25, c = clamp(Math.abs(z - zc) / zr)
      const n = noise(x * 1.7 + s + 5, z * 1.5 + s), k = 1 - 0.55 * c * c
      Y -= d.roof * w * k * ((F.H - F.y0) * (0.06 + 0.17 * n) + 0.034 * fold(z * 2.1 + n + sx * 0.6)) * (1 - 0.35 * sx * sx)
      X -= d.roof * w * 0.05 * sx
    }
  }
  O[0] = X; O[1] = Y; O[2] = Z
}

// shortest edge a level may be split to without passing its triangle limit; big vehicles bend in larger facets
function bendEdge(t, level) {
  t.bend ??= []
  if (t.bend[level]) return t.bend[level]
  const v = new THREE.Vector3(), tris = []
  for (const g of LEVELS[level]) if (t.sets[g]) {
    const { attrs, topo } = t.sets[g]
    for (const i of topo.index) { metre(t, attrs.position, i, v); tris.push(v.x, v.y, v.z) }
  }
  // same splitting rule as densify, counting only
  const count = (ax, ay, az, bx, by, bz, cx, cy, cz, e, depth) => {
    if (!depth) return 1
    const ab = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2 > e, bc = (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2 > e, ca = (cx - ax) ** 2 + (cy - ay) ** 2 + (cz - az) ** 2 > e
    const k = ab + bc + ca, d = depth - 1
    if (!k) return 1
    const px = (ax + bx) / 2, py = (ay + by) / 2, pz = (az + bz) / 2, qx = (bx + cx) / 2, qy = (by + cy) / 2, qz = (bz + cz) / 2, rx = (cx + ax) / 2, ry = (cy + ay) / 2, rz = (cz + az) / 2
    if (k === 3) return count(ax, ay, az, px, py, pz, rx, ry, rz, e, d) + count(px, py, pz, bx, by, bz, qx, qy, qz, e, d) + count(rx, ry, rz, qx, qy, qz, cx, cy, cz, e, d) + count(px, py, pz, qx, qy, qz, rx, ry, rz, e, d)
    if (k === 1 ? !ab : ab) return count(bx, by, bz, cx, cy, cz, ax, ay, az, e, depth)
    if (k === 1) return count(ax, ay, az, px, py, pz, cx, cy, cz, e, d) + count(px, py, pz, bx, by, bz, cx, cy, cz, e, d)
    return count(ax, ay, az, bx, by, bz, qx, qy, qz, e, d) + count(ax, ay, az, qx, qy, qz, rx, ry, rz, e, d) + count(rx, ry, rz, qx, qy, qz, cx, cy, cz, e, d)
  }
  let { edge, max } = BEND[level]
  max = Math.max(max, (tris.length / 9) * 1.25)
  for (; edge < 6; edge *= 1.18) {
    let n = 0
    for (let i = 0; i < tris.length && n <= max; i += 9) n += count(tris[i], tris[i + 1], tris[i + 2], tris[i + 3], tris[i + 4], tris[i + 5], tris[i + 6], tris[i + 7], tris[i + 8], edge * edge, 4)
    if (n <= max) break
  }
  return (t.bend[level] = edge)
}

// long edges are split once per model so that panels have vertices to bend
function densify(t, g) {
  const v = new THREE.Vector3(), edge = bendEdge(t, LEVELS.findIndex(l => l.includes(g))) ** 2
  {
    const { attrs, topo } = t.sets[g], n = attrs.position.count
    const pos = [], nor = [], uv = attrs.uv ? [] : null, col = attrs.color ? [] : null
    for (let i = 0; i < n; i++) {
      metre(t, attrs.position, i, v); pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(attrs.normal, i); nor.push(v.x, v.y, v.z)
      if (uv) uv.push(attrs.uv.getX(i), attrs.uv.getY(i))
      if (col) col.push(attrs.color.getX(i), attrs.color.getY(i), attrs.color.getZ(i))
    }
    const mids = new Map(), long = (a, b) => (pos[3 * a] - pos[3 * b]) ** 2 + (pos[3 * a + 1] - pos[3 * b + 1]) ** 2 + (pos[3 * a + 2] - pos[3 * b + 2]) ** 2 > edge
    const mid = (a, b) => {
      const k = a < b ? a * 131072 + b : b * 131072 + a
      let m = mids.get(k)
      if (m === undefined) {
        m = pos.length / 3; mids.set(k, m)
        for (let c = 0; c < 3; c++) { pos.push((pos[3 * a + c] + pos[3 * b + c]) / 2); nor.push((nor[3 * a + c] + nor[3 * b + c]) / 2) }
        if (uv) uv.push(uv[2 * a], uv[2 * a + 1])
        if (col) for (let c = 0; c < 3; c++) col.push(col[3 * a + c])
      }
      return m
    }
    const index = [], ranges = new Map()
    for (const [part, [s, c]] of topo.ranges) {
      let cur = Array.from(topo.index.subarray(s, s + c))
      for (let pass = 0; pass < 4; pass++) {
        const next = []; let any = false
        for (let i = 0; i < cur.length; i += 3) {
          const a = cur[i], b = cur[i + 1], q = cur[i + 2], ab = long(a, b), bq = long(b, q), qa = long(q, a), k = ab + bq + qa
          if (!k) { next.push(a, b, q); continue }
          any = true
          if (k === 3) { const x = mid(a, b), y = mid(b, q), z = mid(q, a); next.push(a, x, z, x, b, y, z, y, q, x, y, z); continue }
          const [A, B, C, one] = k === 1 ? (ab ? [a, b, q, 1] : bq ? [b, q, a, 1] : [q, a, b, 1]) : (!ab ? [a, b, q, 0] : !bq ? [b, q, a, 0] : [q, a, b, 0])
          if (one) { const x = mid(A, B); next.push(A, x, C, x, B, C) } else { const y = mid(B, C), z = mid(C, A); next.push(A, B, y, A, y, z, z, y, C) }
        }
        cur = next
        if (!any) break
      }
      ranges.set(part, [index.length, cur.length])
      for (const i of cur) index.push(i)
    }
    const count = pos.length / 3, I = count > 65535 ? new Uint32Array(index) : new Uint16Array(index)
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), count, uv: uv && attribute(new Uint16Array(uv.map(x => Math.round(x * 65535))), 2, true), col: col && attribute(new Uint8Array(Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.round(col[(i >> 2) * 3 + (i % 4)] * 255)))), 4, true), topo: topology(I, ranges) }
  }
}

function makeDeformed(t, g) {
  t.dense ??= {}
  const D = (t.dense[g] ??= densify(t, g)), attrs = { position: attribute(new Int16Array(D.count * 4), 4, true), normal: attribute(new Int16Array(D.count * 4), 4, true) }
  if (D.uv) attrs.uv = D.uv
  if (D.col) attrs.color = D.col
  if (g === 'paint') attrs.dent = attribute(new Uint8Array(D.count * 4), 4, true)
  return { attrs, topo: D.topo, views: new Map() }
}

function applyDeformation(rt, g, d) {
  const { t, seed } = rt, F = t.frame, c = t.car, E = 0.012
  {
    const D = t.dense[g], { position, normal, dent } = rt.own.sets[g].attrs, P = position.array, N = normal.array, I = D.pos, J = D.nor, A = dent?.array, U = D.uv?.array, trim = g === 'trim', far = g.startsWith('lod')
    const slab = t.raw.kind !== 'bike' && t.raw.kind !== 'heli' && t.raw.kind !== 'boat' && (t.raw.kind !== 'car' || (t.raw.service && t.raw.service !== 'limo')), hubs = Object.values(t.raw.wheels || {}), wr = ((t.raw.wheelRadius || 0) * 1.12) ** 2
    for (let i = 0; i < D.count; i++) {
      const x = I[3 * i], y = I[3 * i + 1], z = I[3 * i + 2]
      let nx = J[3 * i], ny = J[3 * i + 1], nz = J[3 * i + 2]
      field(F, d, seed, x, y, z)
      let X = O[0], Y = O[1], Z = O[2]; const m = Math.abs(X - x) + Math.abs(Y - y) + Math.abs(Z - z)
      if (m > 1e-5) {
        // normal = inverse transpose of the field's Jacobian, taken numerically
        field(F, d, seed, x + E, y, z); const ax = (O[0] - X) / E, ay = (O[1] - Y) / E, az = (O[2] - Z) / E
        field(F, d, seed, x, y + E, z); const bx = (O[0] - X) / E, by = (O[1] - Y) / E, bz = (O[2] - Z) / E
        field(F, d, seed, x, y, z + E); const cx = (O[0] - X) / E, cy = (O[1] - Y) / E, cz = (O[2] - Z) / E
        const ux = by * cz - bz * cy, uy = bz * cx - bx * cz, uz = bx * cy - by * cx, vx = cy * az - cz * ay, vy = cz * ax - cx * az, vz = cx * ay - cy * ax, wx = ay * bz - az * by, wy = az * bx - ax * bz, wz = ax * by - ay * bx
        const px = ux * nx + vx * ny + wx * nz, py = uy * nx + vy * ny + wy * nz, pz = uz * nx + vz * ny + wz * nz, l = Math.hypot(px, py, pz)
        if (l > 1e-6) { nx = px / l; ny = py / l; nz = pz / l }
      }
      const o = i * 4
      // lettering, shutters and stripes ride a little proud of a bent panel
      if (slab && m > 1e-5 && (trim || (far && U[2 * i + 1] < 2048)) && Math.max(Math.abs(J[3 * i]), Math.abs(J[3 * i + 2])) > 0.985 && !hubs.some(h => (y - h[1]) ** 2 + (z - h[2]) ** 2 < wr)) { const q = Math.min(0.035, m * 0.2); X += nx * q; Y += ny * q; Z += nz * q }
      P[o] = clamp((X - c.x) / c.w, -1, 1) * 32767; P[o + 1] = clamp((Y - c.y) / c.w, -1, 1) * 32767; P[o + 2] = clamp((Z - c.z) / c.w, -1, 1) * 32767
      N[o] = nx * 32767; N[o + 1] = ny * 32767; N[o + 2] = nz * 32767
      if (A) A[o] = clamp(m * 4.2) * 255
    }
    position.needsUpdate = normal.needsUpdate = true
    if (dent) dent.needsUpdate = true
  }
}

// a deflated copy of a wheel: rubber pulled in towards the rim and spread sideways
function flatWheel(t, mesh) {
  const src = mesh.geometry
  if (!t.flats) t.flats = new Map()
  let f = t.flats.get(src)
  if (f) return f
  const p = src.attributes.position, uv = src.attributes.uv, n = p.count, v = new THREE.Vector3()
  mesh.updateMatrix()
  const M = mesh.matrix, back = M.clone().invert()
  const pts = [], R = []
  let outer = 0, rim = 0, u = 0
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pts.push(v.x, v.y, v.z); const r = Math.hypot(v.y, v.z); R.push(r); if (r > outer) { outer = r; u = uv.getX(i) } }
  const rubber = i => Math.abs(uv.getX(i) - u) < 0.012
  for (let i = 0; i < n; i++) if (!rubber(i) && R[i] < outer * 0.93) rim = Math.max(rim, R[i])
  rim = clamp(rim, outer * 0.55, outer * 0.85)
  const out = new Int16Array(n * 4), keep = 0.45
  for (let i = 0; i < n; i++) {
    let x = pts[3 * i], y = pts[3 * i + 1], z = pts[3 * i + 2]
    if (rubber(i) && R[i] > rim * 0.9) {
      const q = clamp((R[i] - rim) / (outer - rim)), r = R[i] > rim ? rim + (R[i] - rim) * keep : R[i]
      y *= r / R[i]; z *= r / R[i]; x *= 1 + 0.3 * Math.sin(Math.PI * clamp(q * 0.85 + 0.1))
    }
    v.set(x, y, z).applyMatrix4(back)
    out[4 * i] = clamp(v.x, -1, 1) * 32767; out[4 * i + 1] = clamp(v.y, -1, 1) * 32767; out[4 * i + 2] = clamp(v.z, -1, 1) * 32767
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', attribute(out, 4, true)); g.setAttribute('normal', src.attributes.normal); g.setAttribute('uv', uv); g.setIndex(src.index)
  f = { geo: g, drop: (outer - rim) * (1 - keep) }
  t.flats.set(src, f)
  return f
}

// ---------------------------------------------------------------- public API

let rest = null

// Resolves once the ordinary cars are in; every other vehicle follows in the background (see allVehiclesReady).
export function loadCarCatalog(baseUrl = '/cars/', { restart = false, scale = 1 } = {}) {
  if (restart) loading = null
  loading ??= (async () => {
    const res = await fetch(baseUrl + 'cars.json')
    if (!res.ok) throw new Error(`Car catalog: HTTP ${res.status}`)
    const defs = await res.json(), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const get = async def => { templates.set(def.id, prepare(def, (await loader.loadAsync(baseUrl + def.file)).scene, scale)); catalog = defs.filter(d => templates.has(d.id)).map(d => templates.get(d.id).def) }
    const first = defs.filter(isPlainCar)
    await Promise.all(first.map(get))
    rest = (async () => {
      for (const d of defs) if (!isPlainCar(d)) try { await get(d) } catch (err) { console.warn('[vehicle]', d.id, err.message) }
      return catalog
    })()
    return catalog
  })().catch(err => { loading = null; throw err })
  return loading
}

const isPlainCar = d => d.kind === 'car' && !d.service

// Resolves with every definition once bikes, trucks, boats, helicopters and service vehicles are loaded too.
export async function allVehiclesReady() { await loading; return rest }

// Without a filter: ordinary cars only (the original twelve). listCars({ kind, service }) or listCars('all') for the rest.
export function listCars(filter) {
  if (filter === 'all') return catalog
  if (!filter) return catalog.filter(isPlainCar)
  return catalog.filter(d => (filter.kind === undefined || d.kind === filter.kind) && (filter.service === undefined || (filter.service === true ? !!d.service : filter.service === false ? !d.service : d.service === filter.service)))
}

export function getCarDef(id) { return templates.get(id)?.def ?? null }

function bodyMesh(group, geometry, material, matrix) {
  const m = new THREE.Mesh(geometry, material)
  m.name = group
  matrix.decompose(m.position, m.quaternion, m.scale)
  m.castShadow = group !== 'glass'
  m.receiveShadow = group !== 'glass'
  if (group === 'glass') m.renderOrder = 1
  return m
}

export function createCarVisual(id, { color, seed } = {}) {
  const t = templates.get(id)
  if (!t) throw new Error(`Unknown car "${id}"`)
  const visual = new THREE.Group()
  visual.name = `car_${id}`
  const model = new THREE.Group()
  model.name = id
  model.scale.setScalar(t.scale)
  visual.add(model)
  const paint = paintMaterial(t), lights = t.sets.lights || t.moving.some(o => { let l = false; o.traverse(m => { l ||= m.userData.lights }); return l }) ? lightMaterial() : null
  const rt = { t, model, seed: seed ?? (seeds = (seeds + 1) % 97) * 1.37, sets: { ...t.sets }, own: null, zones: null, level: 0, mask: 0, open: {}, gone: new Set(), parts: {}, mats: { paint, trim: t.trim, glass: shared.glass, lights, lod1: null, lod2: null }, meshes: {}, movers: [], hubs: {}, lamps: {}, damage: {}, key: '' }
  const nodes = {}, wheels = {}
  for (const o of t.moving) {
    const c = o.clone(true)
    const tops = c.name.startsWith('wheel_') ? [c] : []
    c.traverse(m => {
      if (m.name && !m.isMesh) nodes[m.name] = m
      if (m.isMesh) { if (m.userData.paint) m.material = paint; else if (m.userData.lights) m.material = lights; m.userData.far = /^rotor/.test(m.parent.name); rt.movers.push(m) }
      if (m !== c && m.name.startsWith('wheel_') && !m.isMesh) tops.push(m)
    })
    model.add(c)
    for (const w of tops) {
      const k = w.name.slice(6), hub = new THREE.Group(), parent = w.parent
      hub.name = 'hub_' + k
      parent.add(hub); hub.add(w)
      wheels[k] = w; rt.hubs[k] = hub
    }
  }
  visual.userData = { def: t.def, kind: t.def.kind, wheels, nodes, paint, headlights: t.headlights.map(v => v.clone()), taillights: t.taillights.map(v => v.clone()), rt }
  sync(rt)
  setCarPaint(visual, color ?? t.def.colors[0])
  setCarLights(visual, {})
  return visual
}

export function setCarPaint(visual, color) { visual.userData.paint.color.set(color) }

// Full state on every call. beacon: 0 off, 1 red, 2 blue, 3 both. Signs and marker lamps follow head.
export function setCarLights(visual, { head = false, brake = false, reverse = false, left = false, right = false, beacon = 0 } = {}) {
  const rt = visual.userData.rt, s = rt.lamps, u = rt.mats.lights?.userData.lamp.value
  s.head = head; s.brake = brake; s.reverse = reverse; s.left = left; s.right = right; s.beacon = beacon
  if (!u) return
  const L = rt.damage.lamps || {}, dead = rt.damage.burnt, set = (ch, broken, on) => { u[ch] = dead || broken ? -1 : on }
  const tail = brake ? 5.5 : head ? 1.3 : 0
  set(CH.hl, L.hl, head ? 3.4 : 0); set(CH.hr, L.hr, head ? 3.4 : 0)
  set(CH.tl, L.tl, tail); set(CH.tr, L.tr, tail)
  set(CH.ifl, L.hl, left ? 4.5 : 0); set(CH.ifr, L.hr, right ? 4.5 : 0)
  set(CH.irl, L.tl, left ? 4.5 : 0); set(CH.irr, L.tr, right ? 4.5 : 0)
  set(CH.rvl, L.tl, reverse ? 2.6 : 0); set(CH.rvr, L.tr, reverse ? 2.6 : 0)
  set(CH.red, false, beacon & 1 ? 6 : 0); set(CH.blue, false, beacon & 2 ? 5 : 0)
  set(CH.sign, false, head ? 1.7 : 0); set(CH.brake, false, brake ? 5.5 : 0)
}

export function carParts(visual) { const rt = visual.userData.rt; return rt.t.names.filter(n => !rt.gone.has(n)) }

const _m = new THREE.Matrix4()
// points every mesh at the geometry for the current level, dents and open parts
function sync(rt) {
  const { t, level, zones } = rt, active = LEVELS[level]
  for (const g of active) {
    if (!t.sets[g]) continue
    if (zones) {
      if (!rt.own.sets[g]) rt.own.sets[g] = makeDeformed(t, g)
      if (rt.own.keys[g] !== rt.key) { rt.own.keys[g] = rt.key; applyDeformation(rt, g, zones) }
      rt.sets[g] = rt.own.sets[g]
    } else rt.sets[g] = t.sets[g]
    if (level && !rt.mats[g]) rt.mats.lod1 = rt.mats.lod2 = farState(rt, farMaterial(t, rt.mats.paint, rt.mats.lights))
    const geo = shellView(rt, g, rt.mask)
    if (rt.meshes[g]) rt.meshes[g].geometry = geo
    else rt.model.add(rt.meshes[g] = bodyMesh(g, geo, rt.mats[g], t.matrix))
  }
  for (const g in rt.meshes) rt.meshes[g].visible = active.includes(g)
  for (const n in rt.parts) partMeshes(rt, n)
  for (const m of rt.movers) m.visible = !level || m.userData.far
}

function farState(rt, m) {
  const d = rt.damage, fx = m.userData.fx
  fx.uDirt.value = clamp(d.dirt || 0)
  fx.uBurnt.value = d.burnt ? 1 : 0
  if (rt.glassState) fx.uGlass.value = rt.glassState
  return m
}

function partMeshes(rt, name) {
  const p = rt.parts[name], active = LEVELS[rt.level], pv = rt.t.raw.parts[name].pivot
  for (const g of active) {
    const geo = rt.sets[g] && partView(rt, g, name)
    if (!geo) continue
    if (p.meshes[g]) p.meshes[g].geometry = geo
    else p.pivot.add(p.meshes[g] = bodyMesh(g, geo, rt.mats[g], _m.makeTranslation(-pv[0], -pv[1], -pv[2]).multiply(rt.t.matrix)))
  }
  for (const g in p.meshes) p.meshes[g].visible = active.includes(g)
}

function buildPart(rt, name) {
  const def = rt.t.raw.parts[name], pivot = new THREE.Group()
  pivot.name = name
  pivot.position.fromArray(def.pivot)
  rt.model.add(pivot)
  rt.parts[name] = { pivot, meshes: {}, axis: new THREE.Vector3().fromArray(def.axis), angle: def.angle }
  partMeshes(rt, name)
  return rt.parts[name]
}

function setMask(rt, mask) {
  if (mask === rt.mask) return
  rt.mask = mask
  for (const g of LEVELS[rt.level]) if (rt.meshes[g]) rt.meshes[g].geometry = shellView(rt, g, mask)
}

// open: 0 shut to 1 fully open
export function setCarPart(visual, name, open) {
  const rt = visual.userData.rt, bit = rt.t.bits[name]
  if (!bit || rt.gone.has(name)) return false
  open = clamp(open)
  rt.open[name] = open
  if (open < 0.001) {
    if (rt.parts[name]) rt.parts[name].pivot.visible = false
    setMask(rt, rt.mask & ~bit)
    return true
  }
  const p = rt.parts[name] || buildPart(rt, name)
  p.pivot.visible = true
  p.pivot.quaternion.setFromAxisAngle(p.axis, p.angle * open)
  setMask(rt, rt.mask | bit)
  return true
}

// The part as a free object, origin at its centre, placed in the visual's parent. Null if the car no longer has it.
export function detachCarPart(visual, name) {
  const rt = visual.userData.rt, bit = rt.t.bits[name]
  if (!bit || rt.gone.has(name)) return null
  const p = rt.parts[name] || buildPart(rt, name), level = rt.level
  if (level) { rt.level = 0; sync(rt) }
  p.pivot.quaternion.setFromAxisAngle(p.axis, p.angle * (rt.open[name] || 0))
  visual.updateWorldMatrix(true, true)
  const out = new THREE.Group(), box = rt.t.partBox[name], centre = box.getCenter(new THREE.Vector3()).sub(p.pivot.position)
  out.name = `${rt.t.def.id}_${name}`
  p.pivot.matrixWorld.decompose(out.position, out.quaternion, out.scale)
  out.position.copy(centre.clone().applyMatrix4(p.pivot.matrixWorld))
  for (const g in p.meshes) if (BODY.includes(g)) { p.meshes[g].position.sub(centre); out.add(p.meshes[g]) }
  p.pivot.removeFromParent()
  delete rt.parts[name]
  rt.gone.add(name)
  setMask(rt, rt.mask | bit)
  if (level) { rt.level = level; sync(rt) }
  out.userData = { part: name, size: box.getSize(new THREE.Vector3()).multiplyScalar(rt.t.scale), own: rt.own }
  if (rt.own) rt.own.refs++
  if (visual.parent) { visual.parent.updateWorldMatrix(true, false); _m.copy(visual.parent.matrixWorld).invert(); out.applyMatrix4(_m); visual.parent.add(out) }
  return out
}

export function disposeCarPart(part) {
  part.removeFromParent()
  const own = part.userData.own
  part.userData.own = null
  if (own) releaseOwn(own)
}

function releaseOwn(own) { if (--own.refs <= 0) for (const g in own.sets) releaseSet(own.sets[g]) }

// 0 near, 1 medium, 2 far. Dents, lost or open parts, lamps and glass carry over.
export function setCarLod(visual, level) {
  const rt = visual.userData.rt
  level = clamp(level | 0, 0, 2)
  if (level === rt.level || (level && !rt.t.sets[LEVELS[level][0]])) return true
  rt.level = level
  sync(rt)
  return true
}

function setMaterial(rt, group, mat) {
  if (rt.mats[group] === mat) return
  const old = rt.mats[group]
  rt.mats[group] = mat
  if (rt.meshes[group]) rt.meshes[group].material = mat
  for (const n in rt.parts) if (rt.parts[n].meshes[group]) rt.parts[n].meshes[group].material = mat
  if (group === 'trim') for (const m of rt.movers) if (m.material === old) m.material = mat
}

const _q = new THREE.Vector3()

// Full state on every call: a field left out counts as undamaged, so setCarDamage(visual, {}) repairs everything but lost parts.
export function setCarDamage(visual, d = {}) {
  const rt = visual.userData.rt, { t } = rt, burnt = !!d.burnt
  rt.damage = { ...d, lamps: { ...d.lamps }, glass: { ...d.glass } }
  const z = {}
  let key = ''
  for (const k of ZONES) { z[k] = Math.round(clamp(d[k] || 0) * 50) / 50; key += z[k] + ',' }
  if (key !== rt.key) {
    rt.key = key
    if (ZONES.some(k => z[k] > 0)) {
      rt.zones = z
      rt.own ??= { sets: {}, keys: {}, refs: 1 }
      sync(rt)
    } else if (rt.own) { rt.zones = null; sync(rt); releaseOwn(rt.own); rt.own = null }
    const { headlights, taillights } = visual.userData
    for (const [list, src] of [[headlights, t.headlights], [taillights, t.taillights]]) list.forEach((p, i) => { _q.copy(src[i]).divideScalar(t.scale); field(t.frame, z, rt.seed, _q.x, _q.y, _q.z); p.set(...O).multiplyScalar(t.scale) })
  }

  const states = GLASS.map(k => (burnt ? 2 : clamp(Math.round(d.glass?.[k] || 0), 0, 2)))
  states.push(burnt ? 2 : z.roof > 0.6 ? 2 : z.roof > 0.25 ? 1 : 0)
  rt.glassState = states
  if (states.some(Boolean)) {
    if (rt.mats.glass === shared.glass) setMaterial(rt, 'glass', glassMaterial(t))
    rt.mats.glass.userData.fx.uGlass.value = states
  } else if (rt.mats.glass !== shared.glass) { const m = rt.mats.glass; setMaterial(rt, 'glass', shared.glass); m.dispose() }

  const dirt = clamp(d.dirt || 0)
  if (dirt || burnt) {
    if (rt.mats.trim === t.trim) setMaterial(rt, 'trim', trimMaterial(t.car))
  } else if (rt.mats.trim !== t.trim) { const m = rt.mats.trim; setMaterial(rt, 'trim', t.trim); m.dispose() }
  for (const m of [rt.mats.paint, rt.mats.trim]) if (m !== t.trim) { m.userData.fx.uDirt.value = dirt; m.userData.fx.uBurnt.value = burnt ? 1 : 0 }

  if (rt.mats.lod1) farState(rt, rt.mats.lod1)
  setTyres(visual, burnt ? [true, true, true, true] : d.tyres || [])
  setCarLights(visual, rt.lamps)
}

function setTyres(visual, flat) {
  const { rt, wheels } = visual.userData, { t } = rt, keys = t.wheelKeys
  if (!keys.length) return
  const pos = keys.map(k => t.raw.wheels[k]), drop = keys.map((k, i) => {
    const mesh = wheels[k].children.find(o => o.isMesh)
    mesh.userData.round ??= mesh.geometry
    if (!flat[i]) { mesh.geometry = mesh.userData.round; return 0 }
    mesh.geometry = mesh.userData.round
    const f = flatWheel(t, mesh)
    mesh.geometry = f.geo
    return f.drop
  })
  const n = keys.length, zm = pos.reduce((s, p) => s + p[2], 0) / n, a = drop.reduce((s, x) => s + x, 0) / n
  let bx = 0, xx = 1e-9, cz = 0, zz = 1e-9
  drop.forEach((h, i) => { bx += h * pos[i][0]; xx += pos[i][0] ** 2; cz += h * (pos[i][2] - zm); zz += (pos[i][2] - zm) ** 2 })
  bx /= xx; cz /= zz
  rt.model.position.y = -(a - cz * zm) * t.scale
  rt.model.rotation.set(cz, 0, -bx)
  keys.forEach((k, i) => { rt.hubs[k].position.y = -(drop[i] - (a + bx * pos[i][0] + cz * (pos[i][2] - zm))) })
}

// Zone of a point in the visual's local space: front, rear, left, right or roof.
export function carImpactZone(visual, p) {
  const { t } = visual.userData.rt, F = t.frame, k = t.scale, x = p.x / k, y = p.y / k, z = p.z / k
  const c = (F.z0 + F.z1) / 2, h = F.L / 2, sx = Math.abs(x) / F.half, end = Math.abs(z - c) / h
  if ((y - F.y0) / (F.H - F.y0) > 0.86 && z > F.roof[0] - 0.2 && z < F.roof[1] + 0.2 && sx < 0.95) return 'roof'
  const nearEnd = h - Math.abs(z - c), nearSide = F.half - Math.abs(x)
  if (end > 0.97 || nearEnd < nearSide || (end > 0.72 && sx < 0.8)) return z > c ? 'front' : 'rear'
  return x > 0 ? 'left' : 'right'
}

// Finer lookup for bullets: which glass, lamp, tyre index and part lie at a local point (null or -1 when none).
export function carHitDetail(visual, p, out = {}) {
  const { rt } = visual.userData, { t } = rt, k = t.scale
  _q.set(p.x / k, p.y / k, p.z / k)
  out.zone = carImpactZone(visual, p); out.glass = null; out.lamp = null; out.tyre = -1; out.part = null
  t.wheelKeys.forEach((w, i) => { const c = t.raw.wheels[w], r = (t.raw.wheelRadiusRear && w[0] === 'r' ? t.raw.wheelRadiusRear : t.raw.wheelRadius) * 1.05; if (Math.abs(_q.x - c[0]) < 0.3 && Math.hypot(_q.y - c[1], _q.z - c[2]) < r) out.tyre = i })
  for (const [n, chs] of [['hl', [1, 5]], ['hr', [2, 6]], ['tl', [3, 7, 9]], ['tr', [4, 8, 10]]]) for (const c of chs) if (t.lampBox[c]?.distanceToPoint(_q) < 0.07) out.lamp = n
  if (out.tyre < 0 && !out.lamp) for (let i = 0; i < 4; i++) if (!t.glassBox[i].isEmpty() && t.glassBox[i].distanceToPoint(_q) < 0.05) { out.glass = GLASS[i]; break }
  for (const n of t.names) if (!rt.gone.has(n) && t.partBox[n].distanceToPoint(_q) < 0.04) { out.part = n; break }
  return out
}

// Engine bay position in the visual's local space.
export function carSmokePoint(visual, out) {
  const { rt } = visual.userData, e = rt.t.raw.engine, d = rt.damage, z = { front: d.front || 0, rear: d.rear || 0 }
  field(rt.t.frame, z, rt.seed, e[0], e[1], e[2])
  return out.set(...O).multiplyScalar(rt.t.scale)
}

// Bytes of vertex data this visual holds on its own (0 until it is dented).
export function carDamageBytes(visual) {
  const own = visual.userData.rt.own
  let n = 0
  if (own) for (const g in own.sets) for (const a of ['position', 'normal', 'dent']) n += own.sets[g].attrs[a]?.array.byteLength || 0
  return n
}

// Puts every lost or open part back and clears all damage.
export function repairCar(visual) {
  const rt = visual.userData.rt
  rt.gone.clear()
  for (const n in rt.open) { rt.open[n] = 0; if (rt.parts[n]) rt.parts[n].pivot.visible = false }
  setMask(rt, 0)
  setCarDamage(visual, {})
}

export function disposeCarVisual(visual) {
  const rt = visual.userData.rt
  visual.removeFromParent()
  rt.mats.paint.dispose()
  rt.mats.lights?.dispose()
  rt.mats.lod1?.dispose()
  if (rt.mats.trim !== rt.t.trim) rt.mats.trim.dispose()
  if (rt.mats.glass !== shared.glass) rt.mats.glass.dispose()
  if (rt.own) { releaseOwn(rt.own); rt.own = null }
}
