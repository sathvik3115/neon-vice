// Which of the modelled people stands in for a look, or null: then the generated body of bodyMesh.js is drawn.
// The answer follows from the look alone, so every machine in a room sees the same person.
const PLAYERS = { 101: '13', 102: '07', 103: '09', 104: '17', 105: '11', 106: '08', 107: '15', 108: '17', 109: '04', 110: '14', 111: '09', 112: '06' }
const CAST = { odette: '06', lionel: '13', vane: '13', huckaby: '03', tess: '17', coco: '14', ines: '08', junior: '09', benny: '16', volk: '11' }
// these have one weight only: no garments, accessories or moving faces
export const SIMPLE = new Set(['01', '02', '03', '05', '10', '12', '16', '18', '19', '20'])
export const RETRO = (id) => id[0] === 'r' // the Retro pack: one body for every distance, always in their own clothes
export const LOOSE_HAIR = new Set(['07', '08', '14']) // hair that is not part of the picture of the head, so it can change colour

// [men, women] by what somebody does (look.street or look.kind). Two figures: the twenty; r and three: the Retro pack.
const ROLES = {
  tourist: ['10 12 01 r006 r006 r077 r049 05', '07 08 r082 r018'], beachgoer: ['11 12 r066 r066 10 r006', '07 08 r043 17'], jogger: ['11 r036 r001 r038 15', 'r018 r043 07'], office: ['13 09 05 r023 r034 13', '08 06 r045 r032 r087'],
  shopper: ['01 05 03 r014 r015 r047 12', '06 07 08 r003 r013 r078'], pensioner: ['05 r017 r021 r021 03 r017', 'r024 r078 06 r032 r013'], dancer: ['r001 r008 r047 02 12', 'r012 r043 r005 07'], labourer: ['16 r059 r062 r063 r064 r064 r015 r081 03', 'r011 r048 r068 r065 17'],
  clubber: ['09 13 r019 04 r025', '14 r040 r022 r020 r012 08'], drunk: ['16 10 r077 r015 02', '14 r076'], dealer: ['02 09 r019 13', '14 r020'], vendor: ['r028 r044 r041 r031', 'r035 r026 r030 r039'],
  guard: ['04 13 r041', 'r067 r058'], cop: ['18 19', '20'], gang: ['11 02 12 16 r025', '17 14 r005'], gang_a: ['11 02 15 16 r079', '17 14 r005'], gang_b: ['15 12 01 16 r062', '17 r048 r011'], sharks: ['11 02 15 r079', '17 14 r005'], vipers: ['11 02 12 r047', '17 14 r012'],
  saints: ['r002 r002 15 16 r081 r079', '17 r048 r020'], dockers: ['r062 r057 r069 15 r081', '17 r068 r048'], diamonds: ['09 13 r029', '08 r050 r022'],
  civilian: ['01 02 03 05 12 13 09 15 r001 r008 r010 r014 r015 r019 r025 r031 r034 r047', '06 07 08 14 17 r003 r011 r013 r032 r035 r045 r065 r075 r080'],
  // uniforms and trades, known by their colours (below)
  swat: ['19 18', '20'], soldier: ['16', '16'], agent: ['13 09', '08'], medic: ['r052 r054', 'r052 r053'], firefighter: ['r051', 'r051'], crew: ['r071 r071 r063', 'r060 r075'], binman: ['r071 r059', 'r039'],
  shopkeeper: ['r034 r023', 'r035 r045'], waitress: ['r041', 'r026'], barman: ['r029 r041', 'r050'], receptionist: ['r027 r070', 'r032 r045'], chef: ['r028', 'r028'], prisoner: ['r083 r084', 'r083'], mechanic: ['r059 r061', 'r011'], athlete: ['r038 r036 r037 11', 'r043 r018'],
}
for (const k in ROLES) ROLES[k] = ROLES[k].map((s) => s.split(' '))
// Trades are dressed in src/systems/police/uniforms.js, roadworks/crew.js and interiors/people.js, always in the same colours: top and legs
const TRADE = { '1a1d24:16181e': 'swat', '55603a:4a5432': 'soldier', '23262f:23262f': 'agent', 'f4f4f0:2b4a78': 'medic', 'c79a2e:b58a28': 'firefighter', '2f7a5c:2f7a5c': 'binman', 'f3ead8:2f3a56': 'shopkeeper', '8fe3d8:e9e9ee': 'waitress', '22242c:22242c': 'barman', '8c2f4a:8c2f4a': 'receptionist', 'f7f7f5:4a4f5c': 'chef', 'ff7a1f:ff7a1f': 'prisoner', '3a62a8:3a62a8': 'mechanic' }
const h6 = (n) => (n >>> 0).toString(16).padStart(6, '0')
function trade(l) {
  if (l.top === 'uniform' && l.hat === 'police') return 'cop'
  const t = TRADE[h6(l.topColor ?? 0) + ':' + h6(l.bottomColor ?? 0)]
  if (t && (l.top === 'uniform' || l.top === 'overalls' || !l.street)) return t
  if (l.kind === 'guard' && l.top === 'vest') return 'crew'
  return l.top === 'tank' && l.hat === 'headband' && !l.street && l.bottom === 'shorts' ? 'athlete' : null
}
const DARK = new Set('02 09 12 19 17 r001 r019 r047 r036 r038 r031 r024 r040 r050 r058 r067 r076 r071 r030 r084 r012 r043 r078'.split(' '))
const luma = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0 }

function choose(l) {
  const f = l.sex === 'f' ? 1 : 0, role = trade(l) || (ROLES[l.street] ? l.street : ROLES[l.kind] ? l.kind : 'civilian')
  let list = ROLES[role][f]
  // somebody dark stays dark where the role has a choice
  const dark = luma(l.skin ?? 0xe6a273) < 118, same = list.filter((id) => DARK.has(id) === dark)
  if (same.length) list = same
  return list[hash(`${role}:${l.seed}:${l.topColor}:${l.height}`) % list.length]
}

// ?people=0 in the address shows the generated bodies, to compare
const OFF = /[?&]people=0/.test(globalThis.location?.search || '')
const known = new WeakMap()
export function personOf(look) {
  if (OFF) return null
  if (look.person !== undefined) return look.person
  let id = known.get(look)
  if (id === undefined) known.set(look, id = (look.cast ? CAST[look.cast] : look.kind === 'player' && PLAYERS[look.seed]) || (look.plain ? null : choose(look)))
  return id
}
