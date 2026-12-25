import { NodeIO } from '@gltf-transform/core'
import { createHash } from 'node:crypto'
const io = new NodeIO()
const SRC = process.env.HOME + '/Downloads/assets-vc'
const geoSeen = new Map()
const W=64,H=96, X0=-28, Z0=-21, CELL=0.5
const grids=[]
const doorH=[]
for (let n = 1; n <= 6; n++) {
  const doc = await io.read(`${SRC}/bolum${n}.glb`)
  const g = new Uint32Array(W*H); grids.push(g)
  let dupMeshes=0, dupTris=0, total=0
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue
    const m = node.getWorldMatrix()
    for (const prim of mesh.listPrimitives()) {
      const arr = prim.getAttribute('POSITION').getArray()
      const idx = prim.getIndices()
      // world-space hash
      const w = new Float32Array(arr.length)
      let mny=1e9,mxy=-1e9
      for (let i = 0; i < arr.length; i += 3) {
        const x0=arr[i],y0=arr[i+1],z0=arr[i+2]
        const x=m[0]*x0+m[4]*y0+m[8]*z0+m[12], y=m[1]*x0+m[5]*y0+m[9]*z0+m[13], z=m[2]*x0+m[6]*y0+m[10]*z0+m[14]
        w[i]=Math.round(x*1000)/1000; w[i+1]=Math.round(y*1000)/1000; w[i+2]=Math.round(z*1000)/1000
        const cx=Math.floor((x-X0)/CELL), cz=Math.floor((z-Z0)/CELL)
        if(cx>=0&&cx<W&&cz>=0&&cz<H) g[cz*W+cx]++
        if(y<mny)mny=y; if(y>mxy)mxy=y
      }
      const mat = prim.getMaterial()?.getName()||''
      if (/DOOR/i.test(mat) && arr.length<=3*12) doorH.push(+(mxy-mny).toFixed(4))
      const h = createHash('sha1').update(Buffer.from(w.buffer)).digest('hex')
      total++
      const tris = (idx?idx.getCount():arr.length/3)/3
      if (geoSeen.has(h)) { dupMeshes++; dupTris+=tris } else geoSeen.set(h,n)
    }
  }
  console.log(`bolum${n}: prims=${total} dupOfEarlier=${dupMeshes} dupTris=${dupTris}`)
}
// combined ascii: char = which chunk dominates
let s=''
for (let z=0;z<H;z+=2){ let row=''; for(let x=0;x<W;x++){ let best=0,bi=-1,cnt=0; for(let c=0;c<6;c++){const v=grids[c][z*W+x]+grids[c][(z+1)*W+x]; if(v>50)cnt++; if(v>best){best=v;bi=c}} row+= best<50?'.':(cnt>1?String.fromCharCode(97+bi):String(bi+1)) } s+=row+'\n' }
console.log(s)
doorH.sort((a,b)=>a-b); console.log('door-ish quad heights n=',doorH.length,'median',doorH[doorH.length>>1],'p25',doorH[doorH.length>>2],'p75',doorH[(doorH.length*3)>>2])
