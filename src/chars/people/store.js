// The files of the people, read once and shared: bodies in two weights, garments, motions.
import * as THREE from 'three'
import { readPack } from './pack.js'
import { lighter } from './garment.js'
import { Clips } from './clips.js'
import { RETRO } from './who.js'

export const PEOPLE = ['04', '09', '11', '13', '15', '06', '07', '08', '14', '17']
const cache = new Map()
const once = (path, make) => {
  let p = cache.get(path)
  if (!p) { p = readPack('people/' + path + '.nvp').then(make); cache.set(path, p); p.catch(() => { setTimeout(() => cache.delete(path), 30000) }) } // a lost file is asked for again later
  return p
}

async function picture(blob, srgb, wrap = true) { // the head pictures stand on their feet, those of the body do not
  const t = new THREE.Texture(await createImageBitmap(blob, { colorSpaceConversion: 'none', imageOrientation: wrap ? 'none' : 'flipY' }))
  t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true
  return t
}

function geometry(a) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3, true))
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(a.j, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(a.w, 4, true))
  if (a.idx) g.setIndex(new THREE.BufferAttribute(a.idx, 1))
  return g
}

function clothOf(f) {
  if (!f.cloth) return null
  const a = f.a, c = f.cloth, un = (v) => v && Float32Array.from(v, (x) => x / 255)
  return {
    d: a.c_d, k: a.c_k, rep: a.c_rep, tri: a.c_tri, e: a.c_e, el: a.c_el, b: a.c_b || [], bl: a.c_bl || [], rv: a.c_rv, rs: a.c_rs, rw: un(a.c_rw), riders: c.riders || [],
    caps: c.caps.map((k, i) => ({ ...k, s: un(a['c_s' + i]) })), follow: c.follow ? { s: a.c_fs, k: a.c_fk, g: a.c_fg } : null,
  }
}

// which: 'full', 'low' or 'far'. { id, look, bones, geo, cloth, map, ids, head }
export const loadBody = (id, which = 'full') => once(which === 'full' || RETRO(id) ? id : id + '-' + which, async (f) => {
  const [map, head, headn] = await Promise.all([picture(f.b.map, true), f.b.head && picture(f.b.head, true, false), f.b.headn && picture(f.b.headn, false, false)])
  const ids = new THREE.DataTexture(f.a.ids, f.idSize, f.a.ids.length / f.idSize, THREE.RedFormat)
  ids.wrapS = ids.wrapT = THREE.RepeatWrapping; ids.unpackAlignment = 1; ids.needsUpdate = true
  return { id, look: f.look, bones: f.bones, geo: geometry(f.a), cloth: clothOf(f), few: f.a.idx2 ? new THREE.BufferAttribute(f.a.idx2, 1) : null, map, ids, head: head && headn ? [head, headn] : null }
})

// Coats and jackets were cut wide enough to go over the sleeves of the body. They replace those sleeves, so their arms are taken in to
// about the thickness of what they replace: towards the line of the arm, nothing at the collar, most from the shoulder to the elbow.
const SLEEVES = /^(jacket|coat|shirt)$/
const ARM = { '09': [0.2, 0.86], 11: [0.196, 0.8], 13: [0.2025, 0.78], 15: [0.197, 0.8] } // shoulder joint from the middle, share kept; the women's sleeves are right
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function slim(P, arm) {
  if (!arm) return
  const [x0, k] = arm, up = [], axis = [0, 0]
  for (let i = 0; i < P.length; i += 3) { const ax = Math.abs(P[i]); if (ax > x0 + 0.08 && ax < x0 + 0.2) up.push(i) }
  for (const c of [1, 2]) { let lo = 9, hi = -9; for (const i of up) { lo = Math.min(lo, P[i + c]); hi = Math.max(hi, P[i + c]) } axis[c - 1] = (lo + hi) / 2 }
  for (let i = 0; i < P.length; i += 3) {
    const ax = Math.abs(P[i]), s = 1 - (1 - k) * step(x0 - 0.075, x0 + 0.035, ax) * (1 - 0.45 * step(x0 + 0.24, x0 + 0.5, ax))
    if (s === 1 || P[i + 1] < axis[0] - 0.2) continue
    P[i + 1] = axis[0] + (P[i + 1] - axis[0]) * s; P[i + 2] = axis[1] + (P[i + 2] - axis[1]) * s
  }
}

export const loadGarment = (id, name) => once(id + '-' + name, (f) => {
  const idx = f.a.idx
  f.a.idx = null
  if (SLEEVES.test(name)) slim(f.a.pos, ARM[id])
  return { id, name, meta: { zc: f.zc, lo: f.lo }, geo: geometry(f.a), lists: lighter(f, idx), cloth: clothOf(f) }
})

let clips = null
// the first set is what everybody does all day; the second follows on its own
export function loadClips() {
  clips ??= readPack('people/clips.nvp').then((f) => { const c = new Clips(); c.add(f); setTimeout(() => readPack('people/clips2.nvp').then((g) => c.add(g)).catch(() => {}), 4000); return c })
  clips.catch(() => { clips = null })
  return clips
}
