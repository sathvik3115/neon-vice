// Boats at their moorings, helicopters on their pads and petrol stations. Positions come from public/world/places.json
// (tools/map/places.mjs). The host decides what stands where; the stations are the same on every machine.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { allVehiclesReady } from '../../vehicles/CarModels.js'
import { t } from '../../ui/i18n.js'

const hash = (n) => { let h = Math.imul(n ^ 0x51f15e35, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const NEAR = 170, AGAIN = 200
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

export class Places {
  constructor(traffic) { this.t = traffic; this.game = traffic.game; this.spots = null; this.out = new Map(); this.used = new Map(); this.colliders = [] }

  start() {
    this.out.clear(); this.used.clear()
    this.wait = 0.5; this.fill = 4; this.ready = false; this.on = true
    this.salt = Math.floor(Math.random() * 1000)
    allVehiclesReady().then(() => { this.ready = true })
    this.item = this.game.interact.add({
      pos: (o) => (this.station ? o.copy(this.game.player.pos) : null), radius: 9, inVehicle: true, hold: 1.4, priority: 0.5,
      label: () => t('veh.refuel'), canUse: (a) => !!this.station && a.seat === 0, onUse: (a) => this.fuelUp(a.vehicle, this.station, a),
    })
    this._blips = (l) => { const v = this.game.player?.vehicle, s = v && v.fuel < 0.25 && this.game.roads?.fuelStations; if (s) for (const f of s) if (f.main) l.push({ x: f.x, z: f.z, kind: 'fuel', label: t('map.kind.fuel') }) }
    this.game.blipSources.add(this._blips)
  }

  stop() {
    this.on = false
    this.item?.remove(); this.item = null; this.station = null
    this.game.blipSources.delete(this._blips)
    for (const c of this.colliders.splice(0)) this.game.world.removeCollider(c)
    for (const m of [this.mesh, this.face, this.pads]) if (m) this.game.renderer.instances.remove(m)
    this.built = false
  }

  // Fills the tank. An economy system can put a function in `game.roads.fuelStations.pay = (vehicle, share, station, actor) => boolean`.
  fuelUp(v, station, actor) {
    const g = this.game, need = 1 - v.fuel, pay = g.roads.fuelStations.pay
    if (need < 0.02 || (pay && !pay(v, need, station, actor))) return
    const got = g.vehicles.refuel(v, need)
    g.audio?.play('repair', { pos: v.pos, volume: 0.3 })
    g.ui.hud.notify(t('veh.full'), 'ok')
    g.events.emit('refuel', { vehicle: v, amount: got, station, actor })
  }

  _list() {
    const R = this.game.roads
    if (!R?.berths) return null
    const l = []
    R.berths.forEach((b, i) => l.push({ id: 'b' + i, n: i, x: b.x, y: 0, z: b.z, yaw: b.yaw, boat: true }))
    R.helipads.forEach((b, i) => l.push({ id: 'h' + i, n: 500 + i, x: b.x, y: b.y, z: b.z, yaw: hash(i) * 6.28, pad: b }))
    return l
  }

  // which model belongs here in this match, or null for an empty place
  model(s) {
    const r = hash(s.n * 7 + this.salt)
    if (s.boat) return r < 0.36 ? 'squall' : r < 0.52 ? 'skipper' : r < 0.66 ? 'rescue' : r < 0.8 ? 'inflatable' : null
    return s.pad.kind === 'army' ? 'airone' : s.pad.kind === 'airport' && r > 0.6 ? null : 'dragonfly'
  }

  update(dt) {
    const g = this.game, R = g.roads
    if (!this.on || !R?.fuelStations) return
    if (!this.built) this._build()
    if ((this.wait -= dt) > 0) return
    this.wait = 0.25
    this._pump()
    if (!g.isHost || !this.ready) return
    this.spots ||= this._list()
    if (this.fill > 0) this.fill -= 0.25
    const players = g.playerList()
    for (const [id, o] of this.out) if (!g.vehicles.byId.has(o.v.id) || Math.hypot(o.v.pos.x - o.s.x, o.v.pos.z - o.s.z) > 14) { this.out.delete(id); this.used.set(id, g.vehicles.byId.has(o.v.id) ? g.time : -1e9) }
    for (const s of this.spots) {
      if (this.out.has(s.id) || g.time - (this.used.get(s.id) ?? -1e9) < AGAIN) continue
      let d = 1e9
      for (const p of players) d = Math.min(d, Math.hypot(p.pos.x - s.x, p.pos.z - s.z))
      if (d > NEAR || (this.fill <= 0 && this.t.seen(s.x, s.y + 1.5, s.z))) continue
      const id = this.model(s)
      if (!id || g.vehicles.list.some(v => Math.abs(v.pos.x - s.x) + Math.abs(v.pos.z - s.z) < 9 && Math.abs(v.pos.y - s.y) < 5)) continue
      const v = g.vehicles.spawn(id, s.x, s.boat ? -1 : s.y, s.z, s.yaw)
      v.fuel = 0.5 + hash(s.n + this.salt) * 0.5
      this.out.set(s.id, { v, s })
      g.net?.sendVehicleSpawn(v)
      return
    }
  }

  // the pump the local player could use now
  _pump() {
    const g = this.game, v = g.player?.vehicle
    this.station = null
    if (!v || v.fuel > 0.97 || Math.abs(v.speed) > 1 || v.kind === 'boat' || v.kind === 'heli') return
    for (const f of g.roads.fuelStations) if (Math.abs(f.y - v.pos.y) < 3 && Math.hypot(f.x - v.pos.x, f.z - v.pos.z) < 8.5) { this.station = f; return }
  }

  // ---- what the city lacks: pump islands and painted pads --------------------------------
  _build() {
    const g = this.game, R = g.roads
    this.built = true
    const own = R.fuelStations.filter(f => !f.built)
    this.kit ||= islandGeometry()
    if (!this.mesh) {
      this.mesh = new THREE.InstancedMesh(this.kit, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15 }), own.length)
      const sign = signTexture(), face = this.face = new THREE.InstancedMesh(signGeometry(), new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6 }), own.length)
      this.mesh.castShadow = this.mesh.receiveShadow = true
      this.mesh.name = 'petrol'
      face.name = 'petrol-sign'
      own.forEach((f, i) => { const m = new THREE.Matrix4().compose(_p.set(f.x, f.y, f.z), _q.setFromAxisAngle(UP, f.yaw), new THREE.Vector3(1, 1, 1)); this.mesh.setMatrixAt(i, m); face.setMatrixAt(i, m) })
      this.mesh.computeBoundingSphere(); face.computeBoundingSphere()
      const paint = R.helipads.filter(p => p.kind !== 'airport')
      this.pads = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: padTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.9 }), paint.length)
      paint.forEach((p, i) => this.pads.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y + 0.03, p.z)))
      this.pads.receiveShadow = true
      this.pads.computeBoundingSphere()
    }
    g.renderer.instances.add(g.scene, this.mesh, { far: 420, reach: 60 })
    for (const m of [this.face, this.pads]) g.renderer.instances.add(g.scene, m, { far: 420 })
    for (const f of own) {
      const geo = solidGeometry().applyMatrix4(new THREE.Matrix4().compose(_p.set(f.x, f.y, f.z), _q.setFromAxisAngle(UP, f.yaw), new THREE.Vector3(1, 1, 1)))
      this.colliders.push(g.world.addCollider(geo, { surf: 2 }))
    }
  }
}

// the long side runs along the road (+Z), the road lies towards +X
const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g }
const box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
const ROOF = 4.75

function islandGeometry() {
  const l = [box(1.3, 0.18, 6.6, 0, 0.09, 0, 0xb8b4aa), box(1.42, 0.1, 6.72, 0, 0.05, 0, 0xe0b83a)]
  for (const z of [-1.5, 1.5]) {
    l.push(box(0.62, 1.5, 0.95, 0, 0.93, z, 0xf2efe8), box(0.66, 0.34, 0.99, 0, 1.78, z, 0xe8447c), box(0.68, 0.36, 0.6, 0, 1.28, z, 0x14181c), box(0.7, 0.12, 0.5, 0, 0.96, z, 0x2bb6b0))
    for (const s of [1, -1]) l.push(tint(new THREE.TorusGeometry(0.26, 0.022, 6, 12, Math.PI * 1.1).rotateY(Math.PI / 2).translate(s * 0.36, 0.95, z + 0.5), 0x18181a), box(0.07, 0.22, 0.1, s * 0.36, 1.2, z + 0.5, 0x18181a))
  }
  for (const z of [-2.85, 2.85]) l.push(tint(new THREE.CylinderGeometry(0.13, 0.13, ROOF - 0.1, 10).translate(0, ROOF / 2, z), 0xf2efe8))
  l.push(box(7.2, 0.5, 9.6, 0, ROOF + 0.25, 0, 0xf4f1ea), box(7.26, 0.13, 9.66, 0, ROOF + 0.1, 0, 0xe8447c), box(7.26, 0.08, 9.66, 0, ROOF + 0.4, 0, 0x2bb6b0))
  return mergeGeometries(l)
}

function solidGeometry() {
  const l = [new THREE.BoxGeometry(1.3, 0.18, 6.6).translate(0, 0.09, 0), new THREE.BoxGeometry(7.2, 0.5, 9.6).translate(0, ROOF + 0.25, 0)]
  for (const z of [-1.5, 1.5]) l.push(new THREE.BoxGeometry(0.66, 1.9, 1).translate(0, 1, z))
  for (const z of [-2.85, 2.85]) l.push(new THREE.BoxGeometry(0.24, ROOF, 0.24).translate(0, ROOF / 2, z))
  return mergeGeometries(l)
}

function signGeometry() {
  const l = []
  for (const s of [1, -1]) l.push(new THREE.PlaneGeometry(4.2, 0.62).rotateY(s * Math.PI / 2).translate(s * 3.66, ROOF + 0.25, 0))
  for (const s of [1, -1]) l.push(new THREE.PlaneGeometry(4.2, 0.62).rotateY(s > 0 ? 0 : Math.PI).translate(0, ROOF + 0.25, s * 4.86))
  return mergeGeometries(l)
}

function signTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 76
  const x = c.getContext('2d')
  x.fillStyle = '#e8447c'; x.fillRect(0, 0, 512, 76)
  x.fillStyle = '#fff6e6'; x.font = 'italic 900 54px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText('SUNCOAST FUEL', 256, 41, 480)
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4
  return m
}

function padTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')
  x.strokeStyle = x.fillStyle = 'rgba(244,240,226,.86)'; x.lineWidth = 11
  x.beginPath(); x.arc(128, 128, 116, 0, 7); x.stroke()
  x.fillRect(80, 72, 22, 112); x.fillRect(154, 72, 22, 112); x.fillRect(80, 117, 96, 22)
  // wear
  x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 900; i++) { x.globalAlpha = Math.random() * 0.5; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 5, 1 + Math.random() * 3) }
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4
  return m
}
