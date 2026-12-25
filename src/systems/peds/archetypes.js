// Who walks the streets: looks, gait, nerve and habits, and which of them you meet where and when.
import { randomLook, rng, hashSeed } from '../../chars/looks.js'

const PASTEL = [0xff9ec4, 0x8fe3d8, 0xffc48a, 0xb8a6ff, 0xfff0a0, 0x9fd0ff, 0xffffff]
const VIVID = [0xff3d7f, 0x12b5b0, 0xff7a2f, 0x7a4dff, 0xffc21f, 0x1f8fff, 0xe8344a]
const SUITS = [0x2f3a56, 0x4a4f5c, 0xcdb48c, 0xe9e2d0, 0x6b7280, 0x8a5a44, 0xf6f1e6]
const GREY = [0xd9d6d0, 0xb9b4ac, 0xf1eee8, 0x8f8b86]

// speed: walking pace in m/s. nerve: 0 runs from anything, 1 hits back. sand: likes the beach. offset: keeps to the side.
// habits: weights for what to do next (see brain.js); mates: chance to be out in company
export const ARCHETYPES = {
  tourist: { speed: [0.95, 1.2], nerve: 0.2, sand: 0.4, mates: 0.45, habits: { stroll: 5, photo: 4, window: 2, sit: 2, cafe: 1.5, kiosk: 1, eat: 1, point: 1.5, busstop: 0.4, hail: 0.3 } },
  beachgoer: { speed: [1, 1.3], nerve: 0.3, sand: 1, mates: 0.3, habits: { stroll: 3, sun: 7, sand: 3, eat: 1, photo: 0.6 } },
  jogger: { speed: [2.9, 3.5], nerve: 0.4, sand: 0.5, mates: 0.12, habits: { stroll: 14, breather: 1 } },
  office: { speed: [1.5, 1.8], nerve: 0.35, sand: 0, mates: 0.12, habits: { stroll: 6, phonewalk: 3, phone: 1.5, read: 1, sit: 1, cafe: 1.2, busstop: 1.2, hail: 1.4, smoke: 1, kiosk: 0.8, car: 0.8 } },
  shopper: { speed: [1.1, 1.4], nerve: 0.25, sand: 0, mates: 0.25, habits: { stroll: 5, window: 5, sit: 1, cafe: 1, busstop: 1, phone: 0.8, kiosk: 0.8, car: 0.7 } },
  pensioner: { speed: [0.7, 0.9], nerve: 0.15, sand: 0, mates: 0.25, habits: { stroll: 4, sit: 6, read: 2.5, busstop: 1.2, window: 1, kiosk: 0.8 } },
  dancer: { speed: [1.3, 1.6], nerve: 0.5, sand: 0.4, mates: 0.3, habits: { stroll: 4, busk: 5, dance: 1.5, lean: 2, sit: 1, text: 1 } },
  labourer: { speed: [1.2, 1.5], nerve: 0.7, sand: 0, mates: 0.2, habits: { stroll: 5, smoke: 2.5, lean: 2, eat: 1.5, sweep: 1.5, sit: 1, busstop: 0.6 } },
  clubber: { speed: [1.1, 1.4], nerve: 0.45, sand: 0.1, mates: 0.5, habits: { stroll: 5, lean: 2, smoke: 2.5, drink: 1.5, dance: 1.5, phone: 1, hail: 1.5 } },
  drunk: { speed: [0.7, 1], nerve: 0.6, sand: 0.2, mates: 0.1, habits: { stroll: 5, lean: 3, drink: 4, slump: 2.5, dance: 0.8 } },
  dealer: { speed: [1.1, 1.3], nerve: 0.75, sand: 0, mates: 0, habits: { stroll: 1.5, lean: 6, smoke: 3, corner: 4 } },
  guard: { speed: [1, 1.2], nerve: 0.8, sand: 0, mates: 0, habits: { stroll: 3, watchpost: 6, phone: 0.5 } },
  local: { speed: [1.1, 1.5], nerve: 0.4, sand: 0.1, mates: 0.22, habits: { stroll: 6, sit: 1.5, phonewalk: 1, phone: 1, smoke: 1, lean: 1, window: 1, busstop: 0.8, eat: 0.8, read: 0.6, sweep: 0.6, car: 1, cafe: 0.8, text: 0.8 } },
  // street vendors; never drawn at random
  vendor: { speed: [1.1, 1.3], nerve: 0.35, sand: 0.2, mates: 0, habits: { stroll: 6, smoke: 1, eat: 1 } },
  gang: { speed: [1.05, 1.35], nerve: 0.95, sand: 0, mates: 0, habits: { stroll: 2.5, corner: 4, lean: 3, smoke: 3, drink: 1.5, text: 1, phone: 0.8, dance: 0.4, tag: 1.6 } },
}
export const KIND_IDS = Object.keys(ARCHETYPES)

//                      8    13   19   23   4 o'clock
const TIME = {
  tourist: [0.5, 1, 0.8, 0.2, 0], beachgoer: [0.3, 1, 0.15, 0, 0], jogger: [2, 0.6, 1, 0.08, 0.02],
  office: [1.4, 1, 0.9, 0.12, 0.02], shopper: [0.5, 1, 0.8, 0.1, 0], pensioner: [1.1, 1, 0.4, 0.02, 0],
  dancer: [0.2, 1, 1.2, 0.6, 0.1], labourer: [1.4, 1, 0.5, 0.1, 0.3], clubber: [0, 0, 0.5, 1.6, 0.7],
  drunk: [0.1, 0.08, 0.3, 1, 1.5], dealer: [0, 0.15, 0.5, 1, 1], guard: [0.6, 0.5, 0.6, 0.8, 1], local: [1, 1, 0.9, 0.35, 0.15],
}
const PLACE = {
  beach: { tourist: 5, beachgoer: 5, jogger: 2, office: 0.3, shopper: 1.4, pensioner: 1.8, dancer: 1.6, labourer: 0.3, clubber: 3, drunk: 0.7, dealer: 0.3, guard: 0.1, local: 1.5 },
  strip: { tourist: 3, beachgoer: 1.2, jogger: 1, office: 1, shopper: 3, pensioner: 1, dancer: 0.9, labourer: 0.4, clubber: 6, drunk: 1.1, dealer: 0.8, guard: 0.5, local: 1.5 },
  downtown: { tourist: 1.6, jogger: 0.4, office: 7, shopper: 4, pensioner: 0.9, dancer: 0.8, labourer: 1, clubber: 2, drunk: 0.7, dealer: 0.5, guard: 0.5, local: 2 },
  havana: { tourist: 0.6, jogger: 0.4, office: 0.5, shopper: 3, pensioner: 3, dancer: 1.4, labourer: 2, clubber: 1, drunk: 1, dealer: 1, guard: 0.1, local: 5 },
  docks: { labourer: 8, office: 0.3, guard: 1.5, drunk: 0.5, dealer: 0.5, local: 0.8 },
  rich: { jogger: 2, shopper: 1, pensioner: 1, labourer: 0.7, guard: 0.8, local: 2.5, tourist: 0.3, office: 0.5 },
  airport: { tourist: 3, office: 2, labourer: 2, guard: 1, local: 2 },
  suburb: { jogger: 1, shopper: 2, pensioner: 2, labourer: 0.7, dancer: 0.3, local: 4, drunk: 0.3 },
}
const BUSY = {
  beach: [0.9, 1.7, 1.4, 1.35, 0.14], strip: [0.7, 1.05, 1.5, 1.7, 0.22], downtown: [1.6, 1.7, 1.1, 0.45, 0.08], havana: [1, 1.15, 1, 0.5, 0.08],
  docks: [0.8, 0.65, 0.35, 0.2, 0.1], rich: [0.4, 0.4, 0.35, 0.15, 0.03], airport: [0.9, 1, 0.9, 0.5, 0.2], suburb: [0.7, 0.6, 0.6, 0.22, 0.05],
}
const HOURS = [8, 13, 19, 23, 28]

function byHour(table, hour) {
  let h = hour < 4 ? hour + 24 : hour
  if (h < 8) { const k = (h - 4) / 4; return table[4] + (table[0] - table[4]) * k }
  for (let i = 0; i < 4; i++) if (h <= HOURS[i + 1]) { const k = (h - HOURS[i]) / (HOURS[i + 1] - HOURS[i]); return table[i] + (table[i + 1] - table[i]) * k }
  return table[4]
}

export const busyness = (district, hour, rain = 0) => byHour(BUSY[district] || BUSY.suburb, hour) * (1 - 0.55 * rain)

export function pickArchetype(district, hour, rain = 0, r = Math.random) {
  const p = PLACE[district] || PLACE.suburb
  let total = 0
  const w = (id) => p[id] * byHour(TIME[id], hour) * (id === 'beachgoer' ? Math.max(0, 1 - rain * 1.6) : id === 'jogger' || id === 'dancer' ? 1 - rain * 0.6 : 1)
  for (const id in p) total += w(id)
  let x = r() * total
  for (const id in p) { x -= w(id); if (x <= 0) return id }
  return 'local'
}

// The look follows from archetype and seed alone, so a guest builds the same person from two values.
export function dress(kind, seed) {
  const r = rng(hashSeed(`street:${kind}:${seed}`)), pick = (a) => a[Math.floor(r() * a.length)], chance = (p) => r() < p
  const base = { tourist: 'tourist', guard: 'guard', dealer: 'dealer' }[kind] || 'civilian'
  const L = { ...randomLook(seed, base) }
  L.kind = base
  const f = L.sex === 'f'
  switch (kind) {
    case 'beachgoer':
      Object.assign(L, { top: 'tank', topColor: f || chance(0.3) ? pick(VIVID) : L.skin, bottom: 'shorts', bottomColor: pick(VIVID), belt: null, shoeColor: chance(0.5) ? L.skin : 0xb06a3a, hat: chance(0.25) ? 'straw' : 'none', hatColor: 0xf0d79a, glasses: chance(0.55) ? pick(['aviator', 'wayfarer']) : 'none' })
      break
    case 'jogger':
      Object.assign(L, { top: 'tank', topColor: pick(VIVID), bottom: 'shorts', bottomColor: pick([...PASTEL, ...VIVID]), belt: null, shoeColor: 0xf7f7f5, hat: chance(0.7) ? 'headband' : 'none', hatColor: pick(VIVID), glasses: 'none', build: +(r() * 0.3).toFixed(2) })
      if (f) L.hairStyle = 'ponytail'
      break
    case 'office':
      Object.assign(L, { top: chance(0.75) ? 'suit' : 'shirt', topColor: pick(SUITS), topColor2: pick([0xffffff, 0xffffff, ...PASTEL]), bottom: 'trousers', hat: 'none', glasses: chance(0.3) ? 'wayfarer' : 'none', shoeColor: pick([0x22242c, 0x6b3b22]) })
      L.bottomColor = L.top === 'suit' ? L.topColor : pick([0x2f3a56, 0x4a4f5c, 0xcdb48c])
      if (L.top === 'shirt') L.topColor = pick([0xffffff, 0x9fd0ff, 0xf3ead8])
      break
    case 'pensioner':
      Object.assign(L, { hair: pick(GREY), top: chance(0.5) ? 'shirt' : 'hawaiian', topColor: pick([...PASTEL, 0xcdb48c]), topColor2: 0xffffff, topColor3: pick(PASTEL), bottom: chance(0.3) ? 'shorts' : 'trousers', bottomColor: pick([0xcdb48c, 0xf3ead8, 0x7a5a42]), hat: chance(0.45) ? 'straw' : 'none', hatColor: 0xf0d79a, age: 1, build: +(0.35 + r() * 0.55).toFixed(2), height: +(L.height - 0.06).toFixed(3) })
      L.hairStyle = f ? pick(['bob', 'bob', 'ponytail']) : pick(['short', 'slick'])
      if (!f && chance(0.4)) L.facial = 'moustache'
      break
    case 'dancer':
      Object.assign(L, { top: chance(0.5) ? 'jacket' : 'tee', topColor: pick(VIVID), topColor2: pick(PASTEL), topColor3: 0x2b2f3a, bottom: 'jeans', bottomColor: pick([0x22242c, 0x7fa8d8, 0xffffff, 0xff7a2f]), hat: pick(['headband', 'baseball', 'none']), hatColor: pick(VIVID), shoeColor: 0xf7f7f5 })
      break
    case 'labourer':
      Object.assign(L, { sex: L.sex, top: pick(['tee', 'tank', 'vest', 'shirt']), topColor: pick([0xff8a2a, 0xe9e9ee, 0x3a62a8, 0x7a8a5a, 0xffc21f]), topColor2: 0xffffff, bottom: 'jeans', bottomColor: pick([0x2c4d86, 0x3f6db3, 0x5a5448]), hat: chance(0.55) ? 'baseball' : 'none', hatColor: pick([0xffc21f, 0xff7a2f, 0x3a62a8]), shoeColor: 0x6b3b22, gloves: chance(0.4), glasses: 'none', build: +(0.45 + r() * 0.5).toFixed(2) })
      break
    case 'clubber': {
      const t = r()
      Object.assign(L, t < 0.45 ? { top: 'suit', topColor: pick([0xffffff, 0xff9ec4, 0x7a4dff, 0x12b5b0, 0x22242c]), topColor2: pick(VIVID) } : t < 0.7 ? { top: 'jacket', topColor: pick(VIVID), topColor2: 0x22242c, topColor3: 0xffffff } : { top: 'tank', topColor: pick([0x22242c, 0xffffff, ...VIVID]) })
      Object.assign(L, { bottom: f && chance(0.4) ? 'hotpants' : 'trousers', chain: chance(0.4), hat: 'none', shoeColor: pick([0xf7f7f5, 0x22242c]) })
      L.bottomColor = L.top === 'suit' ? L.topColor : pick([0x22242c, 0xffffff, 0x7a4dff])
      break
    }
    case 'vendor':
      Object.assign(L, { top: 'vest', topColor: pick([0xe8413a, 0x2f8f83, 0x2a6fdb, 0xffa62b, 0xff5c93]), topColor2: 0xffffff, bottom: 'trousers', bottomColor: pick([0x2f3a56, 0xf3ead8, 0x4a4f5c]), hat: pick(['straw', 'baseball', 'baseball']), hatColor: pick([0xffffff, 0xe8413a, 0xf0d79a]), glasses: 'none', shoeColor: 0x3a2f2a })
      break
    case 'drunk':
      Object.assign(L, { top: pick(['shirt', 'tank', 'tee']), topColor: pick([0xcdb48c, 0x7a8a5a, 0xe9e2d0, 0x8a7a68]), bottomColor: pick([0x5a5448, 0x4a4f5c]), hat: chance(0.3) ? 'baseball' : 'none', hatColor: 0x5a5448, shoeColor: 0x4a3a2c })
      if (!f) L.facial = pick(['stubble', 'beard'])
      break
    case 'dealer':
      if (chance(0.5)) Object.assign(L, { top: 'jacket', topColor: pick([0x22242c, 0x7a2bd0, 0x8c2f16]), topColor2: 0xffc21f, topColor3: 0x22242c, bottom: 'jeans', bottomColor: 0x22242c, facial: 'stubble' })
      break
  }
  L.street = kind
  return L
}

// steady personal traits that both the brain and the voice use
export function traits(kind, seed, look) {
  const r = rng(hashSeed(`trait:${kind}:${seed}`)), A = ARCHETYPES[kind]
  return {
    speed: A.speed[0] + (A.speed[1] - A.speed[0]) * r(),
    nerve: Math.max(0, Math.min(1, A.nerve + (r() - 0.5) * 0.5)),
    curious: r(),
    offset: (r() < 0.82 ? 1 : -1) * (0.25 + r() * 0.75),
    jaywalk: r() < 0.3,
    umbrella: r() < 0.5,
    friendly: r(),
    voice: 2 * Math.floor(r() * 12) + (look.sex === 'f' ? 1 : 0), // even: low voices, odd: high ones (src/audio/voices.js)
  }
}
