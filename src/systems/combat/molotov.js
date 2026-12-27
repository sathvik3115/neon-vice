// The molotov, built here: a rum bottle with a worn label, rum that keeps level and slops about, a cloth in its neck and a
// flame on the cloth. Origin at the middle of the bottle's body, where the hand holds it. Label and cloth: tools/weapons/molotov.py
import * as THREE from 'three'
import { fetchAsset } from '../../core/assets.js'

// radius and height of the glass, from the hollow under the foot to the lip
const OUT = [[0, -0.083], [0.022, -0.086], [0.030, -0.092], [0.0345, -0.091], [0.0372, -0.086], [0.038, -0.078], [0.038, 0.044], [0.0365, 0.058], [0.032, 0.071], [0.025, 0.083], [0.0185, 0.094], [0.0152, 0.106], [0.0142, 0.122], [0.0140, 0.146], [0.0168, 0.147], [0.0172, 0.150], [0.0172, 0.156], [0.0160, 0.159], [0.0112, 0.159]]
const IN = [[0, -0.078], [0.020, -0.081], [0.030, -0.085], [0.0338, -0.081], [0.035, -0.074], [0.035, 0.044], [0.0335, 0.057], [0.029, 0.069], [0.022, 0.081], [0.0155, 0.093], [0.0125, 0.106], [0.0118, 0.140], [0, 0.140]]
const LEVEL = 0.026, tex = new THREE.Texture(), flameU = { uT: { value: 0 } }
tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
let geo = null, mats = null, asked = false

const lathe = (p, n) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n)

// a strip of cloth along a line of points [x, y, z, width, twist], both sides drawn
function strip(line, u0, u1) {
  const p = [], uv = [], ix = []
  line.forEach(([x, y, z, w, a], i) => { for (const s of [-1, 0, 1]) { p.push(x + Math.cos(a) * w * s, y + (s ? 0 : 0.0015), z + Math.sin(a) * w * s + (s ? 0 : 0.003)); uv.push(u0 + (u1 - u0) * (s + 1) / 2, 1 - i / (line.length - 1)) } if (i) for (const k of [0, 1]) { const q = i * 3 + k; ix.push(q - 3, q, q - 2, q - 2, q, q + 1) } })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals()
  return g
}

function make() {
  const label = new THREE.CylinderGeometry(0.0384, 0.0384, 0.076, 24, 1, true, -1.25, 2.5); label.translate(0, -0.022, 0)
  const u = label.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 2)
  // stuffed into the neck, up over the lip and hanging down one side; the short end stands up and burns
  const long = strip([[0, 0.10, 0, 0.008, 0], [0.001, 0.135, 0, 0.010, 0.4], [0.002, 0.163, 0.002, 0.013, 0.7], [0.009, 0.176, 0.008, 0.016, 0.9], [0.020, 0.172, 0.014, 0.018, 1.0], [0.027, 0.152, 0.018, 0.019, 1.0], [0.030, 0.127, 0.020, 0.020, 0.9], [0.033, 0.103, 0.024, 0.017, 1.1], [0.034, 0.088, 0.025, 0.007, 1.5]].reverse(), 0.52, 0.98)
  const top = strip([[-0.001, 0.12, 0, 0.009, 1.5], [-0.002, 0.158, 0, 0.012, 1.2], [-0.006, 0.182, -0.002, 0.017, 0.9], [-0.004, 0.203, -0.004, 0.015, 0.5], [0.003, 0.220, -0.003, 0.009, 0.1], [0.009, 0.230, 0, 0.003, -0.4]], 0.52, 0.98)
  // the scorched end of the picture is at its top: that is the end of `top`, and the oily one of `long`
  const v = top.attributes.uv; for (let i = 0; i < v.count; i++) v.setY(i, 1 - v.getY(i)); const w = long.attributes.uv; for (let i = 0; i < w.count; i++) w.setY(i, w.getY(i) * 0.5)
  const plug = lathe([[0, 0.150], [0.0105, 0.150], [0.0125, 0.158], [0.012, 0.166], [0, 0.170]], 10), q = plug.attributes.uv; for (let i = 0; i < q.count; i++) { q.setX(i, 0.52 + q.getX(i) * 0.46); q.setY(i, 0.3 + q.getY(i) * 0.2) }
  const flame = new THREE.PlaneGeometry(0.085, 0.17, 1, 6); flame.translate(0, 0.075, 0)
  return { glass: lathe(OUT, 26), rum: lathe(IN, 22), label, long, top, plug, flame }
}

function materials() {
  const cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide })
  const fire = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: flameU,
    vertexShader: `uniform float uT; varying vec2 vP; varying float vS;
void main() {
  vP = uv; vec3 o = modelMatrix[3].xyz; vS = fract( o.x * 3.7 + o.z * 5.1 );
  // stands upright whatever the bottle does, and turns to the eye
  vec3 f = normalize( cameraPosition - o ), r = normalize( cross( vec3( 0.0, 1.0, 0.0 ), f ) );
  vec3 w = o + r * ( position.x + sin( uT * 9.0 + position.y * 40.0 ) * position.y * 0.10 ) + vec3( 0.0, position.y, 0.0 );
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`,
    fragmentShader: `uniform float uT; varying vec2 vP; varying float vS;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main() {
  vec2 p = vP; float y = p.y; p.x += ( n( vec2( p.x * 4.0, y * 5.0 - uT * 3.1 + vS * 9.0 ) ) - 0.5 ) * 0.55 * y;
  float x = abs( p.x - 0.5 ) * 2.0, w = 0.62 * pow( 1.0 - y, 0.75 ) * smoothstep( -0.06, 0.16, y );
  float e = n( vec2( p.x * 7.0, y * 6.0 - uT * 4.6 ) ) * 0.5 + 0.5, a = smoothstep( w, w * 0.25, x ) * smoothstep( 0.0, 0.45, e - y * 0.62 );
  vec3 c = mix( vec3( 1.0, 0.24, 0.03 ), vec3( 1.0, 0.62, 0.16 ), a * ( 1.0 - y * 0.6 ) ); c = mix( c, vec3( 0.25, 0.45, 1.0 ), smoothstep( 0.14, 0.0, y ) * 0.6 );
  gl_FragColor = vec4( c * a * 0.95, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  return {
    glass: new THREE.MeshStandardMaterial({ color: 0x6b4a22, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    label: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide }), cloth, fire,
  }
}

// rum below a plane that tilts with the bottle's movement: what is above it is not drawn, what is seen through it is the surface
function rum() {
  const u = { uTop: { value: new THREE.Vector4(0, 1, 0, 0) } }, m = new THREE.MeshStandardMaterial({ color: 0x5e2405, roughness: 0.15, side: THREE.DoubleSide, emissive: 0x2a1002 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTop = u.uTop
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRum;').replace('#include <project_vertex>', '#include <project_vertex>\nvRum = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRum; uniform vec4 uTop;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat rumD = dot( vRum, uTop.xyz ) - uTop.w; if ( rumD > 0.0 ) discard;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( ! gl_FrontFacing ) normal = normalize( ( viewMatrix * vec4( uTop.xyz, 0.0 ) ).xyz );')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif ( ! gl_FrontFacing ) diffuseColor.rgb = vec3( 0.55, 0.22, 0.04 ); else diffuseColor.rgb *= 1.0 + 1.6 * smoothstep( -0.05, 0.0, rumD );')
  }
  m.customProgramCacheKey = () => 'nv-rum'
  return { m, u }
}

const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Vector3(), _u = new THREE.Vector3()
export function molotov(fetchIt = true) {
  geo ||= make(); mats ||= materials()
  if (fetchIt && !asked) { asked = true; fetchAsset('weapons/molotov.webp?v=1', { as: 'blob', rounds: 2 }).then(async (b) => { const im = new Image(), url = URL.createObjectURL(b); im.src = url; await im.decode(); URL.revokeObjectURL(url); tex.image = im; tex.needsUpdate = true }).catch((e) => console.warn('[molotov]', e?.message || e)) }
  const g = new THREE.Group(), r = rum(), add = (geom, mat, order, shadow) => { const m = new THREE.Mesh(geom, mat); m.renderOrder = order; m.castShadow = !!shadow; m.receiveShadow = false; m.raycast = () => {}; g.add(m); return m }
  const liquid = add(geo.rum, r.m, 0); add(geo.label, mats.label, 0, true); add(geo.long, mats.cloth, 0, true); add(geo.top, mats.cloth, 0, true); add(geo.plug, mats.cloth, 0)
  add(geo.glass, mats.glass, 2, true)
  const fire = add(geo.flame, mats.fire, 3); fire.position.set(0.002, 0.205, -0.002); fire.frustumCulled = false
  // the surface is a pendulum: pushed by the bottle's acceleration, pulled level, and it settles
  const s = { t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), x: 0, z: 0, vx: 0, vz: 0, on: false }
  liquid.onBeforeRender = () => {
    const now = performance.now() / 1000, dt = Math.min(0.05, now - s.t); if (dt < 0.002) return
    flameU.uT.value = now % 1000; s.t = now
    const e = liquid.matrixWorld.elements; _p.set(e[12], e[13], e[14]); _u.set(e[4], e[5], e[6])
    if (s.on && _p.distanceToSquared(s.p) < 4) {
      _v.subVectors(_p, s.p).multiplyScalar(1 / dt); _q.subVectors(_v, s.v).multiplyScalar(1 / dt); s.v.copy(_v)
      const c = (a) => Math.max(-14, Math.min(14, a)), n = 6 // several small steps keep it steady
      for (let i = 0; i < n; i++) { const h = dt / n; s.vx += ((-c(_q.x) * 0.05 - s.x) * 150 - s.vx * 5) * h; s.vz += ((-c(_q.z) * 0.05 - s.z) * 150 - s.vz * 5) * h; s.x = Math.max(-0.9, Math.min(0.9, s.x + s.vx * h)); s.z = Math.max(-0.9, Math.min(0.9, s.z + s.vz * h)) }
    } else { s.v.set(0, 0, 0); s.on = true }
    s.p.copy(_p)
    // the height at which the bottle is as full as ever: upright it is LEVEL, lying down it is the middle
    const up = _u.y / (_u.length() || 1), k = u4(r.u.uTop.value, -s.x, 1, -s.z), h = LEVEL * Math.sign(up || 1) * up * up
    k.w = k.x * _p.x + k.y * (_p.y + h * _u.length()) + k.z * _p.z
  }
  g.userData.free = () => r.m.dispose()
  return g
}
const u4 = (v, x, y, z) => { const l = Math.hypot(x, y, z); return v.set(x / l, y / l, z / l, 0) }
