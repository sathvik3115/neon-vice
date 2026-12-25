// Shapes for weapons the character rig has no model for yet. The rig thinks it holds a bat (grip along +Y); the mesh is
// swapped afterwards. When real models arrive in src/chars/WeaponModels.js this file can go.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, finish, weaponMaterial } from '../../chars/WeaponModels.js'

const STEEL = [0xc3cad4, 0.25], BLACK = [0x16181d, 0.7], OLIVE = [0x46532f, 0.75], BRASS = [0xc7a24a, 0.35], GLASS = [0x4c7a3a, 0.15], RAG = [0xe6dcc4, 0.95], FLAME = [0xff9a2a, 1]
const cyl = (r0, r1, h, y, col, seg = 9) => finish(new THREE.CylinderGeometry(r0, r1, h, seg), col, (q) => q.translate(0, y, 0))
const MAKE = {
  knife: () => [
    cyl(0.013, 0.015, 0.12, 0, BLACK, 7), box(0.016, 0.012, 0.06, 0, 0.064, 0, STEEL),
    finish(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.018, 0], [0.018, 0], [0.02, 0.15], [0.004, 0.225], [-0.018, 0.17]].map(p => new THREE.Vector2(...p))), { depth: 0.004, bevelEnabled: false }), STEEL, (q) => { q.rotateY(Math.PI / 2); q.translate(-0.002, 0.07, 0) }),
  ],
  grenade: () => [
    finish(new THREE.SphereGeometry(0.042, 10, 8), OLIVE, (q) => q.scale(1, 1.25, 1)),
    cyl(0.016, 0.018, 0.03, 0.06, BRASS), box(0.012, 0.075, 0.008, 0, 0.035, 0.045, STEEL, [0.25, 0, 0]),
  ],
  molotov: () => [
    cyl(0.036, 0.036, 0.15, 0, GLASS), cyl(0.014, 0.036, 0.045, 0.097, GLASS), cyl(0.013, 0.014, 0.06, 0.15, GLASS),
    box(0.02, 0.05, 0.02, 0, 0.195, 0, RAG, [0, 0.4, 0.3]), finish(new THREE.ConeGeometry(0.022, 0.075, 7), FLAME, (q) => q.translate(0.012, 0.245, 0)),
  ],
}
export const SKINS = [null, 'knife', 'grenade', 'molotov']   // on the wire: add at the end only
const cache = new Map()
export function geometryOf(skin) { let g = cache.get(skin); if (!g) { g = mergeGeometries(MAKE[skin]()); g.computeBoundingSphere(); cache.set(skin, g) } return g }
export function meshOf(skin) { const m = new THREE.Mesh(geometryOf(skin), weaponMaterial()); m.castShadow = true; m.raycast = () => {}; return m }

// after the rig has built its mesh
export function dress(a) {
  const m = a.vis.weaponMesh
  if (!m || a.vis.weapon !== 'bat') return
  const want = a.skin || null
  if (m.userData.skin === want) return
  if (m.userData.skin === undefined && !want) { m.userData.skin = null; return }
  m.userData.bat ||= m.geometry
  m.userData.skin = want
  m.geometry = want ? geometryOf(want) : m.userData.bat
}
