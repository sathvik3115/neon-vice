// What the calendar hangs up and takes down again: stalls, stages, trees, lights and banners. Every theme is at most five
// draws: its objects, its lights, its lettering and two kinds of lamp post banners. Everything is made from code.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'
import { Build } from '../streetlife/build.js'
import { draw } from '../adverts/sheet.js'
import { od } from './street.js'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2, rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const PARTY = [0xff3d7f, 0xffd23e, 0x2ec4b6, 0x7a5cff, 0xff8a3d, 0x38c8ff], WARM = [0xffc46a, 0xffd99a], MIXED = [0xff4a3a, 0xffc040, 0x3fdc6a, 0x3fa8ff, 0xff5fc0]
export const SQUARE = { x: -508, z: 28 }         // the pavement in front of the offices downtown

class Set3 {
  constructor(g) { this.g = g; this.b = new Build(); this.bulbs = []; this.panels = []; this.solid = [] }
  y(x, z) { return this.g.nav.heightAt(x, z) ?? 4.2 }
  // builds something around the origin and puts it down at a place
  put(x, z, yaw, make, solid = null, y = this.y(x, z)) {
    const b = new Build()
    make(b)
    _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s)
    for (const p of b.parts) this.b.parts.push(p.applyMatrix4(_m))
    if (solid) for (const [w, h, d, cx = 0, cy = h / 2, cz = 0] of solid) this.solid.push(new THREE.BoxGeometry(w, h, d).translate(cx, cy, cz).applyMatrix4(_m))
    return (lx, ly, lz) => { const s = Math.sin(yaw), c = Math.cos(yaw); return [x + lx * c + lz * s, y + ly, z - lx * s + lz * c] }
  }
  bulb(p, colour, size = 0.09, beat = Math.random()) { this.bulbs.push(p[0], p[1], p[2], colour, size, beat) }
  // a hanging string between two points
  string(a, b, sag, n, f) { for (let i = 0; i <= n; i++) { const u = i / n; f([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u], i) } }
  // lettering: a flat board, middle, yaw, size. part 0: the wide picture, 1 and 2: the upright ones
  board(p, yaw, w, h, part = 0) { this.panels.push([p, yaw, w, h, part]) }
}

// ---- things ----
function stall(S, x, z, yaw, c1, c2, goods) {
  const r = rnd(Math.round(x * 13 + z * 7) & 0xffff | 1)
  const at = S.put(x, z, yaw, (b) => {
    b.box(3, 0.95, 0.7, c1, 0, 0.48, 0.75).box(3.1, 0.07, 0.86, 0xf3ead2, 0, 0.98, 0.75)
    for (const sx of [-1.45, 1.45]) for (const sz of [-1, 1.05]) b.box(0.07, 2.5, 0.07, 0xe9e4d6, sx, 1.25, sz)
    for (let i = 0; i < 6; i++) b.box(0.52, 0.05, 2.7, i % 2 ? c1 : c2, -1.3 + i * 0.52, 2.62, 0.1, 0.16).box(0.52, 0.26, 0.04, i % 2 ? c1 : c2, -1.3 + i * 0.52, 2.27, 1.45)
    b.box(2.9, 1.5, 0.05, c2, 0, 0.75, -1)
    for (let i = 0; i < 9; i++) b.box(0.16 + r() * 0.1, 0.14 + r() * 0.2, 0.16, goods[i % goods.length], -1.25 + i * 0.31, 1.1, 0.62 + (i % 2) * 0.24)
  }, [[3, 2.6, 2, 0, 1.3, 0]])
  S.string(at(-1.5, 2.2, 1.5), at(1.5, 2.2, 1.5), 0, 8, (p, i) => S.bulb(p, WARM[i % 2], 0.06))
  return at
}

function stage(S, x, z, yaw, hues) {
  const at = S.put(x, z, yaw, (b) => {
    b.box(11, 1, 7, 0x2a2433, 0, 0.5, 0).box(11.05, 0.12, 7.05, 0xff4f9a, 0, 0.98, 0).box(2, 0.5, 0.8, 0x2a2433, 4, 0.25, 3.9)
    for (const sx of [-5.2, 5.2]) for (const sz of [-3.2, 3.2]) { b.box(0.3, 6.4, 0.3, 0x9aa0a8, sx, 3.2, sz); b.box(0.42, 0.1, 0.42, 0x50555c, sx, 2.2, sz) }
    b.box(11, 0.35, 0.35, 0x9aa0a8, 0, 6.3, 3.2).box(11, 0.35, 0.35, 0x9aa0a8, 0, 6.3, -3.2).box(11.6, 0.12, 7.2, 0x4a2a7a, 0, 6.6, 0)
    b.box(10.4, 5, 0.12, 0x1a0b3d, 0, 3.6, -3.1)
    for (const sx of [-4.4, 4.4]) for (let i = 0; i < 3; i++) b.box(1.3, 1.1, 1, 0x15151a, sx, 1.6 + i * 1.12, 2.3).cyl(0.38, 0.38, 0.06, 0x3a3a44, sx, 1.6 + i * 1.12, 2.83, 10, Math.PI / 2)
    b.box(1.8, 0.95, 0.8, 0x222230, 0, 1.5, 0.2).box(0.6, 0.08, 0.5, 0xc8ccd2, -0.5, 2, 0.2).box(0.6, 0.08, 0.5, 0xc8ccd2, 0.5, 2, 0.2)
  }, [[11, 1, 7], [1.3, 3.6, 1, -4.4, 2.8, 2.3], [1.3, 3.6, 1, 4.4, 2.8, 2.3]])
  for (let i = 0; i < 12; i++) S.bulb(at(-5 + i * 0.91, 6.1, 3.35), hues[i % hues.length], 0.24)
  for (let i = 0; i < 10; i++) S.bulb(at(-4.8 + i * 1.07, 1.02, 3.5), hues[(i + 2) % hues.length], 0.12)
  S.board(at(0, 4.3, -3.0), yaw, 8.6, 2.6)
  return at
}

// poles on both pavements with something between them over the road
function strings(S, zs, flags, hues) {
  for (const z of zs) {
    const l = od(z, -12.3), r = od(z, 12.6), a = [l.x, S.y(l.x, l.z) + 7, l.z], b = [r.x, S.y(r.x, r.z) + 7, r.z]
    for (const p of [a, b]) S.put(p[0], p[2], 0, (q) => q.cyl(0.06, 0.08, 7.1, 0xe9e4d6, 0, 3.55, 0, 6).ball(0.14, 0xffd23e, 0, 7.15, 0, 1, 1, 1, 6), null, p[1] - 7)
    if (flags) S.string(a, b, 0.75, 26, (p, i) => { const q = od(z, 0), c = Math.cos(q.yaw) * 0.32, s = -Math.sin(q.yaw) * 0.32; S.b.tri([p[0] - c, p[1], p[2] - s], [p[0] + c, p[1], p[2] + s], [p[0], p[1] - 0.72, p[2]], hues[i % hues.length]) })
    S.string(a, b, 0.7, flags ? 13 : 30, (p, i) => S.bulb(p, flags ? WARM[0] : hues[i % hues.length], 0.09))
  }
}

function tree(S, x, z, h) {
  const r = rnd(77), at = S.put(x, z, 0.3, (b) => {
    b.cyl(h * 0.42, h * 0.45, 0.12, 0xf4f8ff, 0, 0.03, 0, 20)                     // cotton instead of snow
    b.cyl(0.3, 0.42, h * 0.16, 0x6a4326, 0, h * 0.08, 0, 8)
    for (let i = 0; i < 6; i++) { const u = i / 6, w = h * 0.33 * (1 - u) + 0.35; b.cyl(w * 0.32, w, h * 0.24, i % 2 ? 0x1f7a45 : 0x258a50, 0, h * (0.2 + u * 0.72), 0, 12, 0, i * 0.4) }
    for (let i = 0; i < 26; i++) { const u = r(), a = r() * TAU, w = (h * 0.33 * (1 - u) + 0.3) * 0.86; b.ball(0.16, [0xe8362e, 0xffd23e, 0x38c8ff, 0xffffff][i % 4], Math.cos(a) * w, h * (0.13 + u * 0.76), Math.sin(a) * w, 1, 1, 1, 5) }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; b.box(0.2, 0.75, 0.12, 0xffd84a, Math.sin(a) * 0.32, h * 1.05 + Math.cos(a) * 0.32, 0, 0, 0, -a) }
    b.ball(0.3, 0xffe27a, 0, h * 1.05, 0, 1, 1, 0.5, 6)
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, s = 0.5 + r() * 0.5, c = [0xe8362e, 0x2ec4b6, 0xffd23e, 0x7a5cff][i % 4], gx = Math.cos(a) * h * 0.3, gz = Math.sin(a) * h * 0.3; b.box(s, s * 0.8, s, c, gx, s * 0.4 + 0.08, gz, 0, a).box(s * 1.03, s * 0.82, s * 0.16, 0xfff4d8, gx, s * 0.4 + 0.08, gz, 0, a) }
  }, [[h * 0.4, 3, h * 0.4]])
  for (let i = 0; i < 150; i++) { const u = i / 150, a = u * TAU * 9, w = h * 0.34 * (1 - u) + 0.3; S.bulb(at(Math.cos(a) * w, h * (0.12 + u * 0.86), Math.sin(a) * w), MIXED[i % 5], 0.12) }
  for (let k = 0; k < 6; k++) S.bulb(at(0, h * 1.05, 0.2 - k * 0.08), 0xffe9a0, 0.5, 0)
}

const barrier = (b, x = 0) => { b.box(2.2, 0.06, 0.05, 0xc8ccd2, x, 1.05, 0).box(2.2, 0.06, 0.05, 0xc8ccd2, x, 0.25, 0).box(2.1, 0.34, 0.03, 0xff5a1f, x, 0.72, 0); for (const s of [-1, 1]) b.box(0.05, 1.1, 0.5, 0xc8ccd2, x + s * 1.05, 0.55, 0) }


// ---- the days ----
const THEMES = {
  carnival(S) {
    strings(S, [800, 832, 864, 896, 928, 960, 992], true, PARTY)
    const goods = [[0xff5f8f, 0xffd23e, 0xffffff], [0xe8362e, 0x7dff8a, 0xffb03d], [0xffffff, 0x38c8ff, 0xff3d7f]], stripes = [[0xff3d7f, 0xffffff], [0x2ec4b6, 0xfff4d8], [0xffb11a, 0xffffff], [0x7a5cff, 0xffe9c8]]
    S.stalls = []
    for (let i = 0; i < 8; i++) { const z = 804 + i * 22; if (i === 5) continue; const p = od(z, 18.5); S.stalls.push({ ...p, yaw: p.yaw - Math.PI / 2 }); stall(S, p.x, p.z, p.yaw - Math.PI / 2, ...stripes[i % 4], goods[i % 3]) }
    const p = od(925, 37)
    stage(S, p.x, p.z, p.yaw - Math.PI / 2, PARTY)
    // balloons over the lawn
    const r = rnd(5)
    for (let i = 0; i < 14; i++) { const q = od(810 + r() * 180, 21 + r() * 3), y = S.y(q.x, q.z), h = 3.6 + r() * 1.6; for (let k = 0; k < 3; k++) S.b.ball(0.26, PARTY[(i + k) % 6], q.x + (k - 1) * 0.34, y + h + (k % 2) * 0.4, q.z, 1, 1.2, 1, 6); S.b.box(0.012, h, 0.012, 0xffffff, q.x, y + h / 2, q.z) }
  },
  festival(S) {
    strings(S, [870, 902, 934, 966], false, [0xff2e93, 0x38e8ff, 0xfff36b])
    const p = od(925, 37), yaw = p.yaw - Math.PI / 2
    stage(S, p.x, p.z, yaw, [0xff2e93, 0x38e8ff, 0xfff36b])
    S.stalls = []
    for (const [i, z] of [900, 950].entries()) { const q = od(z, 24); S.stalls.push({ ...q, yaw: q.yaw - Math.PI / 2 }); stall(S, q.x, q.z, q.yaw - Math.PI / 2, [0x38e8ff, 0xff2e93][i], 0x1a0b3d, [0xfff36b, 0xffffff, 0xff2e93]) }
    // neon arches one walks through from the street to the stage
    for (let k = 0; k < 3; k++) { const q = od(925, 17 + k * 4.5), at = S.put(q.x, q.z, yaw, (b) => { for (const s of [-3, 3]) b.box(0.18, 3.6, 0.18, 0x1a0b3d, s, 1.8, 0) }); for (let i = 0; i <= 34; i++) { const u = i / 34, a = u * Math.PI; S.bulb(at(-Math.cos(a) * 3, 3.6 + Math.sin(a) * 1.6 - (i === 0 || i === 34 ? 1 : 0), 0), [0xff2e93, 0x38e8ff, 0xfff36b][k], 0.13, k * 0.33) } }
  },
  holiday(S) {
    const a = od(960, 30)
    tree(S, a.x, a.z, 13); tree(S, SQUARE.x, SQUARE.z, 10)
    S.stalls = []
    for (const [i, z] of [940, 981].entries()) { const q = od(z, 21); S.stalls.push({ ...q, yaw: q.yaw - Math.PI / 2 }); stall(S, q.x, q.z, q.yaw - Math.PI / 2, 0xc8202e, 0xffffff, [0x7a4a2a, 0xffffff, 0x2fae6a]) }
    strings(S, [800, 840, 880, 920, 960, 1000, 1040], false, MIXED)
    const low = S.g.quality.name === 'low', n = low ? 10 : 24
    for (const [x, y, z, h, r0, lx, lz, r1] of S.g.adverts?.data?.palms || []) for (let i = 0; i < n; i++) { const u = i / n, f = u * TAU * 4.3; const r = r0 + (r1 - r0) * u + 0.07; S.bulb([x + lx * u + Math.cos(f) * r, y + 1 + u * (h - 1), z + lz * u + Math.sin(f) * r], WARM[i % 2], 0.085, (i * 0.13) % 1) }
    // garlands over the doors that people know
    for (const p of S.g.interiors?.list || []) {
      const [x, y, z, yaw] = p.at, c = Math.cos(yaw), s = Math.sin(yaw), at = (u, h) => [x + c * u + s * 0.35, y + h, z - s * u + c * 0.35]
      for (const [u0, u1] of [[-3.4, 0], [0, 3.4]]) S.string(at(u0, 3.3), at(u1, 3.3), 0.4, 10, (q, i) => S.bulb(q, MIXED[i % 5], 0.09))
    }
  },
  carshow(S) {
    S.cars = []
    const ids = ['stallion', 'riptide', 'kestrel', 'phantasma', 'regent', 'pico', 'belmonte', 'limo']
    for (let i = 0; i < 8; i++) { const p = od(780 + (i % 4) * 12, 24 + Math.floor(i / 4) * 12), yaw = p.yaw + (i < 4 ? -0.95 : 0.95) - (i < 4 ? 0 : Math.PI); S.cars.push({ id: ids[i], x: p.x, z: p.z, yaw }) }
    // ropes on brass posts along the street side
    for (let i = 0; i < 13; i++) { const p = od(774 + i * 4, 17.5), q = od(778 + i * 4, 17.5), y = S.y(p.x, p.z); S.b.cyl(0.03, 0.03, 0.95, 0xd8b24a, p.x, y + 0.47, p.z, 6).cyl(0.16, 0.18, 0.05, 0xd8b24a, p.x, y + 0.03, p.z, 8).ball(0.06, 0xf2d27a, p.x, y + 0.98, p.z, 1, 1, 1, 5); if (i < 12 && i !== 6) S.string([p.x, y + 0.88, p.z], [q.x, y + 0.88, q.z], 0.22, 6, (a, k) => { if (k < 6) S.b.box(0.05, 0.05, 0.72, 0x9c1c3c, a[0] + (q.x - p.x) / 12, a[1] - (k < 3 ? 0.03 : -0.03), a[2] + (q.z - p.z) / 12, 0, p.yaw) }) }
    const p = od(800, 17.5), yaw = p.yaw - Math.PI / 2
    const at = S.put(p.x, p.z, yaw, (b) => { for (const s of [-3.4, 3.4]) b.box(0.3, 5.2, 0.3, 0x1b2b5e, s, 2.6, 0); b.box(7.4, 2, 0.24, 0x1b2b5e, 0, 5.4, 0) }, [[0.4, 5, 0.4, -3.4], [0.4, 5, 0.4, 3.4]])
    S.board(at(0, 5.4, 0.14), yaw, 7, 1.76); S.board(at(0, 5.4, -0.14), yaw + Math.PI, 7, 1.76)
    for (let i = 0; i < 24; i++) S.bulb(at(-3.6 + (i % 12) * 0.655, i < 12 ? 6.5 : 4.3, 0.2), i % 2 ? 0xffd23e : 0xff6fa3, 0.1)
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const q = od(786 + k * 14, 42), a = S.put(q.x, q.z, yaw, (b) => b.cyl(0.05, 0.05, 5, 0xe9e4d6, s * 1.2, 2.5, 0, 6)); const f = a(s * 1.2, 4.9, 0); S.b.tri([f[0], f[1], f[2]], [f[0], f[1] - 1, f[2]], [f[0] + 0.3, f[1] - 0.5, f[2] + 1.7 * s], PARTY[k]) }
  },
  marathon(S) {
    for (const [z, sign] of [[772, 1], [1052, -1]]) {
      const p = od(z), yaw = p.yaw, at = S.put(p.x, p.z, yaw, (b) => { for (const s of [-10, 10]) b.box(0.7, 6.2, 0.7, 0x0b3a7a, s, 3.1, 0); b.box(20.7, 2.5, 0.7, 0x0b3a7a, 0, 7.2, 0) }, [[0.7, 6, 0.7, -10], [0.7, 6, 0.7, 10]])
      for (const s of [0, 1]) for (const x of [-5.2, 5.2]) S.board(at(x, 7.2, s ? 0.37 : -0.37), yaw + (s ? 0 : Math.PI), 7.6, 2.2)
      // crossing barriers a little further out, with a gap people and bikes can use
      const q = od(z - sign * 9)
      S.put(q.x, q.z, q.yaw, (b) => { for (let i = 0; i < 7; i++) if (i !== 3) barrier(b, -7.2 + i * 2.4) }, [[7, 1.1, 0.4, -4.8], [7, 1.1, 0.4, 4.8]])
    }
    for (let z = 786; z < 1046; z += 8) for (const d of [-9.7, 9.7]) { const p = od(z, d); S.put(p.x, p.z, p.yaw + Math.PI / 2, (b) => barrier(b)) }
    for (const z of [850, 960]) { const p = od(z, 11.6); S.put(p.x, p.z, p.yaw - Math.PI / 2, (b) => { b.box(3.4, 0.06, 0.8, 0xffffff, 0, 0.85, 0).box(3.3, 0.5, 0.03, 0x38c8ff, 0, 0.58, 0.4); for (const s of [-1.5, 1.5]) b.box(0.06, 0.85, 0.6, 0x9aa0a8, s, 0.42, 0); for (let i = 0; i < 18; i++) b.cyl(0.04, 0.03, 0.1, 0xbfe8ff, -1.4 + (i % 9) * 0.35, 0.93, i < 9 ? -0.15 : 0.15, 5) }, [[3.4, 0.9, 0.8]]) }
  },
  fireworks(S) {
    // a barge in the bay with its row of tubes
    for (const [x, z] of [[-60, 640]]) S.put(x, z, 0.4, (b) => { b.box(16, 1.2, 6, 0x2b3038, 0, 0.5, 0).box(16.2, 0.2, 6.2, 0xff5fa2, 0, 1.05, 0).box(2.4, 2, 2, 0xe9e4d6, -6, 2.1, 0); for (let i = 0; i < 12; i++) b.cyl(0.18, 0.18, 1, 0x15151a, -3 + i * 0.9, 1.6, (i % 3 - 1) * 1.2, 7) }, null, 0)
  },
  election() {}, voted() {},
}
export const HAS = (id) => id in THEMES
const BANNER = { carnival: ['carnival'], festival: ['festival'], holiday: ['holiday'], carshow: ['carshow'], marathon: ['marathon'], fireworks: ['fireworks'], election: ['delmar', 'okafor'], voted: ['voted'] }

export class Decor {
  constructor(game, id) {
    const g = this.game = game, S = new Set3(g)
    this.id = id; this.parts = []; this.solid = []
    THEMES[id](S)
    this.stalls = S.stalls || []; this.cars = S.cars || []
    if (S.b.parts.length) {
      const m = new THREE.Mesh(S.b.done(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
      m.castShadow = m.receiveShadow = true
      this._add(m)
    }
    if (S.bulbs.length) this._add(bulbs(S.bulbs))
    this._letters(S)
    for (const s of S.solid) this.solid.push(g.world.addCollider(s))
  }

  _add(m) { m.name = 'season-' + this.id; this.game.scene.add(m); this.parts.push(m); return m }

  _letters(S) {
    const g = this.game, l = BANNER[this.id], k = g.quality.name === 'low' ? 0.5 : 1, c = document.createElement('canvas'), x = c.getContext('2d')
    c.width = c.height = 512 * k
    x.scale(k, k)
    draw(x, 512, 150, l[0])
    l.forEach((id, i) => { x.save(); x.translate(i * 256, 152); x.beginPath(); x.rect(0, 0, 256, 360); x.clip(); draw(x, 256, 360, id); x.restore() })
    const map = this.map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
    const mat = this.mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 })
    const uv = (geo, part) => { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) { const a = u.getX(i), b = u.getY(i); part ? u.setXY(i, (part - 1 + a) / 2, b * 360 / 512) : u.setXY(i, a, 1 - 150 / 512 * (1 - b)) } return geo }
    if (S.panels.length) {
      const pos = [], tex = [], nor = []
      for (const [p, yaw, w, h, part] of S.panels) { const q = uv(new THREE.PlaneGeometry(w, h), part).rotateY(yaw).translate(...p).toNonIndexed(); pos.push(...q.attributes.position.array); tex.push(...q.attributes.uv.array); nor.push(...q.attributes.normal.array) }
      const geo = new THREE.BufferGeometry()
      for (const [n, a, s] of [['position', pos, 3], ['uv', tex, 2], ['normal', nor, 3]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(a, s))
      this._add(new THREE.Mesh(geo, mat))
    }
    // a cloth on the lamp posts all over the city
    const posts = (g.citylights?.lamps || []).filter((o) => o.type === 'globe' || (o.type === 'post' && o.yaw !== undefined && o.yaw !== null))
    this.cloths = l.map((id, i) => {
      const at = posts.filter((_, k) => k % l.length === i), geo = uv(new THREE.PlaneGeometry(0.86, 1.21), i + 1), m = new THREE.InstancedMesh(geo, mat, at.length)
      at.forEach((o, k) => {
        const yaw = o.yaw || 0, s = Math.sin(yaw), q = Math.cos(yaw), r = o.type === 'post' ? -1.7 : 0
        m.setMatrixAt(k, _m.compose(_p.set(o.x + s * r + q * 0.62, o.foot + (o.type === 'post' ? 4.4 : 3.2), o.z + q * r - s * 0.62), _q.setFromAxisAngle(UP, yaw), _s))
      })
      m.name = 'season-cloth'
      g.renderer.instances.add(g.scene, m, { far: g.quality.name === 'low' ? 90 : 170 })
      return m
    })
  }

  // ~1 Hz: only what the camera could reach
  see(cam) {
    const far = this.game.world.loadRadius, n = this.game.sky.night
    this.mat.emissiveIntensity = 0.08 + n * 0.42
    for (const m of this.parts) { const b = m.geometry.boundingSphere; m.visible = !b || Math.hypot(b.center.x - cam.x, b.center.z - cam.z) - b.radius < far || this.id === 'fireworks' }
  }

  dispose() {
    const g = this.game
    for (const m of this.parts) { g.scene.remove(m); m.geometry.dispose(); m.material.dispose() }
    for (const m of this.cloths) { g.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    for (const c of this.solid) { g.world.removeCollider(c); c.geometry.dispose() }
    this.mat.dispose(); this.map.dispose()
    this.parts = this.cloths = this.solid = []
  }
}

// small lamps that twinkle: one draw for thousands
function bulbs(l) {
  const n = l.length / 6, pos = new Float32Array(n * 3), tone = new Float32Array(n * 3), info = new Float32Array(n * 2), c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    pos.set([l[i * 6], l[i * 6 + 1], l[i * 6 + 2]], i * 3)
    c.setHex(l[i * 6 + 3]); tone.set([c.r, c.g, c.b], i * 3)
    info.set([l[i * 6 + 4], l[i * 6 + 5]], i * 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('tone', new THREE.BufferAttribute(tone, 3)); geo.setAttribute('info', new THREE.BufferAttribute(info, 2))
  geo.computeBoundingSphere()
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: WORLD_FX.uNvTime, uNight: WORLD_FX.uNvNight, uDark: WORLD_FX.uNvDark }, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 tone; attribute vec2 info; uniform float uTime, uNight; uniform vec4 uDark; varying vec3 vC; varying float vA;
      void main() {
        vec4 mv = viewMatrix * vec4( position, 1.0 );
        float d = length( mv.xyz ), on = 1.0 - uDark.w * step( distance( position.xz, uDark.xy ), uDark.z );
        float beat = 0.62 + 0.38 * sin( uTime * 2.6 + info.y * 6.2832 );
        vC = tone * ( 0.75 + 1.5 * uNight * on * beat );
        vA = uNight * on * beat;
        // half as wide again at night, for the glow
        float px = projectionMatrix[1][1] * 420.0 * info.x * ( 1.0 + 3.0 * uNight ) / max( d, 0.5 );
        float far = 1.0 - smoothstep( 190.0, 330.0, d );
        vC *= clamp( px * 0.55, 0.12, 1.0 );
        gl_PointSize = far <= 0.0 ? 0.0 : clamp( px, 2.0, 90.0 );
        gl_Position = far <= 0.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main() {
        float r = length( gl_PointCoord - 0.5 ) * 2.0;
        if ( r > 1.0 ) discard;
        float w = mix( 1.0, 0.3, clamp( vA * 1.6, 0.0, 1.0 ) ), core = 1.0 - smoothstep( w * 0.7, w, r ), halo = vA * pow( 1.0 - r, 2.0 ) * 0.6;
        gl_FragColor = vec4( mix( vC, vC + 0.35 * vA, core ), max( core, halo ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Points(geo, mat)
  m.renderOrder = 6
  return m
}
