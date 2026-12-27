// What things cost: a base price moved by the district, the hour and the day.
const DISTRICT = {
  'Ocean Beach': 1.12, 'Neon Point': 1.18, 'Pelican Island': 1.35, 'Flamingo Beach': 1.08, Downtown: 1.05, 'Coral Island': 1, 'Little Havana': 0.9,
  'Little Haiti': 0.82, Neonport: 0.94, 'Bayside International': 1.25, 'Palm Links': 1.2,
}
const between = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
export const HAPPY = [17, 19]

export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296 }

export const district = (zone) => DISTRICT[zone] || 1

export function factor(kind, zone, hour, day) {
  let f = district(zone) * (0.92 + hash(kind + day) * 0.16)
  if (kind === 'drink') f *= between(hour, HAPPY[0], HAPPY[1]) ? 0.7 : between(hour, 22, 4) ? 1.15 : 1
  else if (kind === 'food') f *= between(hour, 18, 21) ? 1.1 : 1
  else if (kind === 'guns') f *= between(hour, 21, 6) ? 1.12 : 1
  else if (kind === 'garage') f *= between(hour, 20, 7) ? 1.15 : 1
  return f
}

export function tidy(n) { return n < 100 ? Math.max(1, Math.round(n)) : n < 2000 ? Math.round(n / 5) * 5 : Math.round(n / 50) * 50 }

const CAR = { compact: 3500, sedan: 4500, van: 5000, suv: 7000, muscle: 11000, sport: 19000, hyper: 48000, bike: 6000, truck: 12000, bus: 15000 }
export const carValue = (def) => def.price || (def.service === 'limo' ? 24000 : (CAR[def.class] || 5000) * (def.kind === 'bike' && def.topSpeed > 55 ? 1.6 : 1))
