// Compares cars.json with what the loader really produces and measures every level, part and dent.
// Needs the dev server on 3111. CARS_DEV=1 checks the trial build.
import fs from 'node:fs'
import { withPage, PAGE } from './shot.mjs'
const DIR = new URL(process.env.CARS_DEV ? './.cache/out/' : '../../public/cars/', import.meta.url).pathname
const rows = await withPage(PAGE, p => p.evaluate(async (only) => {
  preview.freeze(true)
  const T = preview.THREE, L = preview.lib, v = new T.Vector3(), out = [], scene = new T.Scene()
  const measure = c => { let tris = 0, calls = 0; const box = new T.Box3(), wheels = {}; c.updateMatrixWorld(true); c.traverseVisible(o => { if (!o.isMesh) return; const g = o.geometry; tris += g.index.count / 3; calls++; let w = null; for (let q = o.parent; q && q !== c; q = q.parent) { if (q.name.startsWith('wheel_')) w = wheels[q.name.slice(6)] ??= new T.Box3(); if (q.name.startsWith('rotor')) return } const P = g.attributes.position; for (let i = 0; i < g.index.count; i++) { v.fromBufferAttribute(P, g.index.getX(i)).applyMatrix4(o.matrixWorld); (w || box).expandByPoint(v) } }); return { tris, calls, box, wheels } }
  for (const d of L.listCars('all')) { if (only.length && !only.includes(d.id)) continue
    const c = L.createCarVisual(d.id, { seed: 2 }), e = [], near = (a, b, t, what) => { if (!(Math.abs(a - b) <= t)) e.push(`${what} ${a?.toFixed?.(3)} vs ${b}`) }
    scene.add(c)
    const m = measure(c), s = m.box.getSize(new T.Vector3()), all = m.box.clone(); for (const k in m.wheels) all.union(m.wheels[k])
    const S = all.getSize(new T.Vector3())
    near(S.z, d.length, 0.03, 'length'); if (d.kind !== 'boat') near(all.max.y, d.height, d.kind === 'heli' ? 0.3 : d.variant || d.service ? 0.35 : 0.03, 'height'); near(S.x, d.width, d.variant || d.kind !== 'car' ? 0.12 : 0.03, 'width')
    for (const k in m.wheels) { const n = c.userData.wheels[k].getWorldPosition(new T.Vector3()), q = m.wheels[k].getCenter(new T.Vector3()); if (d.wheels[k]) near(d.quad ? Math.hypot(n.y - d.wheels[k][1], n.z - d.wheels[k][2]) : n.distanceTo(new T.Vector3(...d.wheels[k])), 0, 0.003, 'wheel ' + k); near(Math.hypot(q.y - n.y, q.z - n.z), 0, 0.02, 'wheel centre ' + k); near(m.wheels[k].min.y, 0, 0.025, 'tyre bottom ' + k) }
    if (d.kind !== 'boat' && !Object.keys(m.wheels).length) near(all.min.y, 0, 0.02, 'lowest point')
    // parts: opening must move a part away from the shell, and never drop it below the road
    for (const n of L.carParts(c)) { L.setCarPart(c, n, 1); const q = measure(c); if (Math.abs(q.tris - m.tris) > 1 && !d.parts[n].pair && !d.parts[n].scale) e.push(n + ' triangles change'); if (q.box.min.y < -0.02) e.push(n + ' under the road'); L.setCarPart(c, n, 0) }
    const lv = [m]; for (const k of [1, 2]) { L.setCarLod(c, k); lv.push(measure(c)) }
    L.setCarLod(c, 0)
    // a dent must read the same on every level
    let t0 = performance.now(); L.setCarDamage(c, { front: 0.9, left: 0.6 }); const cold = performance.now() - t0
    t0 = performance.now(); for (let i = 0; i < 5; i++) L.setCarDamage(c, { front: 0.5 + i * 0.1, left: 0.6 }); const warm = (performance.now() - t0) / 5
    const kB = L.carDamageBytes(c) / 1024, dt = [], dz = [0, 1, 2].map(k => { L.setCarLod(c, k); const q = measure(c); dt.push(q.tris); return q.box.max.z }), dent = lv.map((q, k) => q.box.max.z - dz[k])
    if (dent.some(x => x < dent[0] * 0.4)) e.push('dent lost: ' + dent.map(x => x.toFixed(2)))
    if (dt[0] > 40000 || dt[1] > (d.class === 'classic' || d.kind === 'truck' || d.kind === 'bus' ? 8300 : 6500) || dt[2] > (d.kind === 'truck' || d.kind === 'bus' ? 2700 : 2000)) e.push('dented body too heavy ' + dt)
    L.setCarLod(c, 0); const first = L.carParts(c)[0]; L.setCarLod(c, 1); const whole = measure(c).tris; L.setCarLod(c, 0)
    if (first) { const part = L.detachCarPart(c, first), near0 = measure(c).tris; L.setCarLod(c, 1); const a = measure(c).tris; L.setCarLod(c, 0); if (measure(c).tris !== near0 || a >= whole) e.push('lost part returns'); if (!part || part.parent !== scene) e.push('detach'); L.disposeCarPart(part) }
    L.repairCar(c); if (measure(c).tris !== m.tris || Math.abs(measure(c).box.max.z - m.box.max.z) > 1e-4) e.push('repair incomplete')
    out.push({ id: d.id, kind: d.service || d.kind, tris: m.tris, lod1: lv[1].tris, lod2: lv[2].tris, calls: lv.map(q => q.calls).join('/'), size: `${d.length} x ${d.width} x ${d.height}`, parts: L.carParts(c).length, dentKB: Math.round(kB), dentTris: dt.join('/'), cold: Math.round(cold), warm: +warm.toFixed(1), faults: e.join('; ') })
    L.disposeCarVisual(c)
  }
  return out
}, process.argv.slice(2)))
for (const r of rows) r.kB = Math.round(fs.statSync(DIR + r.id + '.glb').size / 1024)
console.log(rows.map(r => [r.id, r.kind, r.kB + 'kB', r.tris, r.lod1, r.lod2, 'calls ' + r.calls, r.size, 'parts ' + r.parts, `dent ${r.dentTris} ${r.dentKB}kB ${r.cold}/${r.warm}ms`, r.faults ? 'FAULT ' + r.faults : 'ok'].join(' | ')).join('\n'))
console.log('total kB', rows.reduce((s, r) => s + r.kB, 0), 'faults', rows.filter(r => r.faults).length)
