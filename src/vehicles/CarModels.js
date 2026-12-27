import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { field, O, unpackBody, densify, deform } from './bend.js'
import { shiny, CARS } from '../world/materials/cars.js'
import { fetchAsset } from '../core/assets.js'

const BODY = ['paint', 'trim', 'glass', 'lights', 'decal']
const LEVELS = [BODY, ['lod1', 'decal'], ['lod2']]
const GROUPS = [...new Set(LEVELS.flat())]
const CH = { hl: 1, hr: 2, tl: 3, tr: 4, ifl: 5, ifr: 6, irl: 7, irr: 8, rvl: 9, rvr: 10, red: 11, blue: 12, sign: 13, brake: 14 }
const ZONES = ['front', 'rear', 'left', 'right', 'roof', 'fl', 'fr', 'rl', 'rr'] // damage (nv-peds): corners too, shaped in bend.js
const GLASS = ['windscreen', 'rear', 'left', 'right']
const WHEEL_ORDER = { 4: ['fl', 'fr', 'rl', 'rr'], 2: ['f', 'r'], 0: [] }

const templates = new Map()
let catalog = []
let loading = null
let shared = null
const palettes = new Map() // by number of tones: files of different age carry a shorter or a longer one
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
      else if (ch == 22) diffuseColor.rgb *= uPaint; // a second colour, tinted like the paint it lies on
      else if (lampLevel < 0.0) diffuseColor.rgb *= 0.1;
      else if (ch > 15) { float g = uGlass[min(ch - 16, 4)]; if (g > 1.5) diffuseColor.rgb = vec3(0.006); else if (g > 0.5) diffuseColor.rgb = vec3(0.17, 0.19, 0.2); }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nif (isPaint || ch == 22) roughnessFactor = ${CARS.level ? '0.22' : '0.35'};`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (isPaint || ch == 22) metalnessFactor = 0.6;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (lampLevel > 0.0) totalEmissiveRadiance = diffuseColor.rgb * diffuseColor.rgb * lampLevel;')
}

const wear = (m, car, dents) => {
  m.userData.fx = { uCar: { value: car }, uDirt: { value: 0 }, uBurnt: { value: 0 } }
  return shiny(m, dents ? 'coat' : 'trim', s => wearShader(s, m, dents), dents ? 'car-paint' : 'car-trim')
}

// under a clear coat the paint itself is softer: flakes below, a sharp mirror on top
const paintMaterial = (t) => wear(CARS.level ? new THREE.MeshPhysicalMaterial({ name: 'paint', metalness: 0.5, roughness: 0.42, vertexColors: t.colored }) : new THREE.MeshStandardMaterial({ name: 'paint', metalness: 0.6, roughness: 0.35, vertexColors: t.colored }), t.car, true)
const trimMaterial = t => wear(new THREE.MeshStandardMaterial({ name: 'trim', map: t.tones.map, metalnessMap: t.tones.orm, roughnessMap: t.tones.orm, metalness: 1, roughness: 1 }), t.car, false)

// lettering and badges, a picture of their own just in front of the panels
function decalMaterial(t) {
  const m = new THREE.MeshStandardMaterial({ name: 'decal', map: t.livery, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30, metalness: 0, roughness: 0.4 })
  wear(m, t.car, false)
  // held a little nearer to the eye, more so on bent metal, or it would sink into the panel it lies on
  const lift = m.userData.fx.uLift = { value: 0.012 }, base = m.onBeforeCompile
  m.onBeforeCompile = (s) => { base(s); s.uniforms.uLift = lift; s.vertexShader = 'uniform float uLift;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz *= 1.0 - uLift / max( length( mvPosition.xyz ), 0.5 );\ngl_Position = projectionMatrix * mvPosition;') }
  const key = m.customProgramCacheKey
  m.customProgramCacheKey = () => key() + '-decal'
  return m
}

function farMaterial(t, paint, lights) {
  const m = new THREE.MeshStandardMaterial({ name: 'far', map: t.tones.map, metalnessMap: t.tones.orm, roughnessMap: t.tones.orm, metalness: 1, roughness: 1 })
  m.userData.fx = { uCar: { value: t.car }, uDirt: { value: 0 }, uBurnt: { value: 0 } }
  m.userData.far = true
  Object.assign(m.userData.fx, { uPaint: { value: paint.color }, uLamp: lights ? lights.userData.lamp : { value: new Float32Array(16) }, uGlass: { value: [0, 0, 0, 0, 0] } })
  return shiny(m, 'far', s => wearShader(s, m, false), 'car-far')
}

function glassMaterial(t) {
  const m = shared.glass.clone()
  m.userData.fx = { uCar: { value: t.car }, uGlass: { value: [0, 0, 0, 0, 0] }, uHit: { value: t.hits.map(v => v.clone()) } }
  return shiny(m, 'glass', s => {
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
  }, 'car-glass')
}

function lightMaterial(t) {
  const m = new THREE.MeshStandardMaterial({ name: 'lights', map: t.tones.map, metalnessMap: t.tones.orm, roughnessMap: t.tones.orm, metalness: 1, roughness: 1 })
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
  let livery = null
  const take = (o, part) => { if (o.material.name === 'decal') livery ??= o.material.map; (pieces[o.material.name] ??= []).push({ part, geo: o.geometry, matrix: o.matrixWorld.clone() }) }
  for (const o of [...root.children]) {
    if (o.isMesh && GROUPS.includes(o.name)) take(o, '')
    else if (raw.parts?.[o.name]) o.children.forEach(c => take(c, o.name))
    else moving.push(o)
  }
  const first = Object.values(pieces)[0][0].matrix.elements
  const t = { raw, def, scale, pieces: null, sets: {}, moving, bits: {}, names: Object.keys(raw.parts || {}), partSphere: {}, matrix: new THREE.Matrix4().fromArray(first), car: new THREE.Vector4(first[12], first[13], first[14], first[0]) }
  t.names.forEach((n, i) => { t.bits[n] = 1 << i })
  if (!shared) {
    const glass = new THREE.MeshStandardMaterial({ name: 'glass', color: new THREE.Color(0.02, 0.028, 0.035), opacity: 0.55, transparent: true, metalness: 0.1, roughness: 0.06, depthWrite: false })
    shiny(glass, 'glass', null, 'car-glass-whole')
    shared = { glass }
  }
  const own = [...root.children].find(o => o.isMesh && o.material.name === 'trim')?.material, size = own?.map.image.width
  if (own && !palettes.has(size)) palettes.set(size, { map: own.map, orm: own.metalnessMap })
  t.tones = palettes.get(size) || [...palettes.values()][0]
  for (const g of GROUPS) if (pieces[g]) {
    const list = pieces[g].sort((a, b) => (a.part < b.part ? -1 : 1))
    if (list.some(p => p.matrix.elements.some((x, i) => Math.abs(x - first[i]) > 1e-4))) throw new Error(`${raw.id}: ${g} pieces use different quantisation`)
    t.sets[g] = { ...mergeSet(list), views: new Map() }
  }
  brightRims(t)
  t.colored = !!t.sets.paint?.attrs.color
  t.trim = trimMaterial(t)
  if (livery) { t.livery = livery; livery.anisotropy = 4; t.decal = decalMaterial(t) }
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

// The middle level has plain discs in its wheels, in the grey of the palette. In the colour of a rim they pass for the
// real ones, so a car next to a fully detailed one does not stand out.
const GREY = 2, RIM = 6
function brightRims(t) {
  const L = t.sets.lod1, r = (t.raw.wheelRadius || 0) * 0.72, hubs = Object.values(t.raw.wheels || {}), tones = t.tones.map.image.width, v = new THREE.Vector3()
  if (!L || !r || t.raw.kind === 'bike') return
  const { position, uv } = L.attrs
  for (let i = 0; i < uv.count; i++) {
    if (Math.floor(uv.getX(i) * tones) !== GREY) continue
    metre(t, position, i, v)
    if (hubs.some(h => Math.abs(v.x - h[0]) < 0.3 && (v.y - h[1]) ** 2 + (v.z - h[2]) ** 2 < r * r)) uv.setX(i, (RIM + 0.5) / tones)
  }
}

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

// what bend.js needs of a model; it unpacks the arrays itself
function rawBody(t) {
  const groups = {}, kind = t.raw.kind, raw = (a) => a && { a: a.array, n: a.normalized, s: a.itemSize }
  for (const g of GROUPS) if (t.sets[g]) { const { attrs, topo } = t.sets[g]; groups[g] = { count: attrs.position.count, position: raw(attrs.position), normal: raw(attrs.normal), uv: raw(attrs.uv), color: raw(attrs.color), index: topo.index, ranges: topo.ranges } }
  const slab = kind !== 'bike' && kind !== 'heli' && kind !== 'boat' && (kind !== 'car' || (!!t.raw.service && t.raw.service !== 'limo'))
  return { groups, matrix: t.matrix.elements, body: { F: t.frame, c: { x: t.car.x, y: t.car.y, z: t.car.z, w: t.car.w }, slab, hubs: Object.values(t.raw.wheels || {}), wr: ((t.raw.wheelRadius || 0) * 1.12) ** 2 } }
}

function ownSet(t, g, { P, N, A }) {
  const D = t.dense[g], attrs = { position: attribute(P, 4, true), normal: attribute(N, 4, true) }
  if (D.uv) attrs.uv = D.uv
  if (D.col) attrs.color = D.col
  if (A) attrs.dent = attribute(A, 4, true)
  return { attrs, topo: D.topo, views: new Map() }
}

function takeBend(rt, own, g, key, r) {
  const t = rt.t
  own.keys[g] = key
  if (!own.sets[g]) { own.sets[g] = ownSet(t, g, r); return }
  const a = own.sets[g].attrs
  a.position.array = r.P; a.normal.array = r.N
  a.position.needsUpdate = a.normal.needsUpdate = true
  if (r.A) { a.dent.array = r.A; a.dent.needsUpdate = true }
}

const keepDense = (t, g, D) => { (t.dense ??= {})[g] = { D, uv: D.uv && attribute(D.uv, 2, true), col: D.col && attribute(D.col, 4, true), topo: topology(D.index, D.ranges) } }

// Bending takes milliseconds. With a helper (setBender) it happens in a worker and the car keeps its old shape until then.
let bender = null
export function setBender(run) { bender = run }
export const carBending = (visual) => !!visual.userData.rt.own?.busy

function bendNow(rt, g) {
  const t = rt.t, src = (t.src ??= unpackBody(rawBody(t)))
  if (!t.dense?.[g]?.D.pos) keepDense(t, g, densify(src, g))
  takeBend(rt, rt.own, g, rt.key, deform(t.dense[g].D, g, src.body, rt.seed, rt.zones))
}

function bendLater(rt, groups) {
  const own = rt.own, t = rt.t, key = rt.key
  if (own.busy) return
  own.busy = true
  const job = { id: t.raw.id, groups, need: groups.filter(g => !t.dense?.[g]), seed: rt.seed, zones: { ...rt.zones } }
  if (!t.sent) { t.sent = true; job.src = rawBody(t) }
  bender('bend', job).then((r) => {
    own.busy = false
    for (const g in r.dense) if (!t.dense?.[g]) keepDense(t, g, r.dense[g])
    if (own.refs <= 0) return
    for (const g of groups) takeBend(rt, own, g, key, r.out[g])
    if (rt.own === own) sync(rt)
  }, () => { own.busy = false; bender = null; t.sent = false; if (rt.own === own) sync(rt) })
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

// Every definition of cars.json is known at once; a model is fetched when somebody needs it and dropped when nobody has used it
// for long. What asks for a model that is not there yet gets a stand-in of the same kind, exchanged from the inside later.
// START comes before the first car is needed (first.json, written by tools/cars/first.mjs, describes these two rows), STAY follows in the background; neither is ever dropped.
const START = ['pico', 'regent', 'palmetto', 'hauler', 'stallion', 'riptide', 'kestrel', 'belmonte', 'navaja', 'phantasma', 'police', 'taxi']
const STAY = ['limo', 'bayline', 'squall', 'dragonfly', 'airone', 'ambulance', 'firetruck', 'swat', 'packhorse']
const LATE = ['stilts', 'whisk', 'grumble', 'towtruck']
const KEEP = new Set([...START, ...STAY, ...LATE]), REST = 45e3
const known = new Map(), coming = new Map()   // id: { raw, def }; id: promise
let rest, last = null, from = '/cars/', size = 1, old = null, room = 72 * 1048576, held = 0, tidyT = 0

const file = name => fetchAsset(name, { bases: from === '/cars/' ? [from] : [from, '/cars/'], rounds: 2 })

async function read(raw) {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const t = prepare(raw, (await loader.parseAsync(await file(raw.file), '')).scene, size)
  t.users = 0; t.used = performance.now(); t.bytes = weigh(t)
  templates.set(raw.id, t); held += t.bytes
  return t
}
let loader = null

// Fetches a model unless it is there; true once it can be drawn, false when it cannot be had.
export function ensureVehicle(id) {
  const t = templates.get(id)
  if (t) { t.used = performance.now(); return Promise.resolve(true) }
  const d = known.get(id)
  if (!d) return Promise.resolve(false)
  let c = coming.get(id)
  if (!c) {
    c = read(d.raw).catch(async err => {
      // the model that stood here before is still there for this
      old ??= fetch(from + 'old.json').then(r => (r.ok ? r.json() : [])).catch(() => [])
      const o = (await old).find(o => o.id === id)
      if (!o) throw err
      console.warn('[vehicle]', id, 'uses the earlier model:', err.message)
      const t = await read(o)
      d.raw = o; d.def = t.def; catalog = catalog.map(c => (c.id === id ? t.def : c))
      return t
    }).then(() => { d.failed = 0; tidyUp(); return true }, err => { d.failed = performance.now(); console.warn('[vehicle]', id, err.message); return false }).finally(() => coming.delete(id))
    coming.set(id, c)
  }
  return c
}
export const vehicleReady = id => templates.has(id)

// What the models take up, in bytes, and how many there are.
export const vehicleMemory = () => ({ bytes: held, models: templates.size, limit: room, coming: coming.size })
export function setVehicleMemory(megabytes) { room = megabytes * 1048576; tidyUp() }

// Over the limit the models nobody drives, longest unused first, make room.
function tidyUp(now = performance.now()) {
  tidyT = now
  if (held <= room) return
  const idle = [...templates.values()].filter(t => !t.users && !KEEP.has(t.raw.id) && now - t.used > REST).sort((a, b) => a.used - b.used)
  for (const t of idle) { if (held <= room) break; drop(t) }
}

function drop(t) {
  templates.delete(t.raw.id); held -= t.bytes
  for (const g in t.sets) releaseSet(t.sets[g])
  for (const o of t.moving) o.traverse(m => { if (m.isMesh) m.geometry.dispose() })
  if (t.flats) for (const f of t.flats.values()) f.geo.dispose()
  t.trim.dispose(); t.decal?.dispose()
  if (t.livery) { t.livery.dispose(); t.livery.image?.close?.() }
  if (t.sent) bender?.('bend', { id: t.raw.id, forget: true })?.catch?.(() => {})
}

function weigh(t) {
  let n = 0
  const seen = new Set(), add = a => { const x = a && (a.data?.array || a.array); if (x && !seen.has(x)) { seen.add(x); n += x.byteLength } }
  for (const g in t.sets) { for (const k in t.sets[g].attrs) add(t.sets[g].attrs[k]); n += t.sets[g].topo.index.byteLength }
  for (const o of t.moving) o.traverse(m => { if (m.isMesh) { for (const k in m.geometry.attributes) add(m.geometry.attributes[k]); add(m.geometry.index) } })
  if (t.livery) n += t.livery.image.width * t.livery.image.height * 16 / 3
  return n
}

// the loaded model that comes nearest: same kind, much the same use and length
function standIn(raw) {
  let best = null, bs = 1e9
  for (const t of templates.values()) {
    const r = t.raw, s = (r.kind === raw.kind ? 0 : 1000) + (r.class === raw.class ? 0 : 2) + (!!r.service === !!raw.service ? 0 : 5) + (r.id === 'police' || r.id === 'taxi' ? 6 : 0) + Math.abs(r.length - raw.length)
    if (s < bs) { bs = s; best = t }
  }
  return best
}

// Resolves once the ordinary cars are in; what the services need follows in the background (see allVehiclesReady).
export function loadCarCatalog(baseUrl = '/cars/', { restart = false, scale = 1 } = {}) {
  if (restart) { loading = null; coming.clear(); if (!catalog.length) known.clear() }
  loading ??= (async () => {
    const list = async name => { const res = await fetch(baseUrl + name); if (!res.ok) throw new Error(`Car catalog: HTTP ${res.status}`); return res.json() }
    const learn = l => { for (const raw of l) if (!known.has(raw.id)) known.set(raw.id, { raw, def: scale === 1 ? raw : scaleDef(raw, scale), failed: 0 }); return l }
    // a short list for the first cars; the long one follows them, and nobody is told of any car before both are here
    let defs = learn(await list('first.json').catch(() => list('cars.json')))
    from = baseUrl; size = scale
    const row = async ids => { for (const id of ids) await ensureVehicle(id) }
    const got = await Promise.all(START.map(ensureVehicle))
    if (!got.some(Boolean)) { known.clear(); throw new Error('no car could be loaded') }
    defs = await list('cars.json').then(learn, e => { console.warn('[vehicle] first cars only:', e.message); return defs })
    catalog = defs.map(d => known.get(d.id).def)
    rest = row(STAY).then(() => catalog)
    // building machines and maintenance vehicles come last: nobody waits for them
    last = rest.then(() => row(LATE)).then(() => catalog)
    return catalog
  })().catch(err => { loading = null; throw err })
  return loading
}

const isPlainCar = d => d.kind === 'car' && !d.service && d.class !== 'classic' && d.class !== 'race'

// Resolves with every definition once the vehicles of the services are loaded too.
export async function allVehiclesReady() { await loading; return rest }
// The same, with the machines of the building sites and the city maintenance as well.
export async function everyVehicleReady() { await loading; return last }

// 'all': everything there is to know about. 'ready': what can be drawn this moment. Without a filter: the ordinary cars of those.
// listCars({ kind, service }) looks through all.
export function listCars(filter) {
  if (filter === 'all') return catalog
  if (filter === 'ready') return catalog.filter(d => templates.has(d.id))
  if (!filter) return catalog.filter(d => isPlainCar(d) && templates.has(d.id))
  return catalog.filter(d => (filter.kind === undefined || d.kind === filter.kind) && (filter.service === undefined || (filter.service === true ? !!d.service : filter.service === false ? !d.service : d.service === filter.service)))
}

export function getCarDef(id) { return (catalog.length && known.get(id)?.def) || null }

function bodyMesh(group, geometry, material, matrix) {
  const m = new THREE.Mesh(geometry, material)
  m.name = group
  matrix.decompose(m.position, m.quaternion, m.scale)
  m.castShadow = group !== 'glass' && group !== 'decal'
  m.receiveShadow = group !== 'glass'
  if (group === 'glass') m.renderOrder = 1
  return m
}

// The object stays the same for good; what is inside is exchanged when the real model arrives, and userData.onDress is called.
export function createCarVisual(id, { color, seed } = {}) {
  const d = known.get(id)
  if (!d) throw new Error(`Unknown car "${id}"`)
  const visual = new THREE.Group(), t = templates.get(id)
  visual.name = `car_${id}`
  build(visual, t || standIn(d.raw), d.def, seed ?? (seeds = (seeds + 1) % 97) * 1.37)
  setCarPaint(visual, color ?? d.def.colors[0])
  setCarLights(visual, {})
  if (!t) { waitFor(visual, id) }
  return visual
}

function waitFor(visual, id) {
  visual.userData.waits = true
  ensureVehicle(id).then(ok => { if (ok && visual.userData.waits) redress(visual, id) })
}

// the real model takes the place of the stand-in, with the same paint, lamps, damage and open doors
function redress(visual, id) {
  const { rt, paint, onDress } = visual.userData, t = templates.get(id)
  if (!t) return waitFor(visual, id)
  const color = paint.color.clone(), { damage, lamps, open, seed, shade } = rt, level = rt.want ?? rt.level
  strip(visual)
  build(visual, t, known.get(id).def, seed)
  visual.userData.onDress = onDress
  setCarPaint(visual, color)
  setCarLights(visual, lamps)
  if (shade) carShade(visual)
  if (Object.keys(damage).length) setCarDamage(visual, damage)
  if (level) setCarLod(visual, level) // after the damage: a lost wheel has a say in it
  for (const n in open) if (open[n]) setCarPart(visual, n, open[n])
  const now = visual.userData.rt
  for (const n of rt.gone) if (now.t.bits[n]) { now.gone.add(n); setMask(now, now.mask | now.t.bits[n]) }
  onDress?.()
}

// Anything may ask a stand-in for a part the real model has: it gets something harmless to move about.
const loose = o => new Proxy(o, { get: (l, k) => (typeof k !== 'string' || k in l ? l[k] : (l[k] = new THREE.Group())) })

function build(visual, t, def, seed) {
  const id = t.raw.id, real = def.id === id
  t.users++; t.used = performance.now()
  const model = new THREE.Group()
  model.name = id
  model.scale.setScalar(t.scale)
  visual.add(model)
  const paint = paintMaterial(t), lights = t.sets.lights || t.moving.some(o => { let l = false; o.traverse(m => { l ||= m.userData.lights }); return l }) ? lightMaterial(t) : null
  const rt = { t, model, seed, sets: { ...t.sets }, own: null, zones: null, level: 0, mask: 0, open: {}, gone: new Set(), parts: {}, mats: { paint, trim: t.trim, glass: shared.glass, lights, decal: t.decal, lod1: null, lod2: null }, meshes: {}, movers: [], hubs: {}, lamps: {}, damage: {}, key: '' }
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
    // nothing in here is drawn at the far levels: leave it alone then
    let far = false
    c.traverse(m => { far ||= !!m.userData.far })
    if (!far) { const place = c.updateMatrixWorld; c.updateMatrixWorld = function (force) { if (!rt.level) place.call(this, force) } }
    for (const w of tops) {
      const k = w.name.slice(6), hub = new THREE.Group(), parent = w.parent
      hub.name = 'hub_' + k
      parent.add(hub); hub.add(w)
      wheels[k] = w; rt.hubs[k] = hub
    }
  }
  // axles beyond the four wheels the game knows turn with the rear pair
  const follow = t.raw.follow || {}
  for (const k in wheels) if (k[0] === 'x') { const w = wheels[k], lead = wheels[follow[k] || 'r' + k[k.length - 1]]; w.updateMatrix = function () { if (lead) this.quaternion.copy(lead.quaternion); THREE.Object3D.prototype.updateMatrix.call(this) } }
  if (t.raw.quad) { const w = wheels.f; w.rotation.order = 'YXZ'; w.updateMatrix = function () { this.rotation.y = nodes.fork.rotation.y; THREE.Object3D.prototype.updateMatrix.call(this) } }
  if (t.raw.kind !== known.get(def.id)?.raw.kind) model.visible = false // better nothing for a moment than a car in the water
  visual.userData = { def, kind: def.kind, wheels: real ? wheels : loose(wheels), nodes: real ? nodes : loose(nodes), paint, headlights: t.headlights.map(v => v.clone()), taillights: t.taillights.map(v => v.clone()), rt }
  sync(rt)
}

const _c = new THREE.Color()
export function setCarPaint(visual, color) {
  const { rt, paint } = visual.userData
  paint.color.set(color)
  // a company's name belongs on the company's colour: painted over, a van is just a van
  const own = rt.t.raw.plain
  if (own) rt.blank = !own.some(c => { _c.set(c); return Math.abs(_c.r - paint.color.r) + Math.abs(_c.g - paint.color.g) + Math.abs(_c.b - paint.color.b) < 0.02 })
  showDecals(rt)
}
function showDecals(rt) {
  const on = !rt.blank && !rt.damage.burnt && LEVELS[rt.level].includes('decal')
  if (rt.meshes.decal) rt.meshes.decal.visible = on
  for (const n in rt.parts) if (rt.parts[n].meshes.decal) rt.parts[n].meshes.decal.visible = on
}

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

// what a level costs to draw
export function carTriangles(visual, level) {
  const { t, movers } = visual.userData.rt
  if (!t.costs) {
    t.costs = LEVELS.map(l => l.reduce((n, g) => n + (t.sets[g]?.topo.index.length || 0) / 3, 0))
    for (const m of movers) t.costs[0] += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3
  }
  return t.costs[level]
}

export function carParts(visual) { const rt = visual.userData.rt; return rt.t.names.filter(n => !rt.gone.has(n)) }

// The simplest body as the only thing that casts this vehicle's shadow: one draw instead of eight. Null if it has none.
export function carShade(visual) {
  const rt = visual.userData.rt, { t } = rt
  if (!t.sets.lod2) return null
  if (!rt.shade) {
    rt.shade = bodyMesh('shade', view(t.sets.lod2, 0, maskIndex(t.sets.lod2.topo, 0, t.bits), t.sphere), shadeMaterial, t.matrix)
    rt.shade.raycast = () => {}
    rt.model.add(rt.shade)
    for (const m of rt.movers) m.castShadow = !!m.userData.far
    for (const g in rt.meshes) rt.meshes[g].castShadow = false
  }
  return rt.shade
}
const shadeMaterial = new THREE.MeshBasicMaterial({ name: 'shade' })

// A simple whole body to test rays against, placed where the vehicle is now.
export function carProbe(visual) {
  const { t, model } = visual.userData.rt
  if (!t.sets.lod1) return null
  t.probe ??= bodyMesh('lod1', view(t.sets.lod1, 0, maskIndex(t.sets.lod1.topo, 0, t.bits), t.sphere), t.trim, t.matrix)
  t.probe.matrixWorld.multiplyMatrices(model.matrixWorld, t.matrix)
  return t.probe
}

const _m = new THREE.Matrix4()
// points every mesh at the geometry for the current level, dents and open parts
function sync(rt) {
  const { t, level, zones } = rt, active = LEVELS[level]
  let late = null
  for (const g of active) {
    if (!t.sets[g]) continue
    if (zones) {
      if (rt.own.keys[g] !== rt.key) { if (bender) (late ??= []).push(g); else bendNow(rt, g) }
      rt.sets[g] = rt.own.sets[g] || t.sets[g]
    } else rt.sets[g] = t.sets[g]
    if (level && g !== 'decal' && !rt.mats[g]) rt.mats.lod1 = rt.mats.lod2 = farState(rt, farMaterial(t, rt.mats.paint, rt.mats.lights))
    const geo = shellView(rt, g, rt.mask)
    if (rt.meshes[g]) rt.meshes[g].geometry = geo
    else { rt.model.add(rt.meshes[g] = bodyMesh(g, geo, rt.mats[g], t.matrix)); if (rt.shade) rt.meshes[g].castShadow = false }
  }
  for (const g in rt.meshes) rt.meshes[g].visible = active.includes(g)
  for (const n in rt.parts) partMeshes(rt, n)
  for (const m of rt.movers) m.visible = !level || m.userData.far
  if (t.decal) showDecals(rt)
  if (late) bendLater(rt, late)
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
  rt.parts[name] = { pivot, meshes: {}, axis: new THREE.Vector3().fromArray(def.axis), angle: def.angle, scale: def.scale }
  partMeshes(rt, name)
  if (rt.t.decal) showDecals(rt)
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
  const twin = rt.t.raw.parts[name].pair
  if (twin) setCarPart(visual, twin, open)
  if (open < 0.001) {
    if (rt.parts[name]) rt.parts[name].pivot.visible = false
    setMask(rt, rt.mask & ~bit)
    return true
  }
  const p = rt.parts[name] || buildPart(rt, name)
  p.pivot.visible = true
  p.pivot.quaternion.setFromAxisAngle(p.axis, p.angle * open)
  if (p.scale) p.pivot.scale.set(...p.scale.map(k => 1 + (k - 1) * open))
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

// damage (nv-peds): wheels that are off, in the order fl fr rl rr; a motorcycle calls them f and r. Axles named x.. keep theirs.
// The record lies in rt.damage, so whoever builds the model anew from that has it as well.
const CORNERS = ['fl', 'fr', 'rl', 'rr'], cornerOf = (hubs, k) => (hubs[k] ? k : k[0])
function hideWheels(rt) {
  const off = rt.damage.wheelsOff || [], gone = new Set(CORNERS.filter((k, i) => off[i]).map((k) => cornerOf(rt.hubs, k)))
  for (const k in rt.hubs) rt.hubs[k].visible = !gone.has(k)
  rt.lame = gone.size > 0
}
// A wheel that has come off, as a thing of its own; the car shows none there until repairCar. The middle level has its wheels
// in the shell: a car that lacks one stays at the near one there (setCarLod). Far away nobody can tell.
export function detachCarWheel(visual, k) {
  const { rt, wheels } = visual.userData, level = rt.want ?? rt.level
  const off = rt.damage.wheelsOff = [0, 1, 2, 3].map((i) => !!rt.damage.wheelsOff?.[i]), was = rt.hubs[cornerOf(rt.hubs, k)]?.visible
  off[CORNERS.indexOf(k)] = true
  k = cornerOf(rt.hubs, k)
  if (!was) { hideWheels(rt); return null }
  if (rt.level) { rt.level = 0; sync(rt) }      // the wheels are placed at the near level only
  const w = wheels[k], hub = rt.hubs[k]
  visual.updateWorldMatrix(true, true)
  const out = new THREE.Group(), box = new THREE.Box3(), b = new THREE.Box3()
  out.name = `${rt.t.def.id}_wheel_${k}`
  w.matrixWorld.decompose(out.position, out.quaternion, out.scale)
  for (const o of w.children) if (o.isMesh) { const m = new THREE.Mesh(o.userData.round || o.geometry, o.material); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.castShadow = o.castShadow; m.updateMatrix(); m.geometry.computeBoundingBox(); box.union(b.copy(m.geometry.boundingBox).applyMatrix4(m.matrix)); out.add(m) }
  hideWheels(rt); setCarLod(visual, level)
  if (box.isEmpty()) return null
  const c = box.getCenter(new THREE.Vector3())
  for (const m of out.children) m.position.sub(c)
  out.position.add(c.multiply(out.scale).applyQuaternion(out.quaternion))
  out.userData = { part: 'wheel_' + k, size: box.getSize(new THREE.Vector3()).multiply(out.scale), own: null }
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
  level = rt.want = clamp(level | 0, 0, 2)
  if (level === 1 && rt.lame) level = 0 // damage (nv-peds): see detachCarWheel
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
    if (rt.mats.trim === t.trim) setMaterial(rt, 'trim', trimMaterial(t))
  } else if (rt.mats.trim !== t.trim) { const m = rt.mats.trim; setMaterial(rt, 'trim', t.trim); m.dispose() }
  if (t.decal) {
    if (dirt || burnt || rt.zones) { if (rt.mats.decal === t.decal) setMaterial(rt, 'decal', decalMaterial(t)); rt.mats.decal.userData.fx.uLift.value = rt.zones ? 0.05 : 0.012 } else if (rt.mats.decal !== t.decal) { const m = rt.mats.decal; setMaterial(rt, 'decal', t.decal); m.dispose() }
  }
  for (const m of [rt.mats.paint, rt.mats.trim, rt.mats.decal]) if (m && m !== t.trim && m !== t.decal) { m.userData.fx.uDirt.value = dirt; m.userData.fx.uBurnt.value = burnt ? 1 : 0 }

  if (rt.mats.lod1) farState(rt, rt.mats.lod1)
  setTyres(visual, burnt ? [true, true, true, true] : d.tyres || [])
  hideWheels(rt) // damage (nv-peds)
  setCarLights(visual, rt.lamps)
  if (t.decal) showDecals(rt)
}

function setTyres(visual, flat) {
  const { rt, wheels } = visual.userData, { t } = rt, keys = t.wheelKeys
  if (!keys.length) return
  const pos = keys.map(k => t.raw.wheels[k]), drop = keys.map((k, i) => {
    const mesh = wheels[k]?.children.find(o => o.isMesh)
    if (!mesh) return 0 // one axle only: a caravan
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
  keys.forEach((k, i) => { if (rt.hubs[k]) rt.hubs[k].position.y = -(drop[i] - (a + bx * pos[i][0] + cz * (pos[i][2] - zm))) })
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

// One small thing per look a vehicle can take on, so that shaders are ready before the first crash.
export function carLooks() {
  const t = [...templates.values()][0], g = new THREE.PlaneGeometry(0.01, 0.01)
  if (!t) return []
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3))
  const paint = paintMaterial({ ...t, colored: true }), lights = lightMaterial(t)
  return [paint, paintMaterial({ ...t, colored: false }), trimMaterial(t), lights, glassMaterial(t), shared.glass, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), farMaterial(t, paint, lights)].map((m) => new THREE.Mesh(g, m))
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
  setCarLod(visual, rt.want ?? rt.level) // damage (nv-peds): wheels are back
}

export function disposeCarVisual(visual) {
  visual.removeFromParent()
  visual.userData.waits = false
  strip(visual)
  const now = performance.now()
  if (now - tidyT > 5000) tidyUp(now)
}

function strip(visual) {
  const rt = visual.userData.rt
  rt.model.removeFromParent()
  rt.t.users--; rt.t.used = performance.now()
  visual.userData.waits = false
  rt.mats.paint.dispose()
  rt.mats.lights?.dispose()
  rt.mats.lod1?.dispose()
  if (rt.mats.trim !== rt.t.trim) rt.mats.trim.dispose()
  if (rt.mats.decal !== rt.t.decal) rt.mats.decal.dispose()
  if (rt.mats.glass !== shared.glass) rt.mats.glass.dispose()
  if (rt.own) { releaseOwn(rt.own); rt.own = null }
}
