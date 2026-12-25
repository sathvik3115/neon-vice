import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const WHEELS = ['fl', 'fr', 'rl', 'rr']
const templates = new Map()
let catalog = []
let loading = null

const glow = (base, color, intensity) => {
  const m = base.clone()
  m.emissive = new THREE.Color(color)
  m.emissiveIntensity = intensity
  m.emissiveMap = base.map
  return m
}

function lampPositions(mesh) {
  if (!mesh) return []
  const p = mesh.geometry.attributes.position, v = new THREE.Vector3()
  const sides = [new THREE.Box3(), new THREE.Box3()]
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
    if (Math.abs(v.x) > 0.25) sides[v.x > 0 ? 0 : 1].expandByPoint(v)
  }
  return sides.filter(b => !b.isEmpty()).map(b => {
    const c = b.getCenter(new THREE.Vector3())
    c.z = c.z > 0 ? b.max.z : b.min.z
    return c
  })
}

const scaled = (v, k) => (Array.isArray(v) ? v.map(n => n * k) : v * k)

function scaleDef(def, k) {
  const d = { ...def }
  for (const f of ['length', 'width', 'height', 'wheelRadius', 'wheelBase', 'track', 'doorSide']) if (d[f] !== undefined) d[f] = scaled(d[f], k)
  d.wheels = Object.fromEntries(Object.entries(def.wheels).map(([n, v]) => [n, scaled(v, k)]))
  d.seats = def.seats.map(v => scaled(v, k))
  return d
}

function prepare(def, scene, scale = 1) {
  const root = scene.getObjectByName(def.id) || scene
  root.removeFromParent()
  if (scale !== 1) { root.scale.multiplyScalar(scale); root.position.multiplyScalar(scale); def = scaleDef(def, scale) }
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = o.material.name !== 'glass'
    if (o.material.name === 'glass') { o.material.depthWrite = false; o.renderOrder = 1 }
  })
  const front = root.getObjectByName('lights_front'), rear = root.getObjectByName('lights_rear')
  const lamps = {}
  if (front) lamps.head = [front.material, glow(front.material, 0xfff1cf, 3.2)]
  if (rear) lamps.tail = [rear.material, glow(rear.material, 0xff0a06, 0.5), glow(rear.material, 0xff0a06, 2.4)]
  const beacons = {}
  for (const [name, color] of [['beacon_red', 0xff0000], ['beacon_blue', 0x0030ff], ['beacon_taxi', 0xffd890]]) {
    const o = root.getObjectByName(name)
    if (o) beacons[name] = [o.material, glow(o.material, color, name === 'beacon_taxi' ? 1.6 : 2.2)]
  }
  return { def, root, lamps, beacons, headlights: lampPositions(front), taillights: lampPositions(rear) }
}

export function loadCarCatalog(baseUrl = '/cars/', { restart = false, scale = 1 } = {}) {
  if (restart) loading = null
  loading ??= (async () => {
    const res = await fetch(baseUrl + 'cars.json')
    if (!res.ok) throw new Error(`Car catalog: HTTP ${res.status}`)
    const defs = await res.json()
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    await Promise.all(defs.map(async def => {
      const gltf = await loader.loadAsync(baseUrl + def.file)
      templates.set(def.id, prepare(def, gltf.scene, scale))
    }))
    catalog = defs.map(d => templates.get(d.id).def)
    return catalog
  })().catch(err => { loading = null; throw err })
  return loading
}

export function listCars() { return catalog }

export function getCarDef(id) { return templates.get(id)?.def ?? null }

export function createCarVisual(id, { color } = {}) {
  const t = templates.get(id)
  if (!t) throw new Error(`Unknown car "${id}"`)
  const group = new THREE.Group()
  group.name = `car_${id}`
  const model = t.root.clone(true)
  group.add(model)
  const body = model.getObjectByName('paint')
  const paint = body.material.clone()
  body.material = paint
  const wheels = {}
  for (const k of WHEELS) wheels[k] = model.getObjectByName(`wheel_${k}`)
  group.userData = {
    def: t.def, wheels, paint,
    headlights: t.headlights.map(v => v.clone()),
    taillights: t.taillights.map(v => v.clone()),
    front: model.getObjectByName('lights_front'), rear: model.getObjectByName('lights_rear'),
    beacons: Object.fromEntries(Object.keys(t.beacons).map(n => [n, model.getObjectByName(n)])),
  }
  setCarPaint(group, color ?? t.def.colors[0])
  setCarLights(group, {})
  return group
}

export function setCarPaint(visual, color) { visual.userData.paint.color.set(color) }

// beacon: 0 off, 1 red, 2 blue, 3 all. The taxi sign follows the headlights.
export function setCarLights(visual, { head = false, brake = false, beacon = 0 } = {}) {
  const { def, front, rear, beacons } = visual.userData
  const { lamps, beacons: mats } = templates.get(def.id)
  if (front) front.material = lamps.head[head ? 1 : 0]
  if (rear) rear.material = lamps.tail[brake ? 2 : head ? 1 : 0]
  for (const name in beacons) {
    const on = name === 'beacon_red' ? beacon & 1 : name === 'beacon_blue' ? beacon & 2 : head
    beacons[name].material = mats[name][on ? 1 : 0]
  }
}

export function disposeCarVisual(visual) {
  visual.removeFromParent()
  visual.userData.paint.dispose()
}
