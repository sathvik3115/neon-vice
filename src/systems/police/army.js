// The army has no lorry of its own: a removals truck in olive paint gets a canvas cover over its box. Every machine
// dresses the trucks it sees.
import * as THREE from 'three'

export const OLIVE = '#4b5531'
let geo = null, mat = null

function cover() {
  if (geo) return
  // an arch from side to side, pulled along the bed
  const s = new THREE.Shape(), w = 1.3, h = 3.02, y = 1
  s.moveTo(-w, y); s.lineTo(-w, h); s.quadraticCurveTo(-w, h + 0.36, -w + 0.5, h + 0.38); s.lineTo(w - 0.5, h + 0.38); s.quadraticCurveTo(w, h + 0.36, w, h); s.lineTo(w, y); s.lineTo(-w, y)
  geo = new THREE.ExtrudeGeometry(s, { depth: 5.32, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -3.62)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const c = cv.getContext('2d')
  c.fillStyle = '#59633a'; c.fillRect(0, 0, 256, 256)
  let r = 5
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (const col of ['#3d4728', '#6d6a43', '#2b3220']) for (let i = 0; i < 16; i++) { c.fillStyle = col; c.beginPath(); c.ellipse(rnd() * 256, rnd() * 256, 14 + rnd() * 26, 8 + rnd() * 14, rnd() * 3, 0, 6.3); c.fill() }
  c.fillStyle = 'rgba(15,18,8,.35)'
  for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 3, 256)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.38, 0.38); t.colorSpace = THREE.SRGBColorSpace
  mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })
}

export function dressTruck(v) {
  if (v.carId !== 'packhorse' || v._army || v.color !== OLIVE) return
  v._army = true
  cover()
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = true
  m.position.y = -v._my
  v.vis.children[0].add(m)
}
