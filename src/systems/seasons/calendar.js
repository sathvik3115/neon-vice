// The city's year is 28 days long and starts again. A day runs from midnight to midnight; `from` and `to` are hours, and
// an hour above 24 lies in the night after the last day. Pure data and arithmetic: nothing here touches the game.
export const YEAR = 28

// id, first and last day, hours, adverts that hang while it lasts, days of posters beforehand
export const CALENDAR = [
  { id: 'carnival', days: [3, 4], from: 0, to: 28, ads: ['carnival'], ahead: 1, spot: [700, 922] },
  { id: 'heat', days: [6, 6], from: 9, to: 20, ads: ['heat'], ahead: 0 },
  { id: 'marathon', days: [7, 7], from: 5, to: 11.5, ads: ['marathon'], ahead: 1, spot: [695, 890] },
  { id: 'carshow', days: [9, 10], from: 0, to: 24, ads: ['carshow'], ahead: 1, spot: [726, 800] },
  { id: 'fireworks', days: [12, 12], from: 20, to: 23.5, ads: ['fireworks'], ahead: 1, spot: [-60, 640] },
  { id: 'election', days: [14, 17], from: 0, to: 24, ads: ['delmar', 'okafor'], ahead: 0 },
  { id: 'voted', days: [18, 18], from: 0, to: 24, ads: ['voted'], ahead: 0 },
  { id: 'hurricane', days: [19, 19], from: 15, to: 22, ads: ['storm'], ahead: 0 },
  { id: 'festival', days: [21, 22], from: 0, to: 29, ads: ['festival'], ahead: 1, spot: [706, 928] },
  { id: 'holiday', days: [24, 28], from: 0, to: 27, ads: ['holiday', 'fireworks'], ahead: 0, spot: [702, 960] },
  { id: 'newyear', days: [28, 28], from: 20, to: 24.6, ads: [], ahead: 0, spot: [-60, 640] },
]

const span = (e) => [(e.days[0] - 1) * 24 + e.from, (e.days[1] - 1) * 24 + e.to]
// hours since the year began; day counts from 1 and goes on past the end of the year
const clock = (day, hour) => ((day - 1) % YEAR) * 24 + hour

export function on(e, day, hour) {
  const [a, b] = span(e), t = clock(day, hour), Y = YEAR * 24
  return (t >= a && t < b) || t + Y < b   // the last night runs into the new year
}
export const active = (day, hour) => CALENDAR.filter((e) => on(e, day, hour))

export function adverts(day, hour) {
  const t = clock(day, hour), l = []
  for (const e of CALENDAR) {
    const [a, b] = span(e)
    if (t < b && t >= a - e.ahead * 24 - (e.ahead ? 0 : e.from)) l.push(...e.ads)
  }
  // on New Year's Eve only the greeting and the fireworks; before that no fireworks yet
  if (l.includes('holiday') && (day - 1) % YEAR + 1 < 27) l.splice(l.indexOf('fireworks'), 1)
  return l
}

// what is still to come, nearest first: [{ e, day }] with the day counted like the game does
export function ahead(day, hour, n = 6) {
  const base = Math.floor((day - 1) / YEAR) * YEAR, l = []
  for (const y of [0, YEAR]) for (const e of CALENDAR) {
    if (e.id === 'voted') continue
    if (y === 0 ? clock(day, hour) < span(e)[1] : true) l.push({ e, day: base + y + e.days[0] })
  }
  return l.sort((a, b) => a.day - b.day || a.e.from - b.e.from).slice(0, n)
}
