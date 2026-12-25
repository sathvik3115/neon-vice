// Lower-detail index buffers for distant vehicles, made in the browser after the models load.
// The simplified geometry shares the full model's vertex buffers, so it costs only a small index array.
import { MeshoptSimplifier } from 'meshoptimizer'
import { listCars, createCarVisual, disposeCarVisual } from './CarModels.js'

const RATIO = [1, 0.2, 0.06]
const ERROR = [0, 0.02, 0.12]
const cache = new Map() // full geometry -> [full, lod1, lod2]
let ready = false

function simplify(geo, level) {
  const index = geo.index, pos = geo.attributes.position
  if (!index || !pos || index.count < 900) return geo
  const p = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) { p[i * 3] = pos.getX(i); p[i * 3 + 1] = pos.getY(i); p[i * 3 + 2] = pos.getZ(i) }
  const src = index.array instanceof Uint32Array ? index.array : Uint32Array.from(index.array)
  const target = Math.max(60, Math.floor((index.count * RATIO[level]) / 3) * 3)
  let out
  try {
    out = level === 2 && MeshoptSimplifier.simplifySloppy ? MeshoptSimplifier.simplifySloppy(src, p, 3, null, target, ERROR[level])[0] : MeshoptSimplifier.simplify(src, p, 3, target, ERROR[level], ['LockBorder'])[0]
    if (!out.length || out.length > index.count * 0.8) out = MeshoptSimplifier.simplify(src, p, 3, target, ERROR[level] * 4)[0]
  } catch { return geo }
  if (!out.length) return geo
  const g = geo.clone()
  g.setIndex(new geo.index.constructor(pos.count > 65535 ? out : Uint16Array.from(out), 1))
  g.boundingSphere = geo.boundingSphere
  g.boundingBox = geo.boundingBox
  return g
}

// Builds every level for every vehicle model in small slices so the frame rate does not hitch.
export async function prepareCarLods() {
  await MeshoptSimplifier.ready
  const jobs = []
  for (const def of listCars()) {
    const vis = createCarVisual(def.id)
    vis.traverse((o) => { if (o.isMesh && !cache.has(o.geometry)) { cache.set(o.geometry, [o.geometry, null, null]); jobs.push(o.geometry) } })
    disposeCarVisual(vis)
  }
  for (const geo of jobs) {
    const set = cache.get(geo)
    set[1] = simplify(geo, 1)
    await new Promise((r) => setTimeout(r, 0))
    set[2] = simplify(geo, 2)
    await new Promise((r) => setTimeout(r, 0))
  }
  ready = true
}

// level 0 full, 1 medium distance, 2 far. Safe before the levels exist (stays at full detail).
export function setCarLod(visual, level) {
  if (!ready) return false
  visual.traverse((o) => {
    if (!o.isMesh) return
    const full = o.userData.fullGeo || (o.userData.fullGeo = o.geometry)
    const set = cache.get(full)
    // a damaged body has its own geometry: leave it alone
    o.geometry = set ? (set[level] || full) : o.geometry
  })
  return true
}
