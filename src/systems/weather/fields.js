// Whole-city maps made from the navigation grid once at load: what the rain hits first, and how far the sea is
// from land. The world shader, the rain and the water read them on the GPU.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'

export function buildFields(nav, water, sky, canvas) {
  const d = nav.def, W = d.w, H = d.h, n = W * H
  WORLD_FX.uNvRect.value.set(d.x0, d.z0, 1 / (W * d.res), 1 / (H * d.res))

  // height of the top-most surface as half floats; open water counts as sea level. Only the graphics card keeps it:
  // after a lost context it is made again from the grid.
  const cover = new THREE.DataTexture(null, W, H, THREE.RedFormat, THREE.HalfFloatType)
  cover.magFilter = cover.minFilter = THREE.LinearFilter
  cover.unpackAlignment = 2
  const fill = () => {
    const half = new Uint16Array(65536), top = new Uint16Array(n)
    for (let i = 0; i < 65536; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.max(0, i / d.yScale - d.yBias))
    for (let i = 0; i < n; i++) top[i] = nav.surf[i] === 255 ? half[0] : half[nav.h[i]]
    cover.image.data = top
    cover.onUpdate = () => { cover.image.data = null; cover.onUpdate = null }
    cover.needsUpdate = true
  }
  fill()
  canvas.addEventListener('webglcontextrestored', fill)
  WORLD_FX.uNvCover.value = cover

  // chamfer distance to land on a 4 m grid, up to 64 m
  const w = W >> 1, h = H >> 1, dist = new Float32Array(w * h), dry = (d.yBias + 0.05) * d.yScale
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    let land = 0
    for (const o of [0, 1, W, W + 1]) { const i = z * 2 * W + x * 2 + o; if (nav.surf[i] !== 255 && nav.h[i] > dry) land++ }
    dist[z * w + x] = land > 1 ? 0 : 99
  }
  const a = d.res * 2, b = a * 1.414
  for (let z = 1; z < h; z++) for (let x = 1; x < w - 1; x++) { const i = z * w + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i - 1] + a, dist[i - w] + a, dist[i - w - 1] + b, dist[i - w + 1] + b) }
  for (let z = h - 2; z >= 0; z--) for (let x = w - 2; x > 0; x--) { const i = z * w + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i + 1] + a, dist[i + w] + a, dist[i + w + 1] + b, dist[i + w - 1] + b) }
  // green: height of the streets, evened out between the 32 m squares the grid knows it for; roofs do not count
  const px = new Uint8Array(w * h * 2), bw = nav.bw, bh = nav.bh, low = new Float32Array(bw * bh)
  // the lowest of a square and its neighbours: a square that is all roof says nothing about the street
  for (let z = 0; z < bh; z++) for (let x = 0; x < bw; x++) {
    let m = Infinity
    for (let j = Math.max(0, z - 1); j <= Math.min(bh - 1, z + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(bw - 1, x + 1); i++) { const v = nav.level[j * bw + i]; if (v < m) m = v }
    low[z * bw + x] = m < Infinity ? Math.max(0, m / d.yScale - d.yBias) : 0
  }
  const lv = (x, z) => low[Math.max(0, Math.min(bh - 1, z)) * bw + Math.max(0, Math.min(bw - 1, x))]
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x, u = (x + 0.5) / 8 - 0.5, v = (z + 0.5) / 8 - 0.5, X = Math.floor(u), Z = Math.floor(v), s = u - X, t = v - Z
    px[i * 2] = Math.min(255, dist[i] * 4)
    px[i * 2 + 1] = Math.min(255, 4 * ((lv(X, Z) * (1 - s) + lv(X + 1, Z) * s) * (1 - t) + (lv(X, Z + 1) * (1 - s) + lv(X + 1, Z + 1) * s) * t))
  }
  const shore = new THREE.DataTexture(px, w, h, THREE.RGFormat)
  shore.magFilter = shore.minFilter = THREE.LinearFilter
  shore.unpackAlignment = 1
  shore.needsUpdate = true
  water.setShore(shore)
  const m = water.mesh?.material // one square of nine kilometres: its air is worked out per pixel (world/atmo/haze.js)
  if (m) { m.defines = { ...m.defines, NV_AIR_FINE: 1 }; m.needsUpdate = true }
  sky.atmo.uShore.value = shore
}
