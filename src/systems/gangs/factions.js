// The five gangs: colours, clothes, guns and cars. Shared by the host, by guests (who build the same person from
// kind and seed) and by the maps.
import { randomLook, rng, hashSeed } from '../../chars/looks.js'
import { addStrings } from '../../ui/i18n.js'

export const FACTIONS = {
  sharks: { css: '#e0245e', main: 0xe0245e, dark: 0x23212b, light: 0xffffff, guns: ['pistol', 'pistol', 'smg'], cars: ['riptide', 'kestrel'], mark: 'SHX' },
  vipers: { css: '#3ecf5a', main: 0x2faf4a, dark: 0x1f2a22, light: 0xf0e8c8, guns: ['pistol', 'smg', 'shotgun'], cars: ['stallion', 'pico'], mark: 'VPR' },
  saints: { css: '#ff8a1f', main: 0xff7a1f, dark: 0x1b1a1e, light: 0xc9c4bb, guns: ['shotgun', 'pistol', 'pistol'], cars: ['razor', 'marrow'], mark: 'IRON' },
  dockers: { css: '#17b8c8', main: 0x10a7b5, dark: 0x2c4d86, light: 0xffd23e, guns: ['pistol', 'shotgun', 'smg'], cars: ['hauler', 'palmetto'], mark: 'DOX' },
  diamonds: { css: '#a35cff', main: 0x8a3ff0, dark: 0x2a1f3d, light: 0xffffff, guns: ['smg', 'pistol', 'rifle'], cars: ['belmonte', 'regent'], mark: 'DIA' },
}
export const IDS = Object.keys(FACTIONS)
export const LOOKS_PER_GANG = 7

export function dressGang(id, seed) {
  const F = FACTIONS[id], r = rng(hashSeed(`gang:${id}:${seed}`)), pick = (a) => a[Math.floor(r() * a.length)], chance = (p) => r() < p
  const L = { ...randomLook(seed, id === 'dockers' ? 'gang_b' : 'gang_a') }, f = L.sex === 'f'
  Object.assign(L, { hat: 'bandana', hatColor: F.main, belt: F.main })
  if (id === 'vipers') Object.assign(L, { top: pick(['tank', 'tee', 'shirt']), topColor: pick([F.light, F.main, 0xffffff]), topColor2: F.main, topColor3: F.dark, bottom: 'jeans', bottomColor: pick([0x5a5448, 0x3f6db3, F.dark]), hat: pick(['bandana', 'baseball']), shoeColor: 0xf7f7f5 })
  if (id === 'saints') Object.assign(L, { top: pick(['vest', 'vest', 'jacket']), topColor: F.dark, topColor2: pick([F.main, F.light]), topColor3: F.main, bottom: 'jeans', bottomColor: pick([0x22242c, 0x2c4d86]), hat: pick(['bandana', 'bandana', 'none']), glasses: chance(0.6) ? 'aviator' : 'none', gloves: true, shoeColor: 0x15171c, build: +(0.5 + r() * 0.5).toFixed(2), facial: f ? 'none' : pick(['beard', 'beard', 'moustache']) })
  if (id === 'dockers') Object.assign(L, { top: pick(['vest', 'tee', 'tank']), topColor: pick([F.main, F.dark]), topColor2: F.light, bottom: 'jeans', bottomColor: 0x2c4d86, hat: pick(['baseball', 'bandana']), shoeColor: 0x6b3b22, gloves: chance(0.5) })
  if (id === 'diamonds') Object.assign(L, { top: 'suit', topColor: pick([F.main, 0xffffff, F.dark]), topColor2: pick([F.main, 0x15171e]), bottom: 'trousers', hat: 'none', hairStyle: f ? 'bob' : pick(['slick', 'short']), glasses: chance(0.7) ? 'wayfarer' : 'none', chain: true, watch: true, shoeColor: 0xf7f7f5 })
  if (id === 'diamonds') L.bottomColor = L.topColor
  L.street = id
  return L
}

const TURF = {
  'ocean-drive': ['Ocean Drive', 'Ocean Drive'], 'ocean-west': ['Ocean Beach West', 'Ocean Beach West'], 'south-point': ['South Point', 'South Point'],
  'washington-s': ['Washington Beach South', 'Washington Beach Zuid'], 'washington-n': ['Washington Beach North', 'Washington Beach Noord'],
  'vice-s': ['Vice Point South', 'Vice Point Zuid'], 'vice-m': ['Vice Point', 'Vice Point'], 'vice-n': ['Vice Point North', 'Vice Point Noord'], prawn: ['Prawn Island', 'Prawn Island'],
  'havana-n': ['Little Havana North', 'Little Havana Noord'], 'havana-s': ['Little Havana South', 'Little Havana Zuid'], 'haiti-n': ['Little Haiti North', 'Little Haiti Noord'], 'haiti-s': ['Little Haiti South', 'Little Haiti Zuid'],
  'port-w': ['Viceport West', 'Viceport West'], 'port-e': ['Viceport East', 'Viceport Oost'],
  'down-nw': ['Downtown North West', 'Downtown Noordwest'], 'down-ne': ['Downtown North East', 'Downtown Noordoost'], 'down-sw': ['Downtown South West', 'Downtown Zuidwest'], 'down-se': ['Downtown South East', 'Downtown Zuidoost'],
}
const en = {
  'city.f.sharks': 'Sharks', 'city.f.vipers': 'Vipers', 'city.f.saints': 'Iron Saints', 'city.f.dockers': 'Dockside Crew', 'city.f.diamonds': 'Diamond Set',
  'city.turf.title': 'Gang turf', 'city.turf.enter': '{f} turf: {s}', 'city.turf.taken': '{f} took {t}', 'city.turf.war': '{a} are attacking the {b} in {t}', 'city.turf.held': 'The {f} held {t}',
  'city.st.hostile': 'hostile', 'city.st.wary': 'wary', 'city.st.neutral': 'neutral', 'city.st.warm': 'on good terms', 'city.st.friend': 'friends',
  'city.rep.up': 'The {f} think better of you', 'city.rep.down': 'The {f} think less of you', 'city.rep.hostile': 'The {f} are out to get you', 'city.rep.friend': 'The {f} have your back',
}
const nl = {
  'city.f.sharks': 'Sharks', 'city.f.vipers': 'Vipers', 'city.f.saints': 'Iron Saints', 'city.f.dockers': 'Dockside Crew', 'city.f.diamonds': 'Diamond Set',
  'city.turf.title': 'Bendegebied', 'city.turf.enter': 'Gebied van de {f}: {s}', 'city.turf.taken': 'De {f} hebben {t} ingenomen', 'city.turf.war': 'De {a} vallen de {b} aan in {t}', 'city.turf.held': 'De {f} hielden {t}',
  'city.st.hostile': 'vijandig', 'city.st.wary': 'op hun hoede', 'city.st.neutral': 'neutraal', 'city.st.warm': 'goed gezind', 'city.st.friend': 'vrienden',
  'city.rep.up': 'De {f} waarderen je meer', 'city.rep.down': 'De {f} waarderen je minder', 'city.rep.hostile': 'De {f} hebben het op je gemunt', 'city.rep.friend': 'De {f} staan achter je',
}
for (const k in TURF) { en['city.t.' + k] = TURF[k][0]; nl['city.t.' + k] = TURF[k][1] }
addStrings('en', en); addStrings('nl', nl)
