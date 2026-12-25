import * as THREE from 'three'

// Where the bonnet camera sits on each car model: just above the base of the windscreen.
const cache = new Map()
const ray = new THREE.Raycaster()
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _inv = new THREE.Matrix4()

export function bonnetSpot(car) {
  const key = car.carId ?? car.def.name
  const known = cache.get(key)
  if (known) return known
  const { length, height } = car.def
  const spot = new THREE.Vector3(0, height * 0.78, length * 0.5)
  car.vis.updateMatrixWorld(true)
  _inv.copy(car.vis.matrixWorld).invert()
  _d.set(0, -1, 0).transformDirection(car.vis.matrixWorld)
  const top = (z) => {
    ray.set(_o.set(0.12, height + 1, z).applyMatrix4(car.vis.matrixWorld), _d)
    ray.far = height + 1
    const h = ray.intersectObject(car.vis, true)[0]
    return h ? h.point.applyMatrix4(_inv).y : null
  }
  const step = length * 0.035
  let last = null, from = 0
  for (let z = length * 0.43; z > -length * 0.1; z -= step) {
    const y = top(z)
    if (y === null) continue
    // the windscreen is much steeper than any bonnet
    if (last !== null && (y - last) / step > 0.42) break
    last = y; from = z
  }
  if (last !== null && last < height * 0.86) spot.set(0, Math.max(last + 0.3, height * 0.72), from + 0.1)
  cache.set(key, spot)
  return spot
}
