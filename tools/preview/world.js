import * as THREE from 'three'
import { World } from '../../src/world/World.js'
const q = new URLSearchParams(location.search)
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fc4e8)
scene.fog = new THREE.Fog(0xa8d0ea, 200, 900)
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x6b6250, 1.6))
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.position.set(0.5, 0.8, 0.3); scene.add(sun)
const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ color: 0x2a8fa8 }))
water.rotation.x = -Math.PI / 2; water.position.y = -0.05; scene.add(water)
const cam = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 2500)
const pos = (q.get('pos') || '700,3,1000').split(',').map(Number)
const look = (q.get('look') || '760,2,940').split(',').map(Number)
cam.position.set(...pos); cam.lookAt(...look)
const world = new World(scene, { lowTextures: q.has('lo') })
await world.init()
window.__w = { world, cam, scene, renderer, THREE }
const info = document.getElementById('i')
let frames = 0, t0 = performance.now(), fps = 0
function loop() {
  requestAnimationFrame(loop)
  world.update(cam.position)
  renderer.render(scene, cam)
  frames++
  const t = performance.now()
  if (t - t0 > 500) { fps = frames * 1000 / (t - t0); frames = 0; t0 = t
    info.textContent = `fps ${fps.toFixed(0)} tiles ${world.stats.loaded} loading ${world.stats.loading} calls ${renderer.info.render.calls} tris ${renderer.info.render.triangles} tex ${renderer.info.memory.textures} geo ${renderer.info.memory.geometries}`
    window.__info = info.textContent }
}
loop()
