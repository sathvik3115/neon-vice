import * as G from './geo.mjs'
// one light mesh per vehicle; the channel travels in uv.y as (channel + 0.5) / 32
export const CH = { none: 0, hl: 1, hr: 2, tl: 3, tr: 4, ifl: 5, ifr: 6, irl: 7, irr: 8, rvl: 9, rvr: 10, red: 11, blue: 12, sign: 13, brake: 14, paint: 15, glass: 16, tinted: 22 }

export function assignLamps(tris, cfg = {}) {
  const box = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  let flat // one layout for both sides
  for (const s of [1, -1]) {
    const mine = g => tris.filter(t => t.group === g && G.centroid(t)[0] * s > 0.18)
    const F = mine('lights_front').filter(t => t.ext > 0.02 || t.fixed)
    if (F.length && !F.some(t => t.tone === 'amber')) {
      const b = G.bounds(F), w = b.s[0] * (cfg.frontAmber || 0.2), x = s > 0 ? b.mx[0] : b.mn[0]
      tris = G.carve(tris, { view: 'front', poly: box(Math.min(x, x - s * w), Math.max(x, x - s * w) + 0.001, b.mn[1] - 0.05, b.mx[1] + 0.05), z: [0, 20], from: ['lights_front'], set: { tone: 'amber' } })
    }
    const R = mine('lights_rear').filter(t => (t.ext > 0.02 || t.fixed) && t.tone === 'taillamp')
    if (R.length && !cfg.plainRear) {
      const main = R.filter(t => G.centroid(t)[1] > (cfg.rearMinY || 0)), b = G.bounds(main), wide = flat ??= b.s[0] > b.s[1] * 1.15, A = cfg.rearAmber || 0.26, V = cfg.rearWhite || 0.22
      const at = (u, v) => wide ? [(s > 0 ? b.mx[0] - v * b.s[0] : b.mn[0] + u * b.s[0]), (s > 0 ? b.mx[0] - u * b.s[0] : b.mn[0] + v * b.s[0]), b.mn[1] - 0.01, b.mx[1] + 0.01] : [b.mn[0] - 0.05, b.mx[0] + 0.05, b.mn[1] + u * b.s[1], b.mn[1] + v * b.s[1]]
      const cut = (u, v, tone) => { tris = G.carve(tris, { view: 'front', poly: box(...at(u, v)), z: [-20, 0], from: ['lights_rear'], test: (n, c) => c[0] * s > 0.18, set: { tone } }) }
      if (wide) { cut(-0.02, A, 'amber'); cut(1 - V, 1.02, 'reverse') } else { cut(-0.02, V, 'reverse'); cut(V, V + A, 'amber') }
    }
  }
  for (const t of tris) {
    if (!t.group.startsWith('lights') && !t.group.startsWith('beacon')) continue
    if (t.ch === undefined) {
      const l = G.centroid(t)[0] > 0, x = Math.abs(G.centroid(t)[0])
      if (t.group === 'beacon_red') t.ch = CH.red
      else if (t.group === 'beacon_blue') t.ch = CH.blue
      else if (t.group === 'beacon_taxi') t.ch = CH.sign
      else if (t.group === 'lights_front') t.ch = t.tone === 'amber' ? (l ? CH.ifl : CH.ifr) : t.tone === 'headlamp' ? (l ? CH.hl : CH.hr) : CH.none
      else if (x < 0.18) t.ch = CH.brake
      else t.ch = t.tone === 'amber' ? (l ? CH.irl : CH.irr) : t.tone === 'reverse' ? (l ? CH.rvl : CH.rvr) : t.tone === 'taillamp' ? (l ? CH.tl : CH.tr) : CH.none
    }
    t.group = 'lights'
  }
  return tris
}

// glass zone in uv.x as (zone + 0.5) / 8: windscreen, rear, left, right, other
export function glassZones(tris) {
  const g = tris.filter(t => t.group === 'glass')
  if (!g.length) return
  const b = G.bounds(g), mid = b.c[2]
  for (const t of g) {
    if (t.zone !== undefined) continue
    const n = G.smoothNormal(t), c = G.centroid(t)
    t.zone = Math.abs(n[0]) > 0.55 ? (c[0] > 0 ? 2 : 3) : Math.abs(n[2]) < 0.1 ? 4 : c[2] > mid && n[2] > 0 ? 0 : 1
  }
}
