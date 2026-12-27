// The street furniture from the owner's prop packs (tools/props): shapes with colours, and one sheet of pictures for the
// few that need them. Everything else in the street points at a white spot of that sheet, so all of it stays one draw.
// Until the files are in, or if they never come, the models made in code are used.
import * as THREE from 'three'
import { MeshoptDecoder } from 'meshoptimizer'
import { fetchAsset } from '../../core/assets.js'

// The picture is two sheets side by side: props.bin and sheet.webp behind the loading screen, more.bin and more.webp (beach,
// phone, cafe, newspaper box) a few seconds into the game.
const WHITE = [0.4375, 0.125], HALF = 1024
let packs = [], canvas = null

const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1); return c }
export const SHEET = new THREE.Texture()
SHEET.colorSpace = THREE.SRGBColorSpace; SHEET.anisotropy = 4
if (typeof document !== 'undefined') { SHEET.image = blank(); SHEET.needsUpdate = true }

// a model made in code, ready to be drawn with the sheet
export function plain(g) {
  if (!g.attributes.uv) { const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = WHITE[0]; uv[i * 2 + 1] = WHITE[1] } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)) }
  return g
}

// the model of the pack, without shared corners like those of Build; null while there is none
export function packed(id) {
  const pack = packs.find((p) => p.items[id]), m = pack?.items[id]
  if (!m) return null
  const vb = new Uint8Array(m.n * 20), ib = new Uint8Array(m.i * 4), at = ([o, l]) => pack.raw.subarray(pack.base + o, pack.base + o + l)
  MeshoptDecoder.decodeVertexBuffer(vb, m.n, 20, at(m.v)); MeshoptDecoder.decodeIndexBuffer(ib, m.i, 4, at(m.x))
  const d = new DataView(vb.buffer), ix = new Uint32Array(ib.buffer), P = new Float32Array(m.i * 3), N = new Float32Array(m.i * 3), C = new Float32Array(m.i * 3), U = new Float32Array(m.i * 2)
  for (let i = 0; i < m.i; i++) {
    const o = ix[i] * 20
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = d.getInt16(o + k * 2, true) / 8000; N[i * 3 + k] = d.getInt8(o + 8 + k) / 127; C[i * 3 + k] = (d.getUint8(o + 16 + k) / 255) ** 2 }
    U[i * 2] = pack.half * 0.5 + d.getUint16(o + 12, true) / 131070; U[i * 2 + 1] = d.getUint16(o + 14, true) / 65535
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2))
  g.computeBoundingSphere()
  return g
}
export const PACKED = ['hydrant', 'meter', 'bin', 'postbox', 'bollard', 'planter', 'bowl', 'bench', 'crate', 'pallet', 'board', 'busstop', 'dumpster', 'atm', 'cart_hotdog']
export const MORE = ['newsbox', 'lounger', 'parasol', 'guard', 'phone', 'cafe', 'table', 'chair', 'shade']

const users = new Set()
// fn is called with the names of models that have come in, for what was made before; at once for those already there
export function whenPacked(fn) { users.add(fn); for (const p of packs) fn(p.names); return () => users.delete(fn) }

export const loadPack = (version) => load(0, 'props.bin', 'sheet.webp', PACKED, version)
let more = null
export const loadMore = (version) => (more ||= load(1, 'more.bin', 'more.webp', MORE, version).catch((e) => console.warn('[props pack] more', e?.message || e)))

async function load(half, data, sheet, names, version = '') {
  const [bin, pic] = await Promise.all([fetchAsset(`props/${data}?v=${version}`), fetchAsset(`props/${sheet}?v=${version}`, { as: 'blob' })])
  const raw = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  await MeshoptDecoder.ready
  const n = new DataView(raw.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n)))
  const im = new Image(), url = URL.createObjectURL(pic)
  im.src = url
  await im.decode()
  URL.revokeObjectURL(url)
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = HALF * 2; canvas.height = HALF; const x = canvas.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, HALF * 2, HALF) }
  canvas.getContext('2d').drawImage(im, half * HALF, 0, HALF, HALF)
  SHEET.dispose(); SHEET.image = canvas; SHEET.needsUpdate = true
  packs.push({ items: head.items, raw, base: 4 + n, half, names })
  for (const f of users) { try { f(names) } catch (e) { console.warn('[props pack]', e) } }
}
