// The city breathes: smoke and steam from kitchens, street lids, food carts and road works, leaves out of the palms, sand
// and spray on the shore, dust in the low sun, embers over fires, drips after rain and sheets of mist in a storm. Places
// come from what the city already knows (doors, lanes, palms, stands, works, fires), never from a list of its own.
// Every machine shows its own; nothing here is told to others.
import * as THREE from 'three'
import { SURF } from '../../world/World.js'
import { KIND } from './kinds.js'

const R = Math.random, TAU = Math.PI * 2
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4()
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
const open = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
const LOOSE = (s) => s === SURF.grass || s === SURF.sand || s === SURF.dirt

// kitchens by kind of house: hours, how much
const KITCHEN = { diner: [6, 1, 1], cafe: [7, 20, 0.6], bar: [17, 3, 0.7], hotel: [6, 23, 1.2], nightclub: [20, 5, 0.8], mall: [9, 21, 1.2], hospital: [0, 24, 0.7] }
const NEAR = 26 // fixed sources that work at the same time

export class Ambience {
  constructor(game, P) {
    this.game = game; this.P = P
    this.fixed = []; this.near = []; this.eaves = []; this.on = false
    this.t = 0; this.due = {}; this.pick = 0
    P.effects?.add?.('ambience', { level: 0, cost: 0.25 })
  }

  start() { this.on = true; this.fixed = []; this.near = []; this.eaves = []; this.step = 0; this.t = 0; this.due = { leaf: 0, litter: 0, sand: 0, sea: 0, mote: 0, mist: 0 } }
  stop() { this.on = false; this.fixed = []; this.near = []; this.eaves = [] }

  // one kind of source a frame, once the data is there
  _gather() {
    const g = this.game, nav = g.nav
    if (this.step === 0) {
      const l = g.places?.doors
      if (!l) return
      for (const p of l) {
        const k = KITCHEN[p.type]
        if (!k) continue
        // the vent stands on the roof a few steps behind the door
        const [x, y, z, yaw] = p.at
        let best = null
        for (const s of [-1, 1]) for (const d of [4, 7, 10]) { const vx = x + Math.sin(yaw) * d * s, vz = z + Math.cos(yaw) * d * s, h = nav.heightAt(vx, vz); if (h !== null && h > y + 2.4 && (!best || h < best.y)) best = { x: vx, y: h, z: vz } }
        if (best) this.fixed.push({ kind: 'vent', x: best.x, y: best.y + 0.5, z: best.z, a: k[0], b: k[1], k: k[2], reach: 130, due: R() })
      }
    } else if (this.step === 1) {
      const roads = g.roads
      if (!roads?.lanes) return
      const o = {}
      for (const l of roads.lanes) {
        if (l.turn || !(l.length > 40) || hash(l.id) > 0.34) continue
        roads.pointAt(l, l.length * (0.25 + hash(l.id + 0.5) * 0.5), o)
        const h = nav.heightAt(o.x, o.z)
        if (h === null || Math.abs(h - o.y) > 0.5) continue // on a bridge or under one
        this.fixed.push({ kind: 'lid', x: o.x, y: o.y + 0.03, z: o.z, k: 0.6 + hash(l.id + 0.9) * 0.6, reach: 75, due: R() })
      }
    } else if (this.step === 2) {
      const l = g.adverts?.data?.palms
      if (!l) return
      for (const [x, y, z, h, , lx, lz] of l) this.fixed.push({ kind: 'palm', x: x + lx, y: y + h, z: z + lz, k: 1, reach: 48, due: R() })
    }
    this.step++
  }

  // what is close enough to matter, looked at in slices
  _near() {
    const e = this.P.eye, l = this.fixed, n = l.length
    if (!n) return
    for (let i = 0, end = Math.min(n, 260); i < end; i++) {
      const s = l[this.pick = (this.pick + 1) % n], d2 = (s.x - e.x) ** 2 + (s.z - e.z) ** 2
      if (!s.live && d2 < s.reach * s.reach && this.near.length < NEAR * (s.kind === 'palm' ? 0.6 : 1)) { s.live = true; this.near.push(s) }
    }
    for (let i = this.near.length - 1; i >= 0; i--) { const s = this.near[i]; if (!((s.x - e.x) ** 2 + (s.z - e.z) ** 2 < (s.reach * 1.1) ** 2)) { s.live = false; this.near.splice(i, 1) } }
  }

  // how many of something are due this frame
  _due(name, rate, dt) { const n = this.due[name] = Math.min(8, (this.due[name] || 0) + rate * dt); if (n < 1) return 0; const k = Math.floor(n); this.due[name] -= k; return k }

  update(dt) {
    const g = this.game, P = this.P
    if (!this.on || !P.on || !P.has('ambience') || dt <= 0) return
    if (this.step < 3) this._gather()
    const inside = !!g.interiors?.current, sky = g.sky, wx = g.weather, wind = Math.hypot(P.wx, P.wz), h = sky.hour, e = P.eye, A = P.amount
    if ((this.t -= dt) <= 0) { this.t = 0.2; this._near() }
    this._fires(dt)
    if (inside) { this._motes(dt, sky, true); return }
    const rain = wx?.rain || 0, wet = wx?.wetness || 0
    for (const s of this.near) {
      if (s.kind === 'palm') {
        if (wind < 4) continue
        s.due += dt * Math.min(3, (wind - 3) * 0.075) * P.worth(s.x, s.y, s.z, s.reach) * A
        if (s.due < 1) continue
        s.due = 0
        P.tint([0x7d8a3c, 0x9a8c4a, 0x6b7a35, 0xa58a50][(R() * 4) | 0])
        P.put(KIND.leaf, s.x + (R() - 0.5) * 2.4, s.y - R() * 0.8, s.z + (R() - 0.5) * 2.4, P.wx * 0.4, 0.3, P.wz * 0.4, 5 + R() * 3, 0.14 + R() * 0.12, 0, 1.9, 1.5, 1, P.ground(s.x, s.y - 1, s.z), 0)
        continue
      }
      const w = P.worth(s.x, s.y, s.z, s.reach)
      if (!w) continue
      if (s.kind === 'vent') {
        if (!open(h, s.a, s.b)) continue
        s.due += dt * (7 + Math.min(12, wind)) * s.k * w * A
        if (s.due < 1) continue
        s.due -= 1
        P.emit('steam', _p.set(s.x, s.y, s.z), { up: 1.5, speed: 0.25, box: 0.35, size: 0.8, grow: 1.1, life: 4.5, weight: -0.22, color: 0xdedcd8, alpha: 0.5 - Math.min(0.2, wind * 0.02), rank: 0, floor: -1000 })
      } else {
        // warm air out of the drains shows at night and in the wet
        const k = (sky.night > 0.4 ? 1 : 0) + Math.min(0.7, wet) - rain * 0.4
        if (k < 0.3) continue
        s.due += dt * 9 * s.k * k * w * A
        if (s.due < 1) continue
        s.due -= 1
        P.emit('steam', _p.set(s.x, s.y, s.z), { up: 0.9, speed: 0.2, box: 0.5, size: 0.55, grow: 1, life: 3.6, weight: -0.14, color: 0xe6e8ea, alpha: 0.42, rank: 0, floor: s.y - 0.05 })
      }
    }
    this._work(dt, h)
    this._funnel(dt)
    if (P.hazy) this._mirage(dt, sky.atmo.uHeat.value)
    this._motes(dt, sky, false)
    if (wind > 5) this._blown(dt, wind, wet, A)
    if (wind > 9 || rain > 0.8) this._shore(dt, wind, A)
    if (rain > 0.45) this._mist(dt, rain, wind, A)
    else if (wet > 0.3 && rain < 0.35) this._drips(dt, wet, A)
  }

  // food carts and machines at road works
  _work(dt, h) {
    const g = this.game, P = this.P
    const l = g.vendors?.shared
    if (l) for (const s of l) {
      if (!s.manned || (s.kind !== 'hotdog' && s.kind !== 'coffee')) continue
      const w = P.worth(s.x, s.y, s.z, 60)
      if (!w || R() > dt * (s.kind === 'hotdog' ? 11 : 4) * w * P.amount) continue
      P.emit(s.kind === 'hotdog' ? 'smoke' : 'steam', _p.set(s.x, s.y + 1.15, s.z), { up: 0.9, speed: 0.15, box: 0.3, size: 0.2, grow: 0.55, life: 2.4, weight: -0.25, color: s.kind === 'hotdog' ? 0xcfccc6 : 0xeef0f0, alpha: 0.4, rank: 0, floor: s.y })
    }
    const W = g.roadworks?.works?.list
    if (W && h > 6.5 && h < 18) for (const o of W.values()) {
      const n = o.noise
      if (!n) continue
      const w = P.worth(n.x, n.y, n.z, 70)
      if (!w) continue
      if (R() < dt * 8 * w * P.amount) P.emit('soot', _p.set(n.x, n.y + 0.7, n.z), { up: 1.8, speed: 0.2, size: 0.16, grow: 0.8, life: 1.9, weight: -0.25, color: 0x4b4743, alpha: 0.26, rank: 0, floor: n.y - 0.8 })
      if (o.kind !== 'cable' && R() < dt * 5 * w * P.amount) P.emit('dust', _p.set(o.x + (R() - 0.5) * 3, n.y - 0.6, o.z + (R() - 0.5) * 3), { up: 0.5, speed: 0.5, size: 0.4, grow: 1, life: 2, color: 0xb9ad98, alpha: 0.25, rank: 0, floor: n.y - 0.8 })
    }
  }

  // the ship on the horizon; it stands where its own drawing has it
  _funnel(dt) {
    const P = this.P, ship = this.game.ambientlife?.boats?.ship?.mesh
    if (!ship?.count) return
    ship.getMatrixAt(0, _m); _p.set(0, 29, -54).applyMatrix4(_m)
    if (!P.worth(_p.x, _p.y, _p.z, 2300)) return
    for (let n = this._due('funnel', 2.2 * P.amount, dt); n > 0; n--) P.emit('soot', _p, { up: 3, speed: 0.6, box: 1, size: 3.4, grow: 2.6, life: 13, weight: -0.12, color: 0x5a5652, alpha: 0.5, rank: 0, floor: -1000 })
  }

  // The air trembles low over hot tarmac, some way ahead: seen from close to the ground only
  _mirage(dt, heat) {
    if (heat < 0.08) return
    const g = this.game, P = this.P, e = P.eye, l = Math.hypot(P.to.x, P.to.z)
    if (l < 0.5) return
    for (let n = this._due('mirage', 4 + 6 * heat, dt); n > 0; n--) {
      const d = 20 + R() * 60, s = (R() - 0.5) * d * 1.1, x = e.x + (P.to.x * d - P.to.z * s) / l, z = e.z + (P.to.z * d + P.to.x * s) / l, f = g.nav.surfAt(x, z)
      if (f !== SURF.road && f !== SURF.tarmac) continue
      const y = this._lid(x, z)
      if (e.y - y > 9 || y > e.y) continue
      P.put(KIND.mirage, x, y - 0.1, z, 0, 0, 0, 3 + R() * 2, 0.7 + d * 0.014, 0, 0, 1, (3 + d * 0.03) * (0.3 + heat), -1000, 0)
    }
  }

  // embers and shimmer over what burns, light on the smoke around it
  _fires(dt) {
    const g = this.game, P = this.P
    const l = g.combat?.fires?.list
    if (l) for (const f of l) this._embers(dt, f.pos.x, f.pos.y, f.pos.z, f.size || 1, f.heat ?? 1)
    const j = g.systems.get('jobs')?.fires?.list
    if (j) for (const f of j.values()) this._embers(dt, f.pos.x, f.pos.y, f.pos.z, 1.2, 1)
    for (const v of g.vehicles.list) if (v.near && !v.sunk && (v.dmg.fire > 0 || (v.wrecked && v.wreckT < 18))) {
      this._embers(dt, v.pos.x, v.pos.y + 0.9, v.pos.z, 1.1, 1)
      const w = P.worth(v.pos.x, v.pos.y, v.pos.z, 90)
      if (v.wrecked && w && R() < dt * 26 * w * P.amount) P.emit('flame', _p.set(v.pos.x, v.pos.y + 0.55, v.pos.z), { up: 1.6, speed: 0.3, box: 1.3, tall: 0.3, size: 0.9, grow: 0.4, life: 0.7, weight: -1, alpha: Math.min(1, (18 - v.wreckT) / 6), rank: 1, floor: -1000 })
    }
  }
  _embers(dt, x, y, z, size, heat) {
    const P = this.P, w = P.worth(x, y, z, 80)
    if (!w || !(heat > 0.1)) return
    if (R() < dt * 9 * size * heat * w * P.amount) P.emit('ember', _p.set(x, y + 0.5, z), { up: 2.4, speed: 0.8, box: size, size: 0.035, life: 2.4, weight: -0.5, color: 0xff8630, gain: 5, rank: 1, floor: -1000 })
    if (P.hazy && R() < dt * 2.6 * w) P.emit('hot', _p.set(x, y + 1.1, z), { up: 1.5, speed: 0.2, box: size * 0.7, size: 2 * size, grow: 0.5, life: 1.7, weight: -0.5, alpha: 8 * heat, rank: 1, floor: -1000 })
    P.shine(x, y + 1, z, (2 + R() * 1.2) * size * heat)
  }

  // specks that light up where the sun stands low or falls into a room
  _motes(dt, sky, inside) {
    const P = this.P, low = inside ? 0.3 * (1 - sky.night) : Math.max(0, 1 - Math.abs(sky.sunDir.y - 0.3) / 0.28) * (1 - sky.night) * (1 - sky.wx.dark)
    if (low < 0.05) return
    let n = this._due('mote', (inside ? 9 : 16) * low * P.amount, dt)
    const e = P.eye
    for (; n > 0; n--) {
      const r = 1.5 + R() * 7
      _p.copy(P.to).multiplyScalar(r); _p.x += e.x + (R() - 0.5) * r * 1.6; _p.y += e.y + (R() - 0.5) * r * 0.8; _p.z += e.z + (R() - 0.5) * r * 1.6
      if (!inside && this._lid(_p.x, _p.z) > _p.y + 0.3) continue
      if (inside) P.tint(0xfff2dc, 0.5); else P.tint(_c.copy(sky.atmo.uSunColor.value), 0.35)
      P.put(KIND.mote, _p.x, _p.y, _p.z, (R() - 0.5) * 0.1, 0.03, (R() - 0.5) * 0.1, 3.5 + R() * 3, 0.012 + R() * 0.012, 0, 0, 1, 0.8 * low, -1000, 0)
    }
  }
  // on the side the camera looks at
  _ahead(x, z) { const P = this.P, e = P.eye; return (x - e.x) * P.to.x + (z - e.z) * P.to.z > -5 }
  _lid(x, z) { const h = this.game.nav.heightAt(x, z); return h === null ? 0 : h + 0.06 }

  // dry leaves and paper over the street, sand over the beach
  _blown(dt, wind, wet, A) {
    const g = this.game, P = this.P, e = P.eye, k = Math.min(1.6, (wind - 5) / 8)
    if (e.y > 60) return
    let n = this._due('sand', 90 * k * (1 - wet * 0.8) * A, dt)
    for (; n > 0; n--) {
      const a = R() * TAU, d = 5 + Math.sqrt(R()) * 38, x = e.x + Math.sin(a) * d - P.wx * 0.7, z = e.z + Math.cos(a) * d - P.wz * 0.7, s = g.nav.surfAt(x, z)
      if ((s !== SURF.sand && s !== SURF.dirt) || !this._ahead(x + P.wx, z + P.wz)) continue
      const y = this._lid(x, z)
      if (y < 0.12) continue
      // along the slope: where it will be after 1.2 seconds, and how fast it must sink or climb to get there
      const far = Math.max(0.1, this._lid(x + P.wx, z + P.wz))
      if (Math.abs(far - y) > 4) continue
      P.tint(s === SURF.sand ? 0xf4e8c6 : 0xb0946f)
      P.put(KIND.dust, x, y + 0.3 + R() * 0.4, z, P.wx * 0.9, (far - y) * 1.57, P.wz * 0.9, 1.2 + R() * 0.8, 0.7, 1.3, 0.05, 1.2, 0.2 + 0.24 * k, Math.min(y, far) - 0.03, 0)
    }
    n = this._due('litter', 2.2 * k * (1 - wet * 0.8) * A, dt)
    for (; n > 0; n--) {
      const a = R() * TAU, d = 4 + R() * 24, x = e.x + Math.sin(a) * d - P.wx, z = e.z + Math.cos(a) * d - P.wz, s = g.nav.surfAt(x, z), y = this._lid(x, z)
      if (!this._ahead(x + P.wx, z + P.wz) || y < 0.12 || s === 255 || s === SURF.sand || y > e.y + 1) continue
      P.tint([0x8f8247, 0x7a6a3a, 0xa9853f, 0xd9d4c4][(R() * 4) | 0])
      P.put(KIND.leaf, x, y + 0.15, z, P.wx * 0.7, 0.8 + R() * 1.4, P.wz * 0.7, 3 + R() * 2, 0.09 + R() * 0.06, 0, 1.6, 1.1, 1, y, 0)
    }
  }

  // waves that break: where water meets land around the player
  _shore(dt, wind, A) {
    const g = this.game, P = this.P, e = P.eye, k = Math.min(1.5, wind / 14)
    let n = this._due('sea', 80 * k * A, dt)
    for (; n > 0; n--) {
      const a = R() * TAU, d = 6 + R() * 62; let x = e.x + Math.sin(a) * d, z = e.z + Math.cos(a) * d
      if (!this._ahead(x, z) || !P.sea(x, z)) continue
      // walk from the water towards the player until land comes
      const l = Math.hypot(e.x - x, e.z - z) || 1, ux = (e.x - x) / l * 2, uz = (e.z - z) / l * 2
      let hit = false
      for (let i = 0; i < 5; i++) { x += ux; z += uz; if (!P.sea(x, z)) { hit = true; break } }
      if (!hit || !P.worth(x, 1, z, 80)) continue
      _p.set(x - ux * 0.6, 0.15, z - uz * 0.6); _d.set(ux * 0.4 + P.wx * 0.05, 1, uz * 0.4 + P.wz * 0.05)
      const wall = this._lid(x, z) > 1.4 ? 1.7 : 1
      P.emit('spray', _p, { n: 3, dir: _d, spread: 0.35, speed: 3.2 * wall * k, box: 1.4, tall: 0.1, size: 0.8, grow: 1.6, life: 1.1, weight: 6, color: 0xe2ecee, alpha: 0.42, rank: 0, floor: 0 })
      P.emit('steam', _p, { up: 1, speed: 0.4, size: 1.4, grow: 1.8, life: 2.4, weight: 0, color: 0xd5e0e3, alpha: 0.12, rank: 0, floor: 0 })
    }
  }

  // sheets of fine water that the wind drives across the street
  _mist(dt, rain, wind, A) {
    const P = this.P, e = P.eye
    if (P.lean) return
    let n = this._due('mist', (rain - 0.4) * 10 * A, dt)
    for (; n > 0; n--) {
      const a = R() * TAU, d = 15 + R() * 28, x = e.x + Math.sin(a) * d - P.wx * 1.2, z = e.z + Math.cos(a) * d - P.wz * 1.2, y = this._lid(x, z)
      if (y > e.y + 4 || !this._ahead(x + P.wx, z + P.wz)) continue
      P.tint(0xc4ced4)
      P.put(KIND.veil, x, Math.max(y, 0) + 1.5 + R() * 2, z, P.wx * 0.9, -0.4, P.wz * 0.9, 2.6 + R() * 1.4, 6 + R() * 4, 0.6, 0, 0.6, 0.12 + 0.16 * rain, Math.max(y, 0), 0)
    }
  }

  // after the rain water still falls from awnings and roof edges, from the same places over and over
  _drips(dt, wet, A) {
    const P = this.P, e = P.eye, nav = this.game.nav, l = this.eaves
    for (let i = 0; i < 8 && l.length < 36; i++) {
      const a = R() * TAU, d = 2 + R() * 15, x = e.x + Math.sin(a) * d, z = e.z + Math.cos(a) * d, top = nav.heightAt(x, z)
      if (top === null || top > e.y + 7) continue
      const o = R() < 0.5 ? 2 : -2, bx = R() < 0.5 ? o : 0, bz = bx ? 0 : o, low = nav.heightAt(x + bx, z + bz)
      if (low === null || top - low < 2.2 || top - low > 8) continue
      l.push({ x: x + bx * 0.55, z: z + bz * 0.55, top: top - 0.1, low, due: R(), k: 0.5 + R() })
    }
    for (let i = l.length - 1; i >= 0; i--) {
      const s = l[i]
      if (!((s.x - e.x) ** 2 + (s.z - e.z) ** 2 < 400)) { l[i] = l[l.length - 1]; l.pop(); continue }
      if (!this._ahead(s.x, s.z) || (s.due += dt * 2.2 * s.k * wet * A) < 1) continue
      s.due = R() * 0.4
      P.tint(0xd6e2e8)
      P.put(KIND.drop, s.x, s.top, s.z, 0, 0, 0, 1.6, 0.03, 0, 9.8, 0.05, 0.9, s.low, 0)
      P.put(KIND.crown, s.x, s.low + 0.01, s.z, 0, 0, 0, 0.18, 0.07, 0.3, 0, 1, 0.5, s.low - 0.02, 0, Math.sqrt((s.top - s.low) / 4.9))
    }
  }
}
