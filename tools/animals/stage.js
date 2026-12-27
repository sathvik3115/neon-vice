// Animals in their postures, side by side: ?list=beagle,cat:cat_3&side=1
import * as THREE from 'three'
import { Zoo, body } from '../../src/systems/animals/pack.js'
import { Pose } from '../../src/systems/animals/pose.js'
const Q = new URLSearchParams(location.search), list = (Q.get('list') || 'beagle,corgi,gsd,cat:cat_9').split(','), W = 1900, CW = Q.has('front') ? 0.8 : 1.35, SH = 0.95
const ALL = [[{ speed: 0, rest: 0 }], [{ speed: 1.0, rest: 0 }, 0.1], [{ speed: 1.0, rest: 0 }, 0.35], [{ speed: 2.2, rest: 0 }, 0.12], [{ speed: 6, rest: 0 }, 0.1], [{ speed: 6, rest: 0 }, 0.45], [{ speed: 6, rest: 0 }, 0.75], [{ speed: 0, rest: 1 }], [{ speed: 0, rest: 2 }], [{ speed: 0, rest: 3 }], [{ speed: 0, rest: 0 }, 0, 1]]
const POSES = (Q.get('p') || '0,1,2,3,4,5,6,7,8,9,10').split(',').map((i) => ALL[i])
const H = Math.round(W / (POSES.length * CW) * list.length * SH), r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, POSES.length * CW, list.length * SH, 0, -10, 10)
r.setSize(W, H); document.body.append(r.domElement); scene.background = new THREE.Color(0xdfe3e6); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(0.4, 1, 1); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x99917f, 1.6))
const zoo = new Zoo(), got = []
for (;;) { let n = 0; list.forEach((l, i) => { const [id, coat] = l.split(':'), g = zoo.want(id, coat || id); got[i] = g; if (g) n++ }); if (n === list.length) break; await new Promise((k) => setTimeout(k, 50)) }
got.forEach((g, row) => POSES.forEach(([s, phase = 0, bark], col) => {
  const m = body(g.shape, g.mat), p = new Pose(7), k = Math.min(1, 0.62 / g.shape.H), st = { turn: 0, happy: 0, scared: 0, eyes: null, ...s, speed: s.speed * k }
  if (Q.has('far')) m.geometry = g.shape.far
  for (let i = 0; i < 90; i++) { p.set(m.skeleton.bones, g.shape, st, 1, 1 / 30); }
  if (st.speed) { p.phase = phase; p.set(m.skeleton.bones, g.shape, st, 1, 1e-5) }
  if (bark) { p.bark = 0.14; p.set(m.skeleton.bones, g.shape, st, 1, 1e-5) }
  m.scale.setScalar(k * 1.15); m.position.set((col + 0.5) * CW, (list.length - 1 - row) * SH + 0.08, 0); m.rotation.y = Q.has('front') ? 0.5 : Math.PI / 2 - 0.12; m.frustumCulled = false; scene.add(m)
  const f = new THREE.Mesh(new THREE.BoxGeometry(CW, 0.004, 0.01), new THREE.MeshBasicMaterial({ color: 0x888888 })); f.position.set((col + 0.5) * CW, (list.length - 1 - row) * SH + 0.08, 0); scene.add(f)
}))
r.render(scene, cam); window.done = true
