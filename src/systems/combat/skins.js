// Which shape a weapon has in the hand. The rig knows five holds (src/chars/WeaponModels.js); everything else is another shape in
// one of them. The things to throw are made here, as is the knife for as long as its model has not come.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, finish, weaponMaterial, setShape, holdOf, openWeapons } from '../../chars/WeaponModels.js'
import { WEAPONS } from '../../game/Weapons.js'
import { addStrings } from '../../ui/i18n.js'
import { fetchAsset } from '../../core/assets.js'
import { molotov } from './molotov.js'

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
export const SKINS = [null, 'knife', 'grenade', 'molotov', 'revolver', 'heavy', 'sawnoff', 'sniper', 'machete', 'sword', 'axe', 'hammer', 'spade', 'baton', 'pan', 'smoke', 'flash', 'lemon', 'ball', 'gas', 'marker', 'stun']   // on the wire: add at the end only
const NAMES = {
  revolver: ['Revolver', 'Revolver'], heavy: ['Heavy pistol', 'Zwaar pistool'], sawnoff: ['Sawn-off shotgun', 'Afgezaagd jachtgeweer'], sniper: ['Sniper rifle', 'Sluipschuttersgeweer'], machete: ['Machete', 'Machete'], sword: ['Sword', 'Zwaard'],
  axe: ['Fire axe', 'Brandbijl'], hammer: ['Hammer', 'Hamer'], spade: ['Spade', 'Schep'], baton: ['Baton', 'Wapenstok'], pan: ['Frying pan', 'Koekenpan'],
}
for (const l of [0, 1]) addStrings(l ? 'nl' : 'en', Object.fromEntries(Object.entries(NAMES).flatMap(([id, n]) => [['combat.w.' + id, n[l]], ['eco.gun.' + id, n[l]]])))

// ---- the grenade pack (tools/weapons/thrown.mjs): grenade (pineapple), smoke, flash, lemon, ball, gas, marker, stun. Each is
// complete in the hand; in flight it has lost pin and lever, and the lever flies off on its own.
export const THROWN = new Set(['grenade', 'smoke', 'flash', 'lemon', 'ball', 'gas', 'marker', 'stun'])
const pack = new Map(), wait = new Set()
let asked = false
async function readThrown() {
  const [{ MeshoptDecoder }, bin] = await Promise.all([import('meshoptimizer'), fetchAsset('weapons/thrown.bin?v=1', { rounds: 2 })])
  const raw = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), l = new DataView(raw.buffer).getUint32(0, true)
  await MeshoptDecoder.ready
  for (const [name, h] of Object.entries(JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + l))))) {
    const at = ([o, n]) => raw.subarray(4 + l + o, 4 + l + o + n), v = new Uint8Array(h.n * 16), ib = new Uint8Array(h.i * 4), d = new DataView(v.buffer), P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), C = new Float32Array(h.n * 4)
    MeshoptDecoder.decodeVertexBuffer(v, h.n, 16, at(h.v)); MeshoptDecoder.decodeIndexBuffer(ib, h.i, 4, at(h.x))
    for (let i = 0; i < h.n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = d.getInt16(i * 16 + k * 2, true) / 200000; N[i * 3 + k] = d.getInt8(i * 16 + 8 + k) / 127 } for (let k = 0; k < 4; k++) C[i * 4 + k] = v[i * 16 + 12 + k] / 255 }
    const pos = new THREE.BufferAttribute(P, 3), nor = new THREE.BufferAttribute(N, 3), col = new THREE.BufferAttribute(C, 4), ix = Uint16Array.from(new Uint32Array(ib.buffer))
    const part = (a, b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('color', col); g.setIndex(new THREE.BufferAttribute(ix.slice(a, b), 1)); g.computeBoundingSphere(); return g }
    pack.set(name, part(0, h.i)); pack.set(name + ':bare', part(0, h.lever)); pack.set(name + ':lever', part(h.lever, h.pin))
  }
  for (const w of wait) { const m = w.deref(); if (m && m.userData.shape && THROWN.has(m.userData.shape.split(':')[0])) m.geometry = geometryOf(m.userData.shape) }
  wait.clear()
}

const cache = new Map()
export function geometryOf(skin) {
  const own = pack.get(skin); if (own) return own
  const base = MAKE[skin] ? skin : 'grenade'
  let g = cache.get(base); if (!g) { g = mergeGeometries(MAKE[base]()); g.computeBoundingSphere(); cache.set(base, g) } return g
}
// a mesh in the shape of a thing to throw, which gets the real model as soon as that has come
function give(m, skin) {
  m.userData.shape = skin; m.userData.grip = null
  if (skin === 'molotov') { m.geometry = NOTHING; if (!m.userData.bottle) { const b = m.userData.bottle = molotov(); m.add(b); m.addEventListener('removed', b.userData.free) } m.userData.bottle.visible = true; return }
  m.geometry = geometryOf(skin)
  if (!asked) { asked = true; readThrown().catch((e) => console.warn('[thrown]', e?.message || e)) }
  if (!pack.size) wait.add(new WeakRef(m))
}
const NOTHING = new THREE.BufferGeometry(); NOTHING.setAttribute('position', new THREE.Float32BufferAttribute(9, 3)); NOTHING.setAttribute('normal', new THREE.Float32BufferAttribute(9, 3)); NOTHING.setAttribute('color', new THREE.Float32BufferAttribute(12, 4)); NOTHING.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.2)
export function meshOf(skin) { const m = new THREE.Mesh(NOTHING, weaponMaterial()); m.castShadow = true; m.raycast = () => {}; give(m, skin); return m }
export const leverOf = (skin) => (pack.has(skin + ':lever') ? meshOf(skin + ':lever') : null)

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
  const thrown = want === 'molotov' || THROWN.has(want)
  if (want && (thrown || MAKE[want] ? hold !== 'bat' : holdOf(want) !== hold)) want = null // the hand is a moment behind
  want ||= habit(a, hold) || hold
  if (m.userData.shape === want) return
  if (m.userData.bottle) m.userData.bottle.visible = false
  if (want === 'molotov' || THROWN.has(want)) return give(m, want)
  setShape(m, want, BLADES.has(want) ? knife : null)
}
