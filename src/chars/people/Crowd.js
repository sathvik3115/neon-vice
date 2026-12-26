// Everybody further away: one draw call for all of them, and still everyone is themselves. The corners of 96 people (256 triangles each,
// colours painted on) lie in one texture, poses of recorded motions in another; an instance says who it is, which pose, and what colours
// the clothes have. Files: tools/people/crowd.py. Figures.js offers people at the last detail level with take(), then calls flush().
import * as THREE from 'three'
import { Humanoid } from '../Humanoid.js'
import { readPack } from './pack.js'
import { loadBody, loadClips } from './store.js'
import { Rig } from './rig.js'
import { COUNT } from './skeleton.js'
import { personOf } from './who.js'
import { wearOf } from './wear.js'

const MAX = 128, STEPS = 16
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color()
const LIE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)

const REST = { speed: 0, strafe: 0, grounded: true, crouch: false, aiming: false, weapon: null, inVehicle: null, emote: null, sit: null }
// name: [state, rows, metres of one cycle at the size of the table (0: a pose)]
const MOVES = {
  stand: [{}, 1, 0], walk: [{ speed: 1.35 }, STEPS, 1.28], stroll: [{ speed: 1.3, f: 1 }, STEPS, 1.46], run: [{ speed: 5 }, STEPS, 3.2], armed: [{ weapon: 'rifle' }, 1, 0], armedWalk: [{ weapon: 'rifle', speed: 1.5 }, STEPS, 1.28], armedRun: [{ weapon: 'rifle', speed: 5 }, STEPS, 3.2],
  aim: [{ weapon: 'rifle', aiming: true }, 1, 0], handsup: [{ emote: 'handsup' }, 1, 0], cower: [{ emote: 'cower' }, 1, 0], seat: [{ inVehicle: 'passenger' }, 1, 0], phone: [{ emote: 'phone' }, 1, 0],
}

async function poses() {
  const [body, clips] = await Promise.all([loadBody('13', 'far'), loadClips()])
  const h = new Humanoid({ sex: 'm', height: 1.8, person: null }), rig = new Rig(body, 0), k = 1.8 / body.look.head, rows = []
  for (const [name, [state, n]] of Object.entries(MOVES)) {
    MOVES[name].at = rows.length
    rig.style = state.f ? { idle: 'idle_f', walk: 'walk_f', run: 'run' } : { idle: 'idle_m', walk: 'walk', run: 'run' }
    h.setState({ ...REST, ...state }); h.snap()
    const p = h.p.map((v) => v.clone()), q = h.q.map((v) => v.clone())
    for (let i = 0; i < n; i++) {
      h.p.forEach((v, j) => v.copy(p[j])); h.q.forEach((v, j) => v.copy(q[j]))
      if (!i) { rig.pose(h, clips, 4); h.p.forEach((v, j) => v.copy(p[j])); h.q.forEach((v, j) => v.copy(q[j])) }
      rig.phase = i / n
      rig.pose(h, clips, 1e-6)
      const row = new Float32Array(COUNT * 12), at = rig.m.at
      for (let j = 0; j < COUNT; j++) { // turn, and where the joint goes, for corners given in the T-pose
        const e = rig.bones[j].matrixWorld.elements, x = at[j * 3], y = at[j * 3 + 1], z = at[j * 3 + 2]
        for (let r = 0; r < 3; r++) { const o = j * 12 + r * 4; row[o] = e[r]; row[o + 1] = e[4 + r]; row[o + 2] = e[8 + r]; row[o + 3] = (e[12 + r] - e[r] * x - e[4 + r] * y - e[8 + r] * z) * k }
      }
      rows.push(row)
    }
    await new Promise((r) => setTimeout(r))
  }
  h.dispose()
  const d = new Float32Array(rows.length * COUNT * 12); rows.forEach((r, i) => d.set(r, i * COUNT * 12))
  const t = new THREE.DataTexture(d, COUNT * 3, rows.length, THREE.RGBAFormat, THREE.FloatType)
  t.needsUpdate = true
  return t
}

function corners(f) {
  const { pos, nor, col, ids, j, w } = f.a, n = pos.length / 3, d = new Uint32Array(n * 4), u16 = (v) => Math.round(Math.max(0, Math.min(1, (v + 2) / 4)) * 65535), i8 = (v) => (v + 128) & 255
  for (let i = 0; i < n; i++) {
    const a = i * 3, o = i * 4
    d[o] = u16(pos[a]) | (u16(pos[a + 1]) << 16); d[o + 1] = u16(pos[a + 2]) | (j[i * 2] << 16) | (j[i * 2 + 1] << 24)
    d[o + 2] = col[a] | (col[a + 1] << 8) | (col[a + 2] << 16) | (ids[i] << 24); d[o + 3] = i8(nor[a]) | (i8(nor[a + 1]) << 8) | (i8(nor[a + 2]) << 16) | (w[i] << 24)
  }
  const t = new THREE.DataTexture(d, f.corners, f.who.length, THREE.RGBAIntegerFormat, THREE.UnsignedIntType)
  t.internalFormat = 'RGBA32UI'; t.needsUpdate = true
  return t
}

const PARS = `
attribute vec4 aWho; attribute vec4 aTint; varying vec3 vCrowd;
uniform highp usampler2D uPeople; uniform highp sampler2D uMoves; uniform vec4 uMed[ PEOPLE ];
vec3 crowdTint( float c ) { return pow( vec3( floor( c / 65536.0 ), mod( floor( c / 256.0 ), 256.0 ), mod( c, 256.0 ) ) / 255.0, vec3( 2.2 ) ); }
mat4 crowdJoint( int j, int row ) { vec4 a = texelFetch( uMoves, ivec2( j * 3, row ), 0 ), b = texelFetch( uMoves, ivec2( j * 3 + 1, row ), 0 ), c = texelFetch( uMoves, ivec2( j * 3 + 2, row ), 0 ); return mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0 ); }`
const BODY = `
uvec4 cd = texelFetch( uPeople, ivec2( gl_VertexID, int( aWho.x + 0.5 ) ), 0 );
vec3 crowdP = vec3( float( cd.x & 0xffffu ), float( cd.x >> 16 ), float( cd.y & 0xffffu ) ) / 65535.0 * 4.0 - 2.0;
float cw = clamp( float( cd.w >> 24 ) / 224.0, 0.0, 1.0 ); int ca = int( ( cd.y >> 16 ) & 0xffu ), cb = int( cd.y >> 24 ), r0 = int( aWho.y + 0.5 ), r1 = int( aWho.z + 0.5 );
mat4 cm = ( crowdJoint( ca, r0 ) * cw + crowdJoint( cb, r0 ) * ( 1.0 - cw ) ) * ( 1.0 - aWho.w ) + ( crowdJoint( ca, r1 ) * cw + crowdJoint( cb, r1 ) * ( 1.0 - cw ) ) * aWho.w;
crowdP = ( cm * vec4( crowdP, 1.0 ) ).xyz;
objectNormal = mat3( cm ) * ( vec3( float( cd.w & 0xffu ), float( ( cd.w >> 8 ) & 0xffu ), float( ( cd.w >> 16 ) & 0xffu ) ) - 128.0 ) / 127.0;
{ vec3 c = pow( vec3( float( cd.z & 0xffu ), float( ( cd.z >> 8 ) & 0xffu ), float( ( cd.z >> 16 ) & 0xffu ) ) / 255.0, vec3( 2.2 ) ); int id = int( cd.z >> 24 ); vec4 med = uMed[ int( aWho.x + 0.5 ) ];
  float t = id == 3 ? aTint.x : id == 4 ? aTint.y : id == 5 ? aTint.z : -1.0, m = id == 3 ? med.x : id == 4 ? med.y : med.z;
  if ( t >= 0.0 ) c = crowdTint( t ) * mix( 1.0, pow( clamp( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( m, 0.002 ), 0.12, 2.6 ), 0.8 ), 0.85 );
  vCrowd = c; }`

export class Crowd {
  static async make(game) {
    const [f, moves] = await Promise.all([readPack('people/crowd.nvp'), poses()])
    return new Crowd(game, f, moves)
  }

  constructor(game, f, moves) {
    this.game = game; this.n = 0
    this.row = new Map(f.who.map((id, i) => [id, i]))
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(f.corners * 3), 3)) // places come from the texture
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(f.corners * 3), 3))
    this.who = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aWho', this.who); g.setAttribute('aTint', this.tint)
    const mat = new THREE.MeshLambertMaterial(), u = { uPeople: { value: corners(f) }, uMoves: { value: moves }, uMed: { value: f.med.map((m) => new THREE.Vector4(m[3], m[4], m[5], 1)) } }
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PARS.replace('PEOPLE', f.who.length)).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + BODY).replace('#include <begin_vertex>', 'vec3 transformed = crowdP;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrowd;').replace('#include <color_fragment>', 'diffuseColor.rgb = vCrowd;')
    }
    mat.customProgramCacheKey = () => 'nv-crowd'
    const m = (this.mesh = new THREE.InstancedMesh(g, mat, MAX))
    m.name = 'crowd'; m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    game.scene.add(m)
  }

  // false: not one of ours, somebody else has to draw them
  take(a) {
    const vis = a.vis, look = vis.look, id = personOf(look), row = this.row.get(id)
    if (row === undefined || this.n >= MAX || (a.vehicle && a.vehicle.kind !== 'bike')) return false
    let w = a._crowd
    if (w?.look !== look) w = a._crowd = this._dress(a, look, id)
    const i = this.n++, r = vis.root, sp = Math.sqrt(a.vel.x * a.vel.x + a.vel.z * a.vel.z), W = this.who.array, T = this.tint.array, o = i * 4
    let m = 'stand', drop = 0
    _p.copy(r.position); _q.copy(r.quaternion)
    if (!a.alive || a.downT) {
      if (vis.ragdollActive) { vis.ragdollRoot(_p); _p.y += 0.02 } else _p.y += 0.14
      _q.multiply(LIE); _p.addScaledVector(_s.set(0, 1, 0).applyQuaternion(_q), -0.95 * vis.scale)
    } else if (a.vehicle) m = 'seat'
    else if (a.sit && a.sit !== 'lie') { m = 'seat'; drop = a.sit === 'stool' ? -0.12 : -0.08 } else if (sp > 0.25) m = a.weapon ? (sp > 2.6 ? 'armedRun' : 'armedWalk') : sp > 2.6 ? 'run' : w.f ? 'stroll' : 'walk'
    else if (a.weapon) m = a.aiming ? 'aim' : 'armed'
    else if (a.emote === 'handsup' || a.emote === 'cower' || a.emote === 'phone') m = a.emote
    const M = MOVES[m]
    let r0 = M.at, r1 = r0, t = 0
    if (M[2]) { w.phase = (w.phase + (sp * this.dt) / (M[2] * vis.scale)) % 1; const x = w.phase * STEPS, k = x | 0; r0 = M.at + (k % STEPS); r1 = M.at + ((k + 1) % STEPS); t = x - k }
    if (drop) _p.y -= drop * vis.scale
    _m.compose(_p, _q, _s.setScalar(vis.scale)).toArray(this.mesh.instanceMatrix.array, i * 16)
    W[o] = row; W[o + 1] = r0; W[o + 2] = r1; W[o + 3] = t
    T[o] = w.t[0]; T[o + 1] = w.t[1]; T[o + 2] = w.t[2]
    return true
  }
  dt = 1 / 60

  _dress(a, look, id) {
    const w = wearOf(look), n = (c) => (c ? _c.set(c).getHex() : -1), over = w.over?.[0], skirt = over && /^(mini|midi|maxi)$/.test(over[0])
    return { look, f: look.sex === 'f', phase: a._crowd?.phase ?? Math.random(), t: [n(over && !skirt ? over[1][0] : w.tint?.[3]?.[0]), n(w.tint?.[4]?.[0]), n(skirt ? over[1][0] : w.tint?.[5]?.[0])] }
  }

  flush(dt) {
    const m = this.mesh, n = this.n
    this.n = 0; this.dt = dt > 0 ? Math.min(dt, 0.1) : 0
    m.count = n; m.visible = n > 0
    if (n) for (const [b, k] of [[m.instanceMatrix, 16], [this.who, 4], [this.tint, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * k); b.needsUpdate = true }
  }
  clear() { this.n = 0; this.mesh.count = 0; this.mesh.visible = false }
}
