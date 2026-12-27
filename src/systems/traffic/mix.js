// Who drives where: weights per class and per district, density over the day.
import { listCars, vehicleReady, vehicleMemory, ensureVehicle } from '../../vehicles/CarModels.js'

// `mix` in cars.json says how common a model is; the district decides by class what its people drive
const RICH = { hyper: 7, sport: 2.6, suv: 1.4, muscle: 1.2, sedan: 0.9, compact: 0.4 }, SHORE = { hyper: 2.2, sport: 1.9, muscle: 1.4, compact: 1.1 }, POOR = { hyper: 0.08, sport: 0.35, muscle: 1.7, suv: 0.8, sedan: 1.2, compact: 1.5 }
const PEOPLE = { 'Pelican Island': RICH, 'Palm Links': RICH, 'Coral Island': { hyper: 2.6, sport: 1.8, suv: 1.3 }, 'Ocean Beach': SHORE, 'Neon Point': { hyper: 3, sport: 2.2, muscle: 1.2 }, 'Flamingo Beach': SHORE, Downtown: { sedan: 1.5, sport: 1.3, suv: 1.2 }, 'Little Havana': POOR, 'Little Haiti': POOR, Neonport: { ...POOR, sport: 0.2, sedan: 1 }, 'Bayside International': { sedan: 1.6, suv: 1.4 } }
const BASE = { pico: 5, regent: 6, palmetto: 3.4, hauler: 2.4, stallion: 2, riptide: 1.4, kestrel: 1, belmonte: 1, navaja: 0.25, phantasma: 0.2, taxi: 3, police: 1.7, limo: 0.22, bayline: 1.5, packhorse: 1.4, gravelback: 0.9, razor: 0.7, marrow: 0.5, scooter: 0.5, classic: 0.35, naked: 0.45, towtruck: 0.2, semi: 0.02 }
// cars of the 1950s and the quad: only where somebody would own one, and rarely
const OLD = { siesta: 1, mirage: 1, corsair: 0.9, pinewood: 0.7, homestead: 1, dowager: 1, cadenza: 1, oldcab: 0.5, provider: 0.6, postjeep: 0.4 }
const OLD_IN = { 'Ocean Beach': 0.2, 'Neon Point': 0.2, 'Pelican Island': 0.3, 'Coral Island': 0.25, 'Palm Links': 0.25, 'Little Havana': 0.28 }
export const HEAVY = new Set(['bayline', 'packhorse', 'gravelback', 'limo', 'stretch', 'semi'])
const ZONE = {
  'Ocean Beach': { taxi: 1.5, kestrel: 1.8, belmonte: 1.8, riptide: 1.6, navaja: 2, phantasma: 2, hauler: 0.6, limo: 2.5, stretch: 2.5, doubletop: 3, lordcab: 1.6, gravelback: 0.3, razor: 1.5, scooter: 3 },
  'Neon Point': { kestrel: 1.8, belmonte: 2, navaja: 2, taxi: 1.3, hauler: 0.7, limo: 3, stretch: 3, doubletop: 2, gravelback: 0.4 },
  'Pelican Island': { kestrel: 3, belmonte: 3, navaja: 7, phantasma: 8, pico: 0.3, hauler: 0.4, taxi: 0.4, police: 0.6, limo: 10, stretch: 8, doubletop: 0, portero: 0.4, bayline: 0, packhorse: 0.4, gravelback: 0 },
  Downtown: { taxi: 1.8, regent: 1.4, police: 1.4, hauler: 1.2, bayline: 1.6, packhorse: 1.2, doubletop: 2, lordcab: 2, razor: 1.3, naked: 1.6 },
  'Little Havana': { regent: 1.3, stallion: 2, riptide: 1.5, hauler: 1.4, kestrel: 0.4, belmonte: 0.4, navaja: 0.2, phantasma: 0.1, taxi: 0.8, marrow: 1.8, scooter: 2, classic: 2 },
  'Little Haiti': { pico: 1.3, stallion: 1.8, hauler: 1.6, kestrel: 0.3, belmonte: 0.2, navaja: 0.1, phantasma: 0, taxi: 0.6, marrow: 1.6 },
  Neonport: { hauler: 4, palmetto: 1.5, kestrel: 0.2, belmonte: 0.2, navaja: 0, phantasma: 0, taxi: 0.4, packhorse: 4, gravelback: 5, portero: 4, mule: 5, mulebed: 5, bison: 8, colonia: 6, micromar: 1.6, bulwark: 3, doubletop: 0.2, bayline: 0.5, towtruck: 2.5, semi: 45 },
  'Bayside International': { taxi: 3, hauler: 1.6, police: 1.3, bayline: 2, limo: 3, stretch: 3, viajera: 5, bastion: 6, lordcab: 3, caravela: 2, bison: 3, colonia: 2, bulwark: 4, semi: 12 },
}

// bikes: cheap ones in the poorer quarters, dear ones along the shore
const CHEAP = new Set(['courier', 'paseo', 'cavallo', 'brisa']), DEAR = new Set(['shrike', 'cormorant', 'falchion', 'nightjar', 'lumen', 'specter'])
const bikeIn = (id, zone) => (CHEAP.has(id) && (zone === 'Little Havana' || zone === 'Little Haiti') ? 2.5 : zone === 'Downtown' && (id === 'courier' || id === 'dartwing') ? 2 : DEAR.has(id) && (PEOPLE[zone] === SHORE || PEOPLE[zone] === RICH || zone === 'Neon Point') ? 3 : zone === 'Neonport' && (id === 'bruiser' || id === 'dusty') ? 2 : 1)

// How often a model belongs in a street of this district; 0: never.
export function weight(d, zone, parked = false, wide = false, bikes = true) {
  const id = d.id, z = ZONE[zone] || {}
  if ((parked && (id === 'police' || id === 'taxi')) || (!wide && (HEAVY.has(id) || d.kind === 'truck' || d.kind === 'bus')) || (!bikes && d.kind === 'bike') || d.kind === 'boat' || d.kind === 'heli' || d.kind === 'plane' || d.kind === 'still') return 0
  if (id === 'wanderer') return parked ? (OLD_IN[zone] ?? 0) * 0.8 : 0
  if (OLD[id] || d.class === 'classic') return (OLD[id] ?? d.mix ?? 0) * (OLD_IN[zone] ?? 0) * (parked ? 1.6 : 1)
  // racing cars stand in the drives of the rich and are never driven to the shops
  if (d.class === 'race') return parked && PEOPLE[zone] === RICH ? 0.5 : 0
  return BASE[id] !== undefined ? BASE[id] * (z[id] ?? 1) : (d.mix || 0) * 1.5 * (z[id] ?? 1) * (d.kind === 'bike' ? bikeIn(id, zone) : PEOPLE[zone]?.[d.class] ?? 1)
}

function draw(list, w, rng) {
  let sum = 0
  for (const d of list) sum += w(d)
  if (!(sum > 0)) return null
  let r = rng() * sum
  for (const d of list) { const k = w(d); r -= k; if (k > 0 && r <= 0) return d }
  return null
}

// The street is filled from the models that are here. Every now and then one more is fetched for the district, those that have
// been about least first, and is given a head start; CarModels.js lets the longest unused go when the memory is full.
const EVERY = 12e3, FIRST = 1500, about = new Map(), fresh = new Map()
let next = 0
function bring(zone, parked) {
  const now = performance.now()
  if (now < next || vehicleMemory().coming) return
  next = now + (about.size < 8 ? FIRST : EVERY)
  const d = draw(listCars('all').filter(d => !vehicleReady(d.id)), d => Math.sqrt(weight(d, zone, parked, true)) / (1 + (about.get(d.id) || 0)) ** 2, Math.random)
  if (!d) return
  about.set(d.id, (about.get(d.id) || 0) + 1)
  ensureVehicle(d.id).then(ok => { if (ok) fresh.set(d.id, 2) })
}

// `wide`: the road has room for a bus or a truck; `bikes`: room in the budget for another rider
export function pickCar(zone, rng = Math.random, parked = false, wide = false, bikes = true) {
  bring(zone, parked)
  const d = draw(listCars('ready'), d => weight(d, zone, parked, wide, bikes) * (fresh.has(d.id) ? 6 : 1), rng)
  if (!d) return listCars()[0].id
  const n = fresh.get(d.id)
  if (n > 1) fresh.set(d.id, n - 1); else if (n) fresh.delete(d.id)
  return d.id
}

const BUSY = { 'Ocean Beach': 1.1, Downtown: 1.1, 'Pelican Island': 0.5, 'Palm Links': 0.6, 'Coral Island': 0.5, Neonport: 0.8 }
export const busy = (zone, hour) => (BUSY[zone] ?? 1) * (hour < 5 ? 0.45 : hour < 7 ? 0.45 + (hour - 5) * 0.28 : hour < 20 ? 1 : 1 - (hour - 20) * 0.11)
export const MOVING = { low: 9, medium: 18, high: 26 }
export const SETTING = { low: 0.5, normal: 1, high: 1.5 }
