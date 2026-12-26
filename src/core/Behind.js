// What stands behind something else and need not be drawn. After each picture its depth is shrunk to a small map of the
// farthest thing per spot and read back a few pictures later, without waiting. Whoever asks hides() gets a careful
// answer: anything at the edge of the picture, near an edge that moves, or behind something that drives or walks counts
// as visible.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const W = 128, H = 72, SPAN = 1300, EDGE = 1.008
const _p = new THREE.Vector3()

const LOST = ['webglcontextlost', 'webglcontextrestored']

export class Behind {
  constructor(three, depth) {
    this.r = three; this.gl = three.getContext()
    this.on = true
    this.n = 0             // goes up with every new map; 0: there is none
    this.camera = null
    this.movers = null     // (mark) => mark(x, y, z, half its width, height and length, sine and cosine of its yaw) for everything that moves
    this.D = new Float32Array(W * H); this.rows = new Float32Array(W * H)
    this.wide = [1, 2, 4, 8, 16].map(() => new Float32Array(W * H))   // farthest within so many spots
    this.raw = new Uint8Array(W * H * 4)
    this.M = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.C = new THREE.Matrix4(); this.f = this.fx = 1   // of the map in use
    this.next = { M: new THREE.Matrix4(), at: new THREE.Vector3(), C: new THREE.Matrix4(), f: 1, fx: 1 }     // of the one on its way
    this.last = new THREE.Vector3(1e9, 0, 0); this.pace = 0; this.slip = 0; this.fresh = 15
    this.wait = null; this.buffer = null
    this.target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    // again when it is back: what was made in between belongs to nobody
    this._gone = () => { this.wait = this.buffer = null; this.drop() }
    for (const e of LOST) three.domElement.addEventListener(e, this._gone)
    this.uniforms = { tDepth: { value: depth }, uSize: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 } }
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'behind', uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; uniform highp sampler2D tDepth; uniform vec2 uSize; uniform float uNear, uFar;
        void main(){ ivec2 a = ivec2(floor((gl_FragCoord.xy - 0.5) * uSize)), b = min(ivec2(ceil((gl_FragCoord.xy + 0.5) * uSize)), textureSize(tDepth, 0)) - 1;
          float d = 0.0;
          for (int y = a.y; y <= b.y; y++) for (int x = a.x; x <= b.x; x++) d = max(d, texelFetch(tDepth, ivec2(x, y), 0).r);
          float z = min(uNear * uFar / (uFar - d * (uFar - uNear)) / ${SPAN}.0, 1.0), k = ceil(z * 65535.0);
          gl_FragColor = vec4(floor(k / 256.0) / 255.0, mod(k, 256.0) / 255.0, 0.0, 1.0); }`,
    }))
  }

  drop() { this.n = 0; this.cut = true }

  dispose() {
    for (const e of LOST) this.r.domElement.removeEventListener(e, this._gone)
    if (this.wait) this.gl.deleteSync(this.wait)
    if (this.buffer) this.gl.deleteBuffer(this.buffer)
    this._gone(); this.target.dispose(); this.quad.material.dispose(); this.quad.dispose()
  }

  // before a picture: is a map ready?
  update(camera) {
    const e = camera.matrixWorld.elements, step = Math.sqrt((e[12] - this.last.x) ** 2 + (e[13] - this.last.y) ** 2 + (e[14] - this.last.z) ** 2)
    this.last.set(e[12], e[13], e[14])
    if (camera !== this.camera || step > 4) { this.camera = camera; this.pace = 0; this.drop() } else this.pace = Math.max(step, this.pace * 0.9)
    _p.set(e[12], e[13], e[14])
    if (this.wait) this._read()
    if (this.n && _p.distanceTo(this.at) > this.slip) this.n = 0
    this.fresh = this.n ? this._sides(camera) : 15
  }

  // at which sides something has come into the picture since: 1 left, 2 right, 4 below, 8 above
  _sides(camera) {
    const m = this.M.elements, e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements
    let s = 0
    for (let i = 0; i < 4; i++) {
      const a = (i & 1 ? 1 : -1) / p[0], b = (i & 2 ? 1 : -1) / p[5], x = e[0] * a + e[4] * b - e[8], y = e[1] * a + e[5] * b - e[9], z = e[2] * a + e[6] * b - e[10]
      const w = m[3] * x + m[7] * y + m[11] * z, u = (m[0] * x + m[4] * y + m[8] * z) / w, v = (m[1] * x + m[5] * y + m[9] * z) / w
      if (w <= 0) return 15
      if (u < -EDGE) s |= 1; if (u > EDGE) s |= 2; if (v < -EDGE) s |= 4; if (v > EDGE) s |= 8
    }
    return s
  }

  _read() {
    const gl = this.gl, s = gl.clientWaitSync(this.wait, 0, 0)
    if (s === gl.TIMEOUT_EXPIRED) return
    gl.deleteSync(this.wait); this.wait = null
    if (s === gl.WAIT_FAILED) return
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.raw)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    if (this.cut) { this.cut = false; return }
    if (this.raw[3] !== 255) return // nothing was read
    const D = this.D, R = this.raw
    for (let i = 0, j = 0; i < D.length; i++, j += 4) D[i] = (R[j] * 256 + R[j + 1]) / 65535 * SPAN
    this.M.copy(this.next.M); this.at.copy(this.next.at); this.f = this.next.f; this.fx = this.next.fx; this.C.copy(this.next.C)
    this.n = (this.serial = (this.serial || 0) + 1)
    // how far the eye is from where the map was made, and may be before the next one comes
    this.slip = _p.distanceTo(this.at) + this.pace * 3 + 0.04
    this.movers?.(this._mark ??= (x, y, z, a, h, l, s, c) => this._open(x, y, z, a, h, l, s, c))
    this._slide()
  }

  // An edge slides over what is behind it when the eye moves, the more the closer it is: every spot takes the farthest
  // depth of the spots that can slide onto it, or none at all when that are too many.
  _slide() {
    const D = this.D, R = this.rows, k = this.slip * this.f
    let from = D, close = 1e9
    for (let q = 0; q < D.length; q++) if (D[q] < close) close = D[q]
    const most = k / close
    for (let i = 0; i < 5 && (!i || most > 1 << (i - 1)); i++) {
      const to = this.wide[i], by = i ? 1 << (i - 1) : 1
      for (let y = 0, q = 0; y < H; y++) for (let x = 0; x < W; x++, q++) {
        let d = from[q]
        if (x >= by && from[q - by] > d) d = from[q - by]
        if (x < W - by && from[q + by] > d) d = from[q + by]
        R[q] = d
      }
      for (let q = 0, up = by * W, end = W * H; q < end; q++) {
        let d = R[q]
        if (q >= up && R[q - up] > d) d = R[q - up]
        if (q < end - up && R[q + up] > d) d = R[q + up]
        to[q] = d
      }
      from = to
    }
    const [a, b, c, e, h] = this.wide
    for (let q = 0; q < D.length; q++) { const n = k / D[q]; R[q] = n <= 1 ? a[q] : n <= 2 ? b[q] : n <= 4 ? c[q] : n <= 8 ? e[q] : n <= 16 ? h[q] : SPAN }
    this.rows = D; this.D = R
  }

  // after a picture; three still has the picture's depth
  capture(camera) {
    if (!this.on || this.wait || camera !== this.camera) return
    const gl = this.gl, u = this.uniforms, d = u.tDepth.value.image, N = this.next
    u.uSize.value.set(d.width / W, d.height / H); u.uNear.value = camera.near; u.uFar.value = camera.far
    this.r.setRenderTarget(this.target)
    this.quad.render(this.r)
    if (!this.buffer) { this.buffer = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, this.raw.length, gl.STREAM_READ) } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.wait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    N.M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); N.at.setFromMatrixPosition(camera.matrixWorld); N.f = camera.projectionMatrix.elements[5] * H / 2; N.fx = camera.projectionMatrix.elements[0] * W / 2; N.C.copy(camera.matrixWorld)
    this.cut = false
  }

  // Something that moves hides nothing: the spots that lie on it are opened, the ground and the things beside it stay.
  _open(x, y, z, a, h, l, sin, cos) {
    const m = this.M.elements, e = this.C.elements, D = this.D, p0 = this.fx * 2 / W, p1 = this.f * 2 / H
    const w = m[3] * x + m[7] * y + m[11] * z + m[15], u = m[0] * x + m[4] * y + m[8] * z + m[12], v = m[1] * x + m[5] * y + m[9] * z + m[13]
    const t = Math.abs(e[0] * sin + e[2] * cos), o = Math.sqrt(Math.max(0, 1 - t * t)), r = t * l + o * a, d = o * l + t * a + h * 0.3
    if (w < -d || Math.abs(u) - p0 * r > w + d || Math.abs(v) - p1 * (h + d * 0.3) > w + d) return // not in the picture
    const k = w < d + 0.3 ? 1e4 : 1 / (w - d), X = u / Math.max(w, 0.1), Y = v / Math.max(w, 0.1), kx = k * (p0 * r + Math.abs(X) * d), ky = k * (p1 * (h + d * 0.3) + Math.abs(Y) * d)
    const x0 = Math.max(0, Math.floor((X - kx + 1) * W / 2) - 1), x1 = Math.min(W - 1, Math.ceil((X + kx + 1) * W / 2) + 1), y0 = Math.max(0, Math.floor((Y - ky + 1) * H / 2) - 1), y1 = Math.min(H - 1, Math.ceil((Y + ky + 1) * H / 2) + 1)
    for (let j = y0; j <= y1; j++) for (let i = x0, q = j * W + x0; i <= x1; i++, q++) {
      const c = D[q]
      if (c > w + d + 1 || c < w - d - 1) continue
      const s = ((i + 0.5) * 2 / W - 1) * c / p0, n = ((j + 0.5) * 2 / H - 1) * c / p1
      if (Math.abs(e[1] * s + e[5] * n - e[9] * c + e[13] - y) > h) continue
      const f = e[0] * s + e[4] * n - e[8] * c + e[12] - x, g = e[2] * s + e[6] * n - e[10] * c + e[14] - z
      if (Math.abs(f * cos - g * sin) < a && Math.abs(f * sin + g * cos) < l) D[q] = SPAN
    }
  }

  // 0 seen, else 16 for hidden, with the sides at which it sticks out of the picture: good as long as nothing is fresh there
  hides(ax, ay, az, bx, by, bz) {
    if (!this.n || !this.on) return 0
    const m = this.M.elements
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9, near = 1e9, back = 0
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? bx : ax, y = i & 2 ? by : ay, z = i & 4 ? bz : az, w = m[3] * x + m[7] * y + m[11] * z + m[15]
      if (w < 0.5) { back++; continue }
      const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w
      if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (w < near) near = w
    }
    if (back) return back === 8 ? 31 : 0
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) {
      // outside the picture, and too far outside to slide in
      const e = 1 + (1 + this.slip * this.f / near) * 2 / H
      return x1 < -e ? 17 : x0 > e ? 18 : y1 < -e ? 20 : y0 > e ? 24 : 0
    }
    const part = (x0 < -1 ? 1 : 0) | (x1 > 1 ? 2 : 0) | (y0 < -1 ? 4 : 0) | (y1 > 1 ? 8 : 0)
    x0 = Math.max(-1, x0); y0 = Math.max(-1, y0)
    near -= 0.5 + this.slip
    x0 = Math.floor((x0 + 1) * W / 2); x1 = Math.min(W - 1, Math.floor((x1 + 1) * W / 2)); y0 = Math.floor((y0 + 1) * H / 2); y1 = Math.min(H - 1, Math.floor((y1 + 1) * H / 2))
    const D = this.D
    for (let j = y1; j >= y0; j--) for (let i = x0, q = j * W + x0; i <= x1; i++, q++) if (D[q] >= near) return 0
    return 16 | part
  }
}
