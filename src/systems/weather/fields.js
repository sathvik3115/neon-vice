// Whole-city maps made from the navigation grid once at load: what the rain hits first, and how far the sea is
// from land. The world shader, the rain and the water read them on the GPU.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'

export function buildFields(nav, water) {
  const d = nav.def, W = d.w, H = d.h, n = W * H
  WORLD_FX.uNvRect.value.set(d.x0, d.z0, 1 / (W * d.res), 1 / (H * d.res))

  // height of the top-most surface as half floats; open water counts as sea level
  const half = new Uint16Array(65536)
  for (let i = 0; i < 65536; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.max(0, i / d.yScale - d.yBias))
  const top = new Uint16Array(n)
  const zero = half[0]
  for (let i = 0; i < n; i++) top[i] = nav.surf[i] === 255 ? zero : half[nav.h[i]]
  const cover = new THREE.DataTexture(top, W, H, THREE.RedFormat, THREE.HalfFloatType)
  cover.magFilter = cover.minFilter = THREE.LinearFilter
  cover.unpackAlignment = 2
  cover.needsUpdate = true
  cover.onUpdate = () => { cover.image.data = null; cover.onUpdate = null }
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
  const shore = new THREE.DataTexture(Uint8Array.from(dist, v => Math.min(255, v * 4)), w, h, THREE.RedFormat)
  shore.magFilter = shore.minFilter = THREE.LinearFilter
  shore.unpackAlignment = 1
  shore.needsUpdate = true
  water.setShore(shore)
}
