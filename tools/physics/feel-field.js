// The field of tools/physics/feel.mjs: lanes with a surface each, a grass slope of 20 degrees and a kerb of 16 cm, in the air.
import * as THREE from 'three'
const SURF = { road: 1, grass: 3, dirt: 5, sand: 4, wet: 1 }
export function field(g, X, Y) {
  const add = (surf, pts, color) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3)); geo.setIndex(Array.from({ length: pts.length / 3 }, (_, i) => i)); geo.computeVertexNormals(); g.world.addCollider(geo, { surf }); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); g.scene.add(m) }
  const flat = (x0, z0, x1, z1, y0 = Y, y1 = y0) => [x0, y0, z0, x0, y1, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x1, y0, z0]
  const color = { road: 0x55565a, grass: 0x5e7a3a, dirt: 0x7a6040, sand: 0xc8b080, wet: 0x3a3c42 }
  for (const k in X) { const p = []; for (let z = -900; z < 1500; z += 20) if (!(k === 'grass' && z >= 710) && !(k === 'road' && z >= 700)) for (let x = -30; x < 30; x += 20) p.push(...flat(X[k] + x, z, X[k] + x + 20, z + 20)); add(SURF[k], p, color[k]) }
  const r = Math.tan(20 * Math.PI / 180) * 60, G = X.grass, D = X.road
  add(SURF.grass, flat(G - 30, 710, G + 30, 770, Y, Y + r), 0x4c6a2c)
  const h = 0.16, k = []; k.push(D - 30, Y, 700, D - 30, Y + h, 700, D + 30, Y + h, 700, D - 30, Y, 700, D + 30, Y + h, 700, D + 30, Y, 700); for (let z = 700; z < 900; z += 20) k.push(...flat(D - 30, z, D + 30, z + 20, Y + h)); add(2, k, 0x8a8a8a)
}
