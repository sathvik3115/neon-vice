// The workshop counter: repair, respray, upgrades, plates, and the cars that belong to the player. A car you park in a garage
// you own is yours: it stays where you leave it, and after a wreck the garage gets you another one for a fee.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { listCars, getCarDef, setCarPaint, allVehiclesReady } from '../../vehicles/CarModels.js'
import { defOf } from '../../game/vehicles/kinds.js'
import { carValue, tidy, hash } from './prices.js'
import { BAYS } from './property.js'

export const PAINTS = [['white', 0xf4f1ea], ['black', 0x15161b], ['silver', 0xaab0ba], ['red', 0xc4182c], ['orange', 0xe8641e], ['yellow', 0xf2b71c], ['green', 0x1f7a4a], ['teal', 0x17a7a2], ['blue', 0x1f4fb8], ['sky', 0x7fb8e6], ['purple', 0x5b2aa8], ['pink', 0xf06a9f], ['cream', 0xe9dcc0], ['gold', 0xb98a2e]]
// share of the car's value, then what each level does
const PARTS = {
  engine: { cost: [0.12, 0.2, 0.32], accel: [1, 1.1, 1.18, 1.27], topSpeed: [1, 1.04, 1.07, 1.11] },
  brakes: { cost: [0.06, 0.1], stop: [1, 1.14, 1.28] },
  tyres: { cost: [0.07, 0.12], grip: [1, 1.06, 1.12] },
  armour: { cost: [0.15, 0.28], tough: [1, 0.72, 0.5] },
}
const PLATES = ['VICE 86', 'NEON 1', 'FAST 4U', 'NO1 FAN', 'CA5H', 'B EACH', 'MOVE IT', 'GOTCHA']
const SLOTS = 4
const _ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion()
const level = (n, max) => (Number.isInteger(n) ? Math.max(0, Math.min(max, n)) : 0)
export const cleanTune = (u) => { const o = {}; for (const k in PARTS) { const n = level(u?.[k], PARTS[k].cost.length); if (n) o[k] = n } return o }
export const cleanPlate = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 8).trim()

export class Garage {
  constructor(eco) { this.eco = eco; this.game = eco.game; this.SLOTS = SLOTS; this.cars = []; this.plates = new Map() }

  start() {
    this.cars = []; this.seq = 0; this.t = 0
    this.blips = (l) => { for (const c of this.cars) if (c.st === 'out' && !this.live(c) && c.at) l.push({ x: c.at[0], z: c.at[2], kind: 'vehicle', label: this.name(c) }) }
    const g = this.game
    g.blipSources.add(this.blips)
    this.offs = [
      g.events.on('vehicleEnter', ({ actor, vehicle }) => { if (actor === g.player) this.fit(vehicle) }),
      g.events.on('vehicleExit', ({ actor, vehicle }) => { if (actor === g.player && vehicle) this.fit(vehicle) }),
      g.events.on('interiorEntered', ({ id, type }) => { if (type === 'garage' && g.player.vehicle) this.auto = { id, t: 0.7 }; if (type === 'safehouse') this.park(id) }),
      g.events.on('interiorLeft', ({ id, type }) => { if (type === 'safehouse') this.unpark(id) }),
    ]
  }
  stop() {
    this.game.blipSources.delete(this.blips)
    for (const f of this.offs || []) f()
    this.offs = null; this.auto = null
    for (const p of this.plates.values()) this._unplate(p)
    this.plates.clear()
    this.mat = null; this.geo?.dispose(); this.geo = null
  }

  room() { let n = 0; for (const id of this.eco.property.own.keys()) n += id.startsWith('garage') ? SLOTS : BAYS[id] || 0; return n }

  // your own cars and bikes stand in the stalls of your home while you are there
  park(id) {
    const g = this.game, r = g.interiors.rooms.get(id), stalls = g.interiors.anchors(id)?.stall
    if (!r || !stalls || !this.eco.owns(id)) return
    const free = stalls.filter((s) => !g.vehicles.list.some((v) => Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 1.6 && Math.abs(v.pos.y - s.y) < 2))
    for (const c of this.cars) {
      if (c.st !== 'in' || !free.length) continue
      if (!getCarDef(c.car)) continue
      const s = free.shift(), v = this.place(c, s.x, s.y + 0.1, s.z, s.yaw)
      c.at = null; v.stall = id   // a save made now brings it back as stored, not at a spot in the sky
    }
  }
  // left in the garage: stored again
  unpark(id) {
    const g = this.game, r = g.interiors.rooms.get(id)
    for (const c of this.cars) {
      const v = c.st === 'out' ? this.live(c) : null
      if (!v || !r || !r.holds(v.pos) || v === g.player.vehicle || v.occupants.some(Boolean)) continue
      this.record(v, c); c.st = 'in'; c.vid = null; c.at = null
      g.net?.sendVehicleRemove(v); g.vehicles.remove(v)
    }
  }
  live(c) { return c.vid ? this.game.vehicles.byId.get(c.vid) || null : null }
  of(v) { return this.cars.find((c) => c.vid === v.id) || null }
  name(c) { return getCarDef(c.car)?.name || c.car }
  fee(c) { return tidy(150 + carValue(getCarDef(c.car) || {}) * 0.12) }
  bay() { const r = this.game.interiors.here, p = this.game.player.pos; return r ? this.game.vehicles.list.filter((v) => r.holds(v.pos)).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0] || null : null }

  // the definition a car drives with: the model's own, better parts, and a little of the driver's skill
  fit(v) {
    const base = defOf(v.carId), g = this.game, me = v.driver === g.player && g.skills, u = v.tune, s = me ? g.skills.get(v.kind === 'heli' || v.kind === 'plane' ? 'flying' : 'driving') : 0
    if (!base) return
    if (!s && !(u && Object.keys(u).length)) { v.def = base; return }
    const d = v.def = { ...base }
    for (const k in PARTS) for (const f in PARTS[k]) if (f !== 'cost') d[f] = base[f] * PARTS[k][f][u?.[k] || 0]
    if (v.kind === 'heli' || v.kind === 'plane') { d.accel *= 1 + 0.12 * s; d.topSpeed *= 1 + 0.06 * s } else { d.grip *= 1 + 0.06 * s; d.stop *= 1 + 0.08 * s; d.accel *= 1 + 0.03 * s }
  }

  paint(v, color) { v.color = color; setCarPaint(v.vis, color) }

  // tell the others what the car looks like and how it drives now
  share(v) { this.game.sysSend('economy', { k: 'car', i: v.id, c: v.color, p: v.plate || '', u: v.tune || {} }) }
  apply(v, { c, p, u }) {
    if (Number.isInteger(c) && c >= 0 && c <= 0xffffff) this.paint(v, c)
    v.tune = cleanTune(u); this.fit(v)
    this.plate(v, p)
  }

  // ---- number plates ----------------------------------------------------------------------------------------------
  plate(v, text) {
    text = cleanPlate(text)
    v.plate = text
    const old = this.plates.get(v.id)
    if (old) { this._unplate(old); this.plates.delete(v.id) }
    if (!text) return
    const at = this._rear(v)
    if (!at) return
    const tex = plateTexture(text), wide = v.kind === 'bike' ? 0.24 : 0.42
    this.geo ||= new THREE.BoxGeometry(1, 0.5, 0.03)
    const m = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }))
    m.name = 'plate'
    m.scale.set(wide, wide, 1); m.position.set(0, at.y, at.z - 0.012); m.rotation.y = Math.PI
    v.vis.add(m)
    this.plates.set(v.id, m)
  }
  _unplate(m) { m.removeFromParent(); m.material.map.dispose(); m.material.dispose() }
  // where a flat plate fits on the tail, in the car's own space
  _rear(v) {
    v.vis.position.copy(v.pos); v.vis.quaternion.copy(v.quat); v.vis.updateMatrixWorld(true)
    _q.copy(v.quat).invert()
    let best = null
    for (let y = 0.42; y < Math.min(1.15, v.def.height * 0.8); y += 0.07) {
      let z = null
      for (const x of v.kind === 'bike' ? [0] : [-0.17, 0, 0.17]) {
        _ray.ray.origin.copy(_o.set(x, y, -v.halfLen - 1).applyQuaternion(v.quat).add(v.pos)); _ray.ray.direction.copy(_d.set(0, 0, 1).applyQuaternion(v.quat))
        _ray.near = 0; _ray.far = 2.2
        const h = _ray.intersectObject(v.vis, true).find((q) => q.object.visible && q.face && !q.object.isInstancedMesh && q.object.name !== 'plate')
        const hz = h ? _o.copy(h.point).sub(v.pos).applyQuaternion(_q).z : 9
        z = z === null ? { min: hz, max: hz } : { min: Math.min(z.min, hz), max: Math.max(z.max, hz) }
      }
      const score = (z.max - z.min) * 6 + z.min + v.halfLen + Math.abs(y - 0.62) * 0.4
      if (z.max < 5 && (!best || score < best.score)) best = { score, y, z: z.min }
    }
    return best
  }

  // ---- the counter ------------------------------------------------------------------------------------------------
  price(base) { return this.eco.price(base, 'garage') }
  repairCost(v) { return this.price(40 + (1000 - Math.min(1000, Math.max(0, v.hp))) * 0.22 + (v.dmg.any ? 45 : 0)) }

  open(id) { this.eco.menu.open(() => this.page(id)) }
  page(id) {
    const g = this.game, M = this.eco.menu, v = this.bay(), items = [], own = this.eco.owns(id), usable = v && !v.wrecked, ours = usable && !v.beacon && !v.def.service, mine = v && this.of(v)
    if (usable) {
      const whole = v.hp >= 1000 && !v.dmg.any
      items.push({ icon: 'garage', label: t('eco.gar.repair'), detail: whole ? t('eco.gar.whole') : t('eco.gar.state', { n: Math.round(Math.min(1000, v.hp) / 10) }), price: whole ? undefined : this.repairCost(v), disabled: whole, fn: () => this.repair(v) })
      // damage (nv-peds): one job at a time
      if (!whole && Object.keys(v.dmg.worn).length > 1) items.push({ icon: 'engine', label: t('veh.byPart'), detail: t('veh.byPartInfo'), fn: () => M.push(() => this.jobs(v)) })
      items.push({ icon: 'paint', label: t('eco.gar.paint'), detail: t(!ours ? 'eco.gar.service' : g.player.wanted ? 'eco.gar.paintHot' : 'eco.gar.paintInfo'), disabled: !ours, fn: () => M.push(() => this.paints(v)) })
      items.push({ icon: 'engine', label: t('eco.gar.parts'), detail: t(ours ? 'eco.gar.partsInfo' : 'eco.gar.service'), disabled: !ours, fn: () => M.push(() => this.parts(v)) })
      items.push({ icon: 'car', label: t('eco.gar.plate'), detail: ours ? v.plate || t('eco.gar.plateInfo') : t('eco.gar.service'), disabled: !ours, fn: () => M.push(() => this.platePage(v)) })
      const full = !mine && this.cars.length >= this.room()
      items.push({ icon: 'safehouse', label: t('eco.gar.store'), detail: t(!this.room() ? 'eco.gar.noGarage' : !ours ? 'eco.gar.service' : full ? 'eco.gar.full' : mine ? 'eco.gar.storeOwn' : 'eco.gar.storeInfo'), disabled: !this.room() || !ours || full, fn: () => { this.store(v); M.close() } })
    } else items.push({ icon: 'garage', label: t('eco.gar.noCar'), detail: t('eco.gar.noCarInfo'), disabled: true })
    if (this.room()) {
      items.push({ icon: 'car', label: t('eco.gar.mine', { n: this.cars.length, max: this.room() }), detail: t('eco.gar.mineInfo'), disabled: !this.cars.length, fn: () => M.push(() => this.fleet(id)) })
      items.push({ icon: 'shop', label: t('eco.gar.buy'), detail: t('eco.gar.buyInfo'), disabled: this.cars.length >= this.room(), fn: () => M.push(() => this.dealer(id)) })
    }
    const p = this.eco.property.get(id)
    if (p && !own && !p.home) items.push({ icon: 'property', label: t('eco.prop.buyThis'), detail: t('eco.prop.garageInfo', { n: p.income, slots: SLOTS }), price: p.price, fn: () => this.eco.property.buy(id) })
    return { title: t('eco.gar.title'), subtitle: v ? v.def.name : this.eco.mood('garage'), items }
  }

  // price of one repair: what the part costs and how far it is gone
  jobCost(k, x) { return this.price(15 + { engine: 170, radiator: 60, tank: 60, gearbox: 110, steering: 60, brakes: 50, wheels: 110, body: 90 }[k] * x) }
  jobs(v) {
    const g = this.game, l = v.dmg.worn
    return { title: t('veh.byPart'), subtitle: v.def.name, items: Object.keys(l).map((k) => ({ icon: k === 'body' ? 'paint' : k === 'wheels' ? 'car' : 'engine', label: t('veh.part.' + k), detail: t('veh.worn', { n: Math.max(1, Math.round(l[k] * 100)) }), price: this.jobCost(k, l[k]), fn: () => { if (!this.eco.pay(this.jobCost(k, l[k]), 'repair', t('veh.part.' + k))) return; v.dmg.mend(k); v._told = ''; v.active = true; v.idle = 0; g.audio?.play('repair', { pos: v.pos }) } })) }
  }

  repair(v) {
    if (!this.eco.pay(this.repairCost(v), 'repair', v.def.name)) return
    this.game.vehicles.repair(v)
    this.game.ui.hud.notify(t('eco.gar.fixed'), 'ok')
  }

  paints(v) {
    const n = this.price(120)
    return { title: t('eco.gar.paint'), subtitle: this.game.player.wanted ? t('eco.gar.paintHot') : v.def.name, columns: 2, items: PAINTS.map(([id, hex]) => ({ icon: 'paint', label: t('eco.col.' + id), price: v.color === hex ? undefined : n, owned: v.color === hex && !this.game.player.wanted, fn: () => this.respray(v, hex, n) })) }
  }
  respray(v, hex, n) {
    const g = this.game
    if (!this.eco.pay(n, 'paint', v.def.name)) return
    this.paint(v, hex); this.share(v)
    g.audio?.play('spray', { pos: v.pos })
    if (g.player.wanted) { if (g.isHost) this.eco.respray(g.player); else g.sysSend('economy', { k: 'respray' }) }
    g.events.emit('respray', { vehicle: v, color: hex })
    g.ui.hud.notify(t('eco.gar.painted'), 'ok')
  }

  parts(v) {
    const u = v.tune ||= {}, val = carValue(v.def)
    return {
      title: t('eco.gar.parts'), subtitle: v.def.name,
      items: Object.keys(PARTS).map((k) => {
        const have = u[k] || 0, max = PARTS[k].cost.length, done = have >= max
        return { icon: { engine: 'engine', brakes: 'brake', tyres: 'garage', armour: 'armor' }[k], label: t('eco.part.' + k), detail: t('eco.part.' + k + '.d') + ' ' + t('eco.part.level', { n: have, max }), owned: done, price: done ? undefined : this.price(Math.max(120, val * PARTS[k].cost[have])), fn: () => { if (!done) this.upgrade(v, k) } }
      }),
    }
  }
  upgrade(v, k) {
    const u = v.tune ||= {}, have = u[k] || 0
    if (!this.eco.pay(this.price(Math.max(120, carValue(v.def) * PARTS[k].cost[have])), 'part', t('eco.part.' + k))) return
    u[k] = have + 1
    this.fit(v); this.share(v)
    this.game.audio?.play('repair', { pos: v.pos })
  }

  platePage(v) {
    const n = this.price(75), own = `${'ABCDEFGHJKLMNPRSTUVWXYZ'.split('').sort((a, b) => hash(a + v.id) - hash(b + v.id)).slice(0, 3).join('')} ${100 + Math.floor(hash(v.id + 'n') * 899)}`
    const fit = (p) => { if (p && v.plate !== p && this.eco.pay(n, 'plate', p)) { this.plate(v, p); this.share(v); this.game.audio?.play('metal', { pos: v.pos, volume: 0.4 }) } }
    // ui: a plate you type yourself, on top of the ready-made ones
    const typed = { id: 'typed', icon: 'car', label: t('panel.plate'), detail: t('panel.plateInfo'), price: n, input: { value: v.plate || '', max: 8, upper: true, strip: /[^A-Z0-9 ]/g }, fn: (text) => fit(cleanPlate(text)) }
    return { title: t('eco.gar.plate'), subtitle: v.def.name, columns: 2, items: [typed, ...[own, ...PLATES].map((p) => ({ icon: 'car', label: p, price: v.plate === p ? undefined : n, owned: v.plate === p, fn: () => fit(p) }))] }
  }

  // ---- cars of your own -------------------------------------------------------------------------------------------
  record(v, c) { c.car = v.carId; c.color = v.color; c.tune = { ...(v.tune || {}) }; c.plate = v.plate || ''; c.fuel = +v.fuel.toFixed(2); c.hp = Math.round(Math.min(1000, v.hp)); c.dmg = v.dmg.any && !v.wrecked ? v.dmg.pack() : null; return c }

  store(v) {
    const g = this.game
    let c = this.of(v)
    if (!c) { if (this.cars.length >= this.room()) return; c = { n: ++this.seq }; this.cars.push(c) }
    this.record(v, c); c.st = 'in'; c.vid = null; c.at = null
    const R = g.interiors.here
    if (g.player.vehicle === v) { g.net?.sendExit(v); v.removeOccupant(g.player); if (R) { const q = R.head.spawn; R.out([q[0], q[1] + 0.03, q[2]], _o); g.local.teleport(_o.x, _o.y, _o.z, R.dir(q[3] || 0)) } }
    for (const o of v.occupants) if (o) v.removeOccupant(o)
    g.net?.sendVehicleRemove(v); g.vehicles.remove(v)
    g.audio?.play('doorSlide', { volume: 0.6 })
    g.ui.hud.notify(t('eco.gar.stored', { name: this.name(c) }), 'ok')
    this.eco.saveSoon()
  }

  // put a car of the player into the world
  place(c, x, y, z, yaw) {
    const g = this.game, v = g.vehicles.spawn(c.car, x, y, z, yaw, { color: c.color, mission: true })
    if (!g.isHost) v.owner = g.net?.id ?? null
    v.hp = Math.max(300, c.hp || 1000); v.fuel = c.fuel ?? 1
    if (c.dmg) { v.dmg.unpack(c.dmg, true); if (v.dmg.dead) v.dmg.limp() }
    c.st = 'out'; c.vid = v.id; c.at = [x, y, z, yaw]
    g.net?.sendVehicleSpawn(v)
    this.apply(v, { c: c.color, p: c.plate, u: c.tune }); this.share(v)
    return v
  }

  bring(c, id) {
    const g = this.game, place = g.interiors.byId.get(id), len = (getCarDef(c.car)?.length || 5) / 2
    let far = len + 1.6, o
    for (let i = 0; i < 5; i++, far += 4) { o = g.interiors.outside(place, far); if (!g.vehicles.list.some((v) => Math.hypot(v.pos.x - o.x, v.pos.z - o.z) < v.halfLen + len && Math.abs(v.pos.y - o.y) < 3)) break }
    const v = this.place(c, o.x, o.y + 0.1, o.z, place.at[3])
    g.ui.hud.notify(t('eco.gar.outside', { name: this.name(c) }), 'ok')
    return v
  }

  fleet(id) {
    return {
      title: t('eco.gar.mine', { n: this.cars.length, max: this.room() }), items: this.cars.map((c) => {
        const wreck = c.st === 'wreck', out = c.st === 'out', fee = wreck ? this.fee(c) : this.price(75)
        return { icon: 'car', label: this.name(c) + (c.plate ? '  ' + c.plate : ''), detail: t('eco.gar.st.' + c.st), price: wreck || out ? fee : undefined, fn: () => this.use(c, id, fee) }
      }),
    }
  }
  use(c, id, fee) {
    if (c.st === 'in') { this.bring(c, id); this.eco.menu.close(); return }
    if (!this.eco.pay(fee, c.st === 'wreck' ? 'recover' : 'tow', this.name(c))) return
    const v = this.live(c), g = this.game
    if (c.st === 'wreck') { c.hp = 1000; c.dmg = null }
    if (v && c.st === 'out') { if (v.occupants.some(Boolean)) return; this.record(v, c); g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
    c.st = 'in'; c.vid = null; c.at = null
  }

  dealer(id) {
    const l = listCars('all').filter((d) => (d.kind === 'car' || d.kind === 'bike') && !d.service && d.id !== 'police' && d.id !== 'taxi' && d.topSpeed > 5).sort((a, b) => carValue(a) - carValue(b))
    return { title: t('eco.gar.buy'), subtitle: this.eco.mood('cars'), columns: 2, items: l.map((d) => ({ icon: 'car', label: d.name, detail: t('eco.gar.spec', { n: Math.round(d.topSpeed * 3.6) }), price: this.eco.price(carValue(d), 'cars'), disabled: this.cars.length >= this.room(), fn: () => this.order(d) })) }
  }
  order(d) {
    if (this.cars.length >= this.room() || !this.eco.pay(this.eco.price(carValue(d), 'cars'), 'car', d.name)) return
    this.cars.push({ n: ++this.seq, car: d.id, color: d.colors[0], tune: {}, plate: '', fuel: 1, hp: 1000, st: 'in', vid: null, at: null })
    this.game.audio?.play('till')
    this.game.ui.hud.notify(t('eco.gar.bought', { name: d.name }), 'ok')
  }

  save() { return this.cars.map((c) => { const v = this.live(c); if (v && c.st === 'out') this.record(v, c); const { vid, ...rest } = c; return rest }) }
  load(l) {
    this.cars = (Array.isArray(l) ? l : []).filter((c) => c && typeof c.car === 'string').slice(0, 40).map((c) => ({
      n: ++this.seq, car: c.car, color: Number.isInteger(c.color) ? c.color : 0xffffff, tune: cleanTune(c.tune), plate: cleanPlate(c.plate), fuel: Math.min(1, Math.max(0, +c.fuel || 0)), hp: Math.min(1000, Math.max(100, +c.hp || 1000)),
      dmg: Array.isArray(c.dmg) && c.dmg.length === 30 && c.dmg.every((n) => Number.isInteger(n) && Math.abs(n) < 4096) ? c.dmg : null,
      st: ['in', 'out', 'wreck'].includes(c.st) ? c.st : 'in', vid: null, at: Array.isArray(c.at) && c.at.length === 4 && c.at.every(Number.isFinite) ? c.at : null,
    }))
    for (const c of this.cars) if (c.st === 'out' && !c.at) c.st = 'in'
    allVehiclesReady().then(() => { this.ready = true })
  }

  update(dt) {
    const g = this.game, a = g.player
    if (this.auto && (this.auto.t -= dt) <= 0) { const { id } = this.auto; this.auto = null; if (a.vehicle && g.interiors.current?.id === id && !g.modal.isOpen) this.open(id) }
    if ((this.t -= dt) > 0) return
    this.t = 1
    for (const [id, m] of this.plates) if (!g.vehicles.byId.has(id)) { this._unplate(m); this.plates.delete(id) }
    for (const c of this.cars) {
      if (c.st !== 'out') continue
      const v = this.live(c)
      if (v) {
        if (v.wrecked || v.sunk) { c.st = 'wreck'; c.vid = null; c.at = null; v.mission = false; g.ui.phone.message({ from: t('eco.gar.title'), text: t('eco.gar.wrecked', { name: this.name(c), n: this.fee(c) }) }); continue }
        if (!g.interiors?.roomAt(v.pos)) { const q = c.at ||= [0, 0, 0, 0]; q[0] = +v.pos.x.toFixed(2); q[1] = +v.pos.y.toFixed(2); q[2] = +v.pos.z.toFixed(2); q[3] = +v.yaw.toFixed(3) }
      } else if (c.vid) { c.vid = null; if (g.net) { c.st = 'in'; c.at = null } } else if (c.at && Math.hypot(c.at[0] - a.pos.x, c.at[2] - a.pos.z) < 150 && (getCarDef(c.car) || this.ready)) {
        if (!getCarDef(c.car)) { c.st = 'in'; continue }
        this.place(c, c.at[0], c.at[1] + 0.15, c.at[2], c.at[3])
      }
    }
  }
}

function plateTexture(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128
  const x = c.getContext('2d')
  x.fillStyle = '#f7f3e6'; x.fillRect(0, 0, 256, 128)
  x.strokeStyle = '#1b7f86'; x.lineWidth = 8; x.strokeRect(6, 6, 244, 116)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillStyle = '#e8447c'; x.font = 'italic 700 24px Arial, sans-serif'; x.fillText('Sunshine Coast', 128, 27, 220)
  x.fillStyle = '#17414a'; x.font = '900 66px Arial Narrow, Arial, sans-serif'; x.fillText(text, 128, 78, 224)
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4
  return m
}
