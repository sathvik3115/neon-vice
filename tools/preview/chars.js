// URL parameters
//   show=walk,run:rifle,aim:pistol@0.8   explicit row: state[:weapon][@frozen time in seconds]
//   kind=cop  seed=3                     who appears in a show= row (kind=all cycles through the kinds)
//   cam=front|side|back|quarter|face|top spacing=1.3  zoom=1  fov=30
//   pitch=0.4                            aimPitch
//   seeds=8                              one row per kind with that many seeds
//   pickups=1                            weapon and pickup models
//   lod=1 or 2, team=ff00aa, caps=1      mesh level, team accent, draw hit capsules
//   stress=60                            measures update cost
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Humanoid, randomLook, KINDS, SEAT } from '../../src/chars/Humanoid.js'
import { createPickupModel, createWeaponModel, WEAPON_TYPES } from '../../src/chars/WeaponModels.js'

const P = new URLSearchParams(location.search)
const num = (k, d) => (P.has(k) ? parseFloat(P.get(k)) : d)
const info = document.getElementById('info')

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xf9c5b0)
scene.fog = new THREE.Fog(0xf9c5b0, 40, 120)
scene.add(new THREE.HemisphereLight(0xbfe4ff, 0xe0a890, 1.7))
const sun = new THREE.DirectionalLight(0xfff0d8, 3)
sun.position.set(5, 9, 8)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.02
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 })
scene.add(sun)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe9d3c0, roughness: 1 }))
floor.receiveShadow = true
scene.add(floor)
const grid = new THREE.GridHelper(40, 40, 0xc79a90, 0xd9b8a8)
grid.position.y = 0.002
scene.add(grid)

const camera = new THREE.PerspectiveCamera(num('fov', 28), 1, 0.1, 300)
const controls = new OrbitControls(camera, renderer.domElement)
const tags = []

const STATES = {
  idle: {}, walk: { speed: 1.6 }, run: { speed: 4 }, sprint: { speed: 7 },
  back: { speed: -1.8 }, strafel: { strafe: 2.4 }, strafer: { strafe: -2.4 }, diag: { speed: 2.5, strafe: 2.5 },
  jump: { grounded: false, vy: 3.5 }, fall: { grounded: false, vy: -5 },
  crouch: { crouch: true }, sneak: { crouch: true, speed: 1.4 },
  aim: { aiming: true }, aimwalk: { aiming: true, speed: 1.6 }, crouchaim: { aiming: true, crouch: true },
  drive: { inVehicle: 'driver' }, steerl: { inVehicle: 'driver', steer: -1 }, steerr: { inVehicle: 'driver', steer: 1 }, passenger: { inVehicle: 'passenger' },
  wave: { emote: 'wave' }, handsup: { emote: 'handsup' }, cower: { emote: 'cower' }, talk: { emote: 'talk' },
  land: {}, fire: { aiming: true }, reload: { aiming: true }, punch: {}, hit: {},
  die: {}, diefront: {}, dieside: {},
}
const ACTIONS = {
  fire: (h) => h.fire(), reload: (h) => h.reload(), punch: (h) => h.punch(), hit: (h) => h.hit({ x: 0, y: 0, z: -1 }),
  die: (h) => h.die({ x: 0, y: 0, z: -1 }), diefront: (h) => h.die({ x: 0, y: 0, z: 1 }), dieside: (h) => h.die({ x: 1, y: 0, z: 0.1 }),
}
const ACTION_EVERY = { fire: 0.7, reload: 2.6, punch: 0.7, hit: 1.2, die: 4, diefront: 4, dieside: 4 }

const actors = []
function seatProp(h) {
  const g = new THREE.Group()
  const m = new THREE.MeshStandardMaterial({ color: 0x3b3550, roughness: 0.8 })
  const w = new THREE.Mesh(new THREE.TorusGeometry(SEAT.wheel.radius, 0.014, 8, 28), new THREE.MeshStandardMaterial({ color: 0x15151c }))
  w.position.fromArray(SEAT.wheel.center)
  w.rotation.x = SEAT.wheel.tilt
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(SEAT.wheel.radius * 2, 0.025, 0.01), w.material)
  w.add(spoke)
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.5), m)
  base.position.set(0, 0.1, 0.03)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.1), m)
  back.position.set(0, 0.5, -0.31); back.rotation.x = -0.22
  g.add(base, back)
  if (h.state.inVehicle === 'driver') g.add(w)
  g.userData.wheel = w
  return g
}

function addActor(look, name, weapon, x, z, freeze, tag) {
  const h = new Humanoid(look)
  if (P.has('team')) h.setTeamColor(parseInt(P.get('team'), 16))
  h.setState({ ...STATES[name], weapon: weapon || null, aimPitch: num('pitch', 0) })
  h.root.position.set(x, 0, z)
  scene.add(h.root)
  h.snap()
  const a = { h, name, next: 0, freeze, t: 0 }
  if (P.has('lod')) h.setLOD(num('lod', 0))
  if (h.state.inVehicle) { a.prop = seatProp(h); h.root.add(a.prop) }
  if (freeze != null) {
    h.phase = 0
    ACTIONS[name]?.(h)
    for (let t = 0; t < freeze; t += 1 / 60) h.update(1 / 60)
  }
  if (tag) {
    const el = document.createElement('div')
    el.className = 'tag'
    el.textContent = tag
    document.body.append(el)
    tags.push({ el, h })
  }
  actors.push(a)
  return a
}

let span = 8, height = 2
const show = P.get('show')
const stress = num('stress', 0)
if (P.has('pickups')) {
  WEAPON_TYPES.forEach((t, i) => {
    const m = createWeaponModel(t)
    m.scale.setScalar(1.6)
    m.position.set((i - 2) * 1.3, 1.9, 0)
    m.rotation.y = Math.PI / 2
    scene.add(m)
  })
  const kinds = [...WEAPON_TYPES.map((t) => `weapon:${t}`), 'health', 'armor', 'cash', 'ammo', 'package']
  kinds.forEach((k, i) => { const p = createPickupModel(k); p.position.set((i - 4.5) * 1.05, 0.65, 0); p.rotation.y = 0.5; scene.add(p) })
  span = 10; height = 2.6
} else if (stress) {
  const names = ['idle', 'walk', 'run', 'sprint', 'aim', 'aimwalk', 'crouch', 'drive', 'talk', 'strafel']
  const guns = [null, 'pistol', 'smg', 'shotgun', 'rifle', 'bat']
  for (let i = 0; i < stress; i++) {
    const n = names[i % names.length]
    addActor(randomLook(i, KINDS[i % KINDS.length]), n, n.startsWith('aim') ? guns[1 + (i % 4)] : guns[i % 6], ((i % 12) - 5.5) * 1.3, -Math.floor(i / 12) * 1.6, null)
  }
  span = 17
} else if (P.has('seeds')) {
  const n = num('seeds', 8)
  KINDS.forEach((k, r) => { for (let i = 0; i < n; i++) addActor(randomLook(i, k), 'idle', null, (i - (n - 1) / 2) * 1.0, -r * 2.2, 0.3) })
  span = n
} else if (show) {
  const list = show.split(',')
  const gap = num('spacing', 1.3)
  list.forEach((s, i) => {
    const [a, at] = s.split('@')
    const [n, w] = a.split(':')
    const kind = P.get('kind') === 'all' ? KINDS[i % KINDS.length] : P.get('kind') || 'player'
    addActor(randomLook(num('seed', 1), kind), n, w, (i - (list.length - 1) / 2) * gap, 0, at != null ? parseFloat(at) : null, P.has('notag') ? null : a)
  })
  span = list.length * gap
} else {
  KINDS.forEach((k, i) => addActor(randomLook(num('seed', 1), k), 'idle', null, (i - 3.5) * 1.15, 1, null, k))
  const rows = [
    ['walk', 'run', 'sprint', 'back', 'strafel', 'jump', 'fall', 'crouch', 'sneak'],
    ['aim:pistol', 'aim:smg', 'aim:shotgun', 'aim:rifle', 'run:rifle', 'idle:bat', 'punch:bat', 'reload:rifle', 'fire:shotgun'],
    ['drive', 'passenger', 'wave', 'handsup', 'cower', 'talk', 'punch', 'hit', 'die'],
  ]
  rows.forEach((r, j) => r.forEach((s, i) => {
    const [n, w] = s.split(':')
    addActor(randomLook(i + j * 9, KINDS[(i + j) % KINDS.length]), n, w, (i - 4) * 1.5, -2 - j * 2.6, null, s)
  }))
  span = 12
}

const capsMeshes = []
if (P.has('caps')) {
  const m = new THREE.MeshBasicMaterial({ color: 0x00ffcc, wireframe: true, transparent: true, opacity: 0.4 })
  for (const a of actors) for (const c of a.h.hitCapsules()) {
    const len = c.a.distanceTo(c.b)
    const g = new THREE.Mesh(new THREE.CapsuleGeometry(c.r, len, 4, 10), m)
    g.position.addVectors(c.a, c.b).multiplyScalar(0.5)
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.b.clone().sub(c.a).normalize())
    scene.add(g); capsMeshes.push(g)
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()
{
  const target = new THREE.Vector3(0, num('ty', stress || P.has('seeds') ? 0.6 : height / 2 - 0.05), P.has('seeds') ? -6 : 0)
  const f = Math.tan((camera.fov * Math.PI) / 360)
  const dist = Math.max(span / 2 / (f * camera.aspect), height / 2 / f) * 1.12 / num('zoom', 1) + 0.4
  const dir = { front: [0, 0.06, 1], side: [1, 0.05, 0.0], back: [0, 0.1, -1], quarter: [0.6, 0.22, 0.85], face: [0.35, 0.05, 1], top: [0, 1, 0.35], high: [0, 0.42, 1] }[P.get('cam') || (show || P.has('pickups') ? 'front' : 'high')]
  if (P.get('cam') === 'side') for (const a of actors) { const x = a.h.root.position.x; a.h.root.position.set(0, 0, -x) }
  camera.position.set(...dir).normalize().multiplyScalar(dist).add(target)
  controls.target.copy(target)
  controls.update()
}
if (P.get('cam') === 'side') for (const m of capsMeshes) m.position.set(m.position.z, m.position.y, -m.position.x)

const tris = actors.map((a) => a.h.mesh.geometry.index.count / 3)
const v = new THREE.Vector3()
const samples = []
let last = performance.now(), frame = 0

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  const s = performance.now()
  for (const a of actors) if (a.freeze == null) a.h.update(dt)
  const cost = performance.now() - s
  for (const a of actors) {
    if (a.freeze != null) continue
    a.t += dt
    if (a.name === 'drive') { a.h.setState({ steer: Math.sin(a.t * 1.5) }); if (a.prop) a.prop.userData.wheel.rotation.z = Math.sin(a.t * 1.5) * -1.15 * -1 }
    const every = ACTION_EVERY[a.name]
    if (every && a.t > a.next) {
      if (a.name.startsWith('die')) a.h.revive()
      ACTIONS[a.name](a.h)
      a.next = a.t + every
    }
  }
  for (const a of actors) if (a.freeze != null && a.prop) a.prop.userData.wheel.rotation.z = a.h.state.steer * 1.15
  renderer.render(scene, camera)
  for (const { el, h } of tags) {
    v.copy(h.root.position).project(camera)
    el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`
    el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight + 8}px`
  }
  frame++
  if (stress && frame > 60) {
    samples.push(cost)
    if (samples.length > 240) samples.shift()
    const sorted = [...samples].sort((x, y) => x - y)
    const r = { characters: stress, mean: samples.reduce((x, y) => x + y, 0) / samples.length, p95: sorted[Math.floor(sorted.length * 0.95)], samples: samples.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
    window.__stress = r
    info.textContent = `${stress} characters\nupdate ${r.mean.toFixed(3)} ms mean, ${r.p95.toFixed(3)} ms p95\n${r.calls} draw calls with shadows`
  } else if (!stress && frame === 2) {
    info.textContent = tris.length ? `triangles per character: ${Math.min(...tris)} to ${Math.max(...tris)}` : ''
  }
  window.__frames = frame
  requestAnimationFrame(tick)
}
window.__actors = actors
requestAnimationFrame(tick)
