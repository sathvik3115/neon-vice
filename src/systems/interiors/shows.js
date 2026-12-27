// Cars and boats standing on show in a room (anchors showCar and showBoat): the game's own vehicle models, not
// vehicles one can drive. Picked by the door, so every dealer has its own line-up and everybody sees the same.
import * as THREE from 'three'
import { createCarVisual, disposeCarVisual, ensureVehicle, getCarDef, listCars } from '../../vehicles/CarModels.js'
import { hashOf } from './cell.js'

const _box = new THREE.Box3()
const choice = (anchor) => listCars('all').filter((d) => d.kind === anchor && !d.service && d.id !== 'police' && d.id !== 'taxi' && (anchor !== 'boat' || d.length < 7.5) && (anchor !== 'car' || d.length < 5.6)).map((d) => d.id).sort()

// [{ id, x, y, z, yaw, hx, hz }] in cell space
export function showsOf(head, seed) {
  const out = []
  for (const [name, kind] of [['showCar', 'car'], ['showBoat', 'boat']]) {
    const ids = head.anchors[name] ? choice(kind) : []
    for (const [i, [x, y, z, yaw]] of (head.anchors[name] || []).entries()) {
      if (!ids.length) break
      const id = ids[(hashOf(seed + name) + i * 7) % ids.length], d = getCarDef(id)
      out.push({ id, x, y, z, yaw, hx: (d?.bodyWidth || d?.width || 1.9) / 2, hz: (d?.length || 4.4) / 2 })
    }
  }
  return out
}

export function placeShows(game, room) {
  return room.shows.map((s, i) => {
    const d = getCarDef(s.id), vis = createCarVisual(s.id, { color: d?.colors?.[(hashOf(room.place.id) + i) % d.colors.length] })
    room.out([s.x, s.y, s.z], vis.position)
    vis.rotation.y = room.dir(s.yaw)
    const floor = vis.position.y, stand = () => { if (!vis.parent) return; vis.updateMatrixWorld(true); _box.setFromObject(vis); if (Number.isFinite(_box.min.y)) vis.position.y += floor - _box.min.y }
    game.scene.add(vis)
    stand()
    ensureVehicle(s.id).then(() => setTimeout(stand, 120))
    return vis
  })
}
export function removeShows(game, list) { for (const v of list) { game.scene.remove(v); disposeCarVisual(v) } }
