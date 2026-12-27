// ?car=id&angle=35  ?only=id,id  ?base=/path/  ?lib=/path/CarModels.js  ?markers=1  ?bare=1
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const params = new URLSearchParams(location.search)
const lib = await import(/* @vite-ignore */ params.get('lib') || '/src/vehicles/CarModels.js')
const { loadCarCatalog, listCars, createCarVisual, setCarLights, setCarPart, carParts, detachCarPart, setCarDamage, repairCar, setCarPaint } = lib
if (params.has('bare')) document.body.classList.add('bare')
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.prepend(renderer.domElement)
const label = document.getElementById('label')

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fd3ea)
const hemi = new THREE.HemisphereLight(0xcfeaff, 0xc9b28f, 1.0)
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
sun.shadow.normalBias = 0.02
scene.add(hemi, sun, sun.target)

function skyEnvironment() {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float h=normalize(d).y; vec3 c=h>0.?mix(vec3(1.,.82,.66),vec3(.22,.5,.85),pow(h,.55)):mix(vec3(.55,.48,.4),vec3(.3,.27,.24),pow(-h,.4)); gl_FragColor=vec4(c,1.); }',
  })))
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture
}
scene.environment = skyEnvironment()

const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.95 }))
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground, new THREE.GridHelper(160, 160, 0x6d6a68, 0x7d7a77).translateY(0.002))

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400)
const controls = new OrbitControls(camera, renderer.domElement)
const cars = [], states = new Map()
let spin = 0, frozen = false, blink = 0, current = null
const debris = []

function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

function light(x, z, r) {
  sun.position.set(x + 14, 22, z + 16)
  sun.target.position.set(x, 0, z)
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: 90 })
  sun.shadow.camera.updateProjectionMatrix()
}

const find = id => cars.find(c => c.userData.def.id === id)

function overview() {
  current = null
  for (const o of cars) o.visible = true
  light(0, 0, 34)
  camera.position.set(20, 34, 50)
  controls.target.set(0, 0, 2)
  controls.update()
  label.textContent = cars.map(c => c.userData.def.name).join('   ')
}

function focus(id, angle = 35, height = 0.21, dist = 1.42, lift = 0) {
  const c = find(id), a = angle * Math.PI / 180, d = c.userData.def, R = Math.max(d.length, d.height * 1.9, 3.2) * dist
  current = c
  for (const o of cars) o.visible = o === c
  const p = c.position, y = d.height * 0.42 + lift
  light(p.x, p.z, Math.max(5, d.length * 0.8))
  controls.target.set(p.x, y, p.z)
  camera.position.set(p.x + Math.sin(a) * R, y + R * height, p.z + Math.cos(a) * R)
  controls.update()
  label.textContent = `${d.name} (${id})`
  panel()
}

function draw(dt) {
  spin += dt * 1.2
  blink += dt
  for (const c of cars) {
    if (!c.visible) continue
    const { wheels, nodes } = c.userData, steer = Math.sin(spin * 0.5) * 0.45
    for (const k in wheels) { const w = wheels[k]; w.rotation.order = 'YXZ'; w.rotation.x = spin; if (k === 'fl' || k === 'fr') w.rotation.y = steer }
    if (nodes.fork) nodes.fork.rotation.y = steer * 0.8
    if (nodes.rotor_main) nodes.rotor_main.rotation.y = spin * 6
    if (nodes.rotor_tail) nodes.rotor_tail.rotation.x = spin * 9
    if (nodes.propeller) nodes.propeller.rotation.z = spin * 8
    const s = states.get(c)
    if (s) setCarLights(c, { ...s.lights, left: s.lights.left && blink % 0.8 < 0.4, right: s.lights.right && blink % 0.8 < 0.4, beacon: s.lights.beacon ? 1 + Math.floor(blink * 5) % 2 : 0 })
  }
  renderer.render(scene, camera)
}

function state(c) {
  if (!states.has(c)) states.set(c, { lights: {}, damage: { glass: {}, lamps: {}, tyres: [false, false, false, false] }, open: {} })
  return states.get(c)
}

function panel() {
  const el = document.getElementById('panel'), c = current
  el.replaceChildren()
  const add = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
  const pick = add('select', { onchange: e => (e.target.value ? focus(e.target.value) : overview()) }, add('option', { value: '', textContent: 'All vehicles' }), ...cars.map(q => add('option', { value: q.userData.def.id, textContent: q.userData.def.name, selected: q === c })))
  el.append(pick)
  if (!c) return
  const s = state(c), damage = () => setCarDamage(c, s.damage)
  const slider = (text, value, fn, max = 1, step = 0.02) => el.append(add('label', {}, text, add('input', { type: 'range', min: 0, max, step, value, oninput: e => fn(+e.target.value) })))
  const tick = (text, value, fn) => el.append(add('label', {}, add('input', { type: 'checkbox', checked: value, onchange: e => fn(e.target.checked) }), text))
  const title = t => el.append(add('h3', { textContent: t }))
  slider('distance level', s.level || 0, v => { s.level = v; lib.setCarLod(c, v) }, 2, 1)
  title('Parts')
  for (const n of carParts(c)) slider(n, s.open[n] || 0, v => { s.open[n] = v; setCarPart(c, n, v) })
  if (carParts(c).length) el.append(add('button', { textContent: 'Throw a part off', onclick: () => { throwPart(c, carParts(c)[0]); panel() } }))
  title('Lights')
  for (const n of ['head', 'brake', 'reverse', 'left', 'right', 'beacon']) tick(n, !!s.lights[n], v => { s.lights[n] = v; setCarLights(c, s.lights) })
  title('Damage')
  for (const n of ['front', 'rear', 'left', 'right', 'roof', 'dirt']) slider(n, s.damage[n] || 0, v => { s.damage[n] = v; damage() })
  for (const n of ['windscreen', 'rear', 'left', 'right']) slider('glass ' + n, s.damage.glass[n] || 0, v => { s.damage.glass[n] = v; damage() }, 2, 1)
  for (const n of ['hl', 'hr', 'tl', 'tr']) tick('lamp ' + n, !!s.damage.lamps[n], v => { s.damage.lamps[n] = v; damage() })
  Object.keys(c.userData.wheels).forEach((n, i) => tick('flat ' + n, s.damage.tyres[i], v => { s.damage.tyres[i] = v; damage() }))
  tick('burnt', !!s.damage.burnt, v => { s.damage.burnt = v; damage() })
  el.append(add('button', { textContent: 'Repair', onclick: () => { states.delete(c); repairCar(c); lib.setCarLod(c, 0); setCarLights(c, {}); for (const p of debris.splice(0)) lib.disposeCarPart(p); panel() } }))
}

function throwPart(c, name) {
  const p = detachCarPart(c, name)
  if (!p) return null
  debris.push(p)
  p.position.x += p.position.x > c.position.x ? 1.3 : name === 'bonnet' || name === 'boot' ? 2.4 : -1.3
  p.position.y = 0.25
  p.rotation.set(name.startsWith('door') ? 0 : 0.1, 0.6, name.startsWith('door') ? 1.4 : 0.05)
  return p
}

const base = params.get('base') || '/cars/'
await loadCarCatalog(base)
// ?only=id,id: those alone
const only = params.get('only')?.split(','), catalog = listCars('all').filter(d => !only || only.includes(d.id))
for (const d of catalog) await lib.ensureVehicle(d.id)
const rowOf = { car: 0, bike: 6, truck: 7, bus: 7, boat: 8, heli: 8, plane: 8, still: 8 }
const rows = []
catalog.forEach(def => { const r = def.service ? 9 : def.kind === 'car' ? Math.floor(catalog.filter(d => d.kind === 'car' && !d.service).indexOf(def) / 6) : rowOf[def.kind] - 2; (rows[r] ??= []).push(def) })
let z = -26
for (const row of rows.filter(Boolean)) {
  const depth = Math.max(...row.map(d => Math.max(d.length, (d.rotorRadius || 0) * 2))), gap = 1.6
  z += depth / 2
  let x = -(row.reduce((s, d) => s + Math.max(d.width, (d.rotorRadius || 0) * 2) + gap, 0) - gap) / 2
  for (const def of row) {
    const w = Math.max(def.width, (def.rotorRadius || 0) * 2), v = createCarVisual(def.id, { color: def.colors[cars.length % 3 % def.colors.length], seed: 3.1 })
    v.position.set(x + w / 2, def.kind === 'boat' ? 0.02 : 0, z)
    x += w + gap
    scene.add(v)
    cars.push(v)
    if (params.has('markers')) {
      const dot = (p, color, r = 0.07) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r), new THREE.MeshBasicMaterial({ color, depthTest: false })); m.position.set(...p); m.renderOrder = 9; v.add(m) }
      for (const s of def.seats || []) dot(s, 0xff00ff)
      if (def.doorSide) dot([def.doorSide[0], 0.2, def.doorSide[1]], 0x00ff66)
      if (def.engine) dot(def.engine, 0xff7700)
      for (const p of v.userData.headlights) dot(p.toArray(), 0xffff00, 0.05)
      for (const p of v.userData.taillights) dot(p.toArray(), 0xff0000, 0.05)
    }
  }
  z += depth / 2 + 1.5
}
if (params.has('car')) focus(params.get('car'), +(params.get('angle') || 35)); else { overview(); panel() }
draw(1.3)

window.preview = {
  THREE, scene, renderer, camera, controls, cars, lib, overview, focus, draw, find, state, throwPart, debris, setCarLights, setCarPart, carParts, setCarDamage, repairCar, setCarPaint,
  freeze: v => { frozen = v }, showAll: () => cars.forEach(c => { c.visible = true }),
  night() { scene.background.set(0x141a33); scene.environmentIntensity = 0.15; sun.intensity = 0.25; hemi.intensity = 0.2 },
  day() { scene.background.set(0x9fd3ea); scene.environmentIntensity = 1; sun.intensity = 3.2; hemi.intensity = 1 },
}
window.ready = true
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (!frozen) { controls.update(); draw(dt) } })
