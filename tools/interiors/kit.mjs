// The modular kit. A place is a Cell: patches (what you see), boxes (what you bump into), parts that move, lights,
// and named points. Cell space: the entrance is at the origin, +Z leads into the building, +Y is up, metres.
// Every surface is a patch: a small grid of points that gets its own rectangle in the light map.
import fs from 'node:fs'
import { piece, PACK } from './packs/mesh.mjs'
export const KIT = JSON.parse(fs.readFileSync(new URL('./kit.json', import.meta.url)))
const L = KIT.layers
const hex = (c) => typeof c === 'number' ? [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255] : c
export const lin = (c) => hex(c).map(v => v ** 2.2)
// material: m('wood', 0x8a5a33, { size, gloss, fit, sub, e, eg })
//   fit: the picture fills the face; sub: strip 0..3 of a lettering tile; e: glow; eg: light group of the glow
export const m = (name, tint = 0xffffff, o = {}) => { const l = L[name]; if (!l) throw new Error('no surface ' + name); return { name, layer: l.i, tint: hex(tint), size: l.size, gloss: l.gloss, cut: l.cut, avg: l.avg.map((v, i) => v * lin(tint)[i]), e: 0, eg: 'main', ...o } }
const GROUPS = ['main', 'day', 'a', 'b']
// walls and other surfaces that take another colour at every door: m(name, tint, { paint: true })
export const glow = (c, e = 2, eg = 'main') => m('white', c, { e, eg, gloss: 0 })

export class Cell {
  constructor(type, o = {}) {
    Object.assign(this, { type, ambient: [0.05, 0.05, 0.055], density: 10, ...o })
    this.patches = []; this.boxes = []; this.parts = []; this.lights = []; this.uses = []; this.seats = []; this.npcs = []; this.anchors = {}; this.spots = []; this.links = []
    this.levels = []
    this.meshes = []; this.tex = []
    this.tf = [{ x: 0, y: 0, z: 0, yaw: 0 }]
    this.part = 0
    this.solid = true
  }

  // ---- placing ----
  at(x, z, yaw, fn, y = 0) {
    const [X, Y, Z] = this.p(x, y, z)
    this.tf.push({ x: X, y: Y, z: Z, yaw: this.t.yaw + yaw })
    const r = fn(this)
    this.tf.pop()
    return r
  }
  get t() { return this.tf[this.tf.length - 1] }
  p(x, y, z) { const t = this.t, s = Math.sin(t.yaw), c = Math.cos(t.yaw); return [t.x + x * c + z * s, t.y + y, t.z - x * s + z * c] }
  d(x, y, z) { const s = Math.sin(this.t.yaw), c = Math.cos(this.t.yaw); return [x * c + z * s, y, -x * s + z * c] }
  yaw(a) { return Math.atan2(Math.sin(a + this.t.yaw), Math.cos(a + this.t.yaw)) }

  // ---- surfaces ----
  // f(s, t) gives a point in local space; su, sv the size in metres for the picture and the light map
  patch(nu, nv, f, su, sv, mat, { two = false, dens = 1, wrap = false } = {}) {
    const P = new Float32Array((nu + 1) * (nv + 1) * 3), UV = new Float32Array((nu + 1) * (nv + 1) * 2)
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
      const s = i / nu, t = j / nv, q = this.p(...f(s, t))
      P.set(q, k * 3)
      let u, v
      if (mat.sub !== undefined) { u = s; v = 1 - (mat.sub + 1 - t) / 4 } else if (mat.fit) { const w = mat.fit === true ? [0, 0, 1, 1] : mat.fit; u = w[0] + s * (w[2] - w[0]); v = w[1] + t * (w[3] - w[1]) } else { u = s * su / mat.size; v = t * sv / (mat.sizeV || mat.size); if (mat.turn) [u, v] = [v, u] }
      UV[k * 2] = u; UV[k * 2 + 1] = v
    }
    this.patches.push({ nu, nv, P, UV, su, sv, mat, two: two || mat.cut, dens, part: this.part, wrap })
  }
  quad(o, u, v, mat, opt) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v)
    if (lu < 1e-4 || lv < 1e-4) return
    this.patch(1, 1, (s, t) => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t], lu, lv, mat, opt)
  }
  // box from corner to corner. mats: one material or { x, X, z, Z, top, bot, side }; null leaves a face out
  box(x0, y0, z0, x1, y1, z1, mat, { col = false, dens = 0.7, bot = false } = {}) {
    const g = mat.layer !== undefined ? { side: mat, top: mat, bot: bot ? mat : null } : mat
    const f = (k) => g[k] !== undefined ? g[k] : 'xXzZ'.includes(k) ? g.side : null
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, o = { dens }
    if (f('Z')) this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], f('Z'), o)
    if (f('z')) this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0], f('z'), o)
    if (f('X')) this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0], f('X'), o)
    if (f('x')) this.quad([x0, y0, z0], [0, 0, d], [0, h, 0], f('x'), o)
    if (f('top')) this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], f('top'), o)
    if (f('bot')) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d], f('bot'), o)
    if (col) this.col(x0, y0, z0, x1, y1, z1)
  }
  // box given by the middle of its foot
  cb(x, y, z, w, h, d, mat, o) { this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, mat, o) }
  col(x0, y0, z0, x1, y1, z1) { if (!this.solid) return; const c = this.p((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.boxes.push({ c, h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], yaw: this.t.yaw, part: this.part }) }
  // slanted box: the middle of its top edge line runs from (x, y0, z0) up to (x, y1, z1); t thick, h above that line
  ramp(x, w, y0, z0, y1, z1, t = 0.3, h = 0) {
    const a = Math.atan2(y1 - y0, z1 - z0), len = Math.hypot(y1 - y0, z1 - z0), k = (h - t) / 2, c = this.p(x, (y0 + y1) / 2 + k * Math.cos(a), (z0 + z1) / 2 - k * Math.sin(a))
    this.boxes.push({ c, h: [w / 2, (t + h) / 2, len / 2], yaw: this.t.yaw, part: 0, pitch: a })
  }
  // straight flight of stairs up along +z, its foot at the origin; belt 1 or -1 makes it an escalator that runs up or down.
  // people, guards and police find their way over it by the link it leaves behind
  flight(w, run, rise, { steps = Math.round(rise / 0.175), belt = 0, tread = m('terrazzo', 0xd8d0c4, { gloss: 0.5 }), riser = tread, side = m('plaster', 0xe8e2d6), rail = m('metal', 0xc8c4bc, { gloss: 0.8 }), rails = [-1, 1], under = side, speed = 0.62 } = {}) {
    const n = steps, d = run / n, h = rise / n, x = w / 2, up = [0, rise, run]
    const stair = (i, y) => { this.quad([x, y, i * d], [-w, 0, 0], [0, h, 0], riser, { dens: 0.5 }); this.quad([-x, y + h, (i + 1) * d], [w, 0, 0], [0, 0, -d], tread, { dens: 0.5 }) }
    if (belt) {
      // the steps are one part that slides by a step and starts again; its ends hide under the floor plates
      this.move({ kind: 'belt', slide: [0, h, d], rate: speed / Math.hypot(h, d) * belt }, () => { for (let i = -1; i < n; i++) stair(i, (i - 1) * h) })
      this.ramp(0, w + 0.24, 0, d / 2, rise, run + d / 2)
      this.box(-x - 0.12, 0, -0.5, x + 0.12, 0.012, d * 0.9, { top: m('tread', 0x9a9a9e, { gloss: 0.7 }), side: rail }); this.box(-x - 0.12, rise - 0.05, run - 0.02, x + 0.12, rise + 0.012, run + d + 0.5, { top: m('tread', 0x9a9a9e, { gloss: 0.7 }), side: rail })
    } else {
      for (let i = 0; i < n; i++) { stair(i, i * h); this.patches[this.patches.length - 1].floor = true }
      this.ramp(0, w, 0, -d / 2, rise, run - d / 2); this.col(-x, rise - 0.3, run - d / 2, x, rise, run + 0.02)
    }
    const lo = belt ? -h * 1.6 : -0.12, H = belt ? 1.02 : 0.98
    this.quad([-x, lo - 0.14, 0], [w, 0, 0], up, under, { dens: 0.5 })
    for (const s of [-1, 1]) {
      const X = s * x, t = 0.12, on = rails.includes(s), top = on && belt ? H - 0.1 : 0.2
      const a = s < 0 ? X - t : X, b = a + t, y = lo - 0.14
      this.quad([a, rise + y, run], [0, -rise, -run], [0, top - y, 0], side, { dens: 0.6 }); this.quad([b, y, 0], up, [0, top - y, 0], side, { dens: 0.6 })
      this.quad([a, top, 0], up, [t, 0, 0], belt ? rail : side, { dens: 0.4 }); this.quad([a, y, 0], [t, 0, 0], [0, top - y, 0], side, { dens: 0.4, two: true })
      if (!on) continue
      const m0 = (a + b) / 2
      if (belt) { for (const [y0, z0, y1, z1] of [[0, -0.45, 0, 0], [0, 0, rise, run], [rise, run, rise, run + 0.7]]) this.bar([m0, y0 + H, z0], [m0, y1 + H, z1], 0.045, m('rubber', 0x26262a), 6); this.box(a, 0, -0.45, b, H - 0.05, 0, side, { dens: 0.4 }); this.box(a, rise - 0.3, run, b, rise + H - 0.05, run + 0.7, side, { dens: 0.4 }) } else {
        this.bar([m0, H, 0], [m0, rise + H, run], 0.028, rail, 6); this.bar([m0, H * 0.6, 0], [m0, rise + H * 0.6, run], 0.014, rail, 4)
        for (let i = 0, k = Math.round(run / 1.1); i <= k; i++) this.bar([m0, rise * i / k + 0.15, run * i / k], [m0, rise * i / k + H, run * i / k], 0.018, rail, 5)
      }
      { const z0 = belt ? 0 : 0.55; this.ramp(m0, t, rise * z0 / run, z0, rise, run, 0.3, H) } if (belt) { this.col(a, 0, -0.45, b, H, 0); this.col(a, rise, run, b, rise + H, run + 0.7) }
    }
    this.links.push({ a: this.p(0, 0, -0.75), b: this.p(0, rise, run + (belt ? 1 : 0.6)), foot: 0.75, head: belt ? 1 : 0.6, w, ...(belt ? { belt: belt * speed } : {}) })
  }
  // turned shape: profile [[radius, height], ...] from the bottom up
  lathe(x, y, z, prof, mat, { seg = 12, dens = 0.8, two = false } = {}) {
    let len = 0; const at = [0]
    for (let i = 1; i < prof.length; i++) at.push(len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
    const n = prof.length - 1, r = Math.max(...prof.map(q => q[0]))
    this.patch(seg, n, (s, t) => { const q = prof[Math.round(t * n)], a = -s * Math.PI * 2; return [x + Math.sin(a) * -q[0], y + q[1], z + Math.cos(a) * q[0]] }, Math.PI * 2 * r, len, mat, { dens, wrap: true, two })
  }
  cyl(x, y, z, r, h, mat, o = {}) { this.lathe(x, y, z, [[r, 0], [r, h]], mat, o); if (o.top !== false) this.disc(x, y + h, z, r, o.topMat || mat, o) }
  disc(x, y, z, r, mat, { seg = 12, down = false, dens = 0.8 } = {}) { this.patch(seg, 1, (s, t) => { const a = s * Math.PI * 2, q = r * (1 - t); return [x + Math.sin(a) * q * (down ? -1 : 1), y, z + Math.cos(a) * q] }, r * 2, r * 2, { ...mat, fit: true }, { dens, wrap: true, two: true }) }
  // round bar between two points
  bar(a, b, r, mat, seg = 6) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n = d.map(v => v / l), up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = (p) => { const k = Math.hypot(...p); return p.map(v => v / k) }
    const e = nm(c(up, n)), g = c(n, e)
    this.patch(seg, 1, (s, t) => { const q = s * Math.PI * 2, x = Math.cos(q) * r, y = Math.sin(q) * r; return [0, 1, 2].map(k => a[k] + d[k] * t + e[k] * x + g[k] * y) }, r * 6.28, l, mat, { dens: 0.5, wrap: true })
  }
  // upholstery: a box with fat round edges
  soft(x0, y0, z0, x1, y1, z1, mat, { k = 5, col = false } = {}) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], pw = (v) => Math.sign(v) * Math.abs(v) ** (2 / k)
    this.patch(16, 8, (s, t) => { const a = s * Math.PI * 2 + Math.PI / 4, b = (t - 0.5) * Math.PI, cb = pw(Math.cos(b)); return [c[0] - h[0] * cb * pw(Math.cos(a)), c[1] + h[1] * pw(Math.sin(b)), c[2] + h[2] * cb * pw(Math.sin(a))] }, (h[0] + h[2]) * 4, h[1] * 2 + Math.min(h[0], h[2]) * 2, mat, { dens: 0.8, wrap: true })
    if (col) this.col(x0, y0, z0, x1, y1, z1)
  }

  // a picture from public/interiors/furn (a pack's, a surface, lettering) as a material: size = metres of one repeat
  pm(name, tint = 0xffffff, o = {}) {
    const t = PACK.textures[name]
    if (!t) throw new Error('no picture ' + name)
    let i = this.tex.indexOf(name)
    if (i < 0) i = this.tex.push(name) - 1
    return { name, layer: 128 + i, tint: hex(tint), size: 1, gloss: 0.08, cut: t.cut, avg: t.avg.map((v, c) => v * hex(tint)[c] ** 2.2), e: 0, eg: 'main', ...o }
  }

  // ---- furniture from the interior packs (tools/interiors/packs) ----
  // one piece standing on y, facing yaw; s: size; tint: colour over its pictures; col: false = walk through,
  // or boxes [[x0, y0, z0, x1, y1, z1], ...] in the piece's own space instead of one box round it
  item(name, x, z, yaw = 0, { y = 0, s = 1, tint = 0xffffff, col, gloss = 0.14, mats = {} } = {}) {
    const it = piece(name)
    this.at(x, z, yaw, () => {
      it.groups.forEach((g, k) => {
        const spec = mats[k] ?? it.mats[k], shade = hex(spec.tint ?? 0xffffff).map((v, i) => v * hex(tint)[i])
        let mat, U = g.U
        // laid on from the side each corner faces, one repeat every `size` metres
        const boxed = (size) => {
          const U = new Float32Array(g.U.length)
          for (let v = 0; v < g.P.length / 3; v++) {
            const nx = Math.abs(g.N[v * 3]), ny = Math.abs(g.N[v * 3 + 1]), nz = Math.abs(g.N[v * 3 + 2]), px = g.P[v * 3] * s, py = g.P[v * 3 + 1] * s, pz = g.P[v * 3 + 2] * s
            U[v * 2] = (nx > ny && nx > nz ? pz : px) / size; U[v * 2 + 1] = (ny > nx && ny > nz ? pz : py) / size
          }
          return U
        }
        const picture = spec.tex || spec.pic // pic: one of our own pictures, laid on by `box` metres
        if (picture) {
          let i = this.tex.indexOf(picture); if (i < 0) i = this.tex.push(picture) - 1
          const t = PACK.textures[picture]
          mat = { layer: 128 + i, tint: shade, gloss: spec.gloss ?? gloss, cut: t.cut, avg: t.avg.map((v, c) => v * shade[c] ** 2.2), e: spec.e || 0, eg: 'main', uvk: 4096 }
          if (spec.box) U = boxed(spec.box)
        } else {
          mat = { ...m(spec.kit, shade, { gloss: spec.gloss ?? gloss }), e: spec.e || 0, uvk: 512 }
          U = boxed(mat.size)
        }
        const n = g.P.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3)
        for (let v = 0; v < n; v++) {
          P.set(this.p(g.P[v * 3] * s, y + g.P[v * 3 + 1] * s, g.P[v * 3 + 2] * s), v * 3)
          N.set(this.d(g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]), v * 3)
        }
        this.meshes.push({ P, N, U, I: g.I, mat, part: this.part })
      })
      if (col === false || (col === undefined && !it.col)) return
      const [w, h, d] = it.size.map(v => v * s)
      for (const b of Array.isArray(col) ? col : [[-w / 2, 0, -d / 2, w / 2, h, d / 2]]) this.col(b[0], y + b[1], b[2], b[3], y + b[4], b[5])
    })
    return it.size.map(v => v * s)
  }

  // ---- shell ----
  level(y, x0, z0, x1, z1) { const o = this.levels.find(l => l.y === y); if (o) { o.x0 = Math.min(o.x0, x0); o.z0 = Math.min(o.z0, z0); o.x1 = Math.max(o.x1, x1); o.z1 = Math.max(o.z1, z1); return } this.levels.push({ y, x0, z0, x1, z1 }) }
  floor(x0, z0, x1, z1, mat, y = 0) { this.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], mat); this.patches[this.patches.length - 1].floor = true; this.col(x0, y - 0.3, z0, x1, y, z1) }
  ceil(x0, z0, x1, z1, y, mat) { this.quad([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], mat); this.col(x0, y, z0, x1, y + 0.3, z1) }
  // wall along x or z between two points. A is the material on the side the walker has on the right hand (+x along z...),
  // see `side`: 'both', or 'A' / 'B' when only one side can be seen. holes: [{ at, w, h = 2.4, y = 0, frame }]
  wall(ax, az, bx, bz, h, A, B = A, { y = 0, t = 0.2, holes = [], skirt = null, cornice = null, side = 'both', dado = null } = {}) {
    const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax)
    this.at(ax, az, yaw, () => {
      // local: along +x, side A faces +z, side B faces -z
      const seg = [], hs = [...holes].sort((p, q) => p.at - q.at)
      let x = 0
      for (const o of hs) { const a = o.at - o.w / 2, b = o.at + o.w / 2, oh = o.h ?? 2.4, oy = o.y ?? 0; if (a > x) seg.push([x, a, 0, h]); if (oy > 0) seg.push([a, b, 0, oy]); if (oy + oh < h) seg.push([a, b, oy + oh, h]); x = b }
      if (x < len) seg.push([x, len, 0, h])
      const both = side === 'both', T = t / 2
      const ends = both ? A : null
      for (const [a, b, lo, hi] of seg) {
        if (side !== 'B') this.quad([a, lo, T], [b - a, 0, 0], [0, hi - lo, 0], A)
        if (side !== 'A') this.quad([b, lo, -T], [a - b, 0, 0], [0, hi - lo, 0], B)
        this.patches.slice(both ? -2 : -1).forEach((q, i) => { for (let k = 0; k < 4; k++) { q.UV[k * 2] += (both && i ? len - b : a) / q.mat.size * (q.mat.fit ? 0 : 1); q.UV[k * 2 + 1] += lo / q.mat.size * (q.mat.fit ? 0 : 1) } })
        this.col(a, lo, -T, b, hi, T)
        for (const [s, on] of [[1, side !== 'B'], [-1, side !== 'A']]) if (on) {
          const z0 = s > 0 ? T : -T - 0.025, z1 = s > 0 ? T + 0.025 : -T
          if (skirt && lo === 0) this.box(a, 0, z0, b, 0.13, z1, { side: skirt, top: skirt, x: null, X: null, [s > 0 ? 'z' : 'Z']: null })
          if (cornice && hi === h) { this.box(a, h - 0.1, z0, b, h, z1 + (s > 0 ? 0.03 : 0), { side: cornice, bot: cornice, top: null, x: null, X: null, [s > 0 ? 'z' : 'Z']: null }) }
          if (dado && lo === 0 && hi > 1.1) { this.box(a, 1.02, z0, b, 1.09, z1 + (s > 0 ? 0.015 : 0), { side: dado, top: dado, bot: dado, x: null, X: null, [s > 0 ? 'z' : 'Z']: null }) }
        }
      }
      for (const o of hs) {
        const a = o.at - o.w / 2, b = o.at + o.w / 2, lo = o.y ?? 0, hi = lo + (o.h ?? 2.4), fm = o.frame === null ? null : o.frame || skirt || A, r = o.frame === null ? 0 : 0.07, zf = side === 'B' ? T : T + 0.02, zb = side === 'A' ? T : T + 0.02
        const jm = fm || ends || A
        // reveals, with a slim frame around them
        this.quad([a, lo, T], [0, 0, -t], [0, hi - lo, 0], jm); this.quad([b, lo, -T], [0, 0, t], [0, hi - lo, 0], jm); this.quad([a, hi, -T], [b - a, 0, 0], [0, 0, t], jm)
        if (lo > 0) this.quad([a, lo, T], [b - a, 0, 0], [0, 0, -t], jm); else if (both) { this.quad([a, 0.001, T], [b - a, 0, 0], [0, 0, -t], m('metal', 0x8a8478)); this.col(a, -0.3, -T, b, 0, T) }
        if (r) for (const [s, on, q] of [[1, side !== 'B', zf], [-1, side !== 'A', zb]]) if (on) {
          const z0 = s > 0 ? T : -q, z1 = s > 0 ? q : -T, hide = { [s > 0 ? 'z' : 'Z']: null }
          this.box(a - r, lo ? lo - r : 0, z0, a, hi + r, z1, { side: jm, top: jm, ...hide }); this.box(b, lo ? lo - r : 0, z0, b + r, hi + r, z1, { side: jm, top: jm, ...hide }); this.box(a, hi, z0, b, hi + r, z1, { side: jm, top: jm, x: null, X: null, ...hide })
          if (lo) this.box(a - r, lo - r, z0, b + r, lo, z1 + (s > 0 ? 0.06 : 0), { side: jm, top: jm, bot: jm, ...hide })
        }
      }
    }, y)
  }
  // plain room: floor, ceiling and four outer walls seen from the inside. holes: { n, e, s, w: [...] }, s is the entrance side (z0)
  room(x0, z0, x1, z1, h, { floor, ceil, wall, y = 0, holes = {}, walls = {}, t = 0.2, ...o }) {
    if (floor) this.floor(x0, z0, x1, z1, floor, y)
    if (ceil) this.ceil(x0, z0, x1, z1, y + h, ceil)
    const w = (k, ...a) => { if (walls[k] !== null) this.wall(...a, h, walls[k] || wall, walls[k] || wall, { y, side: 'A', holes: holes[k] || [], t, ...o }) }
    // the inner face of each wall lies on the room edge
    const q = t / 2
    w('s', x0, z0 - q, x1, z0 - q); w('n', x1, z1 + q, x0, z1 + q)
    w('w', x0 - q, z1, x0 - q, z0); w('e', x1 + q, z0, x1 + q, z1)
  }
  // several rooms that stand 0.2 m apart, each with its own walls. rooms: [[x0, z0, x1, z1, { floor, ceil, wall, h, ... }]]
  // openings: [x, z, w, { h, y, frame }] in the middle of the wall between two rooms (or on the edge of one)
  suite(h, rooms, openings, { y = 0 } = {}) {
    for (const [x0, z0, x1, z1, o] of rooms) {
      const holes = { n: [], e: [], s: [], w: [] }
      for (const [x, z, w, q = {}] of openings) {
        const inX = x > x0 && x < x1, inZ = z > z0 && z < z1, a = { w, h: 2.4, ...q }
        if (inX && Math.abs(z - z0) < 0.16) holes.s.push({ ...a, at: x - x0 }); if (inX && Math.abs(z - z1) < 0.16) holes.n.push({ ...a, at: x1 - x })
        if (inZ && Math.abs(x - x0) < 0.16) holes.w.push({ ...a, at: z1 - z }); if (inZ && Math.abs(x - x1) < 0.16) holes.e.push({ ...a, at: z - z0 })
      }
      const { h: H = h, ...r } = o
      this.room(x0, z0, x1, z1, H, { t: 0.1, y, ...r, holes })
    }
    for (const [x, z, w, q = {}] of openings) if (!q.y) { // threshold
      const along = rooms.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && (Math.abs(z - z0) < 0.16 || Math.abs(z - z1) < 0.16)), a = along ? w / 2 : 0.1, b = along ? 0.1 : w / 2
      this.floor(x - a, z - b, x + a, z + b, m('metal', 0x8a8478), y)
    }
  }

  // ---- light ----
  // rect light looking along dir (default down); size in metres; power in lux-like units at one metre
  light(x, y, z, { size = [0.3, 0.3], color = 0xffe2b8, power = 6, group = 'main', dir = [0, -1, 0], range = 14, cone = 0 } = {}) {
    this.lights.push({ p: this.p(x, y, z), dir: dir && this.d(...dir), size, color: lin(color), power, group: GROUPS.indexOf(group), range, cone, yaw: this.t.yaw })
  }
  // fluorescent panel in the ceiling
  panel(x, z, y, { w = 1.2, d = 0.6, color = 0xf2f6ff, power = 7, group = 'main', yaw = 0 } = {}) {
    this.at(x, z, yaw, () => {
      this.box(-w / 2 - 0.04, y - 0.05, -d / 2 - 0.04, w / 2 + 0.04, y, d / 2 + 0.04, { side: m('metal', 0xe8e8e8), bot: null })
      this.quad([-w / 2, y - 0.045, -d / 2], [w, 0, 0], [0, 0, d], glow(color, 2.6, group), { dens: 0.2 })
      this.light(0, y - 0.08, 0, { size: [w, d], color, power, group })
    })
  }
  // small round light set in the ceiling
  down(x, z, y, { color = 0xffd9a0, power = 5, group = 'main', cone = 1.5 } = {}) { this.disc(x, y - 0.012, z, 0.09, glow(color, 4, group), { down: true, seg: 8, dens: 0.3 }); this.lathe(x, y - 0.02, z, [[0.12, 0.0], [0.12, 0.02]], m('metal', 0xd8d8d8), { seg: 8, dens: 0.3 }); this.light(x, y - 0.04, z, { size: [0.12, 0.12], color, power, group, cone }) }
  pendant(x, z, y, drop, { color = 0xffc880, shade = 0xd84a4a, power = 5, r = 0.22, group = 'main' } = {}) {
    this.bar([x, y - drop, z], [x, y, z], 0.008, m('metal', 0x333333), 4)
    this.lathe(x, y - drop - r * 0.9, z, [[r, 0], [r * 0.92, r * 0.35], [r * 0.4, r * 0.8], [0.03, r]], m('metal', shade, { gloss: 0.5 }), { two: true })
    this.lathe(x, y - drop - r * 0.85, z, [[0.01, 0], [0.06, 0.03], [0.07, 0.09], [0.03, 0.15]], glow(color, 5, group), { seg: 8, dens: 0.3 })
    this.light(x, y - drop - r * 0.6, z, { size: [0.12, 0.12], color, power, group, dir: null })
  }
  floorLamp(x, z, { color = 0xffc27a, power = 4, group = 'main', shade = 0xf0dcb8, h = 1.6 } = {}) {
    const b = m('metal', 0xc8a050, { gloss: 0.8 }); this.lathe(x, 0, z, [[0.16, 0], [0.16, 0.02], [0.03, 0.05], [0.015, 0.1], [0.015, h - 0.2]], b)
    this.lampShade(x, h - 0.25, z, 0.2, shade, group); this.light(x, h - 0.05, z, { size: [0.2, 0.2], color, power, group, dir: null }); this.col(x - 0.1, 0, z - 0.1, x + 0.1, h, z + 0.1)
  }
  lampShade(x, y, z, r, c, group = 'main') { this.lathe(x, y, z, [[r, 0], [r * 0.68, r * 1.4]], m('fabric', c, { e: 0.9, eg: group }), { two: true }) }
  tableLamp(x, y, z, { color = 0xffc27a, power = 2.6, group = 'main', base = 0x2a8f8f, shade = 0xf4e2c4 } = {}) { this.lathe(x, y, z, [[0.07, 0], [0.09, 0.08], [0.05, 0.2], [0.012, 0.24], [0.012, 0.3]], m('tile', base, { gloss: 0.7, fit: true }), { seg: 10 }); this.lampShade(x, y + 0.26, z, 0.16, shade, group); this.light(x, y + 0.38, z, { size: [0.14, 0.14], color, power, group, dir: null }) }
  sconce(x, y, z, yaw, { color = 0xffc27a, power = 2.6, group = 'main' } = {}) { this.at(x, z, yaw, () => { this.lathe(0, y, 0.1, [[0.02, 0], [0.12, 0.14], [0.14, 0.2]], m('tile', 0xfff0d8, { e: 1.6, eg: group, fit: true }), { two: true, seg: 10 }); this.light(0, y + 0.24, 0.12, { size: [0.14, 0.14], color, power, group, dir: null }) }) }
  // glass tube along a run of points
  neon(pts, color, { e = 5, group = 'main', power = 1.6, r = 0.018, out = null } = {}) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); this.bar(a, b, r, glow(color, e, group), 5)
      const n = Math.max(1, Math.round(l / 1.6))
      for (let k = 0; k < n; k++) { const q = (k + 0.5) / n, o = out || [0, 0, 0]; this.light(a[0] + (b[0] - a[0]) * q + o[0] * 0.08, a[1] + (b[1] - a[1]) * q + o[1] * 0.08, a[2] + (b[2] - a[2]) * q + o[2] * 0.08, { size: [l / n, 0.05], color, power: power * l / n, group, dir: out, range: 7 }) }
    }
  }
  // neon lettering on a wall facing yaw; tile and strip of the lettering sheet
  neonSign(x, y, z, yaw, w, tile, sub, color, { group = 'main', e = 4, power = 3 } = {}) { this.at(x, z, yaw, () => { this.quad([-w / 2, y - w / 8, 0.05], [w, 0, 0], [0, w / 4, 0], m(tile, color, { sub, e, eg: group }), { dens: 0.3 }); this.light(0, y, 0.15, { size: [w, w / 6], color, power, group, dir: [0, 0, 1], range: 7 }) }) }

  // ---- things on walls ----
  picture(x, y, z, yaw, w, h, tile, { frame = 0x3a2a1c, tint = 0xffffff, e = 0, eg = 'main', sub, d = 0.04 } = {}) {
    this.at(x, z, yaw, () => { const f = m('wood', frame ?? 0), q = m(tile, tint, { fit: true, e, eg, ...(sub !== undefined ? { sub } : {}) }); if (frame !== null) this.box(-w / 2 - 0.05, y - h / 2 - 0.05, 0, w / 2 + 0.05, y + h / 2 + 0.05, d, { side: f, top: f, bot: f, z: null }); this.quad([-w / 2, y - h / 2, d + 0.004], [w, 0, 0], [0, h, 0], q, { dens: 0.6 }) })
  }
  // window on the city: the picture outside follows the clock, and lets daylight in
  window(x, z, yaw, w, h, y0, { frame = 0xf4f0e6, blinds = 0, curtain = null, power = 7, bars = 2, view = [0.1, 0.12, 0.7, 0.72], sill = true } = {}) {
    this.at(x, z, yaw, () => {
      const f = m('wood', frame, { gloss: 0.3 }), k = 0.06
      this.quad([-w / 2, y0, 0.012], [w, 0, 0], [0, h, 0], m('citydays', 0xffffff, { fit: view, e: 1.3, eg: 'day', gloss: 0 }), { dens: 0.1 })
      for (const [a, b, c, d] of [[-w / 2 - k, y0 - k, w / 2 + k, y0], [-w / 2 - k, y0 + h, w / 2 + k, y0 + h + k], [-w / 2 - k, y0, -w / 2, y0 + h], [w / 2, y0, w / 2 + k, y0 + h]]) this.box(a, b, 0, c, d, 0.07, { side: f, top: f, bot: f, z: null })
      for (let i = 1; i <= bars; i++) this.box(-w / 2 + w * i / (bars + 1) - 0.02, y0, 0.012, -w / 2 + w * i / (bars + 1) + 0.02, y0 + h, 0.045, { side: f, z: null })
      if (sill) this.box(-w / 2 - 0.12, y0 - k - 0.03, 0, w / 2 + 0.12, y0 - k, 0.16, { side: f, top: f, bot: f, z: null })
      if (blinds) for (let i = 0, n = Math.floor(h * blinds / 0.09); i < n; i++) this.quad([-w / 2, y0 + h - 0.09 * (i + 1), 0.09], [w, 0, 0], [0, 0.055, -0.03], m('white', 0xe8e0d0), { dens: 0.15, two: true })
      if (curtain) for (const s of [-1, 1]) this.curtain(s * (w / 2 + 0.12), y0 - 0.25, 0.12, Math.max(0.35, w * 0.16), h + 0.45, curtain)
      this.light(0, y0 + h * (1 - blinds) / 2, 0.14, { size: [w * 0.9, h * (1 - blinds * 0.7) * 0.9], color: 0xffffff, power: power * w * h * (1 - blinds * 0.6) / 3, group: 'day', dir: [0, -0.25, 0.97], range: 18 })
    })
  }
  // gathered cloth: real waves, and folds painted into the picture so that they read under any light
  curtain(x, y, z, w, h, c, along = 0) {
    const k = 2 * Math.PI * 4   // four folds a metre, as in cloth_fold
    this.at(x, z, along, () => this.patch(Math.max(8, Math.round(w * 32)), 2, (s, t) => [(s - 0.5) * w, y + t * h, Math.sin(s * w * k) * 0.06 * (1.15 - 0.3 * t)], w, h, this.pm('cloth_fold', c, { size: 1, sizeV: h }), { two: true, dens: 1.3 }))
  }

  // ---- moving parts, uses and people ----
  // def: { kind, label, pivot: [x, y, z], turn: angle about y | tip: angle about local x | slide: [x, y, z], at, auto }
  move(def, fn) {
    const id = this.parts.length + 1, pv = this.p(...(def.pivot || [0, 0, 0]))
    if (id > 40) throw new Error('too many moving parts in ' + this.type)
    const out = { id, kind: def.kind, pivot: pv }
    if (def.turn) { out.axis = [0, 1, 0]; out.angle = def.turn }
    if (def.tip) { out.axis = this.d(1, 0, 0); out.angle = def.tip }
    if (def.slide) out.slide = this.d(...def.slide)
    if (def.at) out.at = this.p(...def.at)
    for (const k of ['label', 'sound', 'rate', 'auto', 'pair', 'loot', 'group', 'room', 'floor']) if (def[k] !== undefined) out[k] = def[k]
    this.parts.push(out)
    const was = this.part; this.part = id; fn(this); this.part = was
    return id
  }
  anchor(name, x, z, yaw = 0, y = 0) { (this.anchors[name] ||= []).push([...this.p(x, y, z), this.yaw(yaw)]) }
  // something to use: { kind, label, at: where the player stands, face: yaw, ... }
  use(kind, x, z, yaw = 0, o = {}) { this.uses.push({ kind, at: this.p(x, o.y || 0, z), yaw: this.yaw(yaw), ...o, y: undefined }) }
  // seat: middle of the seat on the floor; yaw is where the sitter looks
  seat(x, z, yaw, kind = 'chair', o = {}) { const s = { at: this.p(x, o.y || 0, z), yaw: this.yaw(yaw), kind, ...o, y: undefined }; if (o.exit) s.exit = this.p(o.exit[0], o.y || 0, o.exit[1]); this.seats.push(s); return this.seats.length - 1 }
  // person: role, place, facing, what they do there
  npc(role, x, z, yaw, o = {}) { this.npcs.push({ role, at: this.p(x, o.y || 0, z), yaw: this.yaw(yaw), ...o, y: undefined }) }
  spot(tag, x, z, yaw = 0, o = {}) { this.spots.push({ tag, at: this.p(x, o.y || 0, z), yaw: this.yaw(yaw), ...o, y: undefined }) }
}
