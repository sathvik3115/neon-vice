// Test stage: the ids of the characters and the cast in a row, any state the engine knows. http://localhost:3112/tools/people/stage/?who=marlo,volk,12~jacket-shorts
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Humanoid, randomLook } from '/src/chars/Humanoid.js'
import { CHARACTERS, characterLook } from '/src/chars/presets.js'
import { dress } from '/src/systems/peds/archetypes.js'
import { dressGang } from '/src/systems/gangs/factions.js'
import { CAST_LOOKS, castLook } from '/src/chars/cast.js'

const q = new URLSearchParams(location.search), who = (q.get('who') || CHARACTERS.map((c) => c.id).join()).split(',')
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement)
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xa9b8c6); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.5
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100), sun = new THREE.DirectionalLight(0xfff0dd, 2.6); sun.position.set(4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6 }); scene.add(sun)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.9 })); floor.receiveShadow = true; scene.add(floor, new THREE.GridHelper(60, 60, 0x70757d, 0x7b8088))
const people = who.map((id, i) => {
  const m = id.match(/^(\d\d)~(\w+)(?:-(\w+))?$/) // 12~jacket: in loud colours, to see where one piece of clothing ends and the next begins
  const look = m ? { ...randomLook(1, 'civilian'), person: m[1], height: 1.8, sex: /06|07|08|14|17|20/.test(m[1]) ? 'f' : 'm', top: m[2], topColor: 0xffd21f, topColor2: 0xe0187a, topColor3: 0xffffff, bottom: m[3] || 'trousers', bottomColor: 0x1f4fd8, shoeColor: 0x18b060, shoe: 'sneaker', hat: 'none', glasses: 'none', skirt: undefined } : /^(\d\d|r\d+)$/.test(id) ? { ...randomLook(1, 'civilian'), person: id, height: 1.8, wear: { tint: {}, cut: {}, over: [], acc: [] } } : CAST_LOOKS[id] ? castLook(id) : /^\w+:\d+$/.test(id) ? ((k, n) => (/vipers|saints|dockers|diamonds/.test(k) ? dressGang(k, n) : /cop|guard|gang/.test(k) ? randomLook(n, k) : dress(k, n)))(id.split(':')[0], +id.split(':')[1]) : characterLook(id), h = new Humanoid({ ...look, height: look.height * 1.1 })
  h.setGround(() => 0); h.root.position.x = (i - (who.length - 1) / 2) * 1.25; scene.add(h.root); return h
})
const size = () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix() }; size(); addEventListener('resize', size)
const stage = (window.stage = { THREE, r, scene, cam, sun, people, hold: false, ms: 0,
  look(x, y, z, tx, ty, tz, fov = 30) { cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix() },
  step(dt) { const t = performance.now(); for (const h of people) h.update(dt); stage.ms += (performance.now() - t - stage.ms) * 0.05 },
  run(sec) { for (let i = 0; i < sec * 60; i++) stage.step(1 / 60); r.render(scene, cam) },
  all: (s) => { for (const h of people) h.setState(s) }, force: (t) => { for (const h of people) if (h.skin) h.skin.force = t },
  ready: () => people.every((h) => h.skin?.on) })
stage.look(0, 1.5, 3 + people.length * 1.25, 0, 1, 0)
let last = performance.now()
r.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!stage.hold) stage.step(dt); r.render(scene, cam) })
