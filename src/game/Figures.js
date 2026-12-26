// People at a distance and the shadows of the crowd: one small jointed figure, drawn for everybody in one call.
// Figures replace the real bodies beyond the last detail level. A second, unseen set stands in for people while the
// shadow map is drawn; only those right in front of the camera cast their own shape.
import * as THREE from 'three'

const MAX = 160
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const LIE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
const BARE_ARMS = { tank: 1, vest: 1, tee: 1, hawaiian: 1 }, BARE_LEGS = { shorts: 1, hotpants: 1, skirt: 1 }

// slot: 0 skin, 1 hair or hat, 2 top, 3 bottom, 4 lower arms, 5 lower legs, 6 shoes, 7 gun
// joint: 0 trunk, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 gun
function figure() {
  const P = [], N = [], K = [], I = []
  // a tube through rings of [y, half width, half depth, x, z]
  const tube = (rings, n, slot, joint, cap = true) => {
    const base = P.length / 3
    rings.forEach(([y, rx, rz, cx = 0, cz = 0], j) => {
      const a = rings[Math.max(0, j - 1)], b = rings[Math.min(rings.length - 1, j + 1)], slope = (a[1] - b[1]) / Math.max(0.01, Math.abs(b[0] - a[0])) * Math.sign(b[0] - a[0])
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n * Math.PI * 2, c = Math.sin(t), s = Math.cos(t), l = Math.hypot(c / rx, s / rz, slope / Math.max(rx, rz))
        P.push(cx + c * rx, y, cz + s * rz); N.push(c / rx / l, slope / Math.max(rx, rz) / l, s / rz / l); K.push(slot, joint)
      }
    })
    const up = rings[1][0] > rings[0][0]
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = base + j * n + i, b = base + j * n + (i + 1) % n, c = b + n, d = a + n
      if (up) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c)
    }
    if (cap) for (const j of [0, rings.length - 1]) for (let i = 1; i < n - 1; i++) { const o = base + j * n; if ((j > 0) === up) I.push(o, o + i, o + i + 1); else I.push(o, o + i + 1, o + i) }
  }
  tube([[0.88, 0.155, 0.1], [1.0, 0.16, 0.11]], 7, 3, 0)
  tube([[0.98, 0.15, 0.105], [1.2, 0.165, 0.115], [1.36, 0.18, 0.112], [1.44, 0.13, 0.09], [1.48, 0.06, 0.055]], 7, 2, 0)
  tube([[1.45, 0.05, 0.05], [1.55, 0.055, 0.06]], 5, 0, 0, false)
  tube([[1.52, 0.06, 0.07, 0, 0.018], [1.61, 0.1, 0.115, 0, 0.012], [1.72, 0.098, 0.11]], 6, 0, 0)
  tube([[1.63, 0.108, 0.108, 0, -0.026], [1.74, 0.11, 0.122, 0, -0.01], [1.83, 0.055, 0.065, 0, -0.012]], 6, 1, 0)
  for (const s of [1, -1]) {
    tube([[0.93, 0.08, 0.09, s * 0.09], [0.5, 0.055, 0.06, s * 0.09]], 5, 3, s > 0 ? 1 : 2, false)
    tube([[0.5, 0.055, 0.06, s * 0.09], [0.08, 0.04, 0.045, s * 0.09]], 5, 5, s > 0 ? 1 : 2, false)
    tube([[0.09, 0.042, 0.06, s * 0.09, 0], [0.0, 0.048, 0.12, s * 0.09, 0.05]], 5, 6, s > 0 ? 1 : 2)
    tube([[1.44, 0.025, 0.03, s * 0.165], [1.38, 0.05, 0.055, s * 0.19], [1.13, 0.04, 0.045, s * 0.215]], 5, 2, s > 0 ? 3 : 4)
    tube([[1.14, 0.038, 0.04, s * 0.215], [0.8, 0.032, 0.036, s * 0.22, 0.02]], 5, 4, s > 0 ? 3 : 4)
  }
  tube([[0.84, 0.02, 0.035, -0.225, 0.02], [0.42, 0.018, 0.03, -0.225, 0.02]], 4, 7, 5)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  g.setAttribute('part', new THREE.Float32BufferAttribute(K, 2))
  g.setIndex(I)
  return g
}

// aPose: swing of the legs, how far the hips drop, thighs forward (0 to 1), arms raised (0 none, 1 aiming, negative unarmed)
const PARS = `
attribute vec2 part; attribute vec4 aPose;
vec3 bend( vec3 p, float y, float a ) { float c = cos( a ), s = sin( a ); p.y -= y; return vec3( p.x, p.y * c - p.z * s + y, p.y * s + p.z * c ); }
vec3 turn( vec3 n, float a ) { float c = cos( a ), s = sin( a ); return vec3( n.x, n.y * c - n.z * s, n.y * s + n.z * c ); }
void figure( inout vec3 p, inout vec3 n ) {
  float j = part.y, a = 0.0;
  if ( j == 1.0 || j == 2.0 ) { a = ( j == 1.0 ? 1.0 : -1.0 ) * aPose.x - aPose.z * 1.35; p = bend( p, 0.93, a ); }
  else if ( j > 2.5 ) { a = ( j == 3.0 ? -0.8 : 0.8 ) * aPose.x - max( abs( aPose.w ) - 1.0, 0.0 ) * 1.4 - aPose.z * 0.6; if ( j == 5.0 && aPose.w < 0.0 ) p = vec3( 0.0, 1.0, 0.0 ); p = bend( p, 1.42, a ); }
  n = turn( n, a );
  p.y -= aPose.y;
}`

export class Figures {
  constructor(game) {
    this.game = game
    const geo = figure()
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.tint2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aPose', this.pose); geo.setAttribute('aTint', this.tint); geo.setAttribute('aTint2', this.tint2)
    const mat = new THREE.MeshLambertMaterial()
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aTint; attribute vec3 aTint2; varying vec3 vTint;${PARS}
vec3 unpackTint( float c ) { vec3 v = vec3( floor( c / 65536.0 ), mod( floor( c / 256.0 ), 256.0 ), mod( c, 256.0 ) ) / 255.0; return pow( v, vec3( 2.2 ) ); }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 figP = position; figure( figP, objectNormal );
vTint = unpackTint( part.x < 0.5 ? aTint.x : part.x < 1.5 ? aTint.y : part.x < 2.5 ? aTint.z : part.x < 3.5 ? aTint.w : part.x < 4.5 ? aTint2.x : part.x < 5.5 ? aTint2.y : part.x < 6.5 ? aTint2.z : 1710618.0 );`)
        .replace('#include <begin_vertex>', 'vec3 transformed = figP;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vTint * 1.18;')
    }
    this.far = this._mesh(geo, mat, 'figures')
    this.far.receiveShadow = true

    if (game.quality.shadows) {
      const g2 = figure()
      this.pose2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)
      g2.setAttribute('aPose', this.pose2)
      this.shade = this._mesh(g2, new THREE.MeshBasicMaterial(), 'figure-shadows')
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
      depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PARS).replace('#include <begin_vertex>', 'vec3 transformed = position, figN = vec3( 0.0, 1.0, 0.0 ); figure( transformed, figN );') }
      this.shade.customDepthMaterial = depth
      game.renderer.shadowOnly(this.shade)
      this.own = []
      game.renderer.shadowSwaps.add({
        begin: () => { for (const m of this.own) { m.userData.full = m.geometry; if (m.userData.low) m.geometry = m.userData.low } },
        end: () => { for (const m of this.own) m.geometry = m.userData.full },
      })
    }
  }

  _mesh(geo, mat, name) {
    const m = new THREE.InstancedMesh(geo, mat, MAX)
    m.name = name
    m.count = 0
    m.frustumCulled = false
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.raycast = () => {}
    this.game.scene.add(m)
    return m
  }

  _put(a, m, pose, i) {
    const vis = a.vis, r = vis.root, w = pose.array, o = i * 4, speed = Math.sqrt(a.vel.x * a.vel.x + a.vel.z * a.vel.z)
    _p.copy(r.position); _q.copy(r.quaternion)
    let drop = 0, bend = 0
    if (a.vehicle) { drop = 0.63 * vis.scale; bend = 1 } else if (!a.alive || a.downT) {
      if (vis.ragdollActive) vis.ragdollRoot(_p)
      _p.y += vis.ragdollActive ? 0.02 : 0.14
      _q.multiply(LIE)
      _p.addScaledVector(_s.set(0, 1, 0).applyQuaternion(_q), -0.95 * vis.scale)
    } else if (a.sit && a.sit !== 'lie') { drop = a.sit === 'stool' ? 0.8 : 0.84; bend = a.sit === 'stool' ? 0.8 : 1 } else if (a.crouch) { drop = 0.35; bend = 0.35 }
    _m.compose(_p, _q, _s.setScalar(vis.scale)).toArray(m.instanceMatrix.array, i * 16)
    w[o] = bend || !a.alive ? 0 : Math.sin(a._gait || 0) * Math.min(0.62, speed * 0.24)
    w[o + 1] = drop; w[o + 2] = bend
    w[o + 3] = a.weapon && !a.vehicle ? (a.aiming ? 2 : 1) : a.emote === 'handsup' ? -3 : -1
  }

  _colour(a, i) {
    const l = a.vis.look
    if (a._figLook !== l) {
      a._figLook = l
      const arms = l.sleeve ? l.sleeve === 'short' : BARE_ARMS[l.top]
      a._fig = [l.skin, l.hat && l.hat !== 'none' && l.hat !== 'headband' ? l.hatColor : l.hair ?? 0x2e1c12, l.team ?? l.topColor, l.bottomColor, arms ? l.skin : l.team ?? l.topColor, BARE_LEGS[l.bottom] ? l.skin : l.bottomColor, l.shoeColor ?? 0x22242c]
    }
    const c = a._fig
    const A = this.tint.array, B = this.tint2.array, k = i * 4, j = i * 3
    A[k] = c[0]; A[k + 1] = c[1]; A[k + 2] = c[2]; A[k + 3] = c[3]
    B[j] = c[4]; B[j + 1] = c[5]; B[j + 2] = c[6]
  }

  // after everybody has been placed for this frame
  update(dt) {
    const g = this.game, f = g._focus, Q = g.quality, near = Q.bodyShade ** 2, reach = Q.crowdShade ** 2, cast = g.sky.sun.castShadow
    const crowd = g.systems.get('people')?.crowd
    let n = 0, k = 0
    if (this.own) this.own.length = 0
    const all = g.targets()
    for (let i = 0; i < all.length; i++) {
      const a = all[i], vis = a.vis, r = vis.root
      if (!r.visible) continue
      const sp = Math.sqrt(a.vel.x * a.vel.x + a.vel.z * a.vel.z)
      if (sp > 0.05) a._gait = ((a._gait || 0) + dt * (2.6 + sp * 1.9)) % 6.2832
      if (vis.lod === 2 && crowd?.take(a)) { /* people: drawn as themselves, src/chars/people/Crowd.js */ } else if (vis.lod === 2 && n < MAX && !(a.vehicle && a.vehicle.kind !== 'bike')) { this._put(a, this.far, this.pose, n); this._colour(a, n); n++ }
      if (!this.shade) continue
      const d = (r.position.x - f.x) ** 2 + (r.position.z - f.z) ** 2
      const own = cast && d < near && vis.lod < 2 && !(a.vehicle && a.vehicle.kind !== 'bike')
      vis.mesh.castShadow = own
      if (own && vis.lod === 0 && vis.mesh.visible) { vis.mesh.userData.low = vis._geo?.low; this.own.push(vis.mesh) }
      vis.skin?.shade(own ? this.own : null) // people: src/chars/people/Person.js
      if (vis.weaponMesh) vis.weaponMesh.castShadow = own
      if (cast && !own && d < reach && k < MAX && !(a.vehicle && a.vehicle.kind !== 'bike')) this._put(a, this.shade, this.pose2, k++)
    }
    crowd?.flush(dt)
    this._flush(this.far, n, this._farParts ||= [this.far.instanceMatrix, this.pose, this.tint, this.tint2])
    if (this.shade) this._flush(this.shade, k, this._shadeParts ||= [this.shade.instanceMatrix, this.pose2])
  }

  _flush(m, n, attrs) {
    m.count = n
    if (m === this.far) m.visible = n > 0
    if (!n) return
    for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }

  clear() { if (this.own) this.own.length = 0; this.far.count = 0; this.far.visible = false; if (this.shade) this.shade.count = 0 }
}
