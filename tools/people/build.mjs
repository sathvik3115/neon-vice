// Turns the people library (~/Downloads/neon-vice-chars) into public/people/*.nvp.
//   node tools/people/build.mjs [ids|all] [body,low,garments,clips]
// NN.nvp: the full person. NN-low.nvp: light body and small pictures. NN-coat.nvp ...: one garment. clips.nvp, clips2.nvp: motions.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptSimplifier } from 'meshoptimizer'
import { pack } from './nvp.mjs'
import { steady } from './motion.mjs'

await MeshoptSimplifier.ready

const SRC = process.env.PEOPLE || path.join(os.homedir(), 'Downloads/neon-vice-chars'), OUT = new URL('../../public/people/', import.meta.url).pathname
const SRC2 = process.env.NPCS || path.join(os.homedir(), 'Downloads/neon-vice-npcs'), SIMPLE = ['01', '02', '03', '05', '10', '12', '16', '18', '19', '20'] // tools/people/npc.py
const ids = !process.argv[2] || process.argv[2] === 'all' ? ['04', '09', '11', '13', '15', '06', '07', '08', '14', '17', ...SIMPLE] : process.argv[2] === 'none' ? [] : process.argv[2].split(','), what = (process.argv[3] || 'body,low,far,garments,clips,retro,crowd').split(',')
fs.mkdirSync(OUT, { recursive: true })
// what somebody wears somewhere: the outfits of the library, players and cast, and what wear.js makes of a look (HAS there)
const GARMENTS = { '04': 'coat puffer', '09': 'coat puffer', 11: 'coat jacket shirt', 13: 'coat jacket shirt', 15: 'jacket puffer shirt', '06': 'coat midi mini', '07': 'jacket maxi midi mini shirt', '08': 'coat jacket midi mini shirt', 14: 'midi mini', 17: 'coat maxi midi mini shirt' }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), kb = (b) => (b.length / 1000).toFixed(0) + ' kB', json = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f)))
const put = (name, buf) => { fs.writeFileSync(OUT + name, buf); console.log(name.padEnd(18), kb(buf)) }

async function body(file) {
  const doc = await io.read(file), root = doc.getRoot(), prim = root.listMeshes()[0].listPrimitives()[0], skin = root.listSkins()[0]
  const get = (s) => { const a = prim.getAttribute(s), n = a.getCount(), c = a.getElementSize(), out = new Float32Array(n * c), e = []; for (let i = 0; i < n; i++) { a.getElement(i, e); out.set(e, i * c) } return out }
  const pos = get('POSITION'), nor = get('NORMAL'), uv = get('TEXCOORD_0'), j = get('JOINTS_0'), w = get('WEIGHTS_0'), n = pos.length / 3
  const N = Int8Array.from(nor, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), W = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { // whole numbers that add up to 255
    let s = 0; for (let k = 0; k < 4; k++) s += w[i * 4 + k]
    let left = 255, big = 0; for (let k = 0; k < 4; k++) { const v = Math.round(w[i * 4 + k] / s * 255); W[i * 4 + k] = v; left -= v; if (v > W[i * 4 + big]) big = k } W[i * 4 + big] += left
  }
  const bones = skin.listJoints().map((b) => ({ n: b.getName(), t: b.getTranslation().map((v) => +v.toFixed(6)), p: -1 }))
  skin.listJoints().forEach((b, i) => { for (const c of b.listChildren()) { const k = skin.listJoints().indexOf(c); if (k >= 0) bones[k].p = i } })
  return { doc, bones, tex: root.listTextures()[0].getImage(), arrays: { pos: [pos, 3, 'f16'], nor: [facing(N, pos, prim.getIndices().getArray()), 3, 'i8'], uv: [uv, 2, 'f16'], j: [Uint8Array.from(j), 4, 'u8'], w: [W, 4, 'u8'], idx: [Uint32Array.from(prim.getIndices().getArray()), 3, n > 65535 ? 'u32' : 'u16'] } }
}
// a picture (or map) with everything outside its pieces painted like the nearest piece, so that a straightened seam shows no foreign colour.
// All the way: at a seam the card may take a very coarse version of the picture, and a white background shows there as white specks.
function padded(data, w, h, c, A, reach = 1e4) {
  const on = new Uint8Array(w * h), uv = A.uv[0], I = A.idx[0]
  for (let t = 0; t < I.length; t += 3) {
    const p = [0, 1, 2].map((k) => { const u = uv[I[t + k] * 2], v = uv[I[t + k] * 2 + 1]; return [(u - Math.floor(u)) * w - 0.5, (v - Math.floor(v)) * h - 0.5] }), [a, b, d] = p, D = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1])
    if (Math.abs(D) < 1e-9) continue
    const x0 = Math.floor(Math.min(a[0], b[0], d[0])), x1 = Math.ceil(Math.max(a[0], b[0], d[0])), y0 = Math.floor(Math.min(a[1], b[1], d[1])), y1 = Math.ceil(Math.max(a[1], b[1], d[1]))
    if (x1 - x0 > w / 2 || y1 - y0 > h / 2) continue
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
      const i = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / D, j = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / D
      if (i > -0.05 && j > -0.05 && i + j < 1.05) on[y * w + x] = 1
    }
  }
  let edge = []
  for (let i = 0; i < w * h; i++) if (on[i]) edge.push(i)
  for (let r = 0; r < reach && edge.length; r++) { const next = []; for (const i of edge) { const x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, o = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || on[o]) continue; on[o] = 1; for (let k = 0; k < c; k++) data[o * c + k] = data[i * c + k]; next.push(o) } } edge = next }
  return data
}
async function paddedPicture(file, size, A, quality) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true }), s = sharp(padded(data, info.width, info.height, 3, A), { raw: { width: info.width, height: info.height, channels: 3 } })
  return (size ? s.resize(size, size, { fit: 'fill' }) : s).webp({ quality, effort: 6 }).toBuffer()
}
// a corner without a direction, or facing away from its own triangles, turns into a black block with a glow: it takes theirs, or up
function facing(nor, pos, idx) {
  const n = pos.length / 3, sum = new Float32Array(pos.length); let bad = 0
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const o of [a, b, c]) for (let k = 0; k < 3; k++) sum[o + k] += f[k] }
  for (let i = 0; i < n; i++) { const o = i * 3; const l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]), with_ = (nor[o] * sum[o] + nor[o + 1] * sum[o + 1] + nor[o + 2] * sum[o + 2]) / (l * 127 || 1); if (Math.hypot(nor[o], nor[o + 1], nor[o + 2]) > 60 && with_ > -0.1) continue; bad++; for (let k = 0; k < 3; k++) nor[o + k] = l > 1e-12 ? Math.round(sum[o + k] / l * 127) : k === 1 ? 127 : 0 }
  if (bad) console.log('      corners without a direction:', bad)
  return nor
}
// cloth data as number streams
function cloth(c, A, meta) {
  const m = { caps: c.caps.map((k) => ({ a: k.a, b: k.b, r: k.r, k: k.k })), riders: c.riders, follow: !!c.follow }
  const f = (k, d, n = 1) => { if (d?.length) A['c_' + k] = [Float32Array.from(d), n, 'f16'] }, u = (k, d, n = 1) => { if (d?.length) A['c_' + k] = [Uint16Array.from(d), n, 'u16'] }
  f('d', c.d); u('k', c.k); u('rep', c.rep); u('tri', c.tri, 3); u('e', c.e, 2); f('el', c.el); u('b', c.b, 2); f('bl', c.bl); u('rv', c.rv); u('rs', c.rs, c.rw ? 4 : 1); if (c.rw) A.c_rw = [Uint8Array.from(c.rw, (v) => Math.round(v * 255)), 4, 'u8']
  c.caps.forEach((k, i) => { if (k.s) A['c_s' + i] = [Uint8Array.from(k.s, (v) => Math.round(Math.min(1, v) * 255)), 1, 'u8'] })
  if (c.follow) { f('fs', c.follow.s); f('fk', c.follow.k); f('fg', c.follow.g) }
  meta.cloth = m
}
const idMap = async (file, wide) => { // one byte a texel, the commonest of the texels it covers
  const { data, info } = await sharp(file).extractChannel(0).raw().toBuffer({ resolveWithObject: true }), k = info.width / wide, high = info.height / k, out = new Uint8Array(wide * high)
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) { const c = new Map(); let best = 0, m = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const v = data[(y * k + j) * info.width + x * k + i], q = (c.get(v) || 0) + 1; c.set(v, q); if (q > m) { m = q; best = v } } out[y * wide + x] = best }
  return out
}

// 06: the light shirt in the picture is a little wider than its part of the map, and its rim became a white line along the coat
async function mended(id, I, wide, tex) {
  if (id !== '06') return I
  const high = I.length / wide, L = await sharp(tex).resize(wide, high, { fit: 'fill' }).greyscale().raw().toBuffer(), at = I.slice(), r = Math.round(wide / 60)
  for (let y = 0; y < high; y++) for (let x = r; x < wide - r; x++) { const i = y * wide + x; if (at[i] !== 60 || L[i] < 92) continue; for (let d = -r; d <= r; d++) if (at[i + d] === 80) { I[i] = 80; break } }
  return I
}

if (what.includes('clips')) {
  const all = json('clips/motions.json'), bin = fs.readFileSync(path.join(SRC, 'clips/motions.bin')), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)
  const FIRST = ['idle', 'idle_m', 'idle_f', 'idle_shift', 'walk', 'walk_f', 'walk_swag', 'stride', 'jog', 'run', 'run_f', 'sprint', 'walk_back', 'strafe_l', 'strafe_r', 'crouch_idle', 'crouch_walk', 'pistol_idle', 'rifle_idle']
  const NOT = ['stress', 'sneak', 'walk_b'] // a test set, and two that others do better
  for (const [name, list] of [['clips.nvp', FIRST], ['clips2.nvp', Object.keys(all).filter((k) => !FIRST.includes(k) && !NOT.includes(k))]]) {
    const meta = { clips: {} }, A = {}
    for (const k of list) {
      const c = all[k], hip = new Float32Array(ab, c.at, c.n * 3), q = new Int16Array(ab.slice(c.at + c.n * 12, c.at + c.n * 12 + c.bones.length * c.n * 8)), rows = new Int16Array(q.length)
      // frame by frame, the same sign all through so that steps stay small
      for (let b = 0; b < c.bones.length; b++) for (let i = 0; i < c.n; i++) { let s = 1; if (i) { let d = 0; for (let e = 0; e < 4; e++) d += rows[((i - 1) * c.bones.length + b) * 4 + e] * q[(b * c.n + i) * 4 + e]; if (d < 0) s = -1 } for (let e = 0; e < 4; e++) rows[(i * c.bones.length + b) * 4 + e] = s * q[(b * c.n + i) * 4 + e] }
      const m = steady(k, c, hip, rows); if (m.note) console.log(k + ': ' + m.note)
      meta.clips[k] = { n: c.n, fps: c.fps, speed: +(m.speed || c.speed).toFixed(3), loop: !!c.loop, bones: m.bones, still: Object.fromEntries(Object.entries(m.still || c.still).map(([b, v]) => [b, v.map((x) => +x.toFixed(4))])) }
      A['p_' + k] = [m.hip, 3, 'f16']; A['q_' + k] = [m.rows.map((v) => v >> 3), m.bones.length * 4, 'i16'] // 12 bits are plenty
    }
    put(name, pack(meta, A))
  }
}
// everybody at a distance, made by crowd.py
if (what.includes('crowd')) {
  const F = path.join(SRC2, 'crowd/crowd'), m = JSON.parse(fs.readFileSync(F + '.json')), raw = fs.readFileSync(F + '.bin'), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), n = m.corners * m.who.length
  let o = 0; const take = (T, k) => { const v = new T(ab.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return v }
  const pos = take(Float32Array, n * 3), nor = take(Int8Array, n * 3), col = take(Uint8Array, n * 3), ids = take(Uint8Array, n), j = take(Uint8Array, n * 2), w = take(Uint8Array, n)
  put('crowd.nvp', pack({ corners: m.corners, who: m.who, med: m.med, rest: m.rest }, { pos: [pos.map((v) => Math.round(v * 300) / 300), 3, 'f16'], nor: [nor.map((v) => Math.round(v / 8) * 8), 3, 'i8'], col: [col.map((v) => v & 0xf8), 3, 'u8'], ids: [ids, 1, 'u8'], j: [j, 2, 'u8'], w: [w.map((v) => v & 0xe0), 1, 'u8'] }))
}
// the Retro people, made by retro.py: one weight, their own colours
if (what.includes('retro')) {
  const dir = path.join(SRC2, 'retro'), BAD = new Set([7, 9, 16, 33, 46]), list = []
  for (const f of fs.readdirSync(dir).filter((f) => /^r\d+\.json$/.test(f)).sort()) {
    const id = f.slice(0, 4), m = JSON.parse(fs.readFileSync(path.join(dir, f))), { n, t } = m, raw = fs.readFileSync(path.join(dir, id + '.bin')), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
    if (BAD.has(+id.slice(1))) continue
    let o = 0; const take = (T, k) => { const v = new T(ab.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return v }
    const pos = take(Float32Array, n * 3), nor = take(Float32Array, n * 3), uv = take(Float32Array, n * 2), j = take(Uint8Array, n * 4), w = take(Float32Array, n * 4), idx = take(Uint32Array, t * 3), W = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) { let left = 255; for (let k = 1; k < 4; k++) left -= W[i * 4 + k] = Math.round(w[i * 4 + k] * 255); W[i * 4] = left }
    put(id + '.nvp', pack({ id, look: { id, head: m.head, eye: [-0.032, 0.032, m.head * 0.93], fz: 0.1, med: new Array(9).fill(0.2) }, bones: m.bones, idSize: 1 }, { pos: [pos, 3, 'f16'], nor: [facing(Int8Array.from(nor, (v) => Math.round((v || 0) * 127)), pos, idx), 3, 'i8'], uv: [uv, 2, 'f16'], j: [j, 4, 'u8'], w: [W, 4, 'u8'], idx: [idx, 3, 'u16'], ids: [new Uint8Array(1), 1, 'u8'] }, { map: await sharp(path.join(dir, id + '.png')).webp({ quality: 72, effort: 6 }).toBuffer() }))
    list.push(`${id} ${m.name}`)
  }
  console.log(list.join(', '))
}
for (const id of ids) {
  if (what.includes('far')) { // made by far_blender.py and far.py
    const F = path.join(SRC2, 'far', id), { n, t } = JSON.parse(fs.readFileSync(F + '.json')), raw = fs.readFileSync(F + '.bin'), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
    let o = 0; const take = (T, k) => { const v = new T(ab.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return v }
    const pos = take(Float32Array, n * 3), nor = take(Float32Array, n * 3), uv = take(Float32Array, n * 2), j = take(Uint8Array, n * 4), w = take(Float32Array, n * 4), idx = take(Uint32Array, t * 3), W = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) { let left = 255; for (let k = 1; k < 4; k++) left -= W[i * 4 + k] = Math.round(w[i * 4 + k] * 255); W[i * 4] = left }
    const simple = SIMPLE.includes(id), b = await body(simple ? path.join(SRC2, `rig/nv${id}.glb`) : path.join(SRC, `game0/nv${id}.glb`)), look = simple ? JSON.parse(fs.readFileSync(path.join(SRC2, `paint/nv${id}.json`))) : json(`looks/nv${id}.json`)
    put(`${id}-far.nvp`, pack({ id, look, bones: b.bones, idSize: 512 }, { pos: [pos, 3, 'f16'], nor: [facing(Int8Array.from(nor, (v) => Math.round((v || 0) * 127)), pos, idx), 3, 'i8'], uv: [uv, 2, 'f16'], j: [j, 4, 'u8'], w: [W, 4, 'u8'], idx: [idx, 3, 'u16'], ids: [await idMap(F + '_id.png', 512), 512, 'u8'] }, { map: await paddedPicture(F + '.png', null, { uv: [uv], idx: [idx] }, 76) }))
  }
  if (SIMPLE.includes(id)) { // one weight only, close or not
    if (!what.includes('low')) continue
    const P = path.join(SRC2, 'paint/nv' + id), look = JSON.parse(fs.readFileSync(P + '.json')), b = await body(path.join(SRC2, `rig/nv${id}.glb`)), A = b.arrays, full = A.idx[0], n = A.pos[0].length / 3
    if (full.length / 3 > 7500 && id !== '10' && id !== '12') { // pictures in hundreds of scraps do not survive it
      const at = new Float32Array(n * 5); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) at[i * 5 + k] = A.nor[0][i * 3 + k] / 127; at[i * 5 + 3] = A.uv[0][i * 2]; at[i * 5 + 4] = A.uv[0][i * 2 + 1] } A.idx[0] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(full), new Float32Array(A.pos[0]), 3, at, 5, [0.35, 0.35, 0.35, 0.5, 0.5], new Uint8Array(n), 7000 * 3, 0.03, [])[0] }
    const I = await idMap(P + '_id.png', 512); A.ids = [padded(I, 512, I.length / 512, 1, A), 512, 'u8']
    console.log('   ', id, full.length / 3, '->', A.idx[0].length / 3)
    put(`${id}-low.nvp`, pack({ id, look, bones: b.bones, idSize: 512 }, A, { map: await paddedPicture(P + '.png', 1024, A, 80) }))
    continue
  }
  const has = (f) => fs.existsSync(path.join(SRC, f)), look = json(`looks/nv${id}.json`), T = path.join(SRC, `looks/nv${id}`)
  if (what.includes('body')) {
    const b = await body(path.join(SRC, `game/nv${id}.glb`)), meta = { id, look, bones: b.bones, idSize: 1024 }, A = b.arrays
    if (has(`cloth/nv${id}.json`)) cloth(json(`cloth/nv${id}.json`), A, meta)
    // for play: the same corners, fewer of them. Heads keep more, that is where people look.
    const full = A.idx[0], n = A.pos[0].length / 3, at = new Float32Array(n * 5), lock = new Uint8Array(n), neck = look.eye[2] - 0.13
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) at[i * 5 + k] = A.nor[0][i * 3 + k] / 127; at[i * 5 + 3] = A.uv[0][i * 2]; at[i * 5 + 4] = A.uv[0][i * 2 + 1] }
    const P = new Float32Array(A.pos[0]); for (let i = 0; i < n; i++) if (P[i * 3 + 1] > neck && Math.abs(P[i * 3]) < 0.16) for (let k = 0; k < 3; k++) P[i * 3 + k] = P[i * 3 + k] * 2.2 - (k === 1 ? neck * 1.2 : 0)
    const [few, err] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(full), P, 3, at, 5, [0.35, 0.35, 0.35, 0.6, 0.6], lock, Math.round(full.length * 0.3 / 3) * 3, 0.02, [])
    A.idx2 = [few, 3, A.idx[2]]; console.log('   ', id, full.length / 3, '->', few.length / 3, 'error', err.toFixed(4))
    const I = await mended(id, await idMap(T + '_id.png', 1024), 1024, b.tex); A.ids = [padded(I, 1024, I.length / 1024, 1, A), 1024, 'u8']
    const blobs = { map: await paddedPicture(b.tex, 1024, A, 80) }
    if (look.cyl) { blobs.head = await sharp(T + '_head.jpg').webp({ quality: 78, effort: 6 }).toBuffer(); blobs.headn = await sharp(T + '_headn.jpg').resize(1024, 512).webp({ quality: 82, effort: 6 }).toBuffer() }
    put(`${id}.nvp`, pack(meta, A, blobs))
  }
  if (what.includes('low')) {
    const b = await body(path.join(SRC, `game0/nv${id}.glb`)), meta = { id, look, bones: b.bones, idSize: 512 }, A = b.arrays
    const I = await mended(id, await idMap(T + '_id.png', 512), 512, b.tex); A.ids = [padded(I, 512, I.length / 512, 1, A), 512, 'u8']
    put(`${id}-low.nvp`, pack(meta, A, { map: await paddedPicture(b.tex, 512, A, 78) }))
  }
  if (what.includes('garments') && has(`garments/nv${id}.json`)) {
    const all = json(`garments/nv${id}.json`), bin = fs.readFileSync(path.join(SRC, `garments/nv${id}.bin`)), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)
    for (const [name, d] of Object.entries(all)) {
      if (!GARMENTS[id].includes(name)) { fs.rmSync(`${OUT}${id}-${name}.nvp`, { force: true }); continue }
      let idx = new Uint16Array(ab.slice(d.i, d.i + d.t * 6)), n = d.n, o = d.o, lv = d.lv
      while (lv > 1) { // corner points come first: the coarser surface is a shorter list (see lighter() in garment.js)
        const T3 = idx.slice(0, o * 3), rest = idx.slice(o * 3), m = T3.length / 12, lo = (t) => Math.min(T3[t * 3], T3[t * 3 + 1], T3[t * 3 + 2]), rev = T3[2] === lo(0), N = new Uint16Array(m * 3); let top = 0
        for (let t = 0; t < m; t++) { const a = lo(t), b = lo(t + m), c = lo(t + 2 * m); N[t * 3] = rev ? c : a; N[t * 3 + 1] = b; N[t * 3 + 2] = rev ? a : c; top = Math.max(top, a, b, c) }
        void rest; idx = N; n = top + 1; o = m; lv--
      }
      const F = (at, c) => new Float32Array(ab.slice(at, at + n * c * 4)), meta = { id, name, lv, o, zc: d.zc, lo: d.lo }, S = new Int8Array(ab.slice(d.nr, d.nr + n * 4)), nor = new Int8Array(n * 3)
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 3 + k] = S[i * 4 + k]
      const A = { pos: [F(d.p, 3), 3, 'f16'], nor: [nor, 3, 'i8'], uv: [F(d.uv, 2), 2, 'f16'], j: [new Uint8Array(ab.slice(d.j, d.j + n * 4)), 4, 'u8'], w: [new Uint8Array(ab.slice(d.w, d.w + n * 4)), 4, 'u8'], idx: [idx, 3, 'u16'] }
      if (d.cloth) { const c = d.cloth, keep = c.rv.findIndex((v) => v >= n), k = keep < 0 ? c.rv.length : keep; cloth({ ...c, rv: c.rv.slice(0, k), rs: c.rs.slice(0, k * (c.rw ? 4 : 1)), rw: c.rw?.slice(0, k * 4) }, A, meta) }
      put(`${id}-${name}.nvp`, pack(meta, A))
    }
  }
}
