// Which shape a weapon has in the hand. The rig knows five holds (src/chars/WeaponModels.js); everything else is another shape in
// one of them. The things to throw are made here, as is the knife for as long as its model has not come.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, finish, weaponMaterial, setShape, holdOf, openWeapons } from '../../chars/WeaponModels.js'
import { WEAPONS } from '../../game/Weapons.js'
import { addStrings } from '../../ui/i18n.js'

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
export const SKINS = [null, 'knife', 'grenade', 'molotov', 'revolver', 'heavy', 'sawnoff', 'sniper', 'machete', 'sword', 'axe', 'hammer', 'spade', 'baton', 'pan']   // on the wire: add at the end only
const NAMES = {
  revolver: ['Revolver', 'Revolver'], heavy: ['Heavy pistol', 'Zwaar pistool'], sawnoff: ['Sawn-off shotgun', 'Afgezaagd jachtgeweer'], sniper: ['Sniper rifle', 'Sluipschuttersgeweer'], machete: ['Machete', 'Machete'], sword: ['Sword', 'Zwaard'],
  axe: ['Fire axe', 'Brandbijl'], hammer: ['Hammer', 'Hamer'], spade: ['Spade', 'Schep'], baton: ['Baton', 'Wapenstok'], pan: ['Frying pan', 'Koekenpan'],
}
for (const l of [0, 1]) addStrings(l ? 'nl' : 'en', Object.fromEntries(Object.entries(NAMES).flatMap(([id, n]) => [['combat.w.' + id, n[l]], ['eco.gun.' + id, n[l]]])))

const cache = new Map()
export function geometryOf(skin) { let g = cache.get(skin); if (!g) { g = mergeGeometries(MAKE[skin]()); g.computeBoundingSphere(); cache.set(skin, g) } return g }
export function meshOf(skin) { const m = new THREE.Mesh(geometryOf(skin), weaponMaterial()); m.castShadow = true; m.raycast = () => {}; return m }

// Shapes nobody chooses: what the police carry, and now and then an older or stranger rifle in a gang.
const RARE = ['militia', 'militia', 'militia', 'carbine', 'marksman']
function habit(a, hold) {
  if (a.isPlayer) return null
  if (a.kind === 'cop') return hold === 'pistol' ? 'service' : hold === 'rifle' ? 'patrol' : hold === 'bat' ? 'baton' : null
  return hold === 'rifle' ? RARE[(a.seed >>> 3) % 12] || null : null
}
const BLADES = new Set(['knife', 'machete', 'sword']), knife = () => geometryOf('knife')

// after the rig has built its mesh: the shape in the hand of a player or of anybody with a weapon
export function dress(a) {
  openWeapons()
  const m = a.vis.weaponMesh, hold = a.vis.weapon
  if (!m) return
  if (a.scoped) m.visible = false // the eye is behind the glass
  let want = a.driveBy && a.driveGun ? WEAPONS[a.driveGun]?.skin : a.skin
  if (want && !MAKE[want] && holdOf(want) !== hold || MAKE[want] && hold !== 'bat') want = null // the hand is a moment behind
  want ||= habit(a, hold) || hold
  if (m.userData.shape === want) return
  if (MAKE[want] && want !== 'knife') { m.userData.shape = want; m.userData.grip = null; m.geometry = geometryOf(want); return }
  setShape(m, want, BLADES.has(want) ? knife : null)
}
