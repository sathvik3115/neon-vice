// Material and building blocks for things that are seen from far beyond the streamed city: boats, ships, aircraft.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// uHaze: metres at which the air has swallowed most of a shape; longer than the fog that hides the city's edge
export const FAR = { uHaze: { value: 1500 }, uLit: { value: 0 }, uBlink: { value: 0 }, uAir: { value: new THREE.Color() } }

// vertex colours are paint; the glow attribute is light of its own: above 0 windows and lamps, below 0 a strobe
export function farMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, FAR)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow, vFar;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = glow; vFar = length( mvPosition.xyz );')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHaze, uLit, uBlink; uniform vec3 uAir; varying float vGlow, vFar;')
      .replace('#include <opaque_fragment>', `
        float own = vGlow > 0.0 ? vGlow * uLit : -vGlow * uBlink * ( 0.25 + 0.75 * uLit );
        outgoingLight += vColor.rgb * own;
        float air = 1.0 - exp( -pow( vFar / uHaze, 1.6 ) * 1.4 );
        outgoingLight = mix( outgoingLight, uAir, clamp( air - min( own, 1.0 ) * 0.25, 0.0, 1.0 ) );
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'nv-far'
  return m
}

const c = new THREE.Color()
// geometry in one colour, moved into place: [geometry, colour, glow, x, y, z, rx, ry, rz]
export function build(parts) {
  const out = parts.map(([g, hex, glow = 0, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)))
    g.translate(x, y, z)
    g.computeVertexNormals()
    const n = g.attributes.position.count, col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow)
    c.setHex(hex)
    for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('glow', new THREE.BufferAttribute(gl, 1))
    return g
  })
  const m = mergeGeometries(out)
  out.forEach(g => g.dispose())
  return m
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
export const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n, 1)

// body lofted through cross-sections [z, half width, bottom y, top y, bottom half width]; +Z is forward
export function hull(sections) {
  const v = [], ring = ([z, w, y0, y1, b]) => [[-w, y1, z], [w, y1, z], [b, y0, z], [-b, y0, z]]
  const quad = (a, b, c2, d) => v.push(...a, ...b, ...c2, ...a, ...c2, ...d)
  for (let i = 0; i < sections.length - 1; i++) {
    const a = ring(sections[i]), b = ring(sections[i + 1])
    for (let k = 0; k < 4; k++) quad(a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4])
  }
  const a = ring(sections[0]), b = ring(sections[sections.length - 1])
  quad(a[0], a[1], a[2], a[3]); quad(b[3], b[2], b[1], b[0])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(v.length), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2))
  return g
}
