// Compares cars.json with what the game loader actually produces. Needs `npx vite --port 3111`.
import fs from 'node:fs'
import { withPage } from './shot.mjs'
const DIR = new URL('../../public/cars/', import.meta.url).pathname
const rows = await withPage('http://localhost:3111/tools/preview/cars.html', p => p.evaluate(() => {
  const { THREE: T, cars } = preview, v = new T.Vector3()
  return cars.map(src => {
    const c = src.clone(true), d = src.userData.def, body = new T.Box3(), mats = new Set(); let tris = 0, off = 0
    c.position.set(0, 0, 0); c.rotation.set(0, 0, 0)
    for (const k in d.wheels) c.getObjectByName('wheel_' + k).rotation.set(0, 0, 0)
    c.updateMatrixWorld(true)
    const wheels = {}
    c.traverse(o => {
      if (!o.isMesh) return
      mats.add(o.material.name); tris += o.geometry.index.count / 3
      const w = o.parent.name.startsWith('wheel_') ? (wheels[o.parent.name.slice(6)] = new T.Box3()) : null
      if (o.name.startsWith('beacon')) return
      const p = o.geometry.attributes.position
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); (w || body).expandByPoint(v) }
    })
    for (const k in wheels) { const q = wheels[k].getCenter(new T.Vector3()), n = c.getObjectByName('wheel_' + k).getWorldPosition(new T.Vector3()); off = Math.max(off, Math.abs(q.y - n.y), Math.abs(q.z - n.z), n.distanceTo(new T.Vector3(...d.wheels[k]))) }
    const s = body.getSize(new T.Vector3()), low = Math.min(...Object.values(wheels).map(b => b.min.y))
    return { id: d.id, tris, mats: [...mats].join(' '), length: +(s.z - d.length).toFixed(3), width: +(s.x - d.width).toFixed(3), heightDiff: +(body.max.y - d.height).toFixed(3), tyreBottom: +low.toFixed(3), wheelOffset: +off.toFixed(3), radius: +(wheels.fl.getSize(v).y / 2 - d.wheelRadius).toFixed(3), base: +(d.wheels.fl[2] - d.wheels.rl[2] - d.wheelBase).toFixed(3), lamps: src.userData.headlights.length + '/' + src.userData.taillights.length }
  })
}))
for (const r of rows) r.kB = Math.round(fs.statSync(DIR + r.id + '.glb').size / 1024)
console.table(rows)
