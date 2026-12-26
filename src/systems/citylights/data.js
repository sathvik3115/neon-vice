// Turns layers.json and lamps.json into the small textures the world shader reads.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'
import { materialRows } from '../../world/materials/index.js'

const data = (px, w, h, format, filter) => {
  const t = new THREE.DataTexture(px, w, h, format)
  t.magFilter = t.minFilter = filter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

// one column per texture layer, two rows per strip and below them two more with the material: kind, amount, wetness, mode or glass share / pane mask, threshold
export function applyLayers(world, json) {
  const W = 256, H = json.strips.length * 4, px = new Uint8Array(W * H * 4)
  const G = json.grid, SIDE = G * 32, atlas = new Uint8Array(SIDE * SIDE), share = new Float32Array(json.masks.length)
  json.masks.forEach((s, m) => {
    const ox = (m & 31) * G, oy = (m >> 5) * G
    let i = 0, glass = 0
    for (const run of s.split(',')) {
      const [id, n = 1] = run.split('x')
      for (let k = 0; k < +n; k++, i++) if (+id) { atlas[(oy + Math.floor(i / G)) * SIDE + ox + (i % G)] = +id; glass++ }
    }
    share[m] = glass / (G * G)
  })
  json.strips.forEach((s, row) => s.split('|').forEach((l, col) => {
    const [kind, amount, wet, mode, mask, thr] = l.split(' ').map(Number)
    const a = (row * 2 * W + col) * 4, b = a + W * 4
    px[a] = kind; px[a + 1] = amount; px[a + 2] = wet; px[a + 3] = mask ? share[mask - 1] * 255 : mode
    px[b] = mask & 255; px[b + 1] = mask >> 8; px[b + 2] = thr
  }))
  materialRows(px, W, H / 2, json.strips.length)
  WORLD_FX.uNvLayers.value = data(px, W, H, THREE.RGBAFormat, THREE.NearestFilter)
  WORLD_FX.uNvMasks.value = data(atlas, SIDE, SIDE, THREE.RedFormat, THREE.NearestFilter)
  for (const s of world.strips) if (s.id < json.strips.length) s.material.userData.uStrip.value = s.id
}

export const LAMP = {
  // radius of the pool, strength, tint (0 sodium, 1 cold white), size of the glow
  street: [15, 1, 0, 1.5], globe: [10, 0.75, 0.35, 0.9], high: [21, 1.1, 0.75, 2], wall: [6, 0.55, 0.1, 0.55],
  spot: [6, 0.5, 0.8, 0.45], pole: [11, 0.75, 0.05, 0.85], post: [16, 1, 0, 1.4],
}

// a light map of the whole city seen from above: strength, height of the lit ground, tint
export function bakeLamps(nav, lamps, res) {
  const d = nav.def, w = Math.ceil(d.w * d.res / res), h = Math.ceil(d.h * d.res / res)
  const lit = new Float32Array(w * h), px = new Uint8Array(w * h * 4)
  for (let i = 3; i < px.length; i += 4) px[i] = 255
  for (const l of lamps) {
    const [radius, power, tint] = LAMP[l.type]
    const cx = (l.x - d.x0) / res - 0.5, cz = (l.z - d.z0) / res - 0.5, R = radius / res
    for (let z = Math.max(0, Math.ceil(cz - R)); z <= Math.min(h - 1, cz + R); z++) for (let x = Math.max(0, Math.ceil(cx - R)); x <= Math.min(w - 1, cx + R); x++) {
      const q = ((x - cx) ** 2 + (z - cz) ** 2) / (R * R)
      if (q >= 1) continue
      const v = power * (1 - q) ** 2 / (1 + q * 3), i = z * w + x
      // two lamps on different levels: the stronger one owns the height
      if (v > lit[i] || Math.abs(px[i * 4 + 1] / 4 - 8 - l.foot) < 2) {
        if (v > lit[i]) { px[i * 4 + 1] = Math.max(0, Math.min(255, (l.foot + 8) * 4)); px[i * 4 + 2] = tint * 255 }
        lit[i] = v > lit[i] && Math.abs(px[i * 4 + 1] / 4 - 8 - l.foot) >= 2 ? v : Math.min(1.4, lit[i] + v)
      }
    }
  }
  for (let i = 0; i < lit.length; i++) px[i * 4] = Math.min(255, lit[i] * 182)
  return data(px, w, h, THREE.RGBAFormat, THREE.LinearFilter)
}
