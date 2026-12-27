// Where loose objects lie about: kerbs, shop fronts, back walls, docks, car parks and market stalls. Like the
// furniture, a pure function of the map grid and the chunk number, so every machine finds the same things.
import { G, districtAt, seeded } from '../peds/grid.js'
import { CHUNK } from '../streetlife/place.js'

const isRoad = (k) => k === G.road || k === G.tarmac
const isShut = (k) => k === G.none
const isSoft = (k) => k === G.grass || k === G.sand
// [metres apart, chance]
const TABLE = {
  //        hydrant                 meters               sign             board            dump             works
  beach: { hydrant: [58, 0.6], meters: [50, 0.4], sign: [48, 0.4], board: [26, 0.4], dump: [22, 0.4], works: [150, 0.12] },
  strip: { hydrant: [54, 0.6], meters: [42, 0.5], sign: [44, 0.45], board: [22, 0.45], dump: [20, 0.5], works: [140, 0.15] },
  downtown: { hydrant: [46, 0.7], meters: [34, 0.65], sign: [38, 0.55], board: [22, 0.45], dump: [17, 0.6], works: [110, 0.25] },
  havana: { hydrant: [56, 0.5], meters: [80, 0.2], sign: [44, 0.45], board: [24, 0.4], dump: [14, 0.7], works: [130, 0.2] },
  docks: { hydrant: [70, 0.4], meters: [200, 0], sign: [60, 0.3], board: [200, 0], dump: [10, 0.85], works: [110, 0.25] },
  rich: { hydrant: [70, 0.5], meters: [200, 0], sign: [70, 0.3], board: [200, 0], dump: [50, 0.1], works: [200, 0.05] },
  airport: { hydrant: [70, 0.4], meters: [200, 0], sign: [50, 0.4], board: [200, 0], dump: [24, 0.5], works: [110, 0.3] },
  suburb: { hydrant: [62, 0.5], meters: [200, 0], sign: [56, 0.35], board: [60, 0.15], dump: [22, 0.45], works: [150, 0.15] },
}
const FRUIT = [0xff9a2e, 0xe23b2e, 0x8ccf3c, 0xffd23f], CANS = [0xe23b2e, 0x2f7fd6, 0x37b26a, 0xffc23d]
export const MAX = 60
const DUMPSTER = { downtown: 0.6, havana: 0.55, docks: 0.5, strip: 0.5, beach: 0.45, airport: 0.4, suburb: 0.3 } // how often rubbish has one

// [{ kind, x, z, yaw, up (above the ground), tint }]
// a generator: it stops every so many places, so that the planning can be spread over frames
export function* scatter(grid, chunk) {
  const { cx, cz } = chunk, out = [], x0 = cx * CHUNK, z0 = cz * CHUNK, r = seeded('props', cx, cz)
  const where = districtAt(grid.nav, x0 + CHUNK / 2, z0 + CHUNK / 2), table = TABLE[where] || TABLE.suburb
  const marks = []
  const pick = (a) => a[Math.floor(r() * a.length)]
  const add = (kind, x, z, yaw = r() * 6.28, up = 0, tint = kind === 'fruit' ? pick(FRUIT) : kind === 'can' ? pick(CANS) : 0xffffff) => { if (out.length < MAX) out.push({ kind, x, z, yaw, up, tint }) }
  const clear = (x, z, d) => { for (const s of chunk.solids) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (d + s.r) ** 2) return false; for (const m of marks) if ((m.x - x) ** 2 + (m.z - z) ** 2 < (d + m.r) ** 2) return false; return true }
  const want = (type, x, z, rad) => {
    const [d, p] = table[type]
    if (r() > p || !clear(x, z, rad)) return false
    for (const m of marks) if (m.type === type && (m.x - x) ** 2 + (m.z - z) ** 2 < d * d) return false
    marks.push({ type, x, z, r: rad })
    return true
  }
  const litter = (x, z, n, rad) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = rad * (0.4 + r() * 0.6); add(r() < 0.55 ? 'can' : 'bottle', x + Math.sin(a) * d, z + Math.cos(a) * d) } }

  // market stalls and cafe tables keep their own stock
  for (const it of chunk.items) {
    const s = Math.sin(it.yaw), c = Math.cos(it.yaw), at = (lx, lz) => [it.x + lx * c + lz * s, it.z - lx * s + lz * c]
    if (it.type === 'kiosk') {
      for (let i = 0; i < 2; i++) { const [x, z] = at(-1.62, 0.35 - i * 0.62); const n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) add('fruit', x, z, it.yaw + Math.PI / 2 + (r() - 0.5) * 0.12, k * 0.265) }
      const [x, z] = at(1.75, -0.3); add('crate', x, z, it.yaw + (r() - 0.5) * 0.3); if (r() < 0.6) add('fruit', x, z, it.yaw, 0.665)
      if (r() < 0.6) { const [p, q] = at(-0.4, 1.9); add('board', p, q, it.yaw + 0.3) }
    } else if (it.type === 'cafe' && r() < 0.55) { const [x, z] = at(0.1, 0.22); add('bottle', x, z, 0, 0.825) } else if (it.type === 'busstop' && r() < 0.5) { const [x, z] = at(-1.9, 0.9); litter(x, z, 1, 0.6) } else if (it.type === 'towel' && r() < 0.08) { const [x, z] = at(1.6, 0.8); add('ball', x, z) }
  }

  const late = []
  const N = CHUNK / 2 - 2, order = []
  for (let i = 0; i < N * N; i++) order.push(i)
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t }
  let n = 0
  for (const o of order) {
    if (++n % 24 === 0) yield
    if (out.length > MAX - 8) break
    const x = x0 + 3 + (o % N) * 2, z = z0 + 3 + Math.floor(o / N) * 2, k = grid.baseAt(x, z)
    if (k === G.none || k === G.road || k === G.crossing || k === G.sand) continue
    const road = grid.pull(x, z, 3, isRoad)
    if ((k === G.pave || k === G.dirt) && road.n > 0.12 && road.n < 0.55) {
      let e = 0
      while (e < 5 && !isRoad(grid.baseAt(x + road.x * (e + 0.5), z + road.z * (e + 0.5)))) e += 0.5
      if (e > 4) continue
      const kx = x + road.x * (e - 0.75), kz = z + road.z * (e - 0.75), out_ = Math.atan2(road.x, road.z)
      if (isRoad(grid.baseAt(kx, kz)) || isShut(grid.baseAt(kx, kz))) continue
      if (want('hydrant', kx, kz, 0.6)) add('hydrant', kx, kz, out_)
      else if (want('meters', kx, kz, 0.6)) {
        for (let i = 0; i < 4; i++) { const px = kx - road.z * i * 5.2, pz = kz + road.x * i * 5.2; if (i && (isRoad(grid.baseAt(px, pz)) || isShut(grid.baseAt(px, pz)) || !isRoad(grid.baseAt(px + road.x * 2.5, pz + road.z * 2.5)) || !clear(px, pz, 0.6))) break; add('meter', px, pz, out_); if (i) marks.push({ type: 'one', x: px, z: pz, r: 0.6 }) }
      } else if (want('sign', kx, kz, 0.5)) add('sign', kx, kz, out_ + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0))
      else if (e > 1.4 && want('works', x, z, 2.2)) {
        const yaw = Math.atan2(-road.z, road.x)
        add('barrier', x, z, yaw + Math.PI / 2)
        for (let i = 0; i < 3; i++) add('cone', x + Math.sin(yaw) * (i - 1) * 0.9 + road.x * 1.1, z + Math.cos(yaw) * (i - 1) * 0.9 + road.z * 1.1)
      }
      continue
    }
    const shut = grid.pull(x, z, 1, isShut)
    if (shut.n > 0.1 && shut.n < 0.75) {
      // against a wall: stock and rubbish out of the way, a sign board where people pass
      const wx = x + shut.x * 0.35, wz = z + shut.z * 0.35, sx = -shut.z, sz = shut.x, yaw = Math.atan2(-shut.x, -shut.z)
      if (k === G.pave && road.n > 0.02 && want('board', x, z, 0.8)) { add('board', x, z, yaw + (r() - 0.5) * 0.5); continue }
      // lawns, gardens and the promenade are kept clean
      if (k === G.grass || grid.pull(x, z, 5, isSoft).n > (where === 'docks' || where === 'havana' ? 0.6 : 0.12) || !want('dump', wx, wz, 1.3)) continue
      const kind = r()
      if (where === 'docks' ? kind < 0.4 : kind < 0.14) {
        const n = 2 + Math.floor(r() * 3), hot = r() < (where === 'docks' || where === 'havana' || where === 'airport' ? 0.6 : 0.25)
        for (let i = 0; i < n; i++) add(hot && i < n - 1 ? 'fuel' : 'barrel', wx + sx * (i - n / 2) * 0.66 - shut.x * (i % 2) * 0.12, wz + sz * (i - n / 2) * 0.66 - shut.z * (i % 2) * 0.12)
        if (r() < 0.5) add('pallet', wx - shut.x * 1.3, wz - shut.z * 1.3, yaw)
      } else if (where === 'docks' || kind < 0.4) {
        for (let i = 0; i < 3; i++) add('crate', wx + sx * (i - 1) * 0.74, wz + sz * (i - 1) * 0.74, yaw + (r() - 0.5) * 0.12)
        for (let i = 0; i < 2; i++) if (r() < 0.75) add('crate', wx + sx * (i - 0.5) * 0.74, wz + sz * (i - 0.5) * 0.74, yaw + (r() - 0.5) * 0.12, 0.665)
        if (r() < 0.4) for (let i = 0; i < 2; i++) add('pallet', wx + sx * 1.9, wz + sz * 1.9, yaw + r() * 0.1, i * 0.145)
      } else if (kind < 0.7) {
        const n = 3 + Math.floor(r() * 3)
        for (let i = 0; i < n; i++) { const a = (i % 3 - 1) * 0.68; add(i < 3 ? 'box' : 'carton', wx + sx * a, wz + sz * a, yaw + (r() - 0.5) * 0.3, i < 3 ? 0 : 0.425) }
        if (r() < 0.6) add('flat', wx - shut.x * 0.9, wz - shut.z * 0.9)
      } else {
        const n = 2 + Math.floor(r() * 3)
        for (let i = 0; i < n; i++) add('sack', wx + sx * (i - n / 2) * 0.56 + (r() - 0.5) * 0.12, wz + sz * (i - n / 2) * 0.56 + (r() - 0.5) * 0.12)
        litter(wx - shut.x * 0.7, wz - shut.z * 0.7, 2 + Math.floor(r() * 3), 0.9)
        // rubbish by a back wall has its dumpster beside it. No dice are thrown for it and it comes last, so that all else stays where it was
        const h = Math.abs(Math.sin(wx * 12.9898 + wz * 78.233) * 43758.5453) % 1, side = h * 8 % 1 < 0.5 ? 1 : -1
        if (h < (DUMPSTER[where] || 0)) for (const s of [side, -side]) {
          const px = wx + sx * 2.1 * s, pz = wz + sz * 2.1 * s
          if (isShut(grid.baseAt(px, pz)) || !isShut(grid.baseAt(px + shut.x * 2.2, pz + shut.z * 2.2)) || isShut(grid.baseAt(px - shut.x * 2, pz - shut.z * 2)) || isRoad(grid.baseAt(px, pz))) continue
          if (chunk.solids.some((q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < (1.3 + q.r) ** 2) || out.some((q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < 2) || late.some((q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < 400)) continue
          late.push({ kind: 'dumpster', x: px, z: pz, yaw, up: 0, tint: 0xffffff }); break
        }
      }
    } else if (k === G.tarmac && shut.n === 0 && grid.pull(x, z, 3, isShut).n > 0.03) {
      if (r() < 0.2 && want('works', x, z, 2)) add('trolley', x, z)
    }
  }
  // a thing that came to lie on its place later on goes before it
  for (const l of late) if (!out.some((q) => (q.x - l.x) ** 2 + (q.z - l.z) ** 2 < 1.7)) out.push(l)
  return out
}
