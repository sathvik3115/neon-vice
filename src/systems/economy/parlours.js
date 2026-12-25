// Barbers and tattoo parlours. Two stand in front of closed units of each mall, the others have a front of their own on a
// wall in the street. One mesh each, drawn only near the player; the menu itself is Shops.parlour.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { t } from '../../ui/i18n.js'
import { WORLD_FX } from '../../world/World.js'

// cell: spot in the mall, [x, y, z, yaw] of the middle of the front; at: the same in the world
const SPOTS = [
  { id: 'barber-1', kind: 'barber', name: 'Clipper Cove', place: 'mall-1', cell: [7.7, 0, 25, -Math.PI / 2] },
  { id: 'tattoo-1', kind: 'tattoo', name: 'Needle & Tide', place: 'mall-1', cell: [7.7, 5, 15, -Math.PI / 2] },
  { id: 'barber-2', kind: 'barber', name: 'The Close Shave', place: 'mallSmall-1', cell: [4.7, 4.6, 12, -Math.PI / 2] },
  { id: 'tattoo-2', kind: 'tattoo', name: 'Black Palm Ink', place: 'mallSmall-1', cell: [-4.7, 4.6, 4, Math.PI / 2] },
  // walls measured with rays: flat over 5.4 by 3.8 m, level pavement in front
  { id: 'barber-3', kind: 'barber', name: 'Crown & Comb', at: [-771.11, 8.11, 608.31, -1.571] },
  { id: 'barber-4', kind: 'barber', name: 'Hair by Dorian', at: [-460.29, 4.32, -96.45, 3.113] },
  { id: 'tattoo-3', kind: 'tattoo', name: 'Midnight Needle', at: [-117.83, 4.25, -937.13, 1.174] },
  { id: 'tattoo-4', kind: 'tattoo', name: "Rosa's Ink", at: [-544.89, 4.23, 306.68, 1.676] },
]
const W = 5.2, H = 2.9, SEE = 90
const PX = 1024, PY = 1024, WIN = 571   // the picture: window on top, then the board, stripes and plain colours
const LOOK = {
  barber: { wall: '#e9f4f1', wall2: '#bfe0da', floor: ['#f4efe6', '#2f3a4a'], ink: '#fff6e6', board: '#a3182c', frame: '#f6efe2', stripes: ['#f7f7f5', '#d81f3a', '#f7f7f5', '#2456c9'] },
  tattoo: { wall: '#2b1d3f', wall2: '#4a2560', floor: ['#5a2f58', '#22152f'], ink: '#ffd0ec', board: '#17112b', frame: '#251a3a', stripes: ['#ff3d9a', '#251a3a', '#19d3ff', '#251a3a'] },
}

function paint(kind, name) {
  const cv = document.createElement('canvas'); cv.width = PX; cv.height = PY
  const c = cv.getContext('2d'), L = LOOK[kind], R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h) }, poly = (col, ...p) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); c.fill() }
  const disc = (col, x, y, r, ry = r) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.fill() }
  // the room behind the glass
  const g = c.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, L.wall2); g.addColorStop(1, L.wall); R(g, 0, 0, PX, WIN)
  poly(L.wall2, 0, 0, 150, 70, 150, 380, 0, WIN); poly(L.wall2, PX, 0, PX - 150, 70, PX - 150, 380, PX, WIN); poly('#fffaf0', 0, 0, PX, 0, PX - 150, 70, 150, 70)
  for (let j = 0; j < 6; j++) for (let i = -9; i < 9; i++) { const y0 = 380 + 191 * (j / 6) ** 1.4, y1 = 380 + 191 * ((j + 1) / 6) ** 1.4, k0 = 1 + (y0 - 380) / 191 * 0.9, k1 = 1 + (y1 - 380) / 191 * 0.9, q = 82; poly(L.floor[(i + j) & 1], 512 + i * q * k0, y0, 512 + (i + 1) * q * k0, y0, 512 + (i + 1) * q * k1, y1, 512 + i * q * k1, y1) }
  if (kind === 'barber') {
    for (const x of [250, 512, 774]) {
      R('#c98a4a', x - 74, 116, 148, 172); const m = c.createLinearGradient(x - 60, 120, x + 60, 280); m.addColorStop(0, '#dff4ff'); m.addColorStop(0.5, '#a9cfe0'); m.addColorStop(1, '#e8f7ff'); R(m, x - 64, 126, 128, 152)
      R('#8a5a34', x - 96, 300, 192, 14); for (let i = 0; i < 5; i++) R(['#d81f3a', '#18b8b4', '#ffc21f', '#2456c9', '#f7f7f5'][i], x - 70 + i * 30, 276, 13, 24)
      R('#9aa0a8', x - 9, 432, 18, 54); disc('#80868e', x, 490, 46, 10); R('#b01c30', x - 50, 402, 100, 34); R('#d4283e', x - 44, 318, 88, 92); R('#e8485c', x - 26, 296, 52, 26); R('#c9ced4', x - 62, 380, 14, 30); R('#c9ced4', x + 48, 380, 14, 30); R('#9aa0a8', x - 36, 474, 72, 10)
    }
  } else {
    // drawings on the wall, a bench, a lamp, a neon star
    const F = ['#ff5aa8', '#ffd34a', '#39d5ff', '#7dffb0', '#ff8a4a']
    for (let i = 0; i < 12; i++) {
      const x = 196 + (i % 6) * 112 + (i > 5 ? 20 : 0), y = i > 5 ? 226 : 104, k = i * 7 % 5
      R('#f3ead8', x, y, 74, 96); c.strokeStyle = c.fillStyle = '#241a30'; c.lineWidth = 5; c.save(); c.translate(x + 37, y + 48)
      if (k === 0) { c.beginPath(); c.arc(0, 0, 20, Math.PI, 0); c.fill(); for (let q = 0; q < 4; q++) c.fillRect(-28 + q * 3, 5 + q * 8, 56 - q * 6, 4) } else if (k === 1) { c.beginPath(); for (let q = 0; q < 10; q++) { const r = q & 1 ? 11 : 28, a = q * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r) } c.fill() } else if (k === 2) { c.beginPath(); c.moveTo(4, 34); c.quadraticCurveTo(-8, 6, 2, -12); c.stroke(); for (let q = 0; q < 5; q++) { c.beginPath(); c.moveTo(2, -12); const a = Math.PI + q * Math.PI / 4; c.quadraticCurveTo(2 + Math.cos(a) * 18, -30 + Math.sin(a) * 6, 2 + Math.cos(a) * 32, -10 + Math.sin(a) * 14); c.stroke() } } else if (k === 3) { for (let q = 0; q < 4; q++) { c.beginPath(); for (let u = -28; u <= 28; u += 4) c.lineTo(u, -20 + q * 13 + Math.sin(u / 5) * 5); c.stroke() } } else { c.beginPath(); c.moveTo(0, 34); c.bezierCurveTo(-46, -4, -20, -38, 0, -14); c.bezierCurveTo(20, -38, 46, -4, 0, 34); c.fill() }
      c.restore(); R(F[i % 5], x, y + 90, 74, 6)
    }
    R('#111018', 372, 404, 300, 34); R('#1d1a28', 384, 384, 210, 24); poly('#1d1a28', 590, 408, 660, 330, 690, 342, 640, 412); R('#7a7f88', 420, 438, 14, 62); R('#7a7f88', 612, 438, 14, 62)
    c.strokeStyle = '#8a8f98'; c.lineWidth = 7; c.beginPath(); c.moveTo(770, 500); c.lineTo(770, 350); c.lineTo(700, 300); c.stroke(); disc('#fff2c0', 694, 306, 24, 13); const b = c.createRadialGradient(660, 370, 10, 660, 370, 170); b.addColorStop(0, 'rgba(255,240,190,.55)'); b.addColorStop(1, 'rgba(255,240,190,0)'); R(b, 480, 200, 360, 300)
    R('#c0303c', 206, 400, 92, 100); for (let q = 0; q < 3; q++) { R('#e8d0b0', 214, 410 + q * 30, 76, 22); R('#251a3a', 246, 418 + q * 30, 12, 5) }
  }
  // glass, posts and a door in the middle
  poly('rgba(255,255,255,.16)', 90, 0, 210, 0, 60, WIN, 0, WIN, 0, 330); poly('rgba(255,255,255,.12)', 770, 0, 830, 0, 660, WIN, 600, WIN)
  for (const x of [0, 392, 612, PX - 20]) R(L.frame, x, 0, 20, WIN); R(L.frame, 0, 0, PX, 16); R(L.frame, 0, WIN - 60, PX, 60); R(L.frame, 392, 300, 240, 12); R('#d8b04a', 598, 330, 9, 74)
  R('rgba(0,0,0,.14)', 0, WIN - 60, PX, 5)
  // the board
  R(L.board, 0, 576, PX, 256); c.strokeStyle = L.ink; c.lineWidth = 8; c.strokeRect(16, 592, PX - 32, 224)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = L.ink
  let px = 170; for (;;) { c.font = `${px}px Yellowtail, "Brush Script MT", cursive`; if (px < 40 || c.measureText(name).width < 900) break; px -= 6 }
  if (kind === 'tattoo') { c.shadowColor = '#ff3d9a'; c.shadowBlur = 34 }
  c.fillText(name, 512, 706); c.shadowBlur = 0
  // slanted stripes that repeat along the pole, and a plain square for the frame
  c.save(); c.beginPath(); c.rect(0, 840, 256, 184); c.clip()
  L.stripes.forEach((s, i) => { for (let r = -1; r < 3; r++) poly(s, 0, 840 + (r * 4 + i) * 24, 256, 840 + (r * 4 + i) * 24 - 96, 256, 864 + (r * 4 + i) * 24 - 96, 0, 864 + (r * 4 + i) * 24) })
  c.restore(); R(L.frame, 300, 840, 184, 184)
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  return tex
}

// every part looks into the one picture: [x, y, w, h] in pixels
function uvs(g, [x, y, w, h]) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + u.getX(i) * w) / PX, 1 - (y + (1 - u.getY(i)) * h) / PY); return g }
function shape() {
  const plain = [340, 880, 100, 100], l = [uvs(new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0.05), [0, 0, PX, WIN]), uvs(new THREE.PlaneGeometry(3.5, 0.875).translate(0, 3.47, 0.13), [0, 576, PX, 256])]
  const box = (x0, y0, z0, x1, y1, z1) => l.push(uvs(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), plain))
  for (const s of [-1, 1]) { box(s * W / 2 - 0.07, 0, 0, s * W / 2 + 0.07, H + 0.1, 0.12); l.push(uvs(new THREE.CylinderGeometry(0.075, 0.075, 0.8, 10, 1, true).translate(s * (W / 2 - 0.02), 1.75, 0.24), [0, 848, 256, 168])); for (const y of [1.32, 2.15]) box(s * (W / 2 - 0.02) - 0.1, y, 0.1, s * (W / 2 - 0.02) + 0.1, y + 0.06, 0.34) }
  box(-W / 2 - 0.07, H, 0, W / 2 + 0.07, H + 0.1, 0.14); box(-1.8, 3.0, 0, 1.8, 3.94, 0.12)
  const g = mergeGeometries(l.map((q) => q.toNonIndexed())); for (const q of l) q.dispose()
  return g
}

export class Parlours {
  constructor(eco) { this.eco = eco; this.game = eco.game; this.items = []; this.on = false }

  start() { this.on = true; this.t = 0; this.spots = null }
  stop() {
    this.on = false
    for (const i of this.items) i.remove()
    this.items.length = 0
    for (const s of this.spots || []) this._hide(s)
    this.spots = null
    this.game.blipSources.delete(this.blips)
    this.geo?.dispose(); this.geo = null
  }

  _open() {
    const g = this.game, I = g.interiors
    this.spots = SPOTS.map((s) => {
      if (s.at) return { ...s, map: s.at }
      const p = I.byId.get(s.place)
      if (!p) return null
      const [x, y, z, a] = s.cell, yaw = p.at[3] + Math.PI, sn = Math.sin(yaw), c = Math.cos(yaw), side = s.kind === 'barber' ? -15 : 15
      // on the map they stand on either side of the door of the mall
      return { ...s, at: [p.at[0] + x * c + z * sn, p.cellY + y, p.at[2] - x * sn + z * c, a + yaw], map: [p.at[0] + Math.cos(p.at[3]) * side, p.at[1], p.at[2] - Math.sin(p.at[3]) * side] }
    }).filter(Boolean)
    const shut = (s) => this.eco.closed(s.place || s.id)
    for (const s of this.spots) {
      const [x, y, z, a] = s.at
      this.items.push(g.interact.add({
        pos: new THREE.Vector3(x + Math.sin(a) * 0.8, y, z + Math.cos(a) * 0.8), radius: 1.9, priority: 0.05,
        label: () => t(shut(s) ? 'eco.par.shut' : 'eco.par.use', { name: s.name }), canUse: () => !I.busy,
        onUse: () => { if (shut(s)) return g.ui.hud.notify(t('eco.shut.knock'), 'warn'); g.audio?.play('doorBuilding', { pos: g.player.pos, volume: 0.5 }); this.eco.menu.open(() => this.eco.shops.parlour(s.kind, s.name)) },
      }))
    }
    this.blips = (l) => { for (const s of this.spots || []) l.push({ x: s.map[0], z: s.map[2], kind: s.kind, label: t('eco.par.blip', { name: s.name, kind: t('eco.par.' + s.kind) }) }) }
    g.blipSources.add(this.blips)
  }

  _show(s) {
    this.geo ??= shape()
    s.mat = new THREE.MeshBasicMaterial({ map: paint(s.kind, s.name) })
    s.mesh = new THREE.Mesh(this.geo, s.mat)
    s.mesh.name = s.id
    s.mesh.position.set(s.at[0], s.at[1], s.at[2]); s.mesh.rotation.y = s.at[3]
    this.game.scene.add(s.mesh)
  }
  _hide(s) {
    if (!s.mesh) return
    this.game.scene.remove(s.mesh)
    s.mat.map.dispose(); s.mat.dispose(); s.mesh = s.mat = null
  }

  update(dt) {
    if (!this.on || (this.t -= dt) > 0) return
    this.t = 0.3
    const g = this.game, I = g.interiors, me = g.player.pos
    if (!this.spots) { if (!I?.list.length) return; this._open() }
    for (const s of this.spots) {
      const near = s.place ? I.current?.id === s.place : !I.current && (me.x - s.at[0]) ** 2 + (me.z - s.at[2]) ** 2 < SEE * SEE
      if (near && !s.mesh) this._show(s); else if (!near && s.mesh) this._hide(s)
      // lit from inside: about as bright as the wall by day, the brightest thing in the street by night
      if (s.mesh) s.mat.color.setScalar(s.place ? 0.8 : 0.72 + WORLD_FX.uNvNight.value * 0.25)
    }
  }
}
