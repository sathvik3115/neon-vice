// The adverts themselves: every picture is drawn here, in three shapes, on one shared canvas. A place on the sheet
// ("cell") keeps its position for good; when the calendar or the story changes, only the picture in the cell does.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'

const SIZE = 2048
// shape: cells per row, rows, first line, cell width and height on the full sheet
export const SHAPES = [
  { n: 3, rows: 4, y: 0, w: 682, h: 204 },      // roof boards
  { n: 4, rows: 3, y: 816, w: 512, h: 226 },    // posts and screens
  { n: 11, rows: 2, y: 1494, w: 186, h: 264 },  // bus shelters
]
export const cells = (s) => SHAPES[s].n * SHAPES[s].rows

const HEAVY = '"Arial Black", Impact, sans-serif', SCRIPT = '400 1px Yellowtail, Georgia, serif', SLIM = '700 1px Rajdhani, "Segoe UI", Arial, sans-serif'
const TAU = Math.PI * 2

// id: name on the board (or a string key with 'ads.b.'), two background colours, ink, accent, picture, lettering
export const ADS = {
  sunny: ['Sunny Mart', '#ffd23e', '#ff8a3d', '#5a1433', '#ffffff', 'sun', 'heavy'],
  volt: ['Voltage 88', '#1a0b3d', '#5b1a8f', '#38e8ff', '#ff3fa4', 'bars', 'heavy'],
  iron: ['Ironwave 101', '#121212', '#4a0f0f', '#ff4a2e', '#f4f4ee', 'bolt', 'heavy'],
  pop: ['Cold Pop', '#e4f6ff', '#5cc4f2', '#d8203f', '#0d4a8f', 'can', 'script'],
  kestrel: ['Kestrel Turbo', '#ff5f6d', '#ffc371', '#ffffff', '#2a0f33', 'car', 'heavy'],
  riviera: ['Hotel Riviera', '#fff3e0', '#ffb3c7', '#0e6f78', '#ff5f8f', 'hotel', 'script'],
  bank: ['Bank of the Bay', '#0f3d3a', '#1b6b5f', '#f6e7b8', '#ffd23e', 'coin', 'slim'],
  club: ['Club Neon', '#0a0618', '#2b0a4a', '#ff4fc3', '#4ff0ff', 'glass', 'script'],
  wrench: ['Wrench & Spray', '#f7f3e8', '#ffd23e', '#1f2a44', '#e8362e', 'roller', 'heavy'],
  gym: ['Iron Palm Gym', '#2ec4b6', '#0b7a75', '#ffffff', '#ffd23e', 'weight', 'heavy'],
  flamingo: ['Flamingo FM', '#ff9ec4', '#ff5fa2', '#ffffff', '#0d6e6a', 'bird', 'script'],
  linen: ['Linen House', '#f4ead5', '#d9c9a3', '#3a5a78', '#e88a6a', 'jacket', 'slim'],
  moon: ['Moonlight Diner', '#14204f', '#3a2a7a', '#fff0b8', '#ff6f91', 'moon', 'script'],
  talk: ['Bay Talk 1340', '#e8482e', '#ffb03d', '#fff7e4', '#23150f', 'mic', 'heavy'],
  vane: ['Vane Estates', '#e9edf2', '#9fb2c8', '#1c2b45', '#b08d3f', 'tower', 'slim'],
  tolet: ['ads.b.tolet', '#f4f0e4', '#d8d2be', '#2a2a2a', '#d8203f', 'none', 'heavy'],
  clubnew: ['Club Neon', '#0a0618', '#0a4a4a', '#ffe14f', '#ff4fc3', 'glass', 'script'],
  carnival: ['ads.b.carnival', '#ff3d7f', '#ffb11a', '#ffffff', '#3a0f6b', 'mask', 'script'],
  holiday: ['ads.b.holiday', '#0c3b2e', '#14614a', '#fff4d8', '#ff4a4a', 'tree', 'script'],
  carshow: ['Chrome & Palms', '#1b2b5e', '#ff6fa3', '#ffffff', '#ffd23e', 'car', 'heavy'],
  marathon: ['ads.b.marathon', '#ffffff', '#8fe3ff', '#0b3a7a', '#ff5a1f', 'shoe', 'heavy'],
  fireworks: ['ads.b.fireworks', '#070b28', '#26104f', '#ffe9a8', '#ff5fa2', 'burst', 'script'],
  delmar: ['ads.b.vote1', '#ffffff', '#cfe0ff', '#123a9e', '#e8362e', 'face', 'heavy'],
  okafor: ['ads.b.vote2', '#fff4d0', '#ffcf6b', '#0f6b46', '#d8482e', 'bridge', 'heavy'],
  voted: ['ads.b.voted', '#ffffff', '#ffd9e6', '#1c2b45', '#e8362e', 'box', 'heavy'],
  festival: ['Neon Nights', '#14052e', '#ff2e93', '#fff36b', '#38e8ff', 'stage', 'heavy'],
  storm: ['ads.b.storm', '#ffd21f', '#ffb000', '#151515', '#c81e1e', 'spiral', 'heavy'],
  heat: ['ads.b.heat', '#ff7a1a', '#ffd23e', '#5a0f0f', '#ffffff', 'sun', 'heavy'],
}
// what hangs there on an ordinary day, in the order of the cells
const USUAL = ['volt', 'pop', 'kestrel', 'sunny', 'club', 'riviera', 'vane', 'gym', 'flamingo', 'bank', 'moon', 'wrench', 'talk', 'linen', 'iron']
// cells the calendar may take over, the most seen ones first
const GUEST = [0, 5, 2, 9, 7]

export class Sheet {
  constructor(low, aniso) {
    this.k = low ? 0.5 : 1
    const c = this.canvas = document.createElement('canvas')
    c.width = c.height = SIZE * this.k
    this.ctx = c.getContext('2d', { alpha: false })
    this.ctx.scale(this.k, this.k)
    this.map = new THREE.CanvasTexture(c)
    this.map.colorSpace = THREE.SRGBColorSpace
    this.map.anisotropy = low ? 2 : Math.min(8, aniso)
    this.map.generateMipmaps = true; this.map.minFilter = THREE.LinearMipmapLinearFilter
    this.now = new Map()   // cell -> what is painted there
    this.todo = []
  }

  // guests: adverts of the day; swap: { vane: 'tolet' } for the story. lang: pictures carry words
  plan(guests, swap, lang) {
    this.todo.length = 0
    SHAPES.forEach((S, s) => {
      for (let i = 0; i < S.n * S.rows; i++) {
        let id = USUAL[(i + s * 4) % USUAL.length]
        const g = GUEST.indexOf(i % 12)
        if (g >= 0 && guests.length && (guests.length > 1 || g < 3)) id = guests[g % guests.length]
        id = swap[id] || id
        const key = s + ':' + i, want = id + lang
        if (this.now.get(key) !== want) this.todo.push([s, i, id, key, want])
      }
    })
    return this.todo.length
  }

  // paints for about `ms` milliseconds; true when nothing is left. The card gets the sheet in one go at the end.
  work(ms) {
    if (!this.todo.length) return true
    const end = performance.now() + ms
    do {
      const [s, i, id, key, want] = this.todo.pop(), S = SHAPES[s]
      this._paint(S, i, id)
      this.now.set(key, want)
    } while (this.todo.length && performance.now() < end)
    if (this.todo.length) return false
    this.map.needsUpdate = true
    return true
  }

  _paint(S, i, id) {
    const c = this.ctx, x = (i % S.n) * S.w, y = S.y + Math.floor(i / S.n) * S.h
    c.save()
    c.beginPath(); c.rect(x, y, S.w, S.h); c.clip(); c.translate(x, y)
    draw(c, S.w, S.h, id)
    c.restore()
  }

  dispose() { this.map.dispose() }
}

function font(kind, px) { return kind === 'script' ? SCRIPT.replace('1px', px + 'px') : kind === 'slim' ? SLIM.replace('1px', px + 'px') : `900 ${px}px ${HEAVY}` }

// words in as many lines as asked, as large as the box allows
function words(c, text, kind, x, y, w, h, lines, align = 'left') {
  const l = split(text, lines)
  let px = Math.floor(h / l.length * 0.92)
  for (; px > 9; px -= 2) { c.font = font(kind, px); if (l.every((s) => c.measureText(s).width <= w)) break }
  c.textAlign = align; c.textBaseline = 'middle'
  const step = Math.min(h / l.length, px * 1.12), top = y + (h - step * l.length) / 2 + step / 2
  l.forEach((s, i) => c.fillText(s, align === 'center' ? x + w / 2 : x, top + i * step, w))
}
function split(text, lines) {
  const w = text.split(' ')
  if (lines < 2 || w.length < 2) return [text]
  let best = null, bs = 1e9
  const go = (at, left, acc) => {
    if (left === 1) { const all = [...acc, w.slice(at).join(' ')], m = Math.max(...all.map((s) => s.length)); if (m < bs) { bs = m; best = all } return }
    for (let i = at + 1; i <= w.length - left + 1; i++) go(i, left - 1, [...acc, w.slice(at, i).join(' ')])
  }
  go(0, Math.min(lines, w.length), [])
  return best
}

export function draw(c, w, h, id) {
  const [name, a, b, ink, acc, pic, kind] = ADS[id], tall = h > w, brand = name.startsWith('ads.') ? t(name) : name, line = t('ads.' + id)
  const g = c.createLinearGradient(0, 0, tall ? 0 : w, h)
  g.addColorStop(0, a); g.addColorStop(1, b)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  const m = Math.round(Math.min(w, h) * 0.07), none = pic === 'none'
  if (tall) {
    if (!none) art(c, pic, w / 2, h * 0.36, w * 0.4, ink, acc)
    c.fillStyle = ink; words(c, brand, kind, m, h * 0.62, w - m * 2, h * 0.2, brand.length > 11 ? 2 : 1, 'center')
    c.fillStyle = acc === '#ffffff' ? ink : acc; words(c, line, 'slim', m, h * 0.82, w - m * 2, h * 0.14, 2, 'center')
  } else {
    // the picture swaps sides from one advert to the next
    const r = h * 0.42, left = id.length % 2 === 0, px = none ? 0 : r * 2.3, tx = left ? px + m : m * 1.6, tw = w - px - m * 2.6
    if (!none) art(c, pic, left ? r * 1.15 + m * 0.4 : w - r * 1.15 - m * 0.4, h / 2, r, ink, acc)
    c.fillStyle = ink; words(c, brand, kind, tx, h * 0.08, tw, h * 0.56, w / h < 2.6 && brand.length > 9 ? 2 : 1)
    c.fillStyle = contrast(acc, a) ? acc : ink; words(c, line, 'slim', tx, h * 0.66, tw, h * 0.25, 1)
  }
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = Math.max(2, h * 0.012); c.strokeRect(c.lineWidth, c.lineWidth, w - c.lineWidth * 2, h - c.lineWidth * 2)
}
const lum = (s) => { const n = parseInt(s.slice(1), 16); return ((n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) / 255 }
const contrast = (a, b) => Math.abs(lum(a) - lum(b)) > 0.34

// small pictures around (x, y), radius r; ink and accent come from the advert
function art(c, pic, x, y, r, ink, acc) {
  c.save(); c.translate(x, y); c.scale(r, r); c.lineJoin = c.lineCap = 'round'; c.lineWidth = 0.08
  c.fillStyle = ink; c.strokeStyle = ink
  const ball = (px, py, q, s) => { c.fillStyle = s; c.beginPath(); c.arc(px, py, q, 0, TAU); c.fill() }
  const box = (px, py, pw, ph, s) => { c.fillStyle = s; c.fillRect(px, py, pw, ph) }
  const poly = (l, s) => { c.fillStyle = s; c.beginPath(); l.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill() }
  const line = (l, s, lw) => { c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); l.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke() }
  const palm = (px, py, s) => { line([[px, py], [px + 0.06, py - 0.45], [px + 0.02, py - 0.85]], s, 0.07); for (let k = 0; k < 7; k++) { const q = -Math.PI + k * Math.PI / 6; c.strokeStyle = s; c.lineWidth = 0.06; c.beginPath(); c.moveTo(px + 0.02, py - 0.85); c.quadraticCurveTo(px + Math.cos(q) * 0.3, py - 1.05 + Math.sin(q) * 0.12, px + Math.cos(q) * 0.45, py - 0.75 + Math.sin(q) * 0.15); c.stroke() } }
  const D = {
    sun() { for (let k = 0; k < 12; k++) { const q = k / 12 * TAU; poly([[Math.cos(q - 0.13) * 0.66, Math.sin(q - 0.13) * 0.66], [Math.cos(q) * 0.98, Math.sin(q) * 0.98], [Math.cos(q + 0.13) * 0.66, Math.sin(q + 0.13) * 0.66]], acc) } ball(0, 0, 0.55, acc); ball(0, 0, 0.45, ink); palm(0.02, 0.4, acc) },
    bars() { for (let k = 0; k < 9; k++) { const q = 0.25 + 0.65 * Math.abs(Math.sin(k * 1.9 + 0.6)); box(-0.95 + k * 0.215, -q, 0.15, q * 2, k % 2 ? acc : ink) } },
    bolt() { ball(0, 0, 0.92, acc); poly([[0.15, -0.85], [-0.45, 0.12], [-0.05, 0.12], [-0.2, 0.85], [0.48, -0.2], [0.06, -0.2]], ink) },
    can() { c.rotate(0.16); box(-0.38, -0.78, 0.76, 1.56, ink); box(-0.32, -0.9, 0.64, 0.13, '#c8d2da'); box(-0.32, 0.77, 0.64, 0.13, '#c8d2da'); c.strokeStyle = '#ffffff'; c.lineWidth = 0.17; c.beginPath(); c.moveTo(-0.38, 0.3); c.bezierCurveTo(-0.1, -0.25, 0.1, 0.45, 0.38, -0.3); c.stroke(); for (const [q, w] of [[-0.7, -0.5], [0.66, 0.4], [0.72, -0.35], [-0.66, 0.5]]) ball(q, w, 0.08, '#ffffff') },
    car() { ball(0, -0.05, 0.8, acc); for (let k = 0; k < 4; k++) box(-0.9, 0.12 + k * 0.17, 1.8, 0.035, ink); poly([[-1, 0.3], [-0.95, 0.05], [-0.55, -0.03], [-0.25, -0.32], [0.3, -0.32], [0.58, -0.02], [0.98, 0.1], [1, 0.32]], ink); poly([[-0.4, -0.04], [-0.2, -0.24], [0.03, -0.24], [0.03, -0.04]], acc); poly([[0.1, -0.04], [0.1, -0.24], [0.27, -0.24], [0.44, -0.04]], acc); for (const q of [-0.6, 0.6]) { ball(q, 0.32, 0.2, '#15151c'); ball(q, 0.32, 0.09, '#e6e6ee') } },
    hotel() { ball(0.35, -0.45, 0.4, acc); box(-0.72, -0.62, 0.85, 1.4, ink); box(0.13, -0.2, 0.55, 0.98, ink); for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) box(-0.62 + i * 0.25, -0.5 + k * 0.29, 0.15, 0.16, '#fff3c4'); for (let k = 0; k < 3; k++) box(0.22, -0.08 + k * 0.29, 0.36, 0.13, '#fff3c4'); palm(0.82, 0.78, acc) },
    coin() { ball(0, 0, 0.88, acc); ball(0, 0, 0.72, ink); ball(0, 0, 0.62, acc); for (let k = 0; k < 3; k++) { c.strokeStyle = '#1b6b5f'; c.lineWidth = 0.08; c.beginPath(); for (let q = 0; q <= 10; q++) c.lineTo(-0.42 + q * 0.084, -0.2 + k * 0.22 + Math.sin(q * 1.1) * 0.06); c.stroke() } },
    glass() { line([[-0.6, -0.72], [0.6, -0.72], [0, 0.05], [-0.6, -0.72]], ink, 0.07); line([[0, 0.05], [0, 0.72]], ink, 0.07); line([[-0.32, 0.76], [0.32, 0.76]], ink, 0.07); poly([[-0.4, -0.5], [0.4, -0.5], [0, 0]], acc); ball(0.24, -0.62, 0.13, '#ffe14f'); line([[-0.1, -0.2], [0.42, -0.95]], acc, 0.04) },
    roller() { c.rotate(-0.25); box(-0.72, -0.62, 1.2, 0.42, acc); line([[0.48, -0.41], [0.76, -0.41], [0.76, 0.02], [0.05, 0.02], [0.05, 0.25]], ink, 0.08); box(-0.06, 0.25, 0.22, 0.62, ink); poly([[-0.72, -0.2], [-0.72, 0.42], [-0.6, 0.42], [-0.6, 0.05], [-0.44, 0.05], [-0.44, 0.65], [-0.3, 0.65], [-0.3, -0.2]], acc) },
    weight() { c.rotate(-0.3); box(-0.6, -0.06, 1.2, 0.12, ink); for (const s of [-1, 1]) { box(s * 0.62 - 0.11, -0.5, 0.22, 1, acc); box(s * 0.84 - 0.08, -0.34, 0.16, 0.68, ink) } },
    bird() { ball(0.05, 0.12, 0.42, ink); poly([[-0.3, 0], [-0.85, 0.2], [-0.25, 0.4]], ink); c.strokeStyle = ink; c.lineWidth = 0.15; c.beginPath(); c.moveTo(0.35, 0); c.bezierCurveTo(0.85, -0.3, 0.05, -0.45, 0.4, -0.75); c.stroke(); ball(0.46, -0.74, 0.14, ink); poly([[0.55, -0.82], [0.86, -0.6], [0.54, -0.62]], acc); line([[0.05, 0.5], [0.05, 0.95]], acc, 0.05); line([[0.2, 0.48], [0.42, 0.68], [0.18, 0.82]], acc, 0.05) },
    jacket() { poly([[-0.28, -0.78], [-0.72, -0.55], [-0.9, 0.3], [-0.6, 0.36], [-0.5, 0], [-0.5, 0.8], [0.5, 0.8], [0.5, 0], [0.6, 0.36], [0.9, 0.3], [0.72, -0.55], [0.28, -0.78]], ink); poly([[-0.28, -0.78], [0, 0.1], [0.28, -0.78]], acc); line([[0, 0.1], [0, 0.8]], acc, 0.03); box(0.2, -0.2, 0.18, 0.05, acc) },
    moon() { ball(0, 0, 0.8, ink); ball(0.32, -0.16, 0.66, '#1c2358'); for (const [q, w] of [[0.35, -0.5], [0.72, -0.05], [0.2, 0.05]]) ball(q, w, 0.05, ink); poly([[-0.05, 0.75], [0.85, 0.75], [0.75, 0.42], [0.05, 0.42]], acc); box(-0.15, 0.36, 1.1, 0.08, ink) },
    mic() { ball(0, -0.42, 0.36, ink); box(-0.36, -0.42, 0.72, 0.32, ink); ball(0, -0.1, 0.36, ink); for (let k = 0; k < 4; k++) box(-0.32, -0.6 + k * 0.15, 0.64, 0.04, acc); c.strokeStyle = acc; c.lineWidth = 0.08; c.beginPath(); c.arc(0, -0.12, 0.54, 0.1, Math.PI - 0.1); c.stroke(); line([[0, 0.42], [0, 0.78]], acc, 0.08); line([[-0.3, 0.8], [0.3, 0.8]], acc, 0.1) },
    tower() { for (const [q, w, s] of [[-0.75, 0.4, 0.9], [-0.28, 0.5, 1.6], [0.3, 0.44, 1.15]]) { box(q, 0.8 - s, w, s, ink); for (let k = 0; k < s * 5 - 1; k++) box(q + 0.05, 0.86 - s + k * 0.2, w - 0.1, 0.07, acc) } box(-0.9, 0.8, 1.8, 0.05, acc) },
    mask() { poly([[-0.92, -0.35], [0, -0.12], [0.92, -0.35], [0.7, 0.3], [0.25, 0.32], [0, 0.08], [-0.25, 0.32], [-0.7, 0.3]], ink); for (const s of [-1, 1]) { c.save(); c.translate(s * 0.45, 0.02); c.rotate(s * -0.2); c.scale(1, 0.55); ball(0, 0, 0.2, acc); c.restore() } for (let k = 0; k < 7; k++) { const q = -Math.PI / 2 + (k - 3) * 0.24; line([[Math.cos(q) * 0.25, Math.sin(q) * 0.25], [Math.cos(q) * 0.92, Math.sin(q) * 0.92]], ['#38e8ff', '#ffe14f', '#7dff8a'][k % 3], 0.13) } },
    tree() { for (let k = 0; k < 3; k++) poly([[0, -0.9 + k * 0.35], [-0.35 - k * 0.17, -0.25 + k * 0.38], [0.35 + k * 0.17, -0.25 + k * 0.38]], '#2fae6a'); box(-0.09, 0.5, 0.18, 0.35, '#7a4a2a'); for (const [q, w, s] of [[-0.1, -0.35, acc], [0.18, -0.1, ink], [-0.28, 0.1, '#ffd23e'], [0.1, 0.25, acc], [0.42, 0.38, ink], [-0.45, 0.42, '#38c8ff']]) ball(q, w, 0.075, s); ball(0, -0.9, 0.12, '#ffd23e') },
    shoe() { poly([[-0.85, -0.3], [-0.35, -0.38], [-0.1, -0.08], [0.6, 0.12], [0.92, 0.3], [0.92, 0.42], [-0.85, 0.42]], acc); box(-0.9, 0.42, 1.84, 0.16, ink); for (let k = 0; k < 3; k++) line([[-0.12 + k * 0.17, -0.1 + k * 0.05], [-0.26 + k * 0.17, 0.12 + k * 0.03]], '#ffffff', 0.05); for (let k = 0; k < 3; k++) line([[-1, -0.7 + k * 0.17], [-0.45 + k * 0.1, -0.7 + k * 0.17]], ink, 0.05) },
    burst() { for (const [q, w, s, col] of [[-0.25, -0.2, 0.68, acc], [0.45, 0.25, 0.45, ink], [0.4, -0.6, 0.3, '#38e8ff']]) for (let k = 0; k < 14; k++) { const f = k / 14 * TAU; line([[q + Math.cos(f) * s * 0.3, w + Math.sin(f) * s * 0.3], [q + Math.cos(f) * s, w + Math.sin(f) * s]], col, 0.045); ball(q + Math.cos(f) * s, w + Math.sin(f) * s, 0.04, '#ffffff') } },
    face() { box(-0.9, -0.9, 1.8, 1.8, acc); ball(0, -0.2, 0.42, '#d9a07a'); poly([[-0.45, -0.25], [-0.4, -0.62], [0.1, -0.72], [0.46, -0.45], [0.42, -0.2], [0.25, -0.42], [-0.25, -0.42]], '#3a2418'); poly([[-0.8, 0.9], [-0.55, 0.4], [0, 0.22], [0.55, 0.4], [0.8, 0.9]], ink); poly([[-0.14, 0.26], [0.14, 0.26], [0.06, 0.9], [-0.06, 0.9]], '#ffffff'); c.strokeStyle = '#5a2a1a'; c.lineWidth = 0.04; c.beginPath(); c.arc(0, -0.12, 0.17, 0.3, Math.PI - 0.3); c.stroke(); ball(-0.14, -0.26, 0.04, '#20140f'); ball(0.14, -0.26, 0.04, '#20140f') },
    bridge() { ball(0, -0.35, 0.45, acc); box(-0.95, 0.25, 1.9, 0.1, ink); for (const s of [-0.5, 0.5]) box(s - 0.05, -0.55, 0.1, 1.2, ink); c.strokeStyle = ink; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.95, 0.1); c.quadraticCurveTo(-0.6, -0.4, -0.5, -0.5); c.quadraticCurveTo(0, 0.45, 0.5, -0.5); c.quadraticCurveTo(0.6, -0.4, 0.95, 0.1); c.stroke(); for (let k = 0; k < 3; k++) line([[-0.9, 0.55 + k * 0.14], [0.9, 0.55 + k * 0.14]], '#5cc4f2', 0.05) },
    box() { box(-0.6, -0.1, 1.2, 0.85, ink); box(-0.3, -0.16, 0.6, 0.08, '#ffffff'); c.save(); c.rotate(-0.12); box(-0.2, -0.85, 0.46, 0.68, '#ffffff'); line([[-0.1, -0.5], [0.0, -0.38], [0.17, -0.68]], acc, 0.08); c.restore(); line([[-0.3, 0.35], [-0.08, 0.52], [0.32, 0.12]], acc, 0.1) },
    stage() { for (let k = 0; k < 4; k++) { c.globalAlpha = 0.5; poly([[-0.6 + k * 0.4, -0.85], [-0.95 + k * 0.55, 0.45], [-0.55 + k * 0.55, 0.45]], k % 2 ? acc : ink) } c.globalAlpha = 1; box(-0.95, 0.42, 1.9, 0.14, ink); for (let k = 0; k < 8; k++) { ball(-0.84 + k * 0.24, 0.72, 0.1, '#0a0618'); line([[-0.84 + k * 0.24, 0.72], [-0.9 + k * 0.26, 0.5]], '#0a0618', 0.05) } box(-0.95, -0.92, 1.9, 0.08, ink) },
    spiral() { c.strokeStyle = ink; c.lineWidth = 0.16; for (const s of [0, Math.PI]) { c.beginPath(); for (let k = 0; k <= 20; k++) { const q = s + k * 0.2, w = 0.14 + k * 0.04; c.lineTo(Math.cos(q) * w, Math.sin(q) * w) } c.stroke() } ball(0, 0, 0.17, acc) },
  }
  D[pic]?.()
  c.restore()
}
