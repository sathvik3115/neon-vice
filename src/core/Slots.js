// Many kinds of instanced things in one draw: the shapes of all kinds share one geometry, every kind is one item of an
// instanced multi-draw, and where the instances stand comes from a small texture. Used by Instances.js.
import * as THREE from 'three'
import { Arena } from '../world/Batches.js'

const W = 256, HEAD = 256 // texels in a row; floats before the first instance: where each kind starts
const LAYOUT = { position: [Float32Array, 3], normal: [Float32Array, 3], color: [Float32Array, 3], uv: [Float32Array, 2], slot: [Uint8Array, 1] }

const PARS = `#ifdef USE_BATCHING
  uniform highp sampler2D batchingTexture;
  vec4 slotTexel( const in int i ) { return texelFetch( batchingTexture, ivec2( i % ${W}, i / ${W} ), 0 ); }
#endif
`
const MAIN = `void main() {
#ifdef USE_BATCHING
  int kindAt = int( slot + 0.5 ), slotAt = ( int( slotTexel( kindAt / 4 )[ kindAt % 4 ] ) + gl_InstanceID ) * 4 + ${HEAD / 4};
  vec4 slotX = slotTexel( slotAt ), slotY = slotTexel( slotAt + 1 ), slotZ = slotTexel( slotAt + 2 );
  instanceColor = slotTexel( slotAt + 3 ).rgb;
#endif
`
// the usual shader of a material, reading its instances from the texture when it draws a group
export function slotShader(shader) {
  shader.vertexShader = `#ifdef USE_BATCHING
#define USE_INSTANCING_COLOR
attribute float slot;
vec3 instanceColor = vec3( 1.0 );
#endif
` + shader.vertexShader.replace('#include <batching_pars_vertex>', PARS).replace('void main() {', MAIN)
    .replace('#include <batching_vertex>', '#ifdef USE_BATCHING\nmat4 batchingMatrix = transpose( mat4( slotX, slotY, slotZ, vec4( 0.0, 0.0, 0.0, 1.0 ) ) );\n#endif')
}
const taught = new WeakSet()
function teach(m) {
  if (taught.has(m)) return
  taught.add(m)
  const was = m.onBeforeCompile, key = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? was.toString() : m.customProgramCacheKey()
  m.onBeforeCompile = function (s, r) { was.call(this, s, r); slotShader(s) }
  m.customProgramCacheKey = () => 'slots' + key
  m.needsUpdate = true
}

let depth = null
export function slotDepth() {
  if (!depth) { depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); teach(depth) }
  return depth
}

// can this instanced mesh be drawn together with others of its material?
export function fits(mesh) {
  const m = mesh.material, a = mesh.geometry.attributes
  if (Array.isArray(m) || !m.vertexColors || m.transparent || !a.normal || !a.color || a.color.itemSize !== 3) return false
  return Object.keys(a).every((k) => LAYOUT[k]) && !Object.keys(mesh.geometry.morphAttributes).length && !mesh.customDepthMaterial
}

export class Slots extends THREE.Mesh {
  constructor(material, names) {
    super(new THREE.BufferGeometry(), material)
    if (material.isMeshBasicMaterial && names.length === 1) this.customDepthMaterial = slotDepth()
    else teach(material)
    this.names = names
    this.isBatchedMesh = true
    this._multiDrawCount = 0
    this._multiDrawStarts = this._multiDrawCounts = this._multiDrawInstances = new Int32Array(0)
    this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null
    this.frustumCulled = false; this.matrixAutoUpdate = false
    this.raycast = () => {}
    this.kinds = new Array(HEAD).fill(null)
    this.arena = new Arena(this, [...names, 'slot'].map((n) => [n, ...LAYOUT[n], false]), 4000, 9000)
    this.used = 0; this.dirty = false
    this._room(256)
    this.onBeforeRender = this.onBeforeShadow = (r) => this._count(r)
    this.onAfterRender = this.onAfterShadow = (r) => { r.info.update = this._info }
  }

  // three counts an instanced multi-draw wrongly
  _count(r) {
    const info = r.info, was = this._info = info.update
    let first = true
    info.update = (n, mode) => { if (first) { first = false; was.call(info, this.tris * 3, mode, 1) } }
  }

  _room(n) {
    const rows = Math.ceil((n * 4 + HEAD / 4) / W)
    this.cap = Math.floor((rows * W - HEAD / 4) / 4)
    this.data = new Float32Array(rows * W * 4)
    this._matricesTexture?.dispose()
    const t = this._matricesTexture = new THREE.DataTexture(this.data, W, rows, THREE.RGBAFormat, THREE.FloatType)
    t.needsUpdate = true
    this.dirty = true
  }

  get full() { return this.used >= HEAD }

  // part: { geometry, count, m: 12 floats and c: 3 floats for each instance }
  join(geometry, cap) {
    const id = this.kinds.indexOf(null), g = geometry, n = g.attributes.position.count, data = { slot: new Uint8Array(n).fill(id) }
    for (const name of this.names) {
      const a = g.attributes[name], k = LAYOUT[name][1], out = data[name] = new Float32Array(n * k)
      for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = a.getComponent(i, j)
    }
    const index = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i)
    this.used++
    return (this.kinds[id] = { id, at: this.arena.add(data, index), n: 0, d: new Float32Array(cap * 16) })
  }

  leave(k) { this.arena.remove(k.at); this.kinds[k.id] = null; this.used--; this.dirty = true }

  // after the kinds have new counts: everything into the texture, one kind after the other
  pack() {
    if (!this.dirty) return
    this.dirty = false
    let n = 0, kinds = 0, tris = 0
    for (const k of this.kinds) if (k?.n) { n += k.n; kinds++ }
    if (n > this.cap) { this._room(Math.ceil(n * 1.5)); this.dirty = false }
    if (this._multiDrawCounts.length !== kinds) { this._multiDrawStarts = new Int32Array(kinds); this._multiDrawCounts = new Int32Array(kinds); this._multiDrawInstances = new Int32Array(kinds) }
    let at = 0, i = 0
    for (const k of this.kinds) {
      if (!k?.n) continue
      this.data[k.id] = at
      this.data.set(k.n * 16 === k.d.length ? k.d : k.d.subarray(0, k.n * 16), HEAD + at * 16)
      this._multiDrawStarts[i] = k.at.i * 4; this._multiDrawCounts[i] = k.at.ni; this._multiDrawInstances[i++] = k.n
      at += k.n; tris += k.n * k.at.ni / 3
    }
    this._multiDrawCount = kinds; this.tris = tris
    this.empty = !kinds
    if (kinds) this._matricesTexture.needsUpdate = true
  }

  dispose() { this.geometry.dispose(); this._matricesTexture.dispose() }
}
