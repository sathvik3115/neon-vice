// One picture holds the wire fence and every board of sites and road works, so all of them share a material.
import * as THREE from 'three'
import { FIRMS } from './data.js'

const W = 1024, H = 1536, C = 256
// cell: [column, row, columns wide]
export const CELL = {
  mesh: [0, 0, 1], danger: [1, 0, 1], hat: [2, 0, 1], keepout: [3, 0, 1],
  firm0: [0, 1, 2], firm1: [2, 1, 2], firm2: [0, 2, 2], firm3: [2, 2, 2], firm4: [0, 3, 2], firm5: [2, 3, 2],
  men: [0, 4, 1], merge: [1, 4, 1], arrow: [2, 4, 1], stripes: [3, 4, 1],
  flagger: [0, 5, 1], onelane: [1, 5, 1], stop: [2, 5, 1], slow: [3, 5, 1],
}

function wrapText(c, text, x, y, w, size, font, lines = 2) {
  let s = size
  for (;;) {
    c.font = `${font} ${s}px Arial, sans-serif`
    const out = []; let l = ''
    for (const word of text.split(' ')) { const t = l ? l + ' ' + word : word; if (c.measureText(t).width > w && l) { out.push(l); l = word } else l = t }
    out.push(l)
    if ((out.length <= lines && out.every(t => c.measureText(t).width <= w)) || s < 12) { out.forEach((t, i) => c.fillText(t, x, y + (i - (out.length - 1) / 2) * s * 1.04)); return }
    s -= 2
  }
}

function draw(c) {
  const at = (cell, fn) => { const [x, y, n] = CELL[cell]; c.save(); c.beginPath(); c.rect(x * C, y * C, n * C, C); c.clip(); c.translate(x * C, y * C); c.textAlign = 'center'; c.textBaseline = 'middle'; fn(n * C, C); c.restore() }
  at('mesh', () => {
    c.strokeStyle = 'rgba(168,176,182,.95)'; c.lineWidth = 3.4
    for (let i = -C; i < C * 2; i += 21.33) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + C, C); c.moveTo(i, 0); c.lineTo(i - C, C); c.stroke() }
    c.fillStyle = '#9aa2a8'; c.fillRect(0, 0, C, 8); c.fillRect(0, C - 8, C, 8)
  })
  const board = (bg, fg, big, small) => (w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20)
    c.fillStyle = fg; wrapText(c, big, w / 2, h * 0.4, w * 0.82, 76, '900'); wrapText(c, small, w / 2, h * 0.78, w * 0.82, 30, '700')
  }
  at('danger', board('#d8232a', '#fffaf0', 'DANGER', 'Building site, keep out'))
  at('keepout', board('#ffcf28', '#17181b', 'KEEP OUT', 'Trespassers walk home'))
  at('hat', (w, h) => {
    c.fillStyle = '#1f62ad'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20)
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, 112, 52, Math.PI, 0); c.fill(); c.fillRect(w / 2 - 70, 110, 140, 13); c.beginPath(); c.arc(w / 2, 128, 34, 0, Math.PI); c.fill()
    wrapText(c, 'Hard hats on', w / 2, 204, 210, 32, '700', 1)
  })
  FIRMS.forEach((f, i) => at('firm' + i, (w, h) => {
    c.fillStyle = f.b; c.fillRect(0, 0, w, h); c.fillStyle = f.a; c.fillRect(0, 0, w, h * 0.62)
    c.fillStyle = f.b; wrapText(c, f.name, w / 2, 70, w * 0.9, 74, '900', 1); wrapText(c, f.sub, w / 2, 128, w * 0.8, 32, '700', 1)
    c.fillStyle = f.a === '#e9e2d0' ? f.b : f.a; if (f.a === '#e9e2d0') { c.fillStyle = f.a; c.fillRect(0, h * 0.62, w, h); c.fillStyle = f.b }
    if (f.a === '#f2b51c') c.fillStyle = '#f2b51c'
    wrapText(c, f.job, w / 2, 206, w * 0.88, 38, '700', 1)
  }))
  const diamond = (fn) => (w, h) => {
    c.translate(w / 2, h / 2); c.rotate(Math.PI / 4); c.fillStyle = '#ff8f1f'; c.fillRect(-88, -88, 176, 176); c.strokeStyle = '#17181b'; c.lineWidth = 6; c.strokeRect(-79, -79, 158, 158); c.rotate(-Math.PI / 4)
    c.fillStyle = c.strokeStyle = '#17181b'; c.lineCap = 'round'; fn()
  }
  at('men', diamond(() => {
    c.beginPath(); c.arc(-8, -62, 13, 0, 7); c.fill()
    c.lineWidth = 17; c.beginPath(); c.moveTo(-6, -40); c.lineTo(-22, 2); c.lineTo(-44, 44); c.moveTo(-22, 2); c.lineTo(8, 14); c.lineTo(4, 46); c.stroke()
    c.lineWidth = 9; c.beginPath(); c.moveTo(-6, -36); c.lineTo(22, -12); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(4, -34); c.lineTo(44, 34); c.stroke()
    c.beginPath(); c.moveTo(24, 50); c.lineTo(48, 24); c.lineTo(76, 50); c.fill()
  }))
  at('merge', diamond(() => { c.lineWidth = 12; c.beginPath(); c.moveTo(-26, 64); c.lineTo(-26, -58); c.moveTo(34, 64); c.lineTo(34, 24); c.lineTo(4, -14); c.lineTo(4, -58); c.stroke() }))
  at('flagger', diamond(() => { c.beginPath(); c.arc(-14, -56, 13, 0, 7); c.fill(); c.lineWidth = 19; c.beginPath(); c.moveTo(-14, -34); c.lineTo(-14, 10); c.stroke(); c.lineWidth = 12; c.beginPath(); c.moveTo(-14, 10); c.lineTo(-26, 58); c.moveTo(-14, 10); c.lineTo(0, 58); c.moveTo(-14, -30); c.lineTo(26, -20); c.stroke(); c.fillRect(24, -58, 40, 34) }))
  at('onelane', diamond(() => { wrapText(c, 'ONE LANE ROAD', 0, 0, 120, 40, '900', 3) }))
  at('arrow', (w, h) => { c.fillStyle = '#17181b'; c.fillRect(0, 40, w, 176); c.fillStyle = '#ffc21f'; c.beginPath(); c.moveTo(18, 128); c.lineTo(96, 60); c.lineTo(96, 104); c.lineTo(238, 104); c.lineTo(238, 152); c.lineTo(96, 152); c.lineTo(96, 196); c.fill() })
  at('stripes', (w, h) => { c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4461f'; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(i * 85, h); c.lineTo(i * 85 + 42, h); c.lineTo(i * 85 + 128, 0); c.lineTo(i * 85 + 86, 0); c.fill() } })
  const round = (bg, text) => (w, h) => { c.fillStyle = bg; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; c.lineTo(w / 2 + Math.cos(a) * 124, h / 2 + Math.sin(a) * 124) } c.fill(); c.fillStyle = '#fff'; wrapText(c, text, w / 2, h / 2 + 4, 200, 78, '900', 1) }
  at('stop', round('#d8232a', 'STOP'))
  at('slow', round('#e07a10', 'SLOW'))
}

let mat = null
export function signMaterial(low = false) {
  if (mat) return mat
  const k = low ? 0.5 : 1, c = document.createElement('canvas'); c.width = W * k; c.height = H * k
  const x = c.getContext('2d'); x.scale(k, k); draw(x)
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
  mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0 })
  return mat
}

// Flat boards, collected and merged. x, y, z is the middle, yaw the way the picture faces, tilt leans it back.
export class Boards {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = [] }
  add(cell, w, h, x, y, z, yaw = 0, { both = false, part = [0, 1], roll = 0 } = {}) {
    const [cx, cy, n] = CELL[cell], s = Math.sin(yaw), c = Math.cos(yaw), e = 1.5
    const u0 = (cx * C + e + part[0] * (n * C - 2 * e)) / W, u1 = (cx * C + e + part[1] * (n * C - 2 * e)) / W, v1 = 1 - (cy * C + e) / H, v0 = 1 - ((cy + 1) * C - e) / H, r = Math.sin(roll), q = Math.cos(roll)
    for (const side of both ? [1, -1] : [1]) {
      const b = this.p.length / 3
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const a = i * w / 2 * q - j * h / 2 * r, d = i * w / 2 * r + j * h / 2 * q
        this.p.push(x + a * c, y + d, z - a * s); this.n.push(s * side, 0, c * side); this.u.push(i < 0 ? u0 : u1, j < 0 ? v0 : v1)
      }
      this.i.push(...(side > 0 ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2]))
    }
    return this
  }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i)
    g.computeBoundingSphere()
    return g
  }
}
