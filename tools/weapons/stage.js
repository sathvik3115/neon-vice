// Things to throw, large: ?list=grenade,smoke,molotov
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { meshOf } from '../../src/systems/combat/skins.js'
const Q = new URLSearchParams(location.search), list = (Q.get('list') || 'grenade,lemon,ball,smoke,gas,marker,flash,stun,grenade:bare,grenade:lever').split(','), N = Math.min(+Q.get('cols') || 5, list.length), rows = Math.ceil(list.length / N), S = +Q.get('size') || 0.2, W = 1500, H = Math.round(W / N * rows)
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(12, W / H, 0.1, 20)
r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement); scene.background = new THREE.Color(+Q.get('bg') || 0x9fb4bd)
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; const sun = new THREE.DirectionalLight(0xfff2dd, 2.5); sun.position.set(-1, 2, 2); scene.add(sun)
const h = rows * S / 2 / Math.tan(6 * Math.PI / 180); cam.position.set(0, 0.0, h); const all = []
list.forEach((id, i) => { const [k, tilt = 0, turn] = id.split('*'), m = meshOf(k), g = new THREE.Group(); g.add(m); g.position.set((i % N - (N - 1) / 2) * S, ((rows - 1) / 2 - Math.floor(i / N)) * S - (k === 'molotov' ? 0.045 : 0), 0); g.rotation.set(k === 'molotov' ? 0.12 : 0.35, turn === undefined ? (k === 'molotov' ? 0.3 : 0.7) : +turn, +tilt, 'ZXY'); scene.add(g); all.push(g) })
let n = 0
const loop = () => { if (Q.has('shake')) all.forEach((g, i) => { g.position.x += Math.cos(n * 0.4) * 0.012 }); r.render(scene, cam); if (++n > 150 || (Q.has('shake') && n > 128)) window.done = true; else requestAnimationFrame(loop) }
loop()
