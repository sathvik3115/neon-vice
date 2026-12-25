// Road surface as a 1 m raster with heights, taken from the road textures of the shipped tiles.
import fs from 'node:fs'
import { eachBatch, raster, upness, manifest } from './world.mjs'

const n = manifest.nav
export const grid = { x0: n.x0, z0: n.z0, res: 1, w: n.w * 2, h: n.h * 2 }
const N = grid.w * grid.h
// carriageway textures; the "bank" tarmac covers roofs and the stadium, "stardrive" private forecourts
const ROAD = /^(ROAD2_256|ROAD_DT_ROAD.*|ROAD_TAR_1LINE256HV|ROAD_ROOSVELTBRIDGE|WHITEROADLINE_32|TARMACPLAINWHITE_128|ROAD_AP_ROADCORN1)$/
// medians that are only a row of small islands in the model: x0, z0, x1, z1
const MEDIANS = [[336, 804, 341, 834], [366, 1335.4, 392, 1338]]
// road paint that is not a public street: the golf course kart track
const PRIVATE = [[[380, -530], [520, -530], [498, -487], [488, -477], [468, -455], [452, -431], [422, -416], [380, -400]]]
export const cell = (x, z) => { const ix = Math.floor(x - grid.x0), iz = Math.floor(z - grid.z0); return ix < 0 || iz < 0 || ix >= grid.w || iz >= grid.h ? -1 : iz * grid.w + ix }

export function buildMask() {
  const names = JSON.parse(fs.readFileSync(new URL('../.cache/texnames.json', import.meta.url)))
  const hi = new Float32Array(N).fill(-1e9), lo = new Float32Array(N).fill(1e9)
  const P = new Float32Array(9)
  eachBatch((b) => {
    for (let t = 0; t < b.idx.length; t += 3) {
      if (!ROAD.test(names[b.stripId][b.layer[b.idx[t]]])) continue
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) P[k * 3 + a] = b.pos[b.idx[t + k] * 3 + a]
      if (upness(P, 0) < 0.6) continue
      raster(P, 0, grid, (i, y) => { if (y > hi[i]) hi[i] = y; if (y < lo[i]) lo[i] = y })
    }
  })
  const W = grid.w
  const m = new Uint8Array(N)
  for (let i = 0; i < N; i++) if (hi[i] > -0.5) m[i] = 1
  close(m, hi, 2)
  fillHoles(m, hi, 60)
  // a deck above a street: cut the street back from the edges of the deck
  let cut = []
  for (let i = W + 1; i < N - W - 1; i++) if (m[i]) for (const o of [1, -1, W, -W, W + 1, W - 1, -W - 1, 1 - W]) if (m[i + o] && hi[i + o] - hi[i] > 1.3) { cut.push(i); break }
  for (let k = 0; k < 3; k++) {
    for (const i of cut) m[i] = 0
    const next = new Set()
    if (k < 2) for (const i of cut) for (const o of [1, -1, W, -W]) if (m[i + o] && Math.abs(hi[i + o] - hi[i]) < 0.5) next.add(i + o)
    cut = [...next]
  }
  for (const [x0, z0, x1, z1] of MEDIANS) {
    const L = Math.hypot(x1 - x0, z1 - z0)
    for (let s = 0; s <= L; s += 0.5) for (const o of [-1.5, -0.5, 0.5, 1.5]) { const c = cell(x0 + (x1 - x0) * s / L + o * (z1 - z0) / L, z0 + (z1 - z0) * s / L - o * (x1 - x0) / L); if (c >= 0) m[c] = 0 }
  }
  for (const poly of PRIVATE) for (let z = -540; z < -390; z++) for (let x = 370; x < 530; x++) {
    let inn = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, az] = poly[i], [bx, bz] = poly[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inn = !inn }
    if (inn) m[cell(x, z)] = 0
  }
  dropSmall(m, 700)
  return { m, y: hi, lo }
}

// morphological closing that carries heights along
function close(m, y, r) {
  const W = grid.w
  const added = []
  let front = []
  for (let i = W; i < N - W; i++) if (m[i]) for (const o of [1, -1, W, -W]) if (!m[i + o]) { front.push(i); break }
  const d = m.slice()
  for (let k = 0; k < r; k++) {
    const next = []
    for (const i of front) for (const o of [1, -1, W, -W]) { const j = i + o; if (j < W || j >= N - W || d[j]) continue; d[j] = 1; y[j] = y[i]; added.push(j); next.push(j) }
    front = next
  }
  // erode the grown mask again
  let edge = []
  for (const i of added) for (const o of [1, -1, W, -W]) if (!d[i + o]) { edge.push(i); break }
  for (let k = 0; k < r; k++) {
    const next = new Set()
    for (const i of edge) d[i] = 0
    for (const i of edge) for (const o of [1, -1, W, -W]) if (d[i + o]) next.add(i + o)
    edge = [...next]
  }
  for (const i of added) if (d[i]) m[i] = 1
}

function fillHoles(m, y, max) {
  const W = grid.w, seen = new Uint8Array(N)
  for (let i = 0; i < N; i++) {
    if (m[i] || seen[i]) continue
    const comp = [i]; seen[i] = 1
    let border = -1, open = false
    for (let k = 0; k < comp.length; k++) {
      const c = comp[k], x = c % W
      if (x === 0 || x === W - 1 || c < W || c >= N - W) { open = true; continue }
      for (const o of [1, -1, W, -W]) { const j = c + o; if (m[j]) border = j; else if (!seen[j]) { seen[j] = 1; comp.push(j) } }
    }
    if (!open && comp.length <= max && border >= 0) for (const c of comp) { m[c] = 1; y[c] = y[border] }
  }
}

function dropSmall(m, min) {
  const W = grid.w, seen = new Uint8Array(N)
  for (let i = W; i < N - W; i++) {
    if (!m[i] || seen[i]) continue
    const comp = [i]; seen[i] = 1
    for (let k = 0; k < comp.length; k++) for (const o of [1, -1, W, -W, W + 1, W - 1, -W - 1, 1 - W]) { const j = comp[k] + o; if (j >= 0 && j < N && m[j] && !seen[j]) { seen[j] = 1; comp.push(j) } }
    if (comp.length < min) for (const c of comp) m[c] = 0
  }
}

// chamfer distance to the edge of the mask, in metres
export function distance(m) {
  const W = grid.w, d = new Float32Array(N)
  for (let i = 0; i < N; i++) d[i] = m[i] ? 1e6 : 0
  for (let i = W + 1; i < N - W - 1; i++) if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + 1.4142, d[i - W + 1] + 1.4142)
  for (let i = N - W - 2; i > W; i--) if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + 1.4142, d[i + W - 1] + 1.4142)
  return d
}

// Zhang-Suen thinning over a shrinking list of cells
export function skeleton(src) {
  const W = grid.w, m = src.slice()
  let live = []
  for (let i = W + 1; i < N - W - 1; i++) if (m[i]) live.push(i)
  for (let changed = true; changed;) {
    changed = false
    for (let pass = 0; pass < 2; pass++) {
      const kill = []
      for (const i of live) {
        const a = m[i - W], b = m[i - W + 1], c = m[i + 1], d = m[i + W + 1], e = m[i + W], f = m[i + W - 1], g = m[i - 1], h = m[i - W - 1]
        const s = a + b + c + d + e + f + g + h
        if (s < 2 || s > 6) continue
        const t = (!a && b) + (!b && c) + (!c && d) + (!d && e) + (!e && f) + (!f && g) + (!g && h) + (!h && a)
        if (t !== 1) continue
        if (pass === 0 ? (a && c && e) || (c && e && g) : (a && c && g) || (a && e && g)) continue
        kill.push(i)
      }
      if (kill.length) { changed = true; for (const i of kill) m[i] = 0; live = live.filter(i => m[i]) }
    }
  }
  return live
}

// add a strip of road along a line, for joins across gaps
export function paint(M, a, b, r) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(L))
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dz * dz > r * r) continue; const c = cell(x + dx, z + dz); if (c >= 0 && !M.m[c]) { M.m[c] = 1; M.y[c] = y } }
  }
}
