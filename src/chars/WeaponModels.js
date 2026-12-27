import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fetchAsset } from '../core/assets.js'

// Weapon space: origin at the centre of the grip, +Z along the barrel, +Y up, metres.
// The bat runs along +Y because its handle is held the way a pistol grip is.

export const WEAPON_TYPES = ['pistol', 'smg', 'shotgun', 'rifle', 'bat']

// muzzle/support/mag are points in weapon space.
// aim is the grip position relative to the shoulder centre while aiming.
// low is the same while carried, with yaw/pitch of the barrel.
export const WEAPON_GRIP = {
  pistol: {
    twoHanded: false, muzzle: [0, 0.062, 0.2], support: [0, 0, 0], mag: [0, -0.07, -0.02],
    aim: [-0.12, 0.17, 0.57], low: null, kick: 1.0, reload: 1.4, pump: false,
  },
  smg: {
    twoHanded: true, muzzle: [0, 0.07, 0.35], support: [0, 0.035, 0.2], mag: [0, -0.12, 0],
    aim: [-0.1, 0.12, 0.31], low: { pos: [-0.14, -0.22, 0.2], yaw: 0.75, pitch: -0.35 },
    kick: 0.55, reload: 1.7, pump: false,
  },
  shotgun: {
    twoHanded: true, muzzle: [0, 0.075, 0.67], support: [0, 0.012, 0.36], mag: [0, 0.02, 0.12],
    aim: [-0.1, 0.1, 0.27], low: { pos: [-0.17, -0.24, 0.13], yaw: 0.85, pitch: -0.3 },
    kick: 1.6, reload: 2.0, pump: true,
  },
  rifle: {
    twoHanded: true, muzzle: [0, 0.07, 0.64], support: [0, 0.03, 0.32], mag: [0, -0.05, 0.11],
    aim: [-0.1, 0.11, 0.27], low: { pos: [-0.16, -0.24, 0.14], yaw: 0.85, pitch: -0.32 },
    kick: 0.75, reload: 1.9, pump: false,
  },
  bat: {
    twoHanded: false, muzzle: [0, 0.68, 0], support: [0, 0, 0], mag: [0, 0, 0],
    aim: null, low: null, kick: 0, reload: 0, pump: false,
  },
}

const STEEL = [0x3a3f4b, 0.38]
const DARK = [0x1d2027, 0.5]
const BLACK = [0x111318, 0.65]
const WOOD = [0x9a5426, 0.55]
const WOOD_LIGHT = [0xd9a05b, 0.5]
const TAPE = [0xf2f0e8, 0.85]
const CHROME = [0xc9d0dc, 0.22]

const tmpColor = new THREE.Color()

export function finish(geo, [hex, rough], place) {
  let g = geo.index ? geo.toNonIndexed() : geo
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n)
  if (place) place(g)
  tmpColor.set(hex)
  const n = g.attributes.position.count
  const c = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) c.set([tmpColor.r, tmpColor.g, tmpColor.b, rough], i * 4)
  g.setAttribute('color', new THREE.BufferAttribute(c, 4))
  return g
}

// Side profile given as [z, y] points, extruded across X with a chamfer.
export function plate(points, width, col, bevel = 0.004) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)))
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, width - bevel * 2), steps: 1,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1,
  })
  return finish(g, col, (q) => { q.translate(0, 0, -(width - bevel * 2) / 2); q.rotateY(Math.PI / 2) })
}

const rect = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]

export function tube(r0, r1, z0, z1, y, col, seg = 8, x = 0) {
  return finish(new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1), col, (q) => {
    q.rotateX(Math.PI / 2)
    q.translate(x, y, (z0 + z1) / 2)
  })
}

export function box(w, h, d, x, y, z, col, rot) {
  return finish(new THREE.BoxGeometry(w, h, d), col, (q) => {
    if (rot) q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)))
    q.translate(x, y, z)
  })
}

const BUILD = {
  pistol: () => [
    plate([[-0.055, 0.04], [0.2, 0.04], [0.2, 0.078], [0.19, 0.086], [-0.05, 0.086], [-0.06, 0.07]], 0.03, CHROME, 0.005),
    plate([[-0.05, 0.043], [-0.035, 0.02], [-0.062, -0.07], [-0.02, -0.078], [0.012, 0.005], [0.03, 0.022], [0.15, 0.03], [0.15, 0.043]], 0.026, DARK),
    box(0.008, 0.006, 0.05, 0, -0.012, 0.04, DARK),
    box(0.008, 0.034, 0.006, 0, 0.004, 0.066, DARK),
    box(0.006, 0.01, 0.012, 0, 0.09, 0.182, BLACK),
    tube(0.008, 0.008, 0.19, 0.203, 0.062, BLACK, 6),
  ],
  smg: () => [
    plate([[-0.12, 0.035], [0.22, 0.035], [0.22, 0.095], [0.2, 0.105], [-0.11, 0.105], [-0.12, 0.09]], 0.045, DARK, 0.006),
    plate([[-0.03, 0.04], [-0.028, -0.09], [0.03, -0.09], [0.032, 0.04]], 0.034, BLACK),
    plate(rect(-0.018, 0.02, -0.19, -0.08), 0.022, STEEL, 0.003),
    tube(0.011, 0.011, 0.21, 0.35, 0.07, STEEL, 6),
    tube(0.018, 0.018, 0.21, 0.26, 0.07, BLACK, 8),
    box(0.008, 0.006, 0.055, 0, -0.012, 0.06, DARK),
    box(0.008, 0.045, 0.006, 0, 0.01, 0.088, DARK),
    box(0.01, 0.01, 0.16, 0, 0.085, -0.19, STEEL),
    box(0.02, 0.1, 0.012, 0, 0.05, -0.27, STEEL),
    box(0.012, 0.016, 0.014, 0, 0.11, 0.19, STEEL),
    box(0.02, 0.012, 0.02, 0, 0.11, 0.05, STEEL),
  ],
  shotgun: () => [
    plate([[-0.03, 0.03], [0.17, 0.035], [0.17, 0.085], [0.14, 0.1], [-0.04, 0.1], [-0.06, 0.07]], 0.04, STEEL, 0.006),
    plate([[-0.02, 0.05], [-0.045, 0.085], [-0.1, 0.07], [-0.28, 0.06], [-0.285, -0.055], [-0.26, -0.06], [-0.09, 0.015], [-0.035, -0.045], [0.005, -0.04], [0.01, 0.03]], 0.036, WOOD, 0.006),
    box(0.034, 0.12, 0.014, 0, 0.002, -0.288, BLACK),
    tube(0.013, 0.012, 0.16, 0.67, 0.075, STEEL, 8),
    tube(0.011, 0.011, 0.16, 0.6, 0.045, DARK, 6),
    tube(0.024, 0.022, 0.28, 0.44, 0.045, WOOD, 8),
    box(0.008, 0.006, 0.06, 0, -0.002, 0.055, DARK),
    box(0.006, 0.01, 0.01, 0, 0.092, 0.655, CHROME),
  ],
  rifle: () => [
    plate([[-0.06, 0.03], [0.17, 0.03], [0.19, 0.045], [0.19, 0.095], [-0.05, 0.095], [-0.06, 0.08]], 0.04, DARK, 0.005),
    plate([[-0.025, 0.035], [-0.05, -0.07], [-0.008, -0.078], [0.022, 0.035]], 0.03, BLACK),
    plate([[0.075, 0.035], [0.085, -0.06], [0.11, -0.12], [0.155, -0.105], [0.135, -0.05], [0.135, 0.035]], 0.024, STEEL),
    plate([[-0.05, 0.09], [-0.12, 0.085], [-0.27, 0.085], [-0.275, -0.035], [-0.24, -0.035], [-0.12, 0.04], [-0.05, 0.045]], 0.034, BLACK, 0.005),
    plate([[-0.01, 0.092], [0.005, 0.128], [0.12, 0.128], [0.14, 0.092]], 0.016, DARK, 0.003),
    tube(0.026, 0.022, 0.18, 0.44, 0.068, BLACK, 8),
    tube(0.01, 0.01, 0.43, 0.6, 0.07, STEEL, 5),
    tube(0.015, 0.015, 0.58, 0.64, 0.07, DARK, 6),
    plate([[0.44, 0.075], [0.47, 0.075], [0.462, 0.128], [0.452, 0.128]], 0.01, DARK, 0),
    box(0.008, 0.006, 0.05, 0, -0.01, 0.045, DARK),
  ],
  bat: () => {
    const p = [[0, -0.115], [0.021, -0.115], [0.021, -0.095], [0.0135, -0.085], [0.0135, 0.12], [0.02, 0.28], [0.031, 0.46], [0.034, 0.62], [0.028, 0.67], [0, 0.685]]
    const lathe = (pts, col) => finish(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 9), col)
    return [lathe(p, WOOD_LIGHT), lathe([[0.0165, -0.08], [0.0165, 0.1]], TAPE)]
  },
}

export function patchVertexRoughness(mat, rim = 0) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;')
    if (rim > 0) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += rimF * ${rim.toFixed(2)} * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.4);
        #include <opaque_fragment>`)
    }
  }
  mat.customProgramCacheKey = () => `vrough-${rim}`
  return mat
}

let weaponMat = null
let glowMats = null
const geoCache = new Map()

export function weaponMaterial() {
  if (!weaponMat) {
    weaponMat = patchVertexRoughness(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15 }), 0.4)
    weaponMat.name = 'nv-weapon'
  }
  return weaponMat
}

function cached(key, make) {
  let g = geoCache.get(key)
  if (!g) {
    g = mergeGeometries(make())
    g.computeBoundingSphere()
    geoCache.set(key, g)
  }
  return g
}

// ---- models from files (tools/weapons). Each is another shape in one of the five holds above; until its file has come, and
// when it never comes, the hold's own shape is drawn. A model that sits differently carries its points in mesh.userData.grip.
const HOLD = {
  knife: 'bat', machete: 'bat', sword: 'bat', axe: 'bat', hammer: 'bat', spade: 'bat', baton: 'bat', pan: 'bat',
  revolver: 'pistol', heavy: 'pistol', sawnoff: 'pistol', service: 'pistol', sniper: 'rifle', patrol: 'rifle', militia: 'rifle', marksman: 'rifle', carbine: 'rifle',
}
export const holdOf = (shape) => (BUILD[shape] ? shape : HOLD[shape] || null)
const AIM = { smg: [-0.1, 0.05, 0.37], shotgun: [-0.1, 0.09, 0.25], rifle: [-0.1, 0.07, 0.25] } // the sights lie higher above the hand than before
const inCore = (shape) => !!BUILD[shape] || shape === 'knife' || shape === 'pan'
const shapes = new Map(), files = {}, waiting = new Set(), VERSION = 1
let open = false

function read(file) {
  return files[file] ||= Promise.all([
    fetchAsset(`weapons/${file}.glb?v=${VERSION}`), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]).then(([buf, { GLTFLoader }, { MeshoptDecoder }]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '')).then(({ scene }) => {
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (!o.isMesh) return
      const from = o.geometry, p = from.attributes.position, g = new THREE.BufferGeometry(), at = new Float32Array(p.count * 3), v = new THREE.Vector3()
      for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3)
      g.setAttribute('position', new THREE.BufferAttribute(at, 3))
      g.setAttribute('normal', from.attributes.normal)
      g.setAttribute('color', from.attributes.color)
      g.setIndex(from.index)
      g.computeBoundingSphere()
      const hold = holdOf(o.name), { muzzle, support, mag } = o.userData, grip = { ...WEAPON_GRIP[hold], ...(AIM[hold] && { aim: AIM[hold] }), muzzle, ...(support && { support }), ...(mag && { mag }) }
      if (hold === o.name) Object.assign(WEAPON_GRIP[hold], grip)
      shapes.set(o.name, { g, grip })
    })
    for (const w of waiting) { const m = w.deref(); if (!m || put(m)) waiting.delete(w) }
  }).catch((e) => console.warn('[weapons]', file, 'keeps the simple shapes:', e.message))
}

// true once the mesh has the shape it asked for
function put(mesh) {
  const u = mesh.userData, own = shapes.get(u.shape), hold = holdOf(u.shape), s = own || (hold !== 'bat' && shapes.get(hold))
  mesh.geometry = s ? s.g : u.spare?.() || cached(`w:${hold}`, BUILD[hold])
  u.grip = s ? s.grip : null
  u.onShape?.(mesh)
  return !!own
}

// `spare` makes the shape to draw while there is none from the files (otherwise that of the hold)
export function setShape(mesh, shape, spare = null) {
  const u = mesh.userData
  u.shape = shape; u.spare = spare
  if (put(mesh)) return
  if (!u.waits) { u.waits = true; waiting.add(new WeakRef(mesh)) }
  if (open) read(inCore(shape) ? 'core' : 'more')
}

// Called when the game runs: nothing is fetched before the first picture.
export function openWeapons() {
  if (open) return
  open = true
  setTimeout(() => { read('core').then(() => { for (const w of waiting) { const m = w.deref(); if (m && !inCore(m.userData.shape)) return read('more') } }) }, 3000)
}

export function createWeaponModel(shape) {
  const hold = holdOf(shape)
  if (!hold) throw new Error(`Unknown weapon type: ${shape}`)
  const m = new THREE.Mesh(undefined, weaponMaterial())
  m.geometry.dispose()
  m.name = `weapon-${shape}`
  m.castShadow = true
  setShape(m, shape)
  return m
}

const PICKUP = {
  health: () => {
    const s = new THREE.Shape()
    s.moveTo(0, -0.2)
    s.bezierCurveTo(-0.06, -0.13, -0.21, -0.04, -0.21, 0.08)
    s.bezierCurveTo(-0.21, 0.2, -0.05, 0.22, 0, 0.1)
    s.bezierCurveTo(0.05, 0.22, 0.21, 0.2, 0.21, 0.08)
    s.bezierCurveTo(0.21, -0.04, 0.06, -0.13, 0, -0.2)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 2 })
    return [finish(g, [0xff2f6d, 0.3], (q) => q.translate(0, 0, -0.025))]
  },
  armor: () => {
    const vest = [[-0.17, -0.2], [0.17, -0.2], [0.18, 0.02], [0.13, 0.08], [0.14, 0.2], [0.07, 0.2], [0.05, 0.12], [-0.05, 0.12], [-0.07, 0.2], [-0.14, 0.2], [-0.13, 0.08], [-0.18, 0.02]]
    const body = plate(vest, 0.12, [0x2c6fd6, 0.6], 0.02)
    body.rotateY(Math.PI / 2)
    return [
      body,
      box(0.1, 0.07, 0.14, -0.07, -0.12, 0, [0x1d4c9c, 0.7]),
      box(0.1, 0.07, 0.14, 0.07, -0.12, 0, [0x1d4c9c, 0.7]),
      box(0.22, 0.035, 0.135, 0, 0.03, 0, [0xeaf2ff, 0.6]),
    ]
  },
  cash: () => {
    const bill = [0x4fbf6a, 0.75]
    const band = [0xfff3c4, 0.7]
    const out = []
    ;[[-0.075, -0.06, 0.05], [0.08, -0.06, -0.06], [0, 0.03, 0.2]].forEach(([x, y, r]) => {
      out.push(box(0.14, 0.075, 0.3, x, y, 0, bill, [0, r, 0]))
      out.push(box(0.146, 0.081, 0.07, x, y, 0, band, [0, r, 0]))
    })
    return out
  },
  ammo: () => {
    const out = [box(0.32, 0.16, 0.2, 0, -0.06, 0, [0x4c5a34, 0.8]), box(0.33, 0.03, 0.21, 0, -0.03, 0, [0xf0b429, 0.6])]
    for (let i = 0; i < 4; i++) {
      const x = -0.105 + i * 0.07
      out.push(finish(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 8), [0xe0a93a, 0.25], (q) => q.translate(x, 0.07, 0)))
      out.push(finish(new THREE.ConeGeometry(0.024, 0.06, 8), [0xb5622f, 0.3], (q) => q.translate(x, 0.165, 0)))
    }
    return out
  },
  package: () => [
    box(0.34, 0.2, 0.26, 0, 0, 0, [0xb98450, 0.9]),
    box(0.346, 0.206, 0.035, 0, 0, 0, [0xf4efe2, 0.7]),
    box(0.035, 0.206, 0.266, 0, 0, 0, [0xf4efe2, 0.7]),
    box(0.1, 0.035, 0.035, 0.05, 0.12, 0, [0xff4fa3, 0.5], [0, 0.5, 0.4]),
    box(0.1, 0.035, 0.035, -0.05, 0.12, 0, [0xff4fa3, 0.5], [0, 0.5, -0.4]),
  ],
}

const PICKUP_GLOW = { health: 0xff4f8b, armor: 0x4fa3ff, cash: 0x5dff8f, ammo: 0xffc23d, package: 0xff7be0, weapon: 0x43f0e6 }

// Origin at the centre, about 0.9 m across including the halo.
export function createPickupModel(kind) {
  const isWeapon = kind.startsWith('weapon:')
  const type = isWeapon ? kind.slice(7) : kind
  const root = new THREE.Group()
  root.name = `pickup-${kind}`
  let body
  if (isWeapon) {
    body = createWeaponModel(type)
    // turned about its middle and about as large as the halo, also when the real model comes later
    body.userData.onShape = (m) => {
      const { center, radius } = m.geometry.boundingSphere, s = Math.max(0.85, Math.min(1.9, 0.4 / radius)), a = holdOf(type) === 'bat' ? 0.7 : 0
      m.scale.setScalar(s)
      m.rotation.x = a
      m.position.copy(center).multiplyScalar(-s).applyAxisAngle(new THREE.Vector3(1, 0, 0), a)
    }
    body.userData.onShape(body)
  } else {
    if (!PICKUP[type]) throw new Error(`Unknown pickup kind: ${kind}`)
    body = new THREE.Mesh(cached(`p:${type}`, PICKUP[type]), weaponMaterial())
    body.castShadow = true
  }
  root.add(body)

  glowMats ??= new Map()
  const hex = PICKUP_GLOW[isWeapon ? 'weapon' : type]
  if (!glowMats.has(hex)) glowMats.set(hex, new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }))
  if (!geoCache.has('halo')) geoCache.set('halo', new THREE.TorusGeometry(0.44, 0.012, 5, 28))
  const halo = new THREE.Mesh(geoCache.get('halo'), glowMats.get(hex))
  if (isWeapon) halo.rotation.y = Math.PI / 2
  root.add(halo)
  return root
}
