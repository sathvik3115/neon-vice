// Reads a finished vehicle model (GLB) into the triangle lists the build works with.
import { NodeIO, Logger, Verbosity } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import * as G from './geo.mjs'

const srgb = x => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055))
export const linear = h => [1, 3, 5].map(i => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return +(x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).toFixed(4) })

// every triangle in metres of the whole model, with its material, its colour on the screen and the moving node it hangs on
export async function readModel(file) {
  const doc = await new NodeIO().setLogger(new Logger(Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).read(file), root = doc.getRoot(), tris = [], nodes = {}
  const walk = (n, chain) => {
    const M = n.getWorldMatrix(), x = n.getExtras(), name = n.getName()
    if (x.axis || x.slide || x.scale || /^(wheel_|trailer)/.test(name)) { nodes[name] = { ...x, pivot: [M[12], M[13], M[14]], up: chain[chain.length - 1] }; chain = [...chain, name] }
    const P = p => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]]
    const N = p => G.norm([M[0] * p[0] + M[4] * p[1] + M[8] * p[2], M[1] * p[0] + M[5] * p[1] + M[9] * p[2], M[2] * p[0] + M[6] * p[1] + M[10] * p[2]])
    for (const p of n.getMesh()?.listPrimitives() || []) {
      const mat = p.getMaterial(), f = mat.getBaseColorFactor(), a = k => p.getAttribute(k), pos = a('POSITION'), nor = a('NORMAL'), uv = a('TEXCOORD_0'), col = a('COLOR_0'), I = p.getIndices().getArray()
      for (let i = 0; i < I.length; i += 3) {
        const v = [0, 1, 2].map(k => G.vert(P(pos.getElement(I[i + k], [])), N(nor.getElement(I[i + k], [])), uv ? uv.getElement(I[i + k], []) : [0, 0])), c = [0, 0, 0]
        for (let k = 0; k < 3; k++) { const q = col ? col.getElement(I[i + k], []) : [1, 1, 1]; v[k].lin = f.slice(0, 3).map((x, j) => x * q[j]); for (let j = 0; j < 3; j++) c[j] += v[k].lin[j] / 3 }
        tris.push({ v, mat: mat.getName(), rgb: c.map(srgb), chain })
      }
    }
    for (const c of n.listChildren()) walk(c, chain)
  }
  const top = root.listScenes()[0].listChildren()
  for (const n of top) walk(n, [])
  const pic = name => { const t = root.listTextures().find(t => t.getName() === name); return t && Buffer.from(t.getImage()) }
  return { tris, nodes, info: top[0].getExtras(), livery: pic('livery') }
}
