// Lettering: ready-made pictures of names, and where they go so that nothing lies over anything else.
import { getLang } from '../i18n.js'

const STYLE = {
  district: { font: '700 21px Rajdhani, sans-serif', fill: '#ffffff', edge: 'rgba(10,7,34,.92)', w: 5, space: 2.5, upper: true },
  districtS: { font: '700 15px Rajdhani, sans-serif', fill: '#ffffff', edge: 'rgba(10,7,34,.92)', w: 4, space: 1.4, upper: true },
  water: { font: '600 15px Rajdhani, sans-serif', fill: '#7fd6ff', edge: 'rgba(10,16,60,.85)', w: 4, space: 3 },
  land: { font: '700 14px Rajdhani, sans-serif', fill: '#ffe3b8', edge: 'rgba(10,7,34,.92)', w: 4, space: 0.4 },
  street3: { font: '700 14px Rajdhani, sans-serif', fill: '#fff4de', edge: 'rgba(38,20,60,.95)', w: 4, space: 0.5 },
  street: { font: '600 13px Rajdhani, sans-serif', fill: '#efeaff', edge: 'rgba(28,20,66,.95)', w: 4, space: 0.3 },
  place: { font: '700 14px Rajdhani, sans-serif', fill: '#ffffff', edge: 'rgba(8,6,28,.92)', w: 4, space: 0.2 },
}
const store = new Map()
let probe = null

export function word(text, style, dpr) {
  const key = style + dpr + '|' + text
  let w = store.get(key)
  if (w) return w
  if (store.size > 900) store.clear()
  const S = STYLE[style], s = S.upper ? text.toUpperCase() : text
  probe ||= document.createElement('canvas').getContext('2d')
  probe.font = S.font; probe.letterSpacing = S.space + 'px'
  const wide = Math.ceil(probe.measureText(s).width - S.space), high = parseInt(S.font.match(/(\d+)px/)[1], 10)
  const cv = Object.assign(document.createElement('canvas'), { width: Math.ceil((wide + 10) * dpr), height: Math.ceil((high * 1.25 + 6) * dpr) }), c = cv.getContext('2d')
  c.scale(dpr, dpr)
  c.font = S.font; c.letterSpacing = S.space + 'px'
  c.textBaseline = 'middle'; c.lineJoin = 'round'
  const y = cv.height / dpr / 2 + high * 0.06
  c.lineWidth = S.w; c.strokeStyle = S.edge; c.strokeText(s, 5, y)
  c.fillStyle = S.fill; c.fillText(s, 5, y)
  store.set(key, w = { cv, w: wide, h: high, bw: cv.width / dpr, bh: cv.height / dpr })
  return w
}
export const forget = () => store.clear()

// boxes that are taken, in points on the screen at the present scale
class Room {
  constructor() { this.m = new Map() }
  _each(x0, y0, x1, y1, fn) { for (let i = Math.floor(x0 / 90); i <= Math.floor(x1 / 90); i++) for (let j = Math.floor(y0 / 90); j <= Math.floor(y1 / 90); j++) if (fn(i * 65536 + j)) return true; return false }
  free(b) { return !this._each(b[0], b[1], b[2], b[3], (k) => this.m.get(k)?.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) }
  take(b) { this._each(b[0], b[1], b[2], b[3], (k) => { const l = this.m.get(k); if (l) l.push(b); else this.m.set(k, [b]) }) }
}
const AROUND = [[0, 0], [0, -34], [0, 34], [-60, 0], [60, 0], [0, -62], [0, 62], [-70, -40], [70, -40], [-70, 40], [70, 40], [0, -92], [0, 92], [-120, 0], [120, 0]]

// The names for one scale. k: points a metre; signs: [{ x, z, r, name?, show? }], a name goes under its sign.
// Returns [{ id, text, style, x, z, dx, dy, a }]: a spot in the world, a shift in points and an angle.
export function layout(A, k, signs, dpr, small) {
  const R = new Room(), out = [], lang = getLang()
  for (const s of signs) R.take([s.x * k - s.r, s.z * k - s.r, s.x * k + s.r, s.z * k + s.r])
  const set = (id, text, style, x, z, spots) => {
    const w = word(text, style, dpr), hw = w.w / 2 + 4, hh = w.h / 2 + 2
    for (const [dx, dy] of spots) {
      const b = [x * k + dx - hw, z * k + dy - hh, x * k + dx + hw, z * k + dy + hh]
      if (!R.free(b)) continue
      R.take(b)
      out.push({ id, text, style, x, z, dx, dy, a: 0 })
      return true
    }
    return false
  }
  // chosen or pointed at: always
  for (const s of signs) if (s.show === 2 && s.name) { const w = word(s.name, 'place', dpr); const y = s.r + w.h * 0.7; R.take([s.x * k - w.w / 2 - 4, s.z * k + y - w.h / 2, s.x * k + w.w / 2 + 4, s.z * k + y + w.h / 2]); out.push({ id: 's' + s.name + Math.round(s.x) + ',' + Math.round(s.z), text: s.name, style: 'place', x: s.x, z: s.z, dx: 0, dy: y, a: 0 }) }
  if (!A) return out
  if (k < 1.15) for (const [name, x, z] of A.districts) set('d' + name + (small ? 's' : ''), name, small ? 'districtS' : 'district', x, z, AROUND)
  for (const [kind, x, z, en, nl] of A.places) {
    if (kind === 'r') continue // the street over it carries the same name
    const area = kind === 'w' || kind === 'b' || kind === 'i'
    if (area ? k < 0.24 || k > 2.6 : k < 0.62) continue
    set('p' + en, lang === 'nl' ? nl || en : en, kind === 'w' ? 'water' : 'land', x, z, AROUND.slice(0, area ? 9 : 5))
  }
  for (const s of signs) if (s.show === 1 && s.name) { const y = s.r + 11; set('s' + s.name + Math.round(s.x) + ',' + Math.round(s.z), s.name, 'place', s.x, s.z, [[0, y], [0, -y]]) }
  if (k > 0.42) for (const c of [3, 2, 1]) {
    if ((c === 2 && k < 0.85) || (c === 1 && k < 1.5)) continue
    for (const l of A.lines) if (l.cls === c && A.names[l.name]) along(A.names[l.name], l, k, R, out, dpr)
  }
  return out
}

// A name along a street, wherever a stretch is straight enough, and again further on.
function along(text, l, k, R, out, dpr) {
  const style = l.cls === 3 ? 'street3' : 'street', w = word(text, style, dpr), need = (w.w + 6) / k, P = l.p
  const at = l.at ||= (() => { const a = new Float32Array(P.length / 2); for (let i = 1; i < a.length; i++) a[i] = a[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]); return a })()
  const total = at[at.length - 1]
  if (total < need) return
  const pt = (s) => { let i = 1; while (i < at.length - 1 && at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); return [P[i * 2 - 2] + (P[i * 2] - P[i * 2 - 2]) * t, P[i * 2 - 1] + (P[i * 2 + 1] - P[i * 2 - 1]) * t] }
  const bend = 4.5 / k, gap = 460 / k, step = Math.max(need * 0.3, 12 / k)
  let next = 0
  for (let s = Math.max(0, (total - need) / 2 % gap); s + need <= total; s += step) {
    if (s < next) continue
    const a = pt(s), b = pt(s + need), dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz)
    if (d < need * 0.96) continue
    let straight = true
    for (let i = 1; i < 6 && straight; i++) { const q = pt(s + (need * i) / 6); straight = Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / d < bend }
    if (!straight) continue
    const boxes = []
    const n = Math.max(1, Math.ceil(w.w / 16))
    for (let i = 0; i <= n; i++) { const x = (a[0] + (dx * i) / n) * k, y = (a[1] + (dz * i) / n) * k; boxes.push([x - 8, y - 8, x + 8, y + 8]) }
    if (!boxes.every((q) => R.free(q))) continue
    for (const q of boxes) R.take(q)
    let r = Math.atan2(dz, dx)
    if (r > Math.PI / 2 + 0.02) r -= Math.PI
    else if (r < -Math.PI / 2 + 0.02) r += Math.PI
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2
    out.push({ id: 'r' + text + Math.round(x / 40) + ',' + Math.round(z / 40), text, style, x, z, dx: 0, dy: 0, a: r })
    next = s + need + gap
  }
}
