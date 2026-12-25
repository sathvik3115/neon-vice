// Who drives where: weights per class and per district, density over the day.
import { listCars } from '../../vehicles/CarModels.js'

const BASE = { pico: 5, regent: 6, palmetto: 3.4, hauler: 2.4, stallion: 2, riptide: 1.4, kestrel: 1, belmonte: 1, navaja: 0.25, phantasma: 0.2, taxi: 3, police: 1.7, limo: 0.22, bayline: 1.5, packhorse: 1.4, gravelback: 0.9, razor: 0.9, marrow: 0.8 }
export const HEAVY = new Set(['bayline', 'packhorse', 'gravelback', 'limo'])
const RIDES = new Set(['razor', 'marrow'])
const ZONE = {
  'Ocean Beach': { taxi: 1.5, kestrel: 1.8, belmonte: 1.8, riptide: 1.6, navaja: 2, phantasma: 2, hauler: 0.6, limo: 2.5, gravelback: 0.3, razor: 1.5 },
  'Vice Point': { kestrel: 1.8, belmonte: 2, navaja: 2, taxi: 1.3, hauler: 0.7, limo: 3, gravelback: 0.4 },
  'Starfish Island': { kestrel: 3, belmonte: 3, navaja: 7, phantasma: 8, pico: 0.3, hauler: 0.4, taxi: 0.4, police: 0.6, limo: 10, bayline: 0, packhorse: 0.4, gravelback: 0 },
  Downtown: { taxi: 1.8, regent: 1.4, police: 1.4, hauler: 1.2, bayline: 1.6, packhorse: 1.2, razor: 1.3 },
  'Little Havana': { regent: 1.3, stallion: 2, riptide: 1.5, hauler: 1.4, kestrel: 0.4, belmonte: 0.4, navaja: 0.2, phantasma: 0.1, taxi: 0.8, marrow: 1.8 },
  'Little Haiti': { pico: 1.3, stallion: 1.8, hauler: 1.6, kestrel: 0.3, belmonte: 0.2, navaja: 0.1, phantasma: 0, taxi: 0.6, marrow: 1.6 },
  Viceport: { hauler: 4, palmetto: 1.5, kestrel: 0.2, belmonte: 0.2, navaja: 0, phantasma: 0, taxi: 0.4, packhorse: 4, gravelback: 5, bayline: 0.5 },
  'Escobar International': { taxi: 3, hauler: 1.6, police: 1.3, bayline: 2, limo: 3 },
}

// `wide`: the road has room for a bus or a truck; `bikes`: room in the budget for another rider
export function pickCar(zone, rng = Math.random, parked = false, wide = false, bikes = true) {
  const z = ZONE[zone] || {}
  const w = (id) => ((parked && (id === 'police' || id === 'taxi')) || (!wide && HEAVY.has(id)) || (!bikes && RIDES.has(id)) ? 0 : (BASE[id] ?? 0) * (z[id] ?? 1))
  let sum = 0
  const all = listCars('all')
  for (const c of all) sum += w(c.id)
  let r = rng() * sum
  for (const c of all) { r -= w(c.id); if (r <= 0) return c.id }
  return listCars()[0].id
}

const BUSY = { 'Ocean Beach': 1.1, Downtown: 1.1, 'Starfish Island': 0.5, 'Leaf Links': 0.6, 'Prawn Island': 0.5, Viceport: 0.8 }
export const busy = (zone, hour) => (BUSY[zone] ?? 1) * (hour < 5 ? 0.45 : hour < 7 ? 0.45 + (hour - 5) * 0.28 : hour < 20 ? 1 : 1 - (hour - 20) * 0.11)
export const MOVING = { low: 9, medium: 18, high: 26 }
export const SETTING = { low: 0.5, normal: 1, high: 1.5 }
