// Building sites as geometry. Local frame of a site: origin in the middle of the lot on the levelled ground, +z towards
// the road, +x towards where the traffic comes from. The front half is the yard, the building stands at the back.
import * as THREE from 'three'
import { Build } from '../streetlife/build.js'
import { Boards } from './signs.js'
import { seeded } from '../peds/grid.js'
import { FIRMS } from './data.js'

export const GATE = 7.4
const CON = 0xb9b4a8, CON2 = 0x9f9a8e, BLOCK = 0xc4bba8, BRICK = 0xb0603f, RED = 0x8f3b2a, TUBE = 0x9aa2a8, PLANK = 0xc79a5a, PLY = 0xb98a4e, DARK = 0x24272b, CRANE = 0xf2b51c, SAND = 0xd8b878, SOIL = 0x6f4f33, STEEL = 0x6f777e, REBAR = 0x7a4a32, WHITE = 0xf2efe6
const PI = Math.PI

export class Yard {
  constructor(def) {
    this.def = def; this.w = def.w; this.d = def.d; this.f = FIRMS[def.firm]
    this.b = new Build(); this.s = new Boards(); this.r = seeded('site', def.id)
    this.solids = []; this.lamps = []; this.posts = []; this.spots = []
    this.tint = this.f.a === '#e9e2d0' ? this.f.b : this.f.a
  }
  // solid box standing on y (its base), drawn and in the way
  bx(w, h, d, c, x, y, z, ry = 0, solid = true) { this.b.box(w, h, d, c, x, y + h / 2, z, 0, ry); if (solid) this.solid(w, h, d, x, y, z, ry); return this }
  solid(w, h, d, x, y, z, ry = 0) { this.solids.push([w, h, d, x, y + h / 2, z, ry]) }
  // bar between two points
  bar(a, b, t, c) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz)
    this.b.box(t, t, l, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(-dy, dz), Math.asin(dx / l))
    return this
  }
  post(x, z, yaw, act, o = {}) { this.posts.push({ x, y: 0, z, yaw, act, ...o }) }
  lamp(kind, x, y, z, w = 0.3, h = 0.3, d = 0.3) { this.lamps.push({ kind, x, y, z, w, h, d }) }

  // ---- what every site has ---------------------------------------------------------------
  fence() {
    const { w, d, def } = this, X = w / 2, Z = d / 2, g = def.gate, H = 2.2, r = this.r
    const run = (x0, z0, x1, z1, yaw, front) => {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 3.4)), dx = (x1 - x0) / n, dz = (z1 - z0) / n, len = l / n
      for (let i = 0; i <= n; i++) this.b.box(0.07, H + 0.15, 0.07, TUBE, x0 + dx * i, (H + 0.15) / 2, z0 + dz * i)
      for (let i = 0; i < n; i++) {
        const x = x0 + dx * (i + 0.5), z = z0 + dz * (i + 0.5), nx = Math.sin(yaw), nz = Math.cos(yaw)
        if (front ? i % 4 === 3 : r() < 0.55) {
          this.b.box(len - 0.06, H - 0.1, 0.05, this.tint, x, H / 2 + 0.05, z, 0, yaw).box(len - 0.06, 0.26, 0.06, this.f.b === '#1d1f24' ? 0x1d1f24 : WHITE, x, 1.55, z, 0, yaw)
        } else this.s.add('mesh', len, H - 0.1, x, H / 2 + 0.05, z, yaw, { both: true })
        const cell = front ? [null, 'danger', 'hat', 'keepout'][i % 4] : i % 5 === 2 ? 'keepout' : null
        if (cell) { this.b.box(0.8, 0.8, 0.03, 0xd9d6cc, x + nx * 0.05, 1.35, z + nz * 0.05, 0, yaw); this.s.add(cell, 0.76, 0.76, x + nx * 0.07, 1.35, z + nz * 0.07, yaw) }
      }
      this.solid(l, H, 0.12, (x0 + x1) / 2, 0, (z0 + z1) / 2, yaw)
    }
    run(-X, Z, g - GATE / 2, Z, 0, true); run(g + GATE / 2, Z, X, Z, 0, true)
    run(X, Z, X, -Z, PI / 2); run(X, -Z, -X, -Z, PI); run(-X, -Z, -X, Z, -PI / 2)
    // gate posts, one leaf folded back
    for (const s of [-1, 1]) { this.bx(0.16, 2.6, 0.16, STEEL, g + s * GATE / 2, 0, Z); this.lamp('amber', g + s * GATE / 2, 2.7, Z, 0.16, 0.18, 0.16) }
    this.s.add('mesh', 3.4, 2, g + GATE / 2 + 0.1, 1.1, Z - 1.75, PI / 2, { both: true }).add('mesh', 3.4, 2, g - GATE / 2 - 0.1, 1.1, Z - 1.75, PI / 2, { both: true })
    // the big board
    const bx = g > 0 ? g - GATE / 2 - 3.4 : g + GATE / 2 + 3.4
    for (const s of [-1.6, 1.6]) this.b.box(0.14, 4.6, 0.14, PLY, bx + s, 2.3, Z - 0.35)
    this.b.box(4.6, 2.3, 0.08, PLY, bx, 3.6, Z - 0.26)
    this.s.add('firm' + this.def.firm, 4.5, 2.25, bx, 3.6, Z - 0.2, 0)
  }

  hut(x, z, yaw = 0) {
    const s = Math.sin(yaw), c = Math.cos(yaw), P = (a, b) => [x + a * c + b * s, z - a * s + b * c]
    const put = (w, h, d, col, a, y, b, solid = false) => { const [px, pz] = P(a, b); this.bx(w, h, d, col, px, y, pz, yaw, solid) }
    put(5.4, 2.5, 2.4, WHITE, 0, 0.35, 0, true); put(5.5, 0.35, 2.5, this.tint, 0, 0.35, 0); put(5.6, 0.12, 2.6, 0x8a8f94, 0, 2.85, 0)
    for (const a of [-2.3, 2.3]) put(0.3, 0.35, 2.2, DARK, a, 0, 0)
    put(0.86, 1.95, 0.05, 0x6b7f8c, 1.6, 0.4, 1.21); put(1.2, 0.34, 0.8, STEEL, 1.6, 0, 1.6, true)
    put(1.5, 0.85, 0.05, 0x3a4650, -0.7, 1.45, 1.21); put(0.06, 0.85, 0.07, WHITE, -0.7, 1.45, 1.21)
    const [lx, lz] = P(-0.7, 1.25); this.lamp('window', lx, 1.87, lz, 1.36, 0.72, 0.02); this.lamps[this.lamps.length - 1].yaw = yaw
    const [dx, dz] = P(1.6, 2.7); this.door = { x: dx, z: dz, yaw }
    this.post(...P(0.2, 2.5), yaw, 'break'); this.post(...P(-1.4, 2.4), yaw + 0.6, 'drink')
  }

  toilet(x, z, yaw = 0) { this.bx(1.1, 2.2, 1.1, 0x2f7f9c, x, 0, z, yaw); this.b.box(1.2, 0.12, 1.2, WHITE, x, 2.26, z, 0, yaw).box(0.7, 1.8, 0.04, 0x74b7cc, x + Math.sin(yaw) * 0.56, 1.05, z + Math.cos(yaw) * 0.56, 0, yaw) }
  bricks(x, z, c = BRICK, yaw = 0, n = 2) { for (let i = 0; i < n; i++) { this.b.box(1.2, 0.1, 1, PLY, x, 0.05 + i * 0.85, z, 0, yaw).box(1.1, 0.7, 0.9, c, x, 0.46 + i * 0.85, z, 0, yaw).box(1.12, 0.03, 0.92, 0xe8e2d2, x, 0.46 + i * 0.85, z, 0, yaw) } this.solid(1.2, n * 0.84, 1, x, 0, z, yaw) }
  heap(x, z, r, h, c) { this.b.add(cone(r, h, 9, this.r), c, x, 0, z); this.solid(r * 1.3, h * 0.45, r * 1.3, x, 0, z, 0.4); this.solid(r * 0.7, h * 0.75, r * 0.7, x, 0, z, 0.4) }
  timber(x, z, yaw = 0, l = 4) { for (let j = 0; j < 4; j++) this.b.box(1.1 - j * 0.08, 0.12, l - j * 0.2, j % 2 ? PLANK : PLY, x, 0.2 + j * 0.14, z, 0, yaw + j * 0.03); for (const s of [-1, 1]) this.b.box(1.2, 0.12, 0.12, DARK, x + s * Math.sin(yaw) * l * 0.3, 0.06, z + s * Math.cos(yaw) * l * 0.3, 0, yaw); this.solid(1.1, 0.7, l, x, 0, z, yaw) }
  pipes(x, z, yaw = 0, l = 4.4, c = 0x8b8f92) { for (const [a, y] of [[-0.6, 0.32], [0, 0.32], [0.6, 0.32], [-0.3, 0.82], [0.3, 0.82]]) this.b.cyl(0.28, 0.28, l, c, x + a * Math.cos(yaw), y, z - a * Math.sin(yaw), 9, PI / 2, 0, -yaw); this.solid(1.8, 1.1, l, x, 0, z, yaw) }
  rebar(x, z, yaw = 0, l = 5) { for (let i = 0; i < 7; i++) this.b.box(0.05, 0.05, l, REBAR, x + (i - 3) * 0.1 * Math.cos(yaw), 0.16 + (i % 2) * 0.06, z - (i - 3) * 0.1 * Math.sin(yaw), 0, yaw + (i - 3) * 0.008); for (const s of [-1, 1]) this.b.box(1, 0.1, 0.1, PLY, x + s * Math.sin(yaw) * 1.5, 0.06, z + s * Math.cos(yaw) * 1.5, 0, yaw) }
  skip(x, z, yaw = 0, c = 0xd8a21c) { this.bx(2, 1.1, 3.4, c, x, 0.1, z, yaw); this.b.box(1.8, 0.1, 3.2, SOIL, x, 1.2, z, 0, yaw).box(0.12, 0.1, 1.9, PLANK, x + 0.3, 1.4, z + 0.3, 0.5, yaw + 0.6).box(0.7, 0.3, 0.5, CON, x - 0.3, 1.35, z - 0.7, 0.2, yaw) }
  mixer(x, z, yaw = 0) { this.b.box(0.9, 0.1, 1.3, 0xd8652a, x, 0.55, z, 0, yaw).cyl(0.42, 0.3, 0.6, 0xe07a2a, x, 1.15, z, 9, 0.5, yaw).cyl(0.26, 0.42, 0.34, 0xe07a2a, x, 1.5, z + 0.2, 9, 0.5, yaw); for (const s of [-0.45, 0.45]) this.b.cyl(0.28, 0.28, 0.1, DARK, x + s, 0.28, z, 9, 0, 0, PI / 2); this.solid(1, 1.6, 1.2, x, 0, z, yaw) }
  mast(x, z, yaw, h = 7.5) {
    this.bx(1.2, 0.5, 1.2, 0xd8a21c, x, 0, z); this.b.box(0.13, h, 0.13, TUBE, x, h / 2, z).box(1.5, 0.08, 0.08, TUBE, x, h, z, 0, yaw)
    for (const s of [-0.5, 0.5]) { const px = x + s * Math.cos(yaw), pz = z - s * Math.sin(yaw); this.b.box(0.5, 0.4, 0.2, DARK, px, h + 0.05, pz, 0.5 * Math.sign(Math.cos(yaw)), yaw); this.lamp('flood', px + Math.sin(yaw) * 0.12, h + 0.02, pz + Math.cos(yaw) * 0.12, 0.42, 0.32, 0.06); this.lamps[this.lamps.length - 1].yaw = yaw }
    this.lamps.push({ kind: 'pool', x: x + Math.sin(yaw) * 6, y: 0.06, z: z + Math.cos(yaw) * 6, w: 17, h: 1, d: 17 })
  }

  // scaffold along a wall: from x0 to x1, standing `z` in front; lifts with boards, rails and a ladder
  scaffold(x0, x1, z, lifts = 2, deep = 1.15, up = 2) {
    const n = Math.max(2, Math.round((x1 - x0) / 2.4)), dx = (x1 - x0) / n, H = lifts * up
    for (let i = 0; i <= n; i++) for (const k of [0, 1]) this.b.box(0.06, H + 1.1, 0.06, TUBE, x0 + dx * i, (H + 1.1) / 2, z + k * deep)
    for (let l = 1; l <= lifts; l++) {
      const y = l * up
      this.bx(x1 - x0 + 0.3, 0.06, deep - 0.05, PLANK, (x0 + x1) / 2, y - 0.06, z + deep / 2)
      for (const h of [0.5, 1.05]) this.b.box(x1 - x0, 0.045, 0.045, TUBE, (x0 + x1) / 2, y + h, z + deep)
      this.b.box(x1 - x0, 0.14, 0.03, PLY, (x0 + x1) / 2, y + 0.07, z + deep)
      for (let i = 0; i <= n; i++) this.b.box(0.045, 0.045, deep, TUBE, x0 + dx * i, y - 0.1, z + deep / 2)
      this.solid(x1 - x0, 1, 0.06, (x0 + x1) / 2, y, z + deep)
    }
    for (let i = 0; i < n; i += 2) this.bar([x0 + dx * i, 0, z + deep], [x0 + dx * (i + 1), H, z + deep], 0.045, TUBE)
    const lx = x1 + 0.28
    for (const s of [0.2, 0.62]) this.b.box(0.05, H + 1, 0.05, 0xc2c7cb, lx, (H + 1) / 2, z + s)
    for (let y = 0.35; y < H + 0.9; y += 0.42) this.b.box(0.04, 0.04, 0.42, 0xc2c7cb, lx, y, z + 0.41)
    return { lx: lx + 0.35, lz: z + 0.41, H, y: (l) => l * up, z: z + deep * 0.52, x0: x0 + 0.8, x1: x1 - 0.8 }
  }
  upPost(S, l, x, yaw, act) { this.posts.push({ x, y: S.y(l), z: S.z, yaw, act, climb: { x: S.lx, z: S.lz, on: S.x1 + 0.45 } }) }

  // blockwork with holes: from (x0,z0) to (x1,z1); holes [from, to, sill, head] in metres along it
  wall(x0, z0, x1, z1, h, holes = [], c = BLOCK, t = 0.25, y = 0, ragged = false) {
    const l = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), ux = (x1 - x0) / l, uz = (z1 - z0) / l
    const seg = (a, b, y0, y1) => { if (b - a > 0.05 && y1 - y0 > 0.05) this.bx(b - a, y1 - y0, t, c, x0 + ux * (a + b) / 2, y + y0, z0 + uz * (a + b) / 2, yaw) }
    let a = 0
    for (const [p, q, sill, head] of holes) { seg(a, p, 0, h); seg(p, q, 0, sill); if (head < h) { seg(p, q, head + 0.22, h); this.b.box(q - p + 0.4, 0.22, t + 0.03, CON, x0 + ux * (p + q) / 2, y + head + 0.11, z0 + uz * (p + q) / 2, 0, yaw) } a = q }
    seg(a, l, 0, h)
    // unfinished top courses
    if (ragged) for (let i = 0.6; i < l - 0.6; i += 1.7) if (this.r() < 0.65) { const w = 0.5 + this.r() * 0.9; this.b.box(w, 0.22, t, c, x0 + ux * i, y + h + 0.11, z0 + uz * i, 0, yaw) }
  }

  slab(w, d, x, y, z, t = 0.28, c = CON) { this.bx(w, t, d, c, x, y - t, z) }
  starters(x, z, y, h = 0.9) { for (const [a, b] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) this.b.box(0.035, h, 0.035, REBAR, x + a, y + h / 2, z + b) }

  // ---- the buildings --------------------------------------------------------------------------
  tower() {
    const cx = 5, cz = -7, W = 20, D = 12, F = 3.4
    for (let f = 0; f < 4; f++) {
      for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) if (f < 3 || i < 3) this.bx(0.45, F - 0.25, 0.45, CON2, cx - W / 2 + 0.6 + i * (W - 1.2) / 4, f * F, cz - D / 2 + 0.6 + k * (D - 1.2) / 2)
      const sw = f < 3 ? W : W * 0.55
      this.slab(sw, D, cx - (W - sw) / 2, (f + 1) * F, cz)
      if (f < 3) for (const s of [-1, 1]) this.b.box(W, 0.05, 0.05, CRANE, cx, (f + 1) * F + 1, cz + s * (D / 2 - 0.1))
    }
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) this.starters(cx - W / 2 + 0.6 + i * (W - 1.2) / 4, cz - D / 2 + 0.6 + k * (D - 1.2) / 2, i < 3 ? 4 * F : 3 * F)
    // stair core and the first infill walls
    this.wall(cx + 4, cz - 5.4, cx + 8, cz - 5.4, 4 * F + 1.4, [], CON2); this.wall(cx + 8, cz - 5.4, cx + 8, cz - 1.6, 4 * F + 1.4, [], CON2); this.wall(cx + 4, cz - 1.6, cx + 4, cz - 5.4, 4 * F + 1.4, [], CON2)
    this.wall(cx - W / 2 + 0.6, cz - D / 2 + 0.3, cx + 3, cz - D / 2 + 0.3, F - 0.3, [[2, 3.6, 1, 2.3], [6, 7.6, 1, 2.3]], BLOCK, 0.2)
    this.wall(cx - W / 2 + 0.3, cz + D / 2 - 0.6, cx - W / 2 + 0.3, cz - D / 2 + 0.4, F - 0.3, [[3, 5, 1, 2.4]], BLOCK, 0.2)
    // props under the newest slab
    for (let i = 0; i < 5; i++) for (const z of [-3, 0.4, 3.4]) this.b.cyl(0.05, 0.05, F - 0.3, CRANE, cx - 8 + i * 2.2, 3 * F + (F - 0.3) / 2, cz + z, 5)
    const S = this.scaffold(cx - 9, cx + 3, cz + D / 2 + 0.25, 3, 1.15, 2.2)
    this.upPost(S, 1, S.x0 + 2, PI, 'build'); this.upPost(S, 1, S.x1 - 1.5, PI, 'build'); this.upPost(S, 2, S.x0 + 5, PI, 'look')
    this.post(cx - 5, cz + 1, PI, 'build', { via: [cx + 6, cz + D / 2 + 2] }); this.post(cx + 5.6, cz + 1.5, 0.4, 'lay', { via: [cx + 6, cz + D / 2 + 2] })
    this.towerCrane(-14.4, -9)
    this.hut(-13.5, 4.5, 0.12); this.toilet(-17.6, 8.5, PI / 2)
    this.rebar(-7.8, 5.2, 0.5, 6); this.rebar(-8.8, 3.6, 0.45, 5); this.timber(-3.5, 6.2, PI / 2 + 0.1, 4.2); this.bricks(16.5, 4.5); this.bricks(17.2, 6.3, BLOCK, 0.1); this.skip(17, 10.5, 0.1); this.mixer(1.8, 6.4, 0.6); this.heap(15.8, 1.6, 1.8, 1.2, SAND)
    this.mast(-18, 12.4, 2.4, 9); this.mast(18.3, 0.2, -1.2, 9)
    this.post(-7, 7.3, 2.8, 'plan'); this.post(1.5, 7.9, PI, 'dig'); this.post(-4.5, 8.2, 2.8, 'lay'); this.post(14, 2.8, 2, 'dig')
    this.spots.push({ id: 'burrow', x: 18, z: -9, yaw: PI * 0.94 })
  }

  towerCrane(x, z) {
    const H = 32, T = 0.85, b = this.b
    this.bx(4.4, 0.8, 4.4, CON2, x, 0, z)
    for (const [a, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(0.18, H, 0.18, CRANE, x + a * T, 0.8 + H / 2, z + k * T)
    for (let y = 1; y < H; y += 2.1) for (let s = 0; s < 4; s++) { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = p[s], c = p[(s + 1) % 4], up = (Math.floor(y / 2.1) + s) % 2; this.bar([x + a[0] * T, y + (up ? 2.1 : 0), z + a[1] * T], [x + c[0] * T, y + (up ? 0 : 2.1), z + c[1] * T], 0.08, CRANE) }
    this.solid(1.9, H, 1.9, x, 0.8, z)
    this.lamp('red', x, H + 6.6, z, 0.3, 0.3, 0.3)
    // the part that slews is a mesh of its own, around the mast
    const j = new Yard({ ...this.def }), q = j.b
    q.cyl(1.2, 1.2, 0.5, DARK, 0, 0.25, 0, 12).box(1.5, 1.9, 1.6, WHITE, 1.5, 1.5, 0.6).box(1.52, 0.8, 0.9, 0x3a4650, 1.5, 1.75, 1.1).box(0.9, 5.4, 0.9, CRANE, 0, 3.2, 0)
    const L = 27, B = 11
    for (const [a, y] of [[-0.55, 1.6], [0.55, 1.6], [0, 2.7]]) q.box(0.14, 0.14, L, CRANE, a, y, L / 2 + 0.5)
    for (let i = 0; i < 13; i++) { const z0 = 0.6 + i * 2.05, up = i % 2; for (const s of [-0.55, 0.55]) j.bar([s, up ? 1.6 : 1.6, z0], [0, 2.7, z0 + 1.02], 0.07, CRANE).bar([0, 2.7, z0 + 1.02], [s, 1.6, z0 + 2.05], 0.07, CRANE); q.box(1.1, 0.07, 0.07, CRANE, 0, 1.6, z0) }
    for (const s of [-0.6, 0.6]) q.box(0.16, 0.2, B, CRANE, s, 1.6, -B / 2)
    q.box(1.8, 1.9, 2.2, CON2, 0, 0.9, -B + 1.3).box(1.2, 1, 1.6, RED, 0, 2.2, -B + 4)
    j.bar([0, 5.8, 0], [0, 2.75, L * 0.62], 0.06, DARK).bar([0, 5.8, 0], [0, 1.75, -B + 1], 0.06, DARK)
    const hz = 16, drop = 14
    q.box(1.1, 0.3, 1.2, DARK, 0, 1.35, hz).box(0.04, drop, 0.04, DARK, 0.2, 1.2 - drop / 2, hz).box(0.04, drop, 0.04, DARK, -0.2, 1.2 - drop / 2, hz).box(0.5, 0.6, 0.3, CRANE, 0, 1 - drop, hz).box(0.7, 0.35, 5, RED, 0, -0.6 - drop, hz, 0, 0.35)
    j.bar([0, 0.8 - drop, hz], [0.8, -0.3 - drop, hz + 1.6], 0.03, DARK).bar([0, 0.8 - drop, hz], [-0.8, -0.3 - drop, hz - 1.6], 0.03, DARK)
    this.jib = { geo: j.b.done(), x, y: H + 0.8, z }
  }

  block() {
    const x0 = -4, x1 = 15, z0 = -13, z1 = -3.5, F = 2.9
    const win = (n, w, l, sill = 0.95, head = 2.15) => Array.from({ length: n }, (_, i) => { const c = (i + 0.5) * l / n; return [c - w / 2, c + w / 2, sill, head] })
    for (const f of [0, 1]) {
      const y = f * F
      this.wall(x0, z1, x1, z1, F - 0.25, f ? win(5, 1.6, 19) : [[1.2, 2.3, 0, 2.1], ...win(5, 1.6, 19).slice(1, 3), [11.6, 12.7, 0, 2.1], [14.4, 16.4, 0.95, 2.15]], BRICK, 0.28, y)
      this.wall(x1, z1, x1, z0, F - 0.25, win(2, 1.4, 9.5), BRICK, 0.28, y); this.wall(x1, z0, x0, z0, F - 0.25, win(4, 1.4, 19), BRICK, 0.28, y); this.wall(x0, z0, x0, z1, F - 0.25, win(2, 1.4, 9.5), BRICK, 0.28, y)
      if (!f) this.slab(19.3, 9.8, 5.5, F, -8.25, 0.25)
    }
    this.wall(x0, z1, x0 + 9, z1, 1.4, win(2, 1.6, 9, 0.9, 3), BRICK, 0.28, 2 * F - 0.25, true); this.wall(x0, z0, x0, z1, 1.2, [], BRICK, 0.28, 2 * F - 0.25, true); this.wall(x1, z0, x0 + 6, z0, 0.9, [], BRICK, 0.28, 2 * F - 0.25, true)
    for (let i = 0; i < 9; i++) this.b.box(0.09, 0.24, 9.4, PLANK, x0 + 9.8 + i * 1.1, 2 * F - 0.13, -8.25)
    const S = this.scaffold(x0 - 0.5, x0 + 13, z1 + 0.35, 2, 1.2, 2.3)
    this.upPost(S, 1, S.x0 + 1.5, PI, 'build'); this.upPost(S, 2, S.x0 + 4, PI, 'build'); this.upPost(S, 2, S.x1 - 1.6, PI, 'look')
    this.hut(12.8, 4.2, -0.1); this.toilet(18, 7, -PI / 2); this.mixer(6.6, 3.2, 0.8); this.heap(9, 0.7, 1.7, 1.1, SAND)
    this.bricks(3.4, 2.4, BRICK, 0.05); this.bricks(1.6, 2.6, BRICK, -0.04); this.bricks(2.6, 4.4, BRICK, 0.3, 1); this.timber(-12.6, -9, 0.1, 5); this.pipes(-16.4, -8, 0.02, 4.4, 0x9c5a3a); this.skip(-17.2, 2, 0.04, 0x3f7fb0); this.bricks(-13.2, -3.2, BLOCK, 0.2)
    this.mast(18, -0.5, -1.3); this.mast(-18.2, 12.6, 2.3)
    this.post(5.2, 4.8, 2.4, 'dig'); this.post(9.4, 2.7, PI, 'dig'); this.post(-2.2, 3.9, 1.9, 'plan'); this.post(-10.6, -7.6, -1.6, 'lay'); this.post(1.9, 4.2, PI, 'lay')
    this.spots.push({ id: 'flatfoot', x: -14.5, z: 6.6, yaw: PI * 0.52 })
  }

  hall() {
    const x0 = -15, W = 26, D = 13, cz = -7.6, E = 6
    this.slab(W + 1, D + 1, x0 + W / 2, 0.12, cz, 0.12, CON)
    for (let i = 0; i < 6; i++) {
      const x = x0 + i * W / 5
      for (const s of [-1, 1]) { this.bx(0.18, E, 0.34, RED, x, 0, cz + s * D / 2); this.bar([x, E - 0.1, cz + s * D / 2], [x, E + 1.7, cz], 0.26, RED) }
    }
    for (const [z, y] of [[-D / 2, E], [D / 2, E], [-D / 4, E + 0.85], [D / 4, E + 0.85], [0, E + 1.7]]) this.b.box(W * (z > 0 ? 0.8 : 1), 0.14, 0.12, RED, x0 + W * (z > 0 ? 0.4 : 0.5), y + 0.12, cz + z)
    for (const y of [2, 4]) this.b.box(W, 0.12, 0.08, STEEL, x0 + W / 2, y, cz - D / 2 - 0.18)
    this.bar([x0, 0.2, cz - D / 2 - 0.1], [x0 + W / 5, E, cz - D / 2 - 0.1], 0.07, STEEL).bar([x0, E, cz - D / 2 - 0.1], [x0 + W / 5, 0.2, cz - D / 2 - 0.1], 0.07, STEEL)
    // cladding so far: the back and half of the roof
    for (let i = 0; i < 16; i++) this.b.box(1.0, E - 0.2, 0.06, i % 2 ? 0xb9c4cc : 0xaab6bf, x0 + 0.52 + i * 1.03, E / 2 + 0.1, cz - D / 2 - 0.26)
    this.solid(16.5, E, 0.12, x0 + 8.3, 0, cz - D / 2 - 0.26)
    const a = Math.atan2(1.7, D / 2)
    for (let i = 0; i < 11; i++) this.b.box(0.98, 0.06, D / 2 / Math.cos(a), i % 2 ? 0xb9c4cc : 0xaab6bf, x0 + 0.6 + i, E + 1.12, cz - D / 4, -a)
    this.hut(15.2, -11.5, -PI / 2 + 0.05); this.toilet(17.8, -6, -PI / 2); this.pipes(16.6, -1.6, 0.05, 5); this.rebar(-9, 3.2, PI / 2, 6)
    for (let i = 0; i < 4; i++) this.b.box(0.3, 0.3, 7, RED, -15.5 + i * 0.55, 0.3, 5.6, 0, 0.04); this.solid(2.2, 0.5, 7, -14.7, 0, 5.6, 0.04)
    for (let i = 0; i < 5; i++) this.b.box(1.1, 0.05, 5, 0xb9c4cc, -11.4, 0.2 + i * 0.07, 6.4, 0, 0.05); this.timber(-7.4, 6.6, 0.2, 3); this.skip(-17.6, 12, PI / 2 - 0.1, 0x9a3d2a)
    this.mast(18.2, 3.2, -1.4, 9); this.mast(-18.4, -1.2, 1.4, 9)
    this.post(-9.4, 6.4, -1.5, 'lay'); this.post(-12.6, 9.6, 2.6, 'look'); this.post(-4.6, 2.4, PI, 'plan'); this.post(-2, -6, 1, 'build'); this.post(4.4, -8.4, -1, 'build'); this.post(-5.4, 6.2, -1.7, 'dig')
    this.spots.push({ id: 'heron', x: 1.2, z: 5.2, yaw: -PI / 2 - 0.12, raise: -0.9, out: 4.6 })
  }

  villa() {
    const x0 = -11, x1 = 4, z0 = -9.2, z1 = -1.2
    this.slab(17, 9.6, -3.5, 0.18, -5.2, 0.18)
    this.wall(x0, z1, x1, z1, 2.7, [[1.4, 4.6, 0, 2.3], [7, 8.2, 0, 2.2], [10, 13.4, 0.8, 2.2]], BLOCK, 0.25, 0.18); this.wall(x1, z1, x1, z0, 2.7, [[2, 4.4, 0.8, 2.2]], BLOCK, 0.25, 0.18)
    this.wall(x1, z0, x0, z0, 2.7, [[3, 5, 0.9, 2.2], [9, 11, 0.9, 2.2]], BLOCK, 0.25, 0.18); this.wall(x0, z0, x0, z1, 2.7, [[2.6, 5.2, 0.8, 2.2]], BLOCK, 0.25, 0.18); this.wall(-2, z0, -2, z1, 2.7, [[3, 4, 0, 2.1]], BLOCK, 0.2, 0.18)
    // rafters
    for (let i = 0; i < 12; i++) { const x = x0 + 0.2 + i * 1.32; for (const s of [-1, 1]) this.bar([x, 2.86, -5.2 + s * 4.6], [x, 5.1, -5.2], 0.1, PLANK) }
    this.b.box(15.2, 0.2, 0.08, PLANK, -3.5, 5.15, -5.2); for (const s of [-1, 1]) this.b.box(15.2, 0.12, 0.1, PLANK, -3.5, 2.95, -5.2 + s * 4)
    const a = Math.atan2(2.25, 4.6); for (let i = 0; i < 4; i++) this.b.box(6, 0.03, 0.9, PLY, x1 - 2.8, 3.25 + i * 0.44, -5.2 + 4.2 - i * 0.9, a)
    const S = this.scaffold(x0 + 0.4, x0 + 7.4, z1 + 0.35, 1, 1.15, 2)
    this.upPost(S, 1, S.x0 + 1.4, PI, 'build')
    this.hut(10.4, -8.6, -0.02); this.toilet(12.6, -4.4, -PI / 2); this.bricks(6.2, 0.4, BLOCK, 0.1); this.timber(-12, 5.6, 0.05, 4.4); this.heap(-7.4, 5.4, 1.5, 1, SAND); this.mixer(-4.9, 4.6, 0.4); this.bricks(-2.4, 3.8, 0xc9653f, 0.1)
    // where the pool will be
    for (const s of [-1, 1]) { this.bx(0.2, 0.5, 4.2, CON2, 9.4 + s * 2.6, 0, -1.2); this.bx(5.4, 0.5, 0.2, CON2, 9.4, 0, -1.2 + s * 2.1) } this.b.box(5, 0.04, 4, 0x2a2118, 9.4, 0.03, -1.2)
    this.mast(-12.6, -0.2, 1.3, 6.5)
    this.post(-5.2, 5.8, PI, 'dig'); this.post(-0.8, 4, 2.6, 'plan'); this.post(-10.4, 5.4, -1.6, 'lay'); this.post(5.6, 1.8, 2.8, 'look')
  }

  shops() {
    const x0 = -15, W = 21, z0 = -11.4, z1 = -4.2, H = 3.5
    this.slab(W + 0.8, 8, x0 + W / 2, 0.15, -7.8, 0.15)
    const holes = []; for (let i = 0; i < 4; i++) { const a = i * W / 4; holes.push([a + 0.5, a + 3.4, 0.3, 2.6], [a + 3.8, a + 4.8, 0, 2.6]) }
    this.wall(x0, z1, x0 + W, z1, H, holes, BLOCK, 0.25, 0.15); this.wall(x0 + W, z0, x0, z0, H, [[2, 3, 0, 2.1], [7, 8, 0, 2.1], [12.4, 13.4, 0, 2.1]], BLOCK, 0.25, 0.15)
    for (let i = 0; i <= 4; i++) this.wall(x0 + i * W / 4, z0, x0 + i * W / 4, z1, i === 3 ? 2.2 : H, [], BLOCK, 0.22, 0.15, i === 3)
    this.slab(W * 0.5 + 0.3, 7.6, x0 + W * 0.25, H + 0.4, -7.8, 0.25)
    for (let i = 0; i < 9; i++) this.b.box(0.1, 0.22, 7.4, PLANK, x0 + W * 0.53 + i * 1.12, H + 0.26, -7.8)
    // stepped parapet, painted already
    for (const [w, h] of [[9.6, 0.8], [6, 1.4], [3, 1.9]]) this.b.box(w, h, 0.26, 0xf6b7c6, x0 + 5.1, H + 0.4 + h / 2, z1 + 0.02)
    const S = this.scaffold(x0 + 9.4, x0 + 20, z1 + 0.3, 1, 1.2, 2.1)
    this.upPost(S, 1, S.x0 + 1.6, PI, 'build'); this.upPost(S, 1, S.x1 - 2, PI, 'build')
    this.hut(12.7, -10.3, -0.04); this.toilet(15.4, -6.4, -PI / 2); this.bricks(-12, 1.2, BLOCK, 0.05); this.bricks(-10.2, 1.4, BLOCK, -0.08); this.bricks(-11, 3.4, 0xf0c6a0, 0.2, 1); this.heap(-7, 1.4, 1.6, 1.1, SAND); this.mixer(-4.4, 1.6, 0.7); this.timber(-14.6, 7.4, 0.04, 4.6); this.skip(12.6, -1.6, PI / 2, 0x3f8f6a); this.rebar(-9, 8.6, PI / 2 + 0.1, 5)
    this.mast(15.4, 1.6, -1.6); this.mast(-15.6, 11.3, 2.2)
    this.post(-6.6, 3.6, PI, 'dig'); this.post(-3.6, 3.4, 2.7, 'dig'); this.post(-10.6, 5.2, PI, 'lay'); this.post(0.6, 1.2, PI, 'plan'); this.post(-13, 7, -1.6, 'lay')
    this.spots.push({ id: 'flatfoot', x: -5.4, z: 7.6, yaw: PI / 2 + 0.1 })
  }

  pit() {
    const { b } = this
    // strip footings with boards on both sides, starter bars and the first walls
    const strip = (x0, z0, x1, z1, wall = 0) => {
      const l = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = Math.sin(yaw), c = Math.cos(yaw)
      b.box(l, 0.05, 1.5, 0x3a2b1d, cx, 0.03, cz, 0, yaw); this.bx(l, 0.42, 0.8, CON, cx, 0, cz, yaw)
      for (const k of [-1, 1]) b.box(l, 0.5, 0.05, PLY, cx + s * 0.46 * k, 0.25, cz + c * 0.46 * k, 0, yaw)
      if (wall) this.bx(l * 0.6, wall, 0.25, CON2, cx - c * l * 0.2, 0.42, cz + s * l * 0.2, yaw)
      for (let i = 0.4; i < l; i += 0.8) b.box(0.03, 1.1, 0.03, REBAR, x0 + c * i, 0.9, z0 - s * i)
    }
    strip(-9.8, -7, 6, -7, 1.8); strip(-9.8, -1.4, 6, -1.4); strip(-9.6, -7, -9.6, -1.4); strip(5.8, -7, 5.8, -1.4); strip(-2, -7, -2, -1.4, 1.2)
    this.hut(9.6, -4.4, -PI / 2); this.toilet(10.8, -8, -PI / 2); this.heap(-9.6, 3.6, 2, 1.5, SOIL); this.heap(-7.4, 5.6, 1.6, 1.1, SOIL); this.pipes(-4, 6.4, PI / 2, 3.6, 0xc4532d); this.rebar(-1.4, 1.2, PI / 2, 4.6); this.bricks(0.2, 3.4, BLOCK, 0.2, 1)
    this.mast(-11, 0.4, 1.8, 6.5)
    this.post(-6, 0.6, PI, 'dig'); this.post(1.6, 0.4, PI, 'lay'); this.post(-1.4, 3.6, 2.6, 'plan'); this.post(-6.4, 3.6, -1.4, 'dig')
    this.spots.push({ id: 'ramhorn', x: 10, z: 2.6, yaw: PI })
  }

  // everything together; trucks come in through the gate to `bay`
  make() {
    const { w, d, def } = this
    this.fence()
    this[def.kind]()
    // bare ground with tyre marks
    const g = def.gate
    this.pad = { w, d }
    this.b.box(w, 0.02, d, 0xa98f6c, 0, 0.0, 0)
    for (const s of [-1.05, 1.05]) this.b.box(0.5, 0.02, d * 0.42, 0x8a7352, g + s, 0.014, d / 2 - d * 0.21)
    this.b.box(w * 0.5, 0.02, 3, 0x9a8160, g - w * 0.16, 0.012, d / 2 - 6.4, 0, 0.06)
    this.bay = { x: g, z: d / 2 - Math.min(8.6, d * 0.33) }
    return { geo: this.b.done(), signs: this.s.done(), solids: this.solids, lamps: this.lamps, posts: this.posts, spots: this.spots, door: this.door, bay: this.bay, gate: { x: g, z: d / 2 }, jib: this.jib || null }
  }
}

function cone(r, h, n, rnd) {
  const g = new THREE.ConeGeometry(r, h, n, 2)
  g.translate(0, h / 2, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.05 && p.getY(i) < h - 0.05) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1.12 + Math.sin(a * 3 + h) * 0.12; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) }
  g.computeVertexNormals()
  return g
}
