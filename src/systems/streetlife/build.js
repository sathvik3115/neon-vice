// Small mesh builder: coloured primitives merged into one geometry, so a whole object is a single draw.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1)

export class Build {
  constructor() { this.parts = [] }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s))
    const n = g.attributes.position.count, col = new Float32Array(n * 3)
    const paint = typeof color === 'function' ? color : null
    if (!paint) _c.set(color)
    for (let i = 0; i < n; i++) { if (paint) _c.set(paint(Math.floor(i / 3), i)); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.parts.push(g)
    return this
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz) }
  cyl(r0, r1, h, color, x, y, z, seg = 8, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rx, ry, rz) }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, seg = 7, rx, ry, rz) { const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)); g.scale(sx, sy, sz); return this.add(g, color, x, y, z, rx, ry, rz) }
  // one triangle, visible from both sides
  tri(a, b, c, color) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...b]), 3))
    g.computeVertexNormals()
    return this.add(g, color)
  }
  done() { const g = mergeGeometries(this.parts); this.parts = []; g.computeBoundingSphere(); return g }
}
