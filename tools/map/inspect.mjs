import { NodeIO } from '@gltf-transform/core'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import fs from 'node:fs'
const io = new NodeIO()
const SRC = process.env.HOME + '/Downloads/assets-vc'
const texSeen = new Map() // hash -> {w,h,alpha,names:Set,chunks:Set}
const out = { chunks: [] }
for (let n = 1; n <= 6; n++) {
  const doc = await io.read(`${SRC}/bolum${n}.glb`)
  const root = doc.getRoot()
  let mn = [1e9,1e9,1e9], mx = [-1e9,-1e9,-1e9]
  const grid = new Map()
  let nonIdentity = 0
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue
    const m = node.getWorldMatrix()
    const ident = m.every((v,i)=>Math.abs(v-((i%5===0)?1:0))<1e-6)
    if (!ident) nonIdentity++
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'); const arr = pos.getArray()
      for (let i = 0; i < arr.length; i += 3) {
        const x0=arr[i],y0=arr[i+1],z0=arr[i+2]
        const x=m[0]*x0+m[4]*y0+m[8]*z0+m[12], y=m[1]*x0+m[5]*y0+m[9]*z0+m[13], z=m[2]*x0+m[6]*y0+m[10]*z0+m[14]
        if(x<mn[0])mn[0]=x; if(y<mn[1])mn[1]=y; if(z<mn[2])mn[2]=z
        if(x>mx[0])mx[0]=x; if(y>mx[1])mx[1]=y; if(z>mx[2])mx[2]=z
        const k = Math.floor(x/200)+','+Math.floor(z/200); grid.set(k,(grid.get(k)||0)+1)
      }
    }
  }
  const mats = root.listMaterials()
  const alphaModes = {}; let dbl=0, noTex=0
  const matNames = new Set()
  for (const mat of mats) {
    alphaModes[mat.getAlphaMode()] = (alphaModes[mat.getAlphaMode()]||0)+1
    if (mat.getDoubleSided()) dbl++
    if (!mat.getBaseColorTexture()) noTex++
    matNames.add(mat.getName().replace(/\.\d+$/,''))
  }
  for (const tex of root.listTextures()) {
    const img = tex.getImage(); if (!img) continue
    const h = createHash('sha1').update(img).digest('hex')
    let e = texSeen.get(h)
    if (!e) { const md = await sharp(img).metadata(); const st = await sharp(img).stats(); e = { w: md.width, h: md.height, alpha: md.hasAlpha && !st.isOpaque, names: new Set(), chunks: new Set(), bytes: img.byteLength }; texSeen.set(h, e) }
    e.names.add(tex.getName() || tex.getURI()); e.chunks.add(n)
  }
  const c = { n, min: mn.map(v=>+v.toFixed(1)), max: mx.map(v=>+v.toFixed(1)), nonIdentity, mats: mats.length, uniqMatNames: matNames.size, alphaModes, dbl, noTex, cells: [...grid.keys()].length }
  out.chunks.push(c); console.log(JSON.stringify(c))
  fs.writeFileSync(`/tmp/claude-1000/s/466849044907/scratchpad/grid${n}.json`, JSON.stringify([...grid.entries()]))
  fs.writeFileSync(`/tmp/claude-1000/s/466849044907/scratchpad/matnames${n}.txt`, [...matNames].sort().join('\n'))
}
const dims = {}; let px=0, alpha=0, multi=0, bytes=0
for (const e of texSeen.values()) { const k=e.w+'x'+e.h; dims[k]=(dims[k]||0)+1; px+=e.w*e.h; if(e.alpha)alpha++; if(e.chunks.size>1)multi++; bytes+=e.bytes }
console.log('unique textures', texSeen.size, 'alpha', alpha, 'shared across chunks', multi, 'megapixels', (px/1e6).toFixed(1), 'pngMB', (bytes/1e6).toFixed(1))
console.log(Object.entries(dims).sort((a,b)=>b[1]-a[1]).slice(0,25))
