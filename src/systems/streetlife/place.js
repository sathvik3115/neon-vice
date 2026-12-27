// Where street furniture stands. A pure function of the navigation grid and the chunk number, so every machine
// comes to the same answer without a word over the network.
import { G, districtAt, seeded } from '../peds/grid.js'

export const CHUNK = 64
const isRoad = (k) => k === G.road || k === G.tarmac
const isPave = (k) => k === G.pave
const isGreen = (k) => k === G.grass
const isSand = (k) => k === G.sand
const isShut = (k) => k === G.none

// metres between two of the same kind in a chunk, and the chance that a fitting place is used
const TABLE = {
  //          bench        bin          busstop      phone        newsbox      kiosk        cafe        plinth (busker)
  beach: { bench: [24, 0.75], bin: [26, 0.7], busstop: [90, 0.5], phone: [70, 0.45], newsbox: [50, 0.5], kiosk: [90, 0.4], cafe: [15, 0.6], busk: [90, 0.35] },
  strip: { bench: [32, 0.55], bin: [26, 0.7], busstop: [90, 0.5], phone: [60, 0.5], newsbox: [45, 0.5], kiosk: [90, 0.35], cafe: [15, 0.55], busk: [90, 0.3] },
  downtown: { bench: [30, 0.6], bin: [22, 0.8], busstop: [70, 0.7], phone: [50, 0.55], newsbox: [32, 0.6], kiosk: [70, 0.55], cafe: [14, 0.55], busk: [90, 0.35] },
  havana: { bench: [34, 0.5], bin: [32, 0.6], busstop: [90, 0.45], phone: [70, 0.4], newsbox: [50, 0.4], kiosk: [100, 0.3], cafe: [16, 0.4], busk: [120, 0.15] },
  docks: { bench: [70, 0.2], bin: [40, 0.6], busstop: [120, 0.3], phone: [90, 0.3], newsbox: [90, 0.2], kiosk: [200, 0], cafe: [60, 0.05], busk: [200, 0] },
  rich: { bench: [40, 0.5], bin: [46, 0.4], busstop: [200, 0], phone: [200, 0], newsbox: [200, 0], kiosk: [200, 0], cafe: [40, 0.1], busk: [200, 0] },
  airport: { bench: [30, 0.5], bin: [30, 0.6], busstop: [80, 0.6], phone: [50, 0.5], newsbox: [50, 0.4], kiosk: [120, 0.3], cafe: [60, 0.1], busk: [200, 0] },
  suburb: { bench: [40, 0.4], bin: [40, 0.5], busstop: [120, 0.35], phone: [100, 0.25], newsbox: [80, 0.25], kiosk: [200, 0], cafe: [60, 0.05], busk: [200, 0] },
}
const TINTS = [0xff6fa3, 0x35c9c0, 0xffc23d, 0x5aa9ff, 0xff8a4a, 0xa98bff, 0xf4f4ee, 0xe8485e]

// [{ type, x, z, yaw, tint, room }] for one chunk; yaw is the way a user of the thing faces
// a generator: it stops every so many places, so that the planning can be spread over frames
export function* placeChunk(grid, cx, cz) {
  const out = []
  const x0 = cx * CHUNK, z0 = cz * CHUNK, nav = grid.nav
  const r = seeded('furniture', cx, cz)
  const table = TABLE[districtAt(nav, x0 + CHUNK / 2, z0 + CHUNK / 2)] || TABLE.suburb
  const free = (x, z, d) => { for (const o of out) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (d + o.room) ** 2) return false; return true }
  const spaced = (type, x, z, d) => { for (const o of out) if (o.type === type && (o.x - x) ** 2 + (o.z - z) ** 2 < d * d) return false; return true }
  const add = (type, x, z, yaw, room, extra) => { const o = { type, x, z, yaw, room, tint: TINTS[Math.floor(r() * TINTS.length)], ...extra }; out.push(o); return o }
  const want = (type, x, z, room) => { const [d, p] = table[type]; return r() < p && spaced(type, x, z, d) && free(x, z, room) }
  const flat = (x, z, rad) => {
    const y = nav.heightAt(x, z)
    if (y === null) return false
    for (const [a, b] of [[rad, 0], [-rad, 0], [0, rad], [0, -rad]]) { const h = nav.heightAt(x + a, z + b); if (h === null || Math.abs(h - y) > 0.4) return false }
    return true
  }

  // visit the cells of the chunk in a shuffled order, keeping off its border so neighbours never collide
  const N = CHUNK / 2 - 2, order = []
  for (let i = 0; i < N * N; i++) order.push(i)
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t }

  let beach = 0
  let visits = 0
  for (const o of order) {
    if (++visits % 24 === 0) yield
    const x = x0 + 3 + (o % N) * 2, z = z0 + 3 + Math.floor(o / N) * 2
    const k = grid.baseAt(x, z)
    if (k === G.pave || k === G.dirt) {
      const road = grid.pull(x, z, 3, isRoad)
      if (road.n > 0.12 && road.n < 0.55) {
        // along a kerb: only straight stretches, so corners and crossings stay clear
        const tx = -road.z, tz = road.x
        let straight = true
        for (const a of [-9, -5, 5, 9]) {
          if (!isRoad(grid.baseAt(x + tx * a + road.x * 5, z + tz * a + road.z * 5)) || isRoad(grid.baseAt(x + tx * a, z + tz * a))) { straight = false; break }
        }
        if (!straight || !flat(x, z, 2)) continue
        // step to the pavement's outer edge
        let e = 0
        while (e < 5 && !isRoad(grid.baseAt(x + road.x * (e + 0.5), z + road.z * (e + 0.5)))) e += 0.5
        if (e > 4) continue
        const kx = x + road.x * (e - 1.05), kz = z + road.z * (e - 1.05)
        if (isRoad(grid.baseAt(kx, kz)) || isShut(grid.baseAt(kx, kz))) continue
        const width = depth(grid, kx, kz, -road.x, -road.z)
        const inYaw = Math.atan2(-road.x, -road.z), outYaw = Math.atan2(road.x, road.z)
        if (width > 3 && want('busstop', kx, kz, 3)) add('busstop', kx, kz, outYaw, 2.6)
        else if (width > 2.5 && want('bench', kx, kz, 1.6)) add('bench', kx, kz, inYaw, 1.4)
        else if (width > 3 && want('phone', kx, kz, 1.2)) add('phone', kx, kz, inYaw, 1)
        else if (width > 4.5 && want('kiosk', kx, kz, 2.4)) add('kiosk', kx - road.x * 0.4, kz - road.z * 0.4, inYaw, 2.2)
        else if (want('newsbox', kx, kz, 0.9)) add('newsbox', kx, kz, inYaw, 0.7)
        else if (want('bin', kx, kz, 0.8)) add('bin', kx, kz, inYaw, 0.6)
        continue
      }
      if (road.n > 0.05) continue
      // away from the road: promenades, squares and wide shop fronts
      const green = grid.pull(x, z, 2, isGreen), sand = grid.pull(x, z, 7, isSand), shut = grid.pull(x, z, 2, isShut)
      const prom = sand.n > 0.05
      if ((green.n > 0.15 && green.n < 0.6 && shut.n < 0.1 || prom && green.n > 0.08) && flat(x, z, 2)) {
        // the lawn side of a path, looking across the path (on the promenade: out to sea)
        const yaw = prom ? Math.atan2(sand.x, sand.z) : Math.atan2(-green.x, -green.z)
        const px = x + green.x * 0.7, pz = z + green.z * 0.7
        if (prom && r() < 0.3 && want('busk', px, pz, 3)) add('busk', px, pz, yaw, 2.4)
        else if (want('bench', px, pz, 1.6)) add('bench', px, pz, yaw, 1.4)
        else if (want('bin', px, pz, 0.8)) add('bin', px, pz, yaw, 0.6)
        else if (want('phone', px, pz, 1.2)) add('phone', px, pz, yaw, 1)
      } else if (k === G.pave && !prom && shut.n < 0.45 && flat(x, z, 2)) {
        const wide = depth(grid, x, z, 1, 0) + depth(grid, x, z, -1, 0) > 8 && depth(grid, x, z, 0, 1) + depth(grid, x, z, 0, -1) > 8
        if (wide && shut.n > 0.04 && want('cafe', x, z, 2)) add('cafe', x, z, r() * 6.28, 1.7)
        else if (wide && want('busk', x, z, 3)) add('busk', x, z, Math.atan2(-shut.x, -shut.z), 2.4)
        else if (wide && want('bench', x, z, 1.6)) add('bench', x, z, shut.n > 0.02 ? Math.atan2(-shut.x, -shut.z) : Math.floor(r() * 4) * Math.PI / 2, 1.4)
      }
    } else if (k === G.grass) {
      const pave = grid.pull(x, z, 2, isPave)
      if (pave.n > 0.12 && pave.n < 0.35 && grid.pull(x, z, 4, isRoad).n === 0 && flat(x, z, 2) && want('bench', x, z, 1.6)) add('bench', x, z, Math.atan2(pave.x, pave.z), 1.4)
    } else if (k === G.sand && beach < 15) {
      const h = nav.heightAt(x, z)
      if (h < 0.9 || !flat(x, z, 2) || grid.pull(x, z, 2, isSand).n < 0.95) continue
      // clusters of visitors: denser near the paths down to the beach than out on the empty flats
      const busy = 0.5 + 0.5 * Math.sin(x * 0.043 + 1.3) * Math.sin(z * 0.037)
      if (r() > 0.06 + busy * 0.2 || !free(x, z, 3.4)) continue
      const sea = seaward(grid, x, z)
      if (!sea) continue
      let land = 0
      while (land < 110 && isSand(grid.baseAt(x - sea.x * land, z - sea.z * land))) land += 6
      if (land >= 90 && r() > 0.25) continue
      const yaw = Math.atan2(sea.x, sea.z) + (r() - 0.5) * 0.5
      const kind = r()
      if (kind < 0.42) add('lounger', x, z, yaw, 1.6, { pair: r() < 0.6 })
      else if (kind < 0.9) add('towel', x, z, yaw, 1.5, { pair: r() < 0.5, shade: r() < 0.55 })
      else add('parasol', x, z, yaw, 1.4)
      beach++
    }
  }
  more(grid, cx, cz, order, { add, free, spaced, flat })
  for (const [hx, hz] of HUTS) if (Math.floor(hx / CHUNK) === cx && Math.floor(hz / CHUNK) === cz) {
    const sea = seaward(grid, hx, hz)
    // no dice, and moved along the water's edge when somebody sunbathes there
    if (sea) for (const s of [0, 3, -3, 6, -6]) { const x = hx + sea.x * 7 - sea.z * s, z = hz + sea.z * 7 + sea.x * s; if (isSand(grid.baseAt(x, z)) && free(x, z, 1.6)) { out.push({ type: 'guard', x, z, yaw: Math.atan2(sea.x, sea.z), room: 1.4, tint: 0xffffff }); break } }
  }
  return out
}

// What came with the prop packs: post boxes and rows of bollards at the kerb, planters at shop fronts. Last, and with
// dice of its own, so that everything above stands where it always stood.
const HUTS = [[1248, -870], [1163, -10], [1160, 135], [1118, 263], [1089, 417], [1050, 573], [969, 710], [931, 863], [898, 1002], [852, 1163]] // lifeguard huts of the map
const MORE = {
  //          post box     bollards      planters
  beach: [0.3, 0.55, 0.3], strip: [0.35, 0.3, 0.45], downtown: [0.4, 0.12, 0.55], havana: [0.3, 0, 0.12], docks: [0.12, 0, 0],
  rich: [0.2, 0, 0.35], airport: [0.15, 0.3, 0.4], suburb: [0.25, 0, 0.05],
}
function more(grid, cx, cz, order, { add, free, spaced, flat }) {
  const x0 = cx * CHUNK, z0 = cz * CHUNK, r = seeded('street-extra', cx, cz), N = CHUNK / 2 - 2
  const [post, row, pots] = MORE[districtAt(grid.nav, x0 + CHUNK / 2, z0 + CHUNK / 2)] || MORE.suburb
  let mail = r() < post, line = r() < row, left = r() < pots ? 1 + Math.floor(r() * 3) : 0
  for (let i = 0; i < 220 && (mail || line || left); i++) {
    const o = order[i], x = x0 + 3 + (o % N) * 2, z = z0 + 3 + Math.floor(o / N) * 2
    if (!isPave(grid.baseAt(x, z)) || !flat(x, z, 2)) continue
    const road = grid.pull(x, z, 3, isRoad)
    if (road.n > 0.12 && road.n < 0.55 && (mail || line)) {
      let e = 0
      while (e < 5 && !isRoad(grid.baseAt(x + road.x * (e + 0.5), z + road.z * (e + 0.5)))) e += 0.5
      if (e > 4) continue
      const tx = -road.z, tz = road.x, at = (s, back) => [x + road.x * (e - back) + tx * s, z + road.z * (e - back) + tz * s]
      // the kerb runs straight here: no corner, no crossing
      if (![-8, -4, 4, 8].every((s) => { const [a, b] = at(s, 0.6), [c, d] = at(s, -3); return isPave(grid.baseAt(a, b)) && isRoad(grid.baseAt(c, d)) })) continue
      const [kx, kz] = at(0, 1.05)
      if (depth(grid, kx, kz, -road.x, -road.z) < 2.5) continue
      if (line) {
        const l = [-3.6, -1.8, 0, 1.8, 3.6].map((s) => at(s, 0.65))
        if (l.every(([a, b]) => isPave(grid.baseAt(a, b)) && free(a, b, 0.7))) { for (const [a, b] of l) add('bollard', a, b, 0, 0.3); line = false; continue }
      }
      if (mail && isPave(grid.baseAt(kx, kz)) && free(kx, kz, 1.1)) { add('postbox', kx, kz, Math.atan2(-road.x, -road.z), 0.8); mail = false }
    } else if (left && road.n < 0.05) {
      const shut = grid.pull(x, z, 2, isShut)
      if (shut.n < 0.12 || shut.n > 0.5 || !spaced('planter', x, z, 7) || !spaced('bowl', x, z, 7) || !free(x, z, 1.8) || depth(grid, x, z, -shut.x, -shut.z) < 4) continue
      const px = x + shut.x * 0.5, pz = z + shut.z * 0.5
      if (!isPave(grid.baseAt(px, pz))) continue
      add(r() < 0.5 ? 'planter' : 'bowl', px, pz, Math.atan2(-shut.x, -shut.z), 1)
      left--
    }
  }
}

function depth(grid, x, z, dx, dz) {
  let d = 0
  while (d < 12) { const k = grid.baseAt(x + dx * (d + 1), z + dz * (d + 1)); if (k === G.none || k === G.road || k === G.tarmac) break; d++ }
  return d
}

// open water within reach, as a direction; beach furniture looks that way
function seaward(grid, x, z) {
  let best = null, bd = 1e9
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a)
    for (let d = 12; d <= 360; d += 9) {
      const s = grid.nav.surfAt(x + dx * d, z + dz * d)
      if (s === 255 || s === 6) { if (d < bd) { bd = d; best = { x: dx, z: dz } } break }
      if (s !== 4 && s !== 3) break
    }
  }
  return best
}
