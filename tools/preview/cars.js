import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { loadCarCatalog, createCarVisual, setCarLights } from '../../src/vehicles/CarModels.js'

const params = new URLSearchParams(location.search)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.append(renderer.domElement)
const label = document.getElementById('label')

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fd3ea)
scene.add(new THREE.HemisphereLight(0xcfeaff, 0xc9b28f, 1.0))
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2)
sun.position.set(14, 22, 16)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 70 })
sun.shadow.normalBias = 0.02
scene.add(sun)

function skyEnvironment() {
  const s = new THREE.Scene()
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float h=normalize(d).y; vec3 c=h>0.?mix(vec3(1.,.82,.66),vec3(.22,.5,.85),pow(h,.55)):mix(vec3(.55,.48,.4),vec3(.3,.27,.24),pow(-h,.4)); gl_FragColor=vec4(c,1.); }',
  }))
  s.add(sky)
  const p = new THREE.PMREMGenerator(renderer)
  return p.fromScene(s, 0.02).texture
}
scene.environment = skyEnvironment()

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.95 }))
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)
scene.add(new THREE.GridHelper(80, 80, 0x6d6a68, 0x7d7a77).translateY(0.002))

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200)
const controls = new OrbitControls(camera, renderer.domElement)
const cars = []
let spin = 0, frozen = false

function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

function overview() {
  camera.position.set(9, 15, 24)
  controls.target.set(0, 0, -0.5)
  controls.update()
  label.textContent = cars.map(c => c.userData.def.name).join('   ')
}

function focus(id, angle = 35, height = 1.5, dist = 7.2) {
  const c = cars.find(c => c.userData.def.id === id), a = angle * Math.PI / 180
  for (const o of cars) o.visible = o === c
  const p = c.position
  controls.target.set(p.x, 0.62, p.z)
  camera.position.set(p.x + Math.sin(a) * dist, height, p.z + Math.cos(a) * dist)
  controls.update()
  label.textContent = c.userData.def.name
}

function draw(dt) {
  spin += dt * 1.2
  for (const c of cars) {
    const w = c.userData.wheels, steer = Math.sin(spin * 0.5) * 0.45
    for (const k in w) { w[k].rotation.order = 'YXZ'; w[k].rotation.x = spin }
    w.fl.rotation.y = w.fr.rotation.y = steer
  }
  renderer.render(scene, camera)
}

const catalog = await loadCarCatalog()
catalog.forEach((def, i) => {
  const v = createCarVisual(def.id, { color: def.colors[(i % 3) % def.colors.length] })
  v.position.set((i % 4 - 1.5) * 4.2, 0, (Math.floor(i / 4) - 1) * 7)
  scene.add(v)
  cars.push(v)
  if (params.has('markers')) {
    for (const s of def.seats) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false })); m.position.set(...s); m.renderOrder = 9; v.add(m) }
    const d = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.5), new THREE.MeshBasicMaterial({ color: 0x00ff66 })); d.position.set(def.doorSide[0], 0.25, def.doorSide[1]); v.add(d)
    for (const [l, col] of [[v.userData.headlights, 0xffff00], [v.userData.taillights, 0xff0000]]) for (const p of l) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: col, depthTest: false })); m.position.copy(p); m.renderOrder = 9; v.add(m) }
  }
})
if (params.has('car')) focus(params.get('car'), +(params.get('angle') || 35)); else overview()
draw(1.3)

window.preview = { THREE, scene, renderer, camera, cars, overview, focus, draw, setCarLights, freeze: v => { frozen = v }, showAll: () => cars.forEach(c => { c.visible = true }) }
window.ready = true
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); if (!frozen) { controls.update(); draw(dt) } })
