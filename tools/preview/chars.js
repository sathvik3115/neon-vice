// URL parameters
//   show=walk,run:rifle,aim:pistol@0.8   explicit row: state[:weapon][@frozen time in seconds]
//   kind=cop  seed=3                     who appears in a show= row (kind=all cycles through the kinds)
//   cam=front|side|back|quarter|face|top spacing=1.3  zoom=1  fov=30
//   pitch=0.4                            aimPitch
//   seeds=8                              one row per kind with that many seeds
//   pickups=1                            weapon and pickup models
//   lod=1 or 2, team=ff00aa, caps=1      mesh level, team accent, draw hit capsules
//   stress=60                            measures update cost (stress=60&mix=1 uses the new states)
//   roster=1 or roster=marlo,jo          playable characters; pose=walk gun=rifle at=0.3
//   who=marlo or who=all                 playable characters in a show= row
//   scale=1.1                            height factor, 1.1 as in the game by default
//   set=move|emotes|sit|shots|falls      ready-made rows, live unless at= is given
//   film=ragdoll n=8 step=0.15 from=0    one action frozen at successive moments
//   ground=steps                         ragdolls fall on steps instead of a flat floor
//   menu=jo                              the CharacterPreview class (menu=cycle changes character every second)
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Humanoid, randomLook, KINDS, SEAT, RIDE, SIT_HEIGHT } from '../../src/chars/Humanoid.js'
import { CHARACTERS, characterLook } from '../../src/chars/presets.js'
import { CharacterPreview } from '../../src/chars/Preview.js'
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
  tread: { swim: 1 }, swim: { swim: 1, speed: 1.6 }, crawl: { swim: 1, speed: 2.6 }, float: { swim: 2 }, dive: { swim: 2, speed: 2.4 }, divedown: { swim: 2, speed: 1.6, vy: -1.8 }, diveup: { swim: 2, speed: 1, vy: 2 },
  ladder: { climb: 'ladder' }, ladderup: { climb: 'ladder', climbSpeed: 1.5 }, ladderdown: { climb: 'ladder', climbSpeed: -1.5 }, fence: { climb: 'fence' }, fenceup: { climb: 'fence', climbSpeed: 2.3 },
  hang: { hang: true }, shimmyl: { hang: true, strafe: 0.9 }, shimmyr: { hang: true, strafe: -0.9 }, slide: { slide: true, speed: 7 },
  limp: { limp: 1, speed: 1.3 }, limpstand: { limp: 1 }, box: { carry: 'box' }, boxwalk: { carry: 'box', speed: 1.5 }, bag: { carry: 'bag' }, bagwalk: { carry: 'bag', speed: 1.5 }, tired: { stamina: 0.02 }, tiredrun: { stamina: 0.05, speed: 4 },
  chair: { sit: 'chair' }, bench: { sit: 'bench' }, stool: { sit: 'stool' }, sitground: { sit: 'ground' }, chairphone: { sit: 'chair', emote: 'phone' }, benchread: { sit: 'bench', emote: 'read' }, stooldrink: { sit: 'stool', emote: 'drink' }, sitaim: { sit: 'chair', aiming: true },
  bikestop: { ride: 'bike' }, bike: { ride: 'bike', speed: 12 }, bikefast: { ride: 'bike', speed: 32 }, bikeleft: { ride: 'bike', speed: 14, steer: -0.3, lean: -0.5 }, bikeright: { ride: 'bike', speed: 14, steer: 0.3, lean: 0.5 }, bikeaim: { ride: 'bike', speed: 12, aiming: true },
  block: {}, vault: { speed: 4 }, mantle: {}, roll: { speed: 4 }, kick: {}, stagger: {}, staggerl: {}, dodge: {}, dodgeback: {}, reach: {}, reachr: {}, look: {}, lookup: {},
  ragdoll: {}, ragfront: {}, ragside: {}, ragcar: { speed: 3 }, ragfall: { grounded: false }, shot: {}, headshot: {}, legshot: { speed: 5 }, getup: {}, getupfront: {},
}
const EMOTES = ['phone', 'text', 'photo', 'smoke', 'drink', 'eat', 'lean', 'dance', 'argue', 'point', 'clap', 'shrug', 'read', 'watch', 'sweep', 'hail']
for (const e of EMOTES) STATES[e] = { emote: e }
STATES.phonewalk = { emote: 'phone', speed: 1.4 }; STATES.textwalk = { emote: 'text', speed: 1.3 }
const SETS = {
  move: ['tread', 'crawl', 'dive', 'ladderup', 'fenceup', 'hang', 'shimmyl', 'slide', 'limp', 'boxwalk', 'bagwalk', 'tired'],
  emotes: [...EMOTES, 'talk', 'handsup', 'cower', 'wave'],
  sit: ['chair', 'bench', 'stool', 'sitground', 'chairphone', 'benchread', 'stooldrink', 'bikestop', 'bike', 'bikefast', 'bikeleft', 'bikeright'],
  shots: ['vault', 'mantle', 'roll', 'kick', 'stagger', 'dodge', 'reach', 'reachr', 'block', 'look'],
  falls: ['ragdoll', 'ragfront', 'ragside', 'ragcar', 'ragfall', 'shot', 'headshot', 'legshot', 'getup', 'getupfront'],
}
const ACTIONS = {
  fire: (h) => h.fire(), reload: (h) => h.reload(), punch: (h) => h.punch(), hit: (h) => h.hit({ x: 0, y: 0, z: -1 }),
  die: (h) => h.die({ x: 0, y: 0, z: -1 }), diefront: (h) => h.die({ x: 0, y: 0, z: 1 }), dieside: (h) => h.die({ x: 1, y: 0, z: 0.1 }),
  vault: (h) => h.vault(1), mantle: (h) => h.mantle(1.7), roll: (h) => h.roll(), kick: (h) => h.kick(),
  stagger: (h) => h.stagger({ x: 0, y: 0, z: -1 }), staggerl: (h) => h.stagger({ x: 1, y: 0, z: 0 }), dodge: (h) => h.dodge({ x: 1, y: 0, z: 0 }), dodgeback: (h) => h.dodge({ x: 0, y: 0, z: -1 }),
  reach: (h) => h.reach(-1), reachr: (h) => h.reach(1), block: (h) => h.block(true),
  look: (h) => h.lookAt(h.root.localToWorld(new THREE.Vector3(3, 1.9, 2.2))), lookup: (h) => h.lookAt(h.root.localToWorld(new THREE.Vector3(-1, 4, 3))),
  ragdoll: (h) => rag(h, 0, 1, -3.5), ragfront: (h) => rag(h, 0, 1, 3.5), ragside: (h) => rag(h, 3.5, 1, 0), ragcar: (h) => rag(h, 2, 5, 9), ragfall: (h) => { h.root.position.y = 4; rag(h, 0, 0, 2) },
  shot: (h) => h.die({ x: 0, y: 0, z: -1 }), headshot: (h) => h.die({ x: 0.3, y: 0, z: 1 }), legshot: (h) => h.die({ x: 0, y: 0, z: 1 }),
  getup: (h) => rag(h, 0, 1, -3), getupfront: (h) => rag(h, 0.4, 1, 3.4),
}
const floorAt = P.get('ground') === 'steps' ? (x, z) => Math.max(0, Math.min(1.2, Math.floor(-(z - 0.6) / 0.3) * 0.17)) : () => 0
const SHIFT = new THREE.Vector3()
if (P.get('ground') === 'steps') for (let i = 1; i <= 8; i++) { const h = Math.min(1.2, i * 0.17), b = new THREE.Mesh(new THREE.BoxGeometry(30, h, i === 8 ? 12 : 0.3), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd9b8a8 : 0xc9a596 })); b.position.set(0, h / 2, 0.6 - i * 0.3 - (i === 8 ? 6 : 0.15)); b.receiveShadow = true; scene.add(b) }
function rag(h, x, y, z) {
  h.root.updateWorldMatrix(true, false)
  h.ragdoll({ impulse: new THREE.Vector3(x, y, z).applyQuaternion(h.root.quaternion), ground: (gx, gz) => floorAt(gx, gz) })
}
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
// Root motion as the game's Mover does it; u is the time since the start in seconds
const MOTION = {
  vault: (a, t) => { const u = Math.min(1, t / 0.68), c = 0.4; a.h.root.position.z = a.z - 0.9 + 2 * u; a.h.root.position.y = u < c ? 0.9 * Math.sin(((u / c) * Math.PI) / 2) : 0.9 * (1 - ((u - c) / (1 - c)) ** 2) },
  mantle: (a, t) => { const u = Math.min(1, t / 0.96); a.h.root.position.z = a.z - 0.44 + 0.9 * ease((u - 0.55) / 0.45); a.h.root.position.y = 1.7 * ease((u - 0.06) / 0.64) },
  getup: (a, t) => riseWhenStill(a, t), getupfront: (a, t) => riseWhenStill(a, t),
}
function riseWhenStill(a, t) {
  if (t < 0.05) a.up = false
  if (a.up || !a.h.ragdollSettled) return
  a.h.ragdollRoot(SHIFT); a.h.root.position.set(SHIFT.x, floorAt(SHIFT.x, SHIFT.z), SHIFT.z)
  a.up = true; a.upAt = t; a.h.getUp()
}
const ACTION_EVERY = { fire: 0.7, reload: 2.6, punch: 0.7, hit: 1.2, die: 4, diefront: 4, dieside: 4, vault: 1.6, mantle: 2, roll: 1.4, kick: 1.3, stagger: 1.5, staggerl: 1.5, dodge: 1.3, dodgeback: 1.3, reach: 1.5, reachr: 1.5, look: 9, lookup: 9, block: 9, ragdoll: 5, ragfront: 5, ragside: 5, ragcar: 6, ragfall: 6, shot: 5, headshot: 5, legshot: 5, getup: 7, getupfront: 7 }

const actors = []
const SCALE = num('scale', 1.1)
const solid = (c, r = 0.85, o = 1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, transparent: o < 1, opacity: o, depthWrite: o >= 1 })
const slab = (g, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b }
// Scenery in real metres around a root at the origin; `lift` raises the root (seats)
function scenery(name, st) {
  const g = new THREE.Group(), wall = solid(0xf2b8a0), wood = solid(0x9a6a48), steel = solid(0x7f8ca0, 0.4)
  let lift = 0
  if (st.swim) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.6).rotateX(-Math.PI / 2), solid(0x2fc4d8, 0.2, 0.45)); w.position.y = st.swim === 2 ? 2.1 : 1.45; g.add(w) } else if (st.climb === 'ladder') {
    for (const x of [-0.24, 0.24]) slab(g, 0.05, 3, 0.05, x, 1.5, 0.42, steel)
    for (let y = 0.1; y < 3; y += 0.3) slab(g, 0.48, 0.035, 0.035, 0, y, 0.42, steel)
  } else if (st.climb === 'fence') {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3, 10, 24), new THREE.MeshBasicMaterial({ color: 0x55606e, wireframe: true })); f.position.set(0, 1.5, 0.42); g.add(f)
  } else if (st.hang) slab(g, 1.3, 0.35, 0.4, 0, 2.15 - 0.175, 0.6, wall)
  else if (st.sit && st.sit !== 'ground') {
    lift = SIT_HEIGHT[st.sit]
    const w = st.sit === 'bench' ? 1.25 : st.sit === 'stool' ? 0.36 : 0.48, d = st.sit === 'stool' ? 0.36 : 0.46
    slab(g, w, 0.05, d, 0, -0.025, 0, wood)
    for (const x of [-1, 1]) for (const z of [-1, 1]) slab(g, 0.04, lift - 0.05, 0.04, x * (w / 2 - 0.04), -0.05 - (lift - 0.05) / 2, z * (d / 2 - 0.04), steel)
    if (st.sit !== 'stool') slab(g, w, 0.45, 0.04, 0, 0.26, -0.25, wood).rotation.x = -0.12
    if (st.sit === 'stool') slab(g, 0.4, 0.03, 0.03, 0, -lift + 0.27, 0.2, steel)
  } else if (st.ride) {
    const R = RIDE.bike, body = solid(0xe0357a, 0.4), tyre = solid(0x16161c)
    lift = R.saddle
    slab(g, 0.26, 0.12, 0.66, 0, -0.07, -0.16, tyre); slab(g, 0.26, 0.24, 0.42, 0, -0.04, 0.33, body); slab(g, 0.24, 0.34, 0.4, 0, -0.32, 0.2, steel)
    for (const z of [0.78, -0.66]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 8, 24), tyre); w.rotation.y = Math.PI / 2; w.position.set(0, -lift + 0.31, z); w.castShadow = true; g.add(w) }
    const bars = new THREE.Group(); bars.position.set(0, R.bars[1], R.bars[2] + 0.1); slab(bars, R.bars[0] * 2 + 0.12, 0.03, 0.03, 0, 0, -0.1, tyre); slab(bars, 0.05, 0.6, 0.05, 0, -0.3, 0.08, steel).rotation.x = -0.35; g.add(bars)
    slab(g, R.pegs[0] * 2 + 0.1, 0.03, 0.05, 0, R.pegs[1] - 0.015, R.pegs[2], steel)
    bars.rotation.y = -(st.steer || 0) * 0.38
    g.rotation.z = st.lean || 0
  } else if (name === 'lean') slab(g, 1.1, 2.6, 0.1, 0, 1.3, -0.35, wall)
  else if (name === 'vault') slab(g, 1, 1, 0.2, 0, 0.5, 0, wall)
  else if (name === 'mantle') slab(g, 1.1, 1.7, 1.4, 0, 0.85, 0.7, wall)
  else return { lift }
  return { g, lift }
}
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
  const h = new Humanoid({ ...look, height: look.height * SCALE })
  if (P.has('team')) h.setTeamColor(parseInt(P.get('team'), 16))
  h.setState({ ...STATES[name], weapon: weapon || null, aimPitch: num('pitch', 0) })
  const sc = scenery(name, STATES[name] || {})
  h.root.position.set(x, sc.lift, z)
  if (sc.g) { sc.g.position.copy(h.root.position); scene.add(sc.g) }
  if (STATES[name]?.ride) h.root.rotation.z = STATES[name].lean || 0
  if (['shot', 'headshot', 'legshot'].includes(name)) h.setGround((gx, gz) => floorAt(gx, gz))
  scene.add(h.root)
  h.snap()
  const a = { h, name, next: 0, freeze, t: 0, since: 0, x, z, y: sc.lift, rz: h.root.rotation.z, sc: sc.g }
  if (P.has('lod')) h.setLOD(num('lod', 0))
  if (h.state.inVehicle) { a.prop = seatProp(h); a.prop.scale.setScalar(h.scale); h.root.add(a.prop) }
  if (freeze != null) {
    h.phase = 0
    ACTIONS[name]?.(h)
    for (let t = 0; t < freeze; t += 1 / 60) { MOTION[name]?.(a, t); h.update(1 / 60) }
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

let span = 8, height = num('tall', 2.15)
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
  const names = P.has('mix') ? ['idle', 'walk', 'phone', 'bench', 'chair', 'sweep', 'boxwalk', 'crawl', 'dance', 'ladderup', 'bike', 'read', 'run', 'limp', 'argue', 'lean'] : ['idle', 'walk', 'run', 'sprint', 'aim', 'aimwalk', 'crouch', 'drive', 'talk', 'strafel']
  const guns = [null, 'pistol', 'smg', 'shotgun', 'rifle', 'bat']
  for (let i = 0; i < stress; i++) {
    const n = names[i % names.length]
    addActor(randomLook(i, KINDS[i % KINDS.length]), n, n.startsWith('aim') ? guns[1 + (i % 4)] : guns[i % 6], ((i % 12) - 5.5) * 1.3, -Math.floor(i / 12) * 1.6, null)
  }
  span = 17
} else if (P.has('roster')) {
  const ids = P.get('roster').split(',')
  const list = CHARACTERS.filter((c) => ids[0] === '1' || ids.includes(c.id))
  const gap = num('spacing', 1.05)
  list.forEach((c, i) => addActor(c.look, P.get('pose') || 'idle', P.get('gun'), (i - (list.length - 1) / 2) * gap, 0, num('at', 0.3), c.name))
  span = list.length * gap
} else if (P.has('seeds')) {
  const n = num('seeds', 8)
  KINDS.forEach((k, r) => { for (let i = 0; i < n; i++) addActor(randomLook(i, k), 'idle', null, (i - (n - 1) / 2) * 1.0, -r * 2.2, 0.3) })
  span = n
} else if (P.has('film')) {
  const n = num('n', 8), gap = num('spacing', 1.3), name = P.get('film')
  for (let i = 0; i < n; i++) { const at = num('from', 0) + i * num('step', 0.12); addActor(characterLook(P.get('who') || 'marlo'), name, P.get('gun'), (i - (n - 1) / 2) * gap, 0, at, at.toFixed(2)) }
  span = n * gap
} else if (show || P.has('set')) {
  const list = show ? show.split(',') : SETS[P.get('set')].map((x) => (P.has('at') ? `${x}@${P.get('at')}` : x))
  const gap = num('spacing', 1.3)
  list.forEach((s, i) => {
    const [a, at] = s.split('@')
    const [n, w] = a.split(':')
    const kind = P.get('kind') === 'all' ? KINDS[i % KINDS.length] : P.get('kind') || 'player'
    addActor(P.has('who') ? (P.get('who') === 'all' ? CHARACTERS[(i + num('seed', 0)) % CHARACTERS.length].look : characterLook(P.get('who'))) : randomLook(num('seed', 1), kind), n, w, (i - (list.length - 1) / 2) * gap, 0, at != null ? parseFloat(at) : null, P.has('notag') ? null : a)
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
  const dir = { front: [0, 0.06, 1], side: [1, 0.05, 0.0], back: [0, 0.1, -1], quarter: [0.6, 0.22, 0.85], face: [0.35, 0.05, 1], top: [0, 1, 0.35], high: [0, 0.42, 1] }[P.get('cam') || (show || P.has('film') || P.has('set') || P.has('pickups') || P.has('roster') ? 'front' : 'high')]
  if (P.get('cam') === 'side') for (const a of actors) { const x = a.h.root.position.x; a.h.root.position.set(0, a.h.root.position.y, a.h.root.position.z - x); a.z -= x; a.x = 0; if (a.sc) a.sc.position.set(0, a.sc.position.y, a.z) }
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
  for (const a of actors) if (a.freeze == null) { MOTION[a.name]?.(a, a.since); a.h.update(dt) }
  const cost = performance.now() - s
  for (const a of actors) {
    if (a.freeze != null) continue
    a.t += dt; a.since += dt
    if (a.name === 'drive') { a.h.setState({ steer: Math.sin(a.t * 1.5) }); if (a.prop) a.prop.userData.wheel.rotation.z = Math.sin(a.t * 1.5) * -1.15 * -1 }
    const every = ACTION_EVERY[a.name]
    if (every && a.t > a.next) {
      if (a.name.startsWith('die')) a.h.revive()
      else if (SETS.falls.includes(a.name)) { a.h.setState({ dead: false }); a.h.snap(); a.h.root.position.set(a.x, 0, a.z) } else if (MOTION[a.name]) a.h.root.position.set(a.x, 0, a.z)
      a.since = 0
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
window.__three = { THREE, CharacterPreview, CHARACTERS, scene }
if (P.has('menu')) {
  renderer.domElement.remove()
  const cv = document.createElement('canvas')
  Object.assign(cv.style, { position: 'fixed', inset: 0, width: '100%', height: '100%' })
  document.body.append(cv)
  document.body.style.background = 'linear-gradient(#2b1055, #ff5f8f)'
  const pv = new CharacterPreview(cv, P.has('bg') ? { background: P.get('bg') } : {})
  let i = 0
  pv.setSize(innerWidth, innerHeight)
  pv.setLook(P.get('menu') === 'cycle' ? CHARACTERS[0] : P.get('menu'))
  if (P.has('turn')) pv.turn = num('turn', 0)
  pv.start()
  addEventListener('resize', () => pv.setSize(innerWidth, innerHeight))
  if (P.get('menu') === 'cycle') setInterval(() => pv.setLook(CHARACTERS[++i % CHARACTERS.length]), 1000)
  window.__preview = pv
  const count = () => { window.__frames = ++frame; requestAnimationFrame(count) }
  count()
} else requestAnimationFrame(tick)
