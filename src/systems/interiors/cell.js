// Loads and draws one interior built by tools/interiors: a single mesh with baked light in four parts (lamps, daylight,
// groups a and b), a shader that mixes them, and up to 40 moving parts posed by a matrix array.
import * as THREE from 'three'
import { fetchAsset } from '../../core/assets.js'

export const PARTS = 41
let kit = null
const files = new Map()

const inflate = async (buf) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
const b64 = (s) => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a }
async function picture(url) { const blob = await fetchAsset(url, { as: 'blob' }); return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) }

// the pictures of the pack furniture a room uses, as one texture array; a missing picture stays grey
const PACK = 512
async function loadPack(names, base, v, aniso) {
  const data = new Uint8Array(PACK * PACK * 4 * names.length).fill(160), cv = document.createElement('canvas'); cv.width = cv.height = PACK
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  for (let i = 0; i < names.length; i++) {
    try {
      const img = await picture(`${base}furn/${names[i]}.webp?v=${v}`)
      ctx.clearRect(0, 0, PACK, PACK); ctx.setTransform(1, 0, 0, -1, 0, PACK); ctx.drawImage(img, 0, 0, PACK, PACK); ctx.setTransform(1, 0, 0, 1, 0, 0)
      data.set(ctx.getImageData(0, 0, PACK, PACK).data, i * PACK * PACK * 4); img.close()
    } catch (e) { console.warn('[interiors] no picture', names[i]) }
    await new Promise(r => setTimeout(r, 0))
  }
  return packTexture(data, names.length, PACK, aniso)
}
function packTexture(data, n, size, aniso = 1) {
  const tex = new THREE.DataArrayTexture(data, size, size, n)
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = aniso; tex.needsUpdate = true
  return tex   // the pixels stay: after a lost graphics context they are sent again (they go with forget())
}
let blank = null
const noPack = () => blank ||= packTexture(new Uint8Array([160, 160, 160, 255]), 1, 1)

// the surfaces every interior shares, as one texture array
export function loadKit(base = 'interiors/', aniso = 4) {
  return kit ||= (async () => {
    const info = await fetchAsset(base + 'kit.json', { as: 'json', cache: 'no-cache' }), img = await picture(`${base}kit.webp?v=${info.v}`)
    const S = info.px, n = info.cols * info.rows, data = new Uint8Array(S * S * 4 * n), cv = document.createElement('canvas'); cv.width = S; cv.height = S
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    for (let i = 0; i < n; i++) { // two pixels are cut off each side: compression smears the neighbouring picture into them
      ctx.clearRect(0, 0, S, S); ctx.setTransform(1, 0, 0, -1, 0, S); ctx.drawImage(img, i % info.cols * S + 2, Math.floor(i / info.cols) * S + 2, S - 4, S - 4, 0, 0, S, S); ctx.setTransform(1, 0, 0, 1, 0, 0)
      data.set(ctx.getImageData(0, 0, S, S).data, i * S * S * 4)
      if (i % 12 === 11) await new Promise(r => setTimeout(r, 0))
    }
    img.close()
    const tex = new THREE.DataArrayTexture(data, S, S, n)
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = aniso; tex.needsUpdate = true
    tex.onUpdate = () => { tex.image.data = null }
    return { info, tex, base }
  })().catch((e) => { kit = null; throw e })
}

// file of one type, kept while anybody uses it
export function loadType(type, base = 'interiors/') {
  if (files.has(type)) return files.get(type)
  const p = (async () => {
    const k = await loadKit(base)
    const [raw, light] = await Promise.all([fetchAsset(`${base}${type}.bin?v=${k.info.v}`, { as: 'arrayBuffer' }).then(inflate), picture(`${base}${type}.webp?v=${k.info.v}`)])
    const len = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))), o = 4 + len
    for (const q of [...head.probes]) q.d = b64(q.d)
    for (const q of head.walk) q.g = b64(q.g)
    const pack = head.tex ? await loadPack(head.tex, base, k.info.v, k.tex.anisotropy) : null
    return { head, pack, verts: new Uint8Array(raw, o, head.verts * 24), index: new Uint32Array(raw.slice(o + head.verts * 24, o + head.verts * 24 + (head.solid + head.cut) * 4)), floor: new Uint32Array(raw.slice(o + head.verts * 24 + (head.solid + head.cut) * 4)), light }
  })().catch((e) => { files.delete(type); throw e })
  files.set(type, p)
  return p
}
export function dropKit() { const k = kit; kit = null; k?.then((v) => v.tex.dispose()).catch(() => {}) }
export function forget(type) { const p = files.get(type); files.delete(type); p?.then((f) => { f.light.close?.(); f.pack?.dispose() }).catch(() => {}) }

const VERT = `
#include <common>
attribute vec2 iid; attribute vec2 iuv; attribute vec2 ilm; attribute vec4 itint; attribute vec2 iglow; attribute vec4 ivl; attribute vec2 ivl2;
uniform mat4 uPart[ ${PARTS} ]; uniform vec3 uPaint;
varying vec2 vUv; varying vec2 vLm; varying vec4 vTint; varying vec3 vP; varying vec2 vGlow; flat varying float vLayer;
varying vec3 vVa; varying vec3 vVb; flat varying float vVert;
void main() {
  vec4 p = uPart[ int( iid.x + 0.5 ) ] * vec4( position * 0.001, 1.0 );
  float f = iglow.y, paint = step( 15.5, f ); f -= paint * 16.0; vVert = step( 7.5, f ); f -= vVert * 8.0;
  vUv = iid.y > 127.5 ? iuv / mix( 1024.0, 4096.0, vVert ) : iuv / 512.0; vLm = ilm; vTint = vec4( mix( itint.rgb, itint.rgb * uPaint, paint ), itint.a ); vGlow = vec2( iglow.x / 32.0, f ); vLayer = iid.y; vP = p.xyz;
  vVa = ivl.rgb; vVb = vec3( ivl.a, ivl2 );
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`
const FRAG = `
precision highp sampler2DArray;
#include <common>
uniform sampler2DArray uKit; uniform sampler2DArray uPack; uniform sampler2D uLight; uniform vec3 uMain, uDay, uA, uB, uEye; uniform float uNight, uTv, uTime, uDayTile, uNightTile;
uniform vec4 uGleam[ 10 ]; uniform vec3 uGleamC[ 10 ];
varying vec2 vUv; varying vec2 vLm; varying vec4 vTint; varying vec3 vP; varying vec2 vGlow; flat varying float vLayer;
varying vec3 vVa; varying vec3 vVb; flat varying float vVert;
void main() {
  float L = floor( vLayer + 0.5 );
  vec2 dx = dFdx( vUv ), dy = dFdy( vUv );
  vec4 t = L > 127.5 ? textureGrad( uPack, vec3( vUv, L - 128.0 ), dx, dy ) : textureGrad( uKit, vec3( vUv, L ), dx, dy );
  #ifdef CUT
  if ( t.a < 0.5 ) discard;
  #endif
  vec3 tint = vTint.rgb * vTint.rgb * ( 0.4 * vTint.rgb + 0.6 ), base = t.rgb * tint;
  vec3 a = vVa, b = vVb;
  if ( vVert < 0.5 ) { a = texture2D( uLight, vec2( vLm.x, vLm.y * 0.5 ) ).rgb; b = texture2D( uLight, vec2( vLm.x, vLm.y * 0.5 + 0.5 ) ).rgb; }
  a *= a * 4.0; b *= b * 4.0;
  vec3 light = a * uMain + b.r * uDay + b.g * uA + b.b * uB;
  vec3 col = base * light;
  if ( L == uDayTile ) col *= 0.06; else if ( vGlow.x > 0.5 && vGlow.y > 0.5 ) col *= 0.12;
  if ( vTint.a > 0.08 ) {
    // polish: lamps mirror as soft spots, and the room brightens at a flat angle
    vec3 n = normalize( cross( dFdx( vP ), dFdy( vP ) ) ), v = normalize( uEye - vP ); if ( dot( n, v ) < 0.0 ) n = -n;
    float f = 0.03 + 0.6 * pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 5.0 ); vec3 r = reflect( -v, n ), s = vec3( 0.0 );
    for ( int i = 0; i < 10; i ++ ) { vec3 d = uGleam[ i ].xyz - vP; float q = max( 0.0, dot( normalize( d ), r ) ); q *= q; q *= q; q *= q; s += uGleamC[ i ] * ( q * q * q * q * 1.8 + q * 0.06 ) * uGleam[ i ].w; }
    col += ( s + light * 0.22 ) * f * vTint.a * 1.5 * ( 0.35 + 0.65 * t.g );
  }
  if ( vGlow.x > 0.0 ) {
    float g = mod( vGlow.y, 4.0 ); vec3 k = g < 0.5 ? min( uMain, vec3( 1.0 ) ) : g < 1.5 ? uDay : g < 2.5 ? uA : uB;
    if ( vGlow.y > 3.5 ) k = vec3( uTv ) * ( 0.8 + 0.2 * sin( uTime * 23.0 ) * sin( uTime * 7.3 ) );
    if ( L == uDayTile ) { vec3 dark = texture( uKit, vec3( vUv, uNightTile ) ).rgb; col += ( t.rgb * uDay * 0.3 + dark * uNight * 0.9 ) * vGlow.x; }
    else col += t.rgb * tint * k * vGlow.x;
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
const paintOf = (list, seed) => { const c = list?.length ? list[hashOf(seed + 'paint') % list.length] : 0xffffff; return new THREE.Vector3((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255) }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _s = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1)

export class Cell {
  // seed: picks this door's colour for the walls marked as paint
  constructor(file, kit, seed = '') {
    const h = this.head = file.head
    const lt = new THREE.Texture(file.light); lt.flipY = false; lt.generateMipmaps = false; lt.minFilter = lt.magFilter = THREE.LinearFilter; lt.needsUpdate = true
    this.lightTex = lt
    const buf = new THREE.InterleavedBuffer(new Int16Array(file.verts.slice().buffer), 12), u8 = new THREE.InterleavedBuffer(new Uint8Array(file.verts.slice().buffer), 24), u16 = new THREE.InterleavedBuffer(new Uint16Array(file.verts.slice().buffer), 12)
    const g = this.geometry = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0, false)); g.setAttribute('iuv', new THREE.InterleavedBufferAttribute(buf, 2, 4, false)); g.setAttribute('ilm', new THREE.InterleavedBufferAttribute(u16, 2, 6, true))
    g.setAttribute('iid', new THREE.InterleavedBufferAttribute(u8, 2, 6, false)); g.setAttribute('itint', new THREE.InterleavedBufferAttribute(u8, 4, 16, true)); g.setAttribute('iglow', new THREE.InterleavedBufferAttribute(u8, 2, 20, false)); g.setAttribute('ivl', new THREE.InterleavedBufferAttribute(u8, 4, 12, true)); g.setAttribute('ivl2', new THREE.InterleavedBufferAttribute(u8, 2, 22, true))
    g.setIndex(new THREE.BufferAttribute(file.index, 1)); g.addGroup(0, h.solid, 0); if (h.cut) g.addGroup(h.solid, h.cut, 1)
    const v3 = (r = 1, q = r, b = r) => ({ value: new THREE.Vector3(r, q, b) })
    this.pose = Array.from({ length: PARTS }, () => new THREE.Matrix4())
    const u = this.u = { uPart: { value: this.pose }, uPaint: { value: paintOf(h.paints, seed) }, uKit: { value: kit.tex }, uPack: { value: file.pack || noPack() }, uLight: { value: lt }, uMain: v3(), uDay: v3(), uA: v3(0), uB: v3(0), uEye: v3(), uNight: { value: 0 }, uTv: { value: 1 }, uTime: { value: 0 }, uDayTile: { value: kit.info.day }, uNightTile: { value: kit.info.night },
      uGleam: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uGleamC: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) } }
    const mk = (cut) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: cut ? THREE.DoubleSide : THREE.DoubleSide, defines: cut ? { CUT: 1 } : {} })
    this.mesh = new THREE.Mesh(g, [mk(false), mk(true)]); this.mesh.frustumCulled = false
    this.group = new THREE.Group(); this.group.add(this.mesh)
    // the floor again, only to catch the shadows of people
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', this._metres(file, h.verts)); fg.setIndex(new THREE.BufferAttribute(file.floor, 1)); fg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(h.verts * 3).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3))
    this.shade = new THREE.Mesh(fg, new THREE.ShadowMaterial({ opacity: 0.42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.shade.receiveShadow = true; this.shade.frustumCulled = false; this.shade.renderOrder = 1
    this.group.add(this.shade)
    this.open = new Float32Array(PARTS)
    this.belts = h.parts.filter(p => p.kind === 'belt')
    this._gleam = new THREE.Vector3(1e9, 0, 0)
  }

  _metres(file, n) { const p = new Float32Array(n * 3), s = new DataView(file.verts.buffer, file.verts.byteOffset); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) p[i * 3 + c] = s.getInt16(i * 24 + c * 2, true) * 0.001; return new THREE.BufferAttribute(p, 3) }

  // part i, k from 0 (as built) to 1 (fully open)
  setPart(i, k) {
    const d = this.head.parts[i - 1], o = this.pose[i]
    this.open[i] = k
    if (d.slide) o.makeTranslation(d.slide[0] * k, d.slide[1] * k, d.slide[2] * k)
    else { _q.setFromAxisAngle(_a.fromArray(d.axis), d.angle * k); o.compose(_s.fromArray(d.pivot), _q, _one); o.multiply(_m.makeTranslation(-d.pivot[0], -d.pivot[1], -d.pivot[2])) }
  }

  // light where somebody stands (cell space): out[0..2] lamps, [3] daylight, [4] a, [5] b
  probe(x, y, z, out) {
    let p = this.head.probes[0]
    for (const q of this.head.probes) if (Math.abs(q.y - y) < Math.abs(p.y - y)) p = q
    const fx = Math.max(0, Math.min(p.nx - 1.001, x - p.x0)), fz = Math.max(0, Math.min(p.nz - 1.001, z - p.z0)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j
    for (let k = 0; k < 6; k++) { const o = (j * p.nx + i) * 6 + k, d = p.d, w = p.nx * 6, s = (d[o] * (1 - a) + d[o + 6] * a) * (1 - b) + (d[o + w] * (1 - a) + d[o + w + 6] * a) * b, v = s / 255; out[k] = v * v * 4 }
    return out
  }

  // eye in cell space; the ten nearest lamps shine on polished surfaces
  frame(eye, time) {
    this.u.uEye.value.copy(eye); this.u.uTime.value = time % 1000
    for (const b of this.belts) { const k = time * b.rate; this.setPart(b.id, k - Math.floor(k)) }
    if (this._gleam.distanceToSquared(eye) > 0.6) {
      this._gleam.copy(eye)
      const l = this.head.gleam; this._ord ||= l.map((_, i) => i)
      this._ord.sort((p, q) => this._d(l[p], eye) - this._d(l[q], eye))
      this._near = Math.min(10, l.length)
    }
    const G = this.u.uGleam.value, C = this.u.uGleamC.value, k = [this.u.uMain.value, this.u.uDay.value, this.u.uA.value, this.u.uB.value]
    for (let i = 0; i < 10; i++) { const s = i < this._near ? this.head.gleam[this._ord[i]] : null; if (!s) { G[i].w = 0; continue } const c = k[s[6]]; G[i].set(s[0], s[1], s[2], 1); C[i].set(s[3] * c.x, s[4] * c.y, s[5] * c.z) }
  }
  _d(l, e) { return (l[0] - e.x) ** 2 + (l[1] - e.y) ** 2 + (l[2] - e.z) ** 2 }

  dispose() { this.geometry.dispose(); this.shade.geometry.dispose(); this.shade.material.dispose(); for (const x of this.mesh.material) x.dispose(); this.lightTex.dispose() }
}
