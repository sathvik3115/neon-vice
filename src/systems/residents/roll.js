// Who lives in the city: name, looks, home, job and the plan for the day. Worked out from the list of doors, so it is
// the same on every machine and in every match.
import { hashSeed, rng } from '../../chars/looks.js'
import { dress } from '../peds/archetypes.js'
import { DAILY, FOOD, HOURS, SHOP } from '../routines/places.js'

export const COUNT = 420
const F = 'Rosa,Marlene,Ivette,Dolores,Tamika,Odile,Carmen,Bettina,Luz,Yolanda,Greta,Simone,Pilar,Nadine,Esther,Coral,Jolene,Mercy,Farida,Vivian,Celeste,Wanda,Ines,Paloma,Trudy,Noemi,Gwen,Aurora,Delphine,Opal,Marisol,Bianca,Hester,Lorena,Cecile,Ramona'.split(',')
const M = 'Hector,Raymond,Emilio,Curtis,Otis,Leopold,Nestor,Vince,Amos,Rafael,Gordon,Desmond,Julio,Felix,Barney,Orlando,Winston,Pascal,Ruben,Clyde,Mateo,Stefan,Alonzo,Percy,Ignacio,Duncan,Marcel,Wendell,Fabio,Leroy,Gustavo,Harvey,Milan,Osvaldo,Rudy,Theo'.split(',')
const LAST = 'Delgado,Whitlock,Marchetti,Oyelaran,Baptiste,Fontaine,Kowalczyk,Santangelo,Reyes,Holloway,Pereira,Lindqvist,Mbeki,Castellano,Ferro,Duval,Quintero,Abbott,Vasquez,Tremblay,Ibarra,Novak,Pinder,Estevez,Laurent,Goodwin,Salazar,Moreau,Okafor,Bianchi,Hargrove,Montoya,Desrosiers,Keller,Aguilar,Toussaint,Rowley,Zamora,Petrov,Calloway,Navarro,Jean-Pierre,Sandoval,Brandt,Escobedo,Winters'.split(',')

const KINDS = {
  beach: ['local', 'local', 'shopper', 'pensioner', 'office', 'dancer', 'clubber', 'jogger'], strip: ['clubber', 'shopper', 'office', 'local', 'dancer'], downtown: ['office', 'office', 'local', 'shopper', 'labourer'],
  havana: ['local', 'local', 'pensioner', 'pensioner', 'labourer', 'shopper'], docks: ['labourer', 'labourer', 'local'], rich: ['office', 'jogger', 'pensioner', 'shopper'], airport: ['labourer', 'office', 'local'], suburb: ['local', 'pensioner', 'shopper', 'labourer', 'jogger'],
}
const JOBS = {
  office: 'office office bank hospital callcentre lawoffice estateagent newspaper radiostudio clinic courtroom'.split(' '), labourer: 'garage supermarket gunshop garage warehouse hardware furniture butcher'.split(' '), shopper: ['clothes', 'supermarket', 'florist', 'beautysalon', 'mall', null],
  local: 'cafe diner supermarket hospital hotel bar bakery burger pizza cornershop greengrocer barber pharmacy electronics seafood'.split(' '), clubber: ['nightclub', 'bar', 'records', 'casino'], dancer: ['nightclub', 'gym', null], jogger: ['gym', 'office'], pensioner: [null],
}
const SHIFT = { office: [8, 17.5], bank: [8.7, 17.2], clothes: [9, 18], cafe: [6.5, 15], diner: [7, 16], supermarket: [8, 17], garage: [8, 17], gunshop: [9, 18], gym: [8, 16], hospital: [7, 16], hotel: [7, 16], bar: [15, 2], nightclub: [20, 5], casino: [18, 3], pizza: [15, 23.5], seafood: [15, 23] }
// other places: from opening time, nine hours at most
const shift = (t) => { const s = SHIFT[t], h = HOURS[t]; return s || (h ? [h[0], h[0] < h[1] ? Math.min(h[1], h[0] + 9) : h[0] + 9] : [8, 17]) }

export const nameOf = (id, gen, sex) => { const r = rng(hashSeed(`name:${id}:${gen}`)); const l = sex === 'f' ? F : M; return l[Math.floor(r() * l.length)] + ' ' + LAST[Math.floor(r() * LAST.length)] }

let staff = null
const near = (doors, types, from, r, max) => {
  const l = []
  doors.forEach((d, i) => { if (types.includes(d.type) && !(staff && staff.get(i) > 13)) { const e = Math.hypot(d.x - from.x, d.z - from.z); if (e < max) l.push([e, i]) } })
  l.sort((a, b) => a[0] - b[0])
  return l.length ? l[Math.floor(r() * r() * Math.min(4, l.length))][1] : -1
}

// plan: [[hour, door]...] in order of the day; door -1 means out for a walk near home
function plan(r, doors, me) {
  const home = doors[me.home], out = [], at = (types, max = 420) => near(doors, types, home, r, max), off = r() * 0.7 - 0.35
  const add = (h, d) => { if (d !== undefined && d !== null) out.push([((h + off) % 24 + 24) % 24, d]) }
  if (me.job >= 0) {
    const [a, b] = shift(doors[me.job].type)
    if (a >= 15) { add(12.5, -1); add(14, me.home); add(a - 0.6, me.job); add(b, me.home) } else {
      if (r() < 0.35) { const c = at(['cafe'], 260); if (c >= 0) add(a - 1.6, c) }
      add(a - 0.6, me.job)
      const lunch = near(doors, FOOD, doors[me.job], r, 230)
      if (lunch >= 0 && lunch !== me.job) { add(12.2, lunch); add(13.2, me.job) }
      const x = r(), then = x < 0.3 ? at([...DAILY, ...SHOP]) : x < 0.55 ? at(['bar', 'poolhall', 'cinema', 'arcade']) : x < 0.85 ? -1 : null
      if (then !== null && (then >= 0 || x >= 0.55)) { add(b, then); add(b + 1.6 + r() * 2, me.home) } else add(b, me.home)
    }
  } else {
    const shop = at([...DAILY, 'cafe', 'bank', 'library', 'church', 'barber', 'clinic'], 320), noon = at(FOOD, 320)
    add(8.5 + r(), -1); add(11, shop >= 0 ? shop : -1); add(11.8, me.home)
    if (noon >= 0 && r() < 0.5) add(12.6, noon)
    add(13.4, -1); add(17, me.home)
    if (r() < 0.55) { add(18.4, -1); add(20.2, me.home) }
  }
  out.sort((a, b) => a[0] - b[0])
  // nobody goes to a closed shop
  return out.filter(([h, d]) => { const o = d >= 0 && d !== me.job && HOURS[doors[d].type]; return !o || (o[0] < o[1] ? h >= o[0] && h < o[1] - 0.4 : h >= o[0] || h < o[1] - 0.4) })
}

export function looks(p) {
  p.seed = hashSeed(`face:${p.id}:${p.gen}`) % 60
  p.sex = dress(p.kind, p.seed).sex === 'f' ? 'f' : 'm'
  p.name = nameOf(p.id, p.gen, p.sex)
}

export function roll(doors, districtOf) {
  const homes = [], list = [], jobsAt = new Map()
  doors.forEach((d, i) => { if (d.type === 'home') homes.push(i) })
  if (!homes.length) return list
  for (let i = 0; i < COUNT; i++) {
    const r = rng(hashSeed('resident:' + i)), home = homes[(i * 7) % homes.length], h = doors[home], kinds = KINDS[districtOf(h.x, h.z)] || KINDS.suburb
    const p = { id: i, gen: 0, kind: kinds[Math.floor(r() * kinds.length)], home, job: -1, plan: null, dead: 0, at: -1, to: -1, actor: null }
    const jobs = JOBS[p.kind], j = jobs[Math.floor(r() * jobs.length)]
    if (j) { staff = jobsAt; p.job = near(doors, [j], h, r, 2600); staff = null; if (p.job >= 0) jobsAt.set(p.job, (jobsAt.get(p.job) || 0) + 1) }
    looks(p)
    p.plan = plan(r, doors, p)
    list.push(p)
  }
  return list
}

// where each of them likes to be when they are out: near a place people go to, the beach front and the squares most of all
const BUSY = { beach: 3, strip: 2.2, downtown: 2, havana: 1.6, suburb: 1, airport: 0.7, docks: 0.5, rich: 0.6 }
export function haunts(list, doors, grid, mask, districtOf) {
  const places = doors.filter(d => d.type !== 'home').map(d => [d, BUSY[districtOf(d.x, d.z)] ?? 1]), all = places.reduce((n, q) => n + q[1], 0)
  for (const p of list) {
    const r = rng(hashSeed('haunt:' + p.id)), h = doors[p.home]
    let x = r() * all, d = h
    if (r() < 0.75) for (const [q, w] of places) if ((x -= w) <= 0) { d = q; break }
    const a = r() * 6.28, l = 20 + r() * 130, i = grid.nearest(d.x + Math.sin(a) * l, d.z + Math.cos(a) * l, mask, 40)
    p.hx = i >= 0 ? grid.cx(i) : d.x; p.hz = i >= 0 ? grid.cz(i) : d.z
  }
}

export function planned(p, hour) { const l = p.plan; if (!l.length) return p.home; let e = l[l.length - 1]; for (const q of l) { if (q[0] > hour) break; e = q } return e[1] }
