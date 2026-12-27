// The modelled people behind the Humanoid interface: Humanoid.js keeps working out poses, a Skin draws them.
// Weights: full (everything the models have, moving cloth on the nearest three), low (light body, plain paint), far (a body made for
// across the street), and beyond the last detail level nothing at all (the game draws its crowd).
import * as THREE from 'three'

import { Rig } from './rig.js'
import { loadBody, loadGarment, loadClips } from './store.js'
export { loadBody }
import { personMaterial, dress, Face } from './paint.js'
import { liteMaterial, liteUniforms, band } from './lite.js'
import { limbUniforms, addLimbs, cutLimbs } from './limbs.js'
import { wearGarment, detail, WHITE, TOP } from './garment.js'
import { accessorise, finishes } from './accessories.js'
import { Cloth } from './cloth.js'
import { FABRICS, IRIS } from './looks.js'
import { personOf, SIMPLE, RETRO } from './who.js'
import { wearOf } from './wear.js'

const _c = new THREE.Color(), I = new THREE.Matrix4(), SKIRT = /^(mini|midi|maxi)$/, _v = new THREE.Vector3()
const all = new Set()
// how many full people there may be, how many of them with moving cloth, and how fine their garments are
// near: up to how many metres the long shader is used (eyes, weave, strands of hair); beyond that the same body with the short one, which
// takes a third of the time on a small graphics card
export const LIMITS = { full: 3, cloth: 3, garment: 1, reach: 9, near: 2.6, fine: false }

const detached = (m, skeleton) => { m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, I); m.bindMatrixInverse.identity(); m.raycast = () => {}; return m }
// a geometry of its own that borrows its numbers; borrowed ones must not be thrown away with it
function borrow(geo, own = {}) {
  const g = new THREE.BufferGeometry()
  for (const k in geo.attributes) g.setAttribute(k, own[k] || geo.attributes[k])
  g.setIndex(geo.index)
  g.userData.lent = Object.keys(geo.attributes).filter((k) => !own[k])
  return g
}
const giveBack = (g) => { for (const k of g.userData.lent || []) g.deleteAttribute(k); g.setIndex(null); g.dispose() }

// what the limb code measures on a body, once per file
function limbsOf(body, rig) {
  body.limb ??= limbUniforms({ getObjectByName: (n) => rig.bones.find((b) => b.name === n) }, { geometry: body.geo }, body.ids.image, body.map.image)
  const u = {}
  for (const k in body.limb.u) { const v = body.limb.u[k].value; u[k] = { value: v?.clone ? v.clone() : v } }
  return { J: body.limb.J, u }
}

export class Skin {
  constructor(h) {
    this.h = h; this.id = personOf(h.look); this.plain = SIMPLE.has(this.id) || RETRO(this.id); this.on = false; this.gone = false
    this.rig = null; this.clips = null; this.tier = null; this.sets = {}; this.d = h.look.kind === 'player' ? 0 : 1e6; this.born = performance.now()
    this.team = { uBand: { value: new THREE.Vector4() }, uBandAt: { value: new THREE.Vector2() } }
    this.moving = false; this.force = h.full || null; this.wear = null; this.face = null; this._n = 0
    this.sphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.4)
    this.view = new THREE.Group(); this.view.name = 'person-' + this.id; this.view.visible = false
    this.stage = h.stage || null
    all.add(this)
    this._begin().catch((e) => { console.warn('person ' + this.id + ': ' + e.message); this.failed = true; h._patience = 0; h._show() })
  }

  async _begin() {
    loadClips().then((c) => { this.clips = c }).catch(() => {})
    const first = this.plain ? 'far' : this.force ? 'full' : this.d === 0 ? (LIMITS.full ? 'full' : 'low') : 'far'
    const [body] = await Promise.all([loadBody(this.id, first), first === 'full' ? loadClips().catch(() => null) : null])
    if (this.gone) return
    const h = this.h
    this.rig = new Rig(body, ((h.look.seed || 0) * 0.37) % 1)
    this.view.scale.setScalar(h.scale / this.rig.f)
    h.root.add(this.view)
    this.wear = wearOf(h.look)
    await this._make(first)
    this._use(first)
  }

  // ---- building
  async _make(tier) {
    const had = this.sets[tier]
    if (had) return had
    const set = (this.sets[tier] = { tier, group: new THREE.Group(), gar: [], extra: [], ready: false })
    try {
      const body = (set.body = await loadBody(this.id, tier))
      if (this.gone) return set
      const full = tier === 'full', limb = (set.limb = limbsOf(body, this.rig)), own = full ? { position: new THREE.BufferAttribute(body.geo.attributes.position.array.slice(), 3) } : {}
      const geo = (set.geo = borrow(body.geo, own))
      if (full && body.few && !this.force && !LIMITS.fine) geo.setIndex(body.few)
      const ghost = { skeleton: this.rig.skeleton, bindMatrix: I, bindMatrixInverse: I, matrixWorld: I, geometry: geo }
      set.ghost = ghost
      const cd = full && body.cloth
      if (cd) {
        if (this.id === '06' && !body.tucked) { body.tucked = true; body.cloth.d = body.cloth.d.map((x, j) => (body.cloth.k[j] === 4 ? 0 : x)) }
        set.cloth = new Cloth(ghost, body.cloth); set.cloth.on = true
        geo.setAttribute('hairV', (body.hairV ??= hairOf(set.cloth, geo.attributes.position.count)))
      }
      const src = { map: body.map, side: THREE.DoubleSide, alphaTest: 0 } // the same for everybody: one shader
      let pm
      if (full) { pm = personMaterial(src, body.look, body.ids, !!cd, body.head); this.face ??= new Face(pm.u, ((this.h.look.seed || 0) * 0.37) % 1); this.face.u = pm.u } else pm = liteMaterial(body.map, liteUniforms(body.ids, body.look.med))
      addLimbs(pm.m, pm.depth, limb.u)
      const arm = limb.J.elbow - limb.J.a.x; this.team.uBandAt.value.set(limb.J.a.x + arm * 0.46, limb.J.a.x + arm * 0.66)
      band(pm.m, this.team)
      if (full) { const L = liteMaterial(body.map, pm.u, THREE.DoubleSide, true); addLimbs(L.m, L.depth, limb.u); band(L.m, this.team); set.light = L.m }
      const m = (set.mesh = detached(new THREE.SkinnedMesh(geo, pm.m), this.rig.skeleton)); m.customDepthMaterial = pm.depth; set.pm = pm
      m.onBeforeRender = (r, s, c) => { if (c.isShadow) return; const e = this.h.root.matrixWorld.elements; _v.setFromMatrixPosition(this.h.root.matrixWorld); this.d = c.position.distanceToSquared(_v); _v.subVectors(c.position, _v); this.front = _v.x * e[8] + _v.z * e[10] > 0.5 * Math.sqrt(this.d) }
      this._add(set, m)
      await this._dress(set)
      if (this.stage && !this.gone) await prepare(this.stage, set)
      set.ready = true
    } catch (e) { delete this.sets[tier]; throw e }
    return set
  }

  _add(set, m) {
    m.boundingSphere = this.sphere; m.frustumCulled = true; m.receiveShadow = true
    const h = this.h, casts = m === set.mesh || m.name.startsWith('garment') || m.castShadow
    // the game switches shadows on the mesh it knows (src/game/Figures.js)
    Object.defineProperty(m, 'castShadow', { get: () => casts && h.mesh.castShadow, set() {}, configurable: true })
    set.group.add(m)
  }

  async _dress(set) {
    const c = this.h.look.team, B = this.team.uBand.value; if (c == null) B.w = 0; else { _c.set(c); B.set(_c.r, _c.g, _c.b, 1) }
    const o = this.wear, { limb, pm, body, geo } = set, full = set.tier === 'full', first = o.over?.[0]?.[0], skirt = SKIRT.test(first || '')
    dress(pm.u, FABRICS[this.id] || FABRICS['04'], skirt ? { 5: ['#17171c', 0.25, 0, 0, 0, 'cotton'], ...o.tint } : o.tint || {})
    cutLimbs(limb, o.cut)
    if (full) pm.u.uIris.value.set(...new THREE.Color(o.eyes || IRIS[this.id] || '#4a2f1c').toArray())
    const gs = await Promise.all((this.plain ? [] : o.over || []).map((g) => loadGarment(this.id, g[0]).then((f) => [f, g]).catch(() => null)))
    if (this.gone || o !== this.wear) return
    this._undress(set)
    for (const g of gs) {
      if (!g) continue
      const [f, [name, spec, fab]] = g, move = full && !!f.cloth, G = borrow(f.geo), L = f.lists
      const w = full ? wearGarment(f, null, body.look, name, spec, fab, move).pm : liteMaterial(WHITE, liteUniforms(TOP, new Array(9).fill(1.65)))
      if (!full) addLimbs(w.m, w.depth, NO_LIMBS) // so that bodies and garments share a shader
      if (!full) dress(w.u, { 3: fab || 'cotton' }, { 3: spec })
      band(w.m, this.team)
      const m = detached(new THREE.SkinnedMesh(G, w.m), this.rig.skeleton); m.name = 'garment-' + name; m.customDepthMaterial = w.depth
      const cl = move ? new Cloth({ skeleton: this.rig.skeleton, bindMatrix: I, bindMatrixInverse: I, matrixWorld: I, geometry: G }, f.cloth) : null
      const e = { mesh: m, cloth: cl, pm: w, geo: G, level(k) { const q = L[Math.min(k, L.length - 1)]; G.setIndex(q.i); if (cl) { cl.top = q.top; detail(cl, k ? 1 : 0) } } }
      e.level(full ? (this.force ? 0 : LIMITS.garment) : 9)
      this._add(set, m); set.gar.push(e)
    }
    const J = limb.J, on = set.gar.length > 0, long = on && !skirt, U = limb.u, shoe = U.uShoe.value
    U.uTuck.value = on ? o.tuck ?? (skirt ? 0.02 : { '04': 0.022, '09': 0.022, 15: 0.02, 13: 0.018, '06': 0.018 }[this.id] ?? 0.013) : 0
    U.uSlim.value = /^(jacket|coat)$/.test(on ? first : '') ? U.uSize.value : 0
    if (this.plain) return
    shoe.set(shoe.x, 0, 0, 0)
    if (on && skirt) shoe.set(shoe.x, J.hip.y - 0.1, J.hip.y + 0.072, 1)
    if (long) shoe.set(shoe.x, { coat: J.k.y + 0.05, jacket: J.hip.y - 0.02, shirt: J.hip.y - 0.05, puffer: J.hip.y }[first] + 0.01, J.neck.y - 0.03, 0)
    if (set.cloth) { set.cloth.out = long ? { coat: 0.042, jacket: 0.032, puffer: 0.045, shirt: 0.02 }[first] : 0; set.cloth.outY = J.neck.y + 0.05; set.cloth.outZ = J.neck.z + 0.02 }
    const hat = (o.acc || []).some((a) => /^(cap|capback|snapback|beanie|bucket|fedora|bandana)$/.test(a.type || a))
    U.uHat.value.set(hat ? body.look.eye[2] + 0.055 : 0, body.look.cyl?.[0] ?? 0)
    // accessories are measured on the body in its first pose
    const parent = new THREE.Group(), host = Object.assign(new THREE.SkinnedMesh(geo, { userData: { u: { uId: pm.u.uId } } }), { bindMatrix: I, skeleton: this.rig.skeleton })
    parent.add(host); host.userData = set.hair ??= {}
    try {
      const made = accessorise(parent, host, body.look, o.acc || [], this.id)
      if (!this.force && !LIMITS.fine) await thin(made, full ? 0.3 : set.tier === 'low' ? 0.12 : 0.05)
      if (this.gone || o !== this.wear) { for (const a of made) a.removeFromParent(); return }
      const big = (o.acc || []).some((a) => /cap|hat|fedora|bucket|beanie|snapback|backpack|sling|handbag/.test(a.type || a))
      for (const a of made) { a.castShadow = a.castShadow && big; detached(a, this.rig.skeleton); a.name = 'accessories'; this._add(set, a); set.extra.push(a) }
    } catch (e) { console.warn('accessories of ' + this.id + ': ' + e.message) }
  }
  _undress(set) {
    for (const e of set.gar) { e.mesh.removeFromParent(); giveBack(e.geo); release(set, [e.pm.m, e.pm.depth]) }
    for (const e of set.extra) e.removeFromParent() // takes its geometry along
    set.gar = []; set.extra = []
  }
  // the look has changed colours (a team), or something new is worn
  dress() { if (!this.rig) return; this.wear = wearOf(this.h.look); for (const t in this.sets) if (this.sets[t].ready) this._dress(this.sets[t]).catch(() => {}) }

  _use(tier) {
    const s = this.sets[tier]
    if (!s?.ready || this.gone || this.tier === tier) return
    for (const t in this.sets) this.sets[t].group.removeFromParent()
    this.view.add(s.group); s.group.visible = true; this.tier = tier; this.now = s
    if (s.cloth) { s.cloth.fresh = true; if (!this.force && LIMITS.garment) detail(s.cloth, 1) }
    for (const e of s.gar) if (e.cloth) e.cloth.fresh = true
    if (!this.on) { this.on = true; this.h._show(); if (this.h.lod < 2) this.h._write(); this.h.onSkin?.() }
  }
  want(tier) { if (RETRO(this.id)) return; if (tier === 'full' && this.plain) tier = 'low'; if (this.tier !== tier && !this.busy) { this.busy = true; this._make(tier).then(() => this._use(tier)).catch(() => {}).finally(() => { this.busy = false }) } }

  // while shadows are drawn the light body stands in for the detailed one (src/game/Figures.js)
  shade(list) {
    const s = this.now
    if (!list || !s || this.h.lod > 1) return
    if (s.tier === 'far') return
    if (!this.low) { this.low = {}; loadBody(this.id, 'far').then((b) => { this.low = b.geo }).catch(() => {}) }
    if (this.low.attributes) { s.mesh.userData.low = this.low; list.push(s.mesh) }
  }

  show() { this.view.visible = this.on && this.h.lod < 2 }

  // ---- every step of the engine ends here
  write() {
    const h = this.h, rag = h.ragdollActive, dt = rag ? 1 / 60 : h._dt ?? 0, rig = this.rig
    rig.pose(h, this.clips, dt)
    this.sphere.center.set(rig.p[0], rag || h.deathT >= 0 ? rig.p[1] : 0.95, rig.p[2])
    const now = performance.now(); if (now - Skin.last > 220) arrange(now)
    const s = this.now, d = dt > 1 ? 1 / 60 : dt
    if (s.tier !== 'full') return
    const fine = this.force || this.d < (LIMITS.near * (this.front ? 1.6 : 1)) ** 2 ? 1 : 0 // a face turned this way is looked at
    if (s.fine !== fine) { s.fine = fine; s.mesh.material = fine ? s.pm.m : s.light }
    if (this.face) {
      const f = this.face
      f.closed = h.state.dead ? 1 : 0
      if (h.state.emote === 'talk' && f.talking <= 0) f.talk(1.5)
      f.update(d)
      if (h.lk.w > 0.3) this.now.pm.u.uGaze.value.set(h.lk.ey * 1.8, h.lk.ep * 1.4)
    }
    if (!this.moving) return
    const b = h.b, k = rig.f, wx = -b.strafe * k, wz = -b.speed * k, g = h.state.inVehicle ? 0.2 : 1
    for (const c of [s.cloth, ...s.gar.map((e) => e.cloth)]) if (c) { c.wind.set((0.5 + wx * 1.05) * g, h.state.grounded ? 0 : -h.state.vy * 0.5, (0.3 + wz * 1.05) * g); if (dt > 1) c.fresh = true; c.update(d) }
  }

  dispose() {
    this.gone = true; this.on = false; all.delete(this)
    for (const t in this.sets) { const s = this.sets[t]; this._undress(s); if (s.geo) giveBack(s.geo); release(s, [s.pm?.m, s.pm?.depth, s.light]) }
    this.sets = {}; this.view.removeFromParent(); this.rig?.skeleton.dispose()
  }
}
Skin.last = 0

// chains and glasses are built for close-ups; at arm's length a third of their corners does
let simplifier = null
async function thin(meshes, share) {
  simplifier ??= import('meshoptimizer').then(async ({ MeshoptSimplifier: s }) => { await s.ready; return s })
  const s = await simplifier.catch(() => null)
  if (!s) return
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, n = p.count, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i)
    if (idx.length < 1500) continue
    const [few] = s.simplify(idx, p.array instanceof Float32Array ? p.array : Float32Array.from(p.array), 3, Math.floor(idx.length * share / 3) * 3, 0.03, [])
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? few : Uint16Array.from(few), 1))
  }
}

const V3 = (x = 0) => ({ value: new THREE.Vector3(x, x, x) })
const NO_LIMBS = { uCut: { value: new THREE.Vector4(9, -9, 0, 0) }, uShoe: { value: new THREE.Vector4() }, uArm: V3(), uHipJ: V3(), uKneeJ: V3(), uAnkJ: V3(), uSpan: { value: new THREE.Vector2(9, 9) }, uSize: { value: 1 }, uTuck: { value: 0 }, uSlim: { value: 0 }, uHat: { value: new THREE.Vector2() }, uSole: V3(), uBare: V3(), uTights: { value: new THREE.Vector4() }, uGlove: { value: new THREE.Vector2(9, 9) } }

// One small thing for every shader the people use, for the loading screen (src/systems/people.js). They are kept, or the shaders would be dropped.
let kept = null
export function samples() {
  if (kept) return kept
  const n = 3, g = new THREE.BufferGeometry(), f = (k, c, T = Float32Array, norm) => g.setAttribute(k, new THREE.BufferAttribute(new T(n * c), c, norm))
  f('position', 3); f('normal', 3); f('uv', 2); f('skinIndex', 4, Uint8Array); f('skinWeight', 4, Uint8Array, true); f('clothO', 3); f('clothN', 3); f('hairV', 1, Uint8Array); g.setIndex([0, 1, 2])
  const bones = [new THREE.Bone()], sk = new THREE.Skeleton(bones), look = { eye: [0, 0, 1.7], eh: [0.01, 0.005], mouth: [0, 1.6, 0.03], lid: [0.5, 0.3, 0.2], fz: 0.1, med: new Array(9).fill(1), id: '' }, team = { uBand: { value: new THREE.Vector4() }, uBandAt: { value: new THREE.Vector2() } }
  const src = { map: WHITE, side: THREE.DoubleSide, alphaTest: 0 }, make = (pm, limbs) => { if (limbs) addLimbs(pm.m, pm.depth, NO_LIMBS); band(pm.m, team); const m = detached(new THREE.SkinnedMesh(g, pm.m), sk); m.customDepthMaterial = pm.depth; return m }
  kept = [make(liteMaterial(WHITE, liteUniforms(TOP, look.med)), true), make(liteMaterial(WHITE, liteUniforms(TOP, look.med), THREE.DoubleSide, true), true), make(personMaterial(src, look, TOP, true), true)]
  kept.push(make(wearGarment({ meta: { zc: 0, lo: 1 } }, null, look, 'jacket', ['#ffffff', 1], 'cotton', true).pm))
  for (const m of finishes()) kept.push(detached(new THREE.SkinnedMesh(g, m), sk))
  return kept
}
// Materials go when nobody asks for their shaders any more. A material dropped before that throws from a timer in three.js.
function release(set, materials) {
  const go = () => { for (const m of materials) m?.dispose() }
  if (set.building) set.building.then(go); else go()
}
// Shaders are built beside the game: for the target the scene is drawn into (another target means another shader), and for shadows.
async function prepare([r, scene, camera, target], set) {
  const held = r.getRenderTarget(), into = target?.() || null, shade = new THREE.Group()
  for (const m of [set.mesh, ...set.gar.map((e) => e.mesh)]) {
    const D = m.customDepthMaterial, M = m.material // as WebGLShadowMap will set it
    D.side = M.side === THREE.DoubleSide ? THREE.DoubleSide : M.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide; D.map = M.map; D.alphaTest = M.alphaTest
    const d = new THREE.SkinnedMesh(m.geometry, D); d.bindMode = THREE.DetachedBindMode; d.bind(m.skeleton, I); shade.add(d) }
  try {
    r.setRenderTarget(into)
    const a = r.compileAsync(set.group, camera, scene)
    r.setRenderTarget(r.shadowMap.enabled ? (shadowInto ??= new THREE.WebGLRenderTarget(4, 4)) : into)
    const b = r.shadowMap.enabled ? r.compileAsync(shade, camera, Object.create(scene, { fog: { value: null } })) : null
    r.setRenderTarget(held)
    // the promise itself, not the four seconds: until it ends three.js keeps asking the materials whether they are ready
    const all = Promise.all([a, b]), over = () => { if (set.building === mine) set.building = null }, mine = (set.building = all.then(over, over))
    await Promise.race([all, new Promise((ok) => setTimeout(ok, 4000))])
  } catch (e) { r.setRenderTarget(held); console.warn('person shaders: ' + e.message) }
}
let shadowInto = null

function hairOf(cloth, n) {
  const hv = new Uint8Array(n)
  cloth.rv.forEach((v, j) => { if (cloth.kind[cloth.rs[cloth.rw ? j * 4 : j]] === 3) hv[v] = 1 })
  return new THREE.BufferAttribute(hv, 1)
}

// who is drawn in full, and whose clothes move: the nearest
function arrange(now) {
  Skin.last = now
  const near = [...all].filter((s) => s.on && s.h.lod < 2).sort((a, b) => (a.force ? -1 : a.d) - (b.force ? -1 : b.d))
  near.forEach((s, i) => {
    const full = !!s.force || (i < LIMITS.full && s.d < (s.tier === 'full' ? LIMITS.reach + 2 : LIMITS.reach) ** 2)
    s.want(full ? 'full' : s.d < (s.tier === 'far' ? 90 : 120) ? 'low' : 'far') // far: across the street
    const m = s.tier === 'full' && (!!s.force || i < LIMITS.cloth)
    if (m && !s.moving && s.now) for (const c of [s.now.cloth, ...s.now.gar.map((e) => e.cloth)]) if (c) c.fresh = true
    s.moving = m
  })
}

