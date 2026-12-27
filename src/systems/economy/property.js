// Places for sale: safehouses and a few businesses. A turning marker stands beside the door; owned businesses fill a till
// that is emptied by walking up to it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { t } from '../../ui/i18n.js'
import { district, tidy } from './prices.js'

// [price, income a day]
const TYPE = { cafe: [6000, 700], bar: [8000, 950], diner: [9000, 1050], garage: [10000, 900], gym: [12000, 1300], clothes: [14000, 1500], supermarket: [17000, 1800], nightclub: [36000, 3900], hotel: [48000, 5000] }
const FOR_SALE = ['cafe-1', 'bar-1', 'diner-1', 'gym-1', 'clothes-2', 'supermarket-4', 'nightclub-1', 'hotel-6', 'garage-1', 'garage-2', 'garage-3', 'garage-4', 'garage-5']
const HOME = { 'safehouse-1': 5500, 'safehouse-2': 2500, 'safehouse-3': 9000, 'safehouse-4': 7000, 'safehouse-5': 12000, 'safehouse-6': 4000 }
// parking stalls in the garage of each home, by its price (the room's layout is chosen to match, tools/map/doors.mjs)
export const BAYS = Object.fromEntries(Object.entries(HOME).map(([id, p]) => [id, p <= 4000 ? 4 : p <= 7000 ? 6 : 10]))
const FULL = 3, SEE = 70, UPKEEP = 0.004
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _h = {}

export class Property {
  constructor(eco) { this.eco = eco; this.game = eco.game; this.own = new Map(); this.list = []; this.items = []; this.pool = [] }

  start() {
    this.own.clear(); this.list = []; this.t = 0; this.warned = 0; this.built = false
    this.viewing = null; this.after = null
    // a viewing ends at the door: outside again, the offer is put once more
    this.offs = [this.game.events.on('interiorLeft', ({ id }) => { const p = this.viewing; if (!p || p.id !== id) return; this.viewing = null; if (!this.own.has(p.id)) this.after = { p, at: this.game.time + 0.9 } })]
    this.viewItem = this.game.interact.add({ pos: () => (this.viewing ? this.game.player?.pos : null), radius: 2, priority: -0.5, label: () => t('eco.prop.viewDecide', { name: this.viewing?.name || '' }), canUse: () => !!this.viewing && !this.game.interiors?.busy && !this.eco.menu.isOpen, onUse: () => { const p = this.viewing; if (p) this.eco.menu.open(() => this.decide(p)) } })
    this.blips = (l) => {
      for (const p of this.list) if (this.own.has(p.id) && !(p.id in HOME)) l.push({ x: p.at[0], z: p.at[2], kind: 'property', label: t(this.due(p.id) >= 1 ? 'eco.prop.blipDue' : 'eco.prop.blip', { name: p.name, n: this.due(p.id) }) })
    }
    this.game.blipSources.add(this.blips)
  }

  _build() {
    const I = this.game.interiors
    if (this.built || !I?.list.length) return
    this.built = true
    for (const q of I.list) {
      const home = HOME[q.id], b = FOR_SALE.includes(q.id) && TYPE[q.type]
      if (!home && !b) continue
      const p = { id: q.id, type: q.type, name: q.name, at: q.at, zone: q.zone, w: q.w, home: !!home, price: tidy(home || b[0] * district(q.zone)), income: home ? 0 : tidy(b[1] * district(q.zone)), spot: null, tries: 0 }
      this.list.push(p)
      this.items.push(this.game.interact.add({ pos: () => p.spot, radius: 1.25, priority: 0.4, label: () => t(this.own.has(p.id) ? 'eco.prop.manage' : 'eco.prop.forSale', { name: p.name }), canUse: () => !I.busy && !I.current, onUse: () => this.eco.menu.open(() => this.page(p)) }))
    }
  }

  get(id) { return this.list.find((p) => p.id === id) }
  due(id) { return Math.floor(this.own.get(id) || 0) }
  dueAll() { let n = 0; for (const id of this.own.keys()) n += this.due(id); return n }

  buy(id) {
    const p = this.get(id), g = this.game
    if (!p || this.own.has(id) || !this.eco.pay(p.price, 'property', p.name)) return false
    this.own.set(id, 0)
    g.audio?.play('till'); g.ui.hud.banner(p.name, t('eco.prop.yours'), 'mission')
    g.events.emit('propertyBought', { id, type: p.type })
    return true
  }

  // ---- a look inside before buying ------------------------------------------------------------------------------------
  canView(p) { return !!p && !this.own.has(p.id) && !!this.game.interiors?.byId.get(p.id) }
  async view(p) {
    const g = this.game, I = g.interiors, hud = g.ui.hud
    if (!this.canView(p) || this.viewing || I.busy || I.current) return false
    if (g.player.wanted) { hud.notify(t('eco.prop.viewHot'), 'warn'); return false }
    if (g.player.vehicle) { hud.notify(t('eco.prop.viewFoot'), 'warn'); return false }
    if (this.eco.closed(p.id)) { hud.notify(t('eco.shut.knock'), 'warn'); return false }
    this.eco.menu.close()
    this.viewing = p; this.after = null
    if (!(await I.enter(p.id))) { if (this.viewing === p) this.viewing = null; hud.notify(t('eco.prop.viewFail'), 'warn'); return false }
    hud.banner(t('eco.prop.viewing', { name: p.name }), t('eco.prop.viewHint', { n: p.price }), 'mission')
    g.events.emit('propertyViewed', { id: p.id, type: p.type })
    return true
  }
  what(p) { return t(p.home ? 'eco.prop.homeInfo' : p.type === 'garage' ? 'eco.prop.garageInfo' : 'eco.prop.bizInfo', { n: p.income, slots: this.eco.garage.SLOTS }) }
  // inside, during a viewing: buy on the spot, look further, or leave
  decide(p) {
    const M = this.eco.menu
    return { title: p.name, subtitle: t('eco.prop.viewTitle', { zone: p.zone }), items: [
      { icon: p.home ? 'safehouse' : 'property', label: t(p.type === 'garage' ? 'eco.prop.buyThis' : 'eco.prop.buy'), detail: this.what(p), price: p.price, fn: () => { if (this.buy(p.id)) { this.viewing = null; M.close() } } },
      { icon: 'view', label: t('eco.prop.viewOn'), detail: t('eco.prop.viewOnInfo'), fn: () => M.close() },
      { icon: 'door', label: t('eco.prop.viewEnd'), fn: () => { M.close(); this.game.interiors.exit() } },
    ] }
  }
  // outside again without having bought
  offer(p) {
    const M = this.eco.menu
    return { title: p.name, subtitle: t('eco.prop.viewDone'), items: [
      { icon: p.home ? 'safehouse' : 'property', label: t(p.type === 'garage' ? 'eco.prop.buyThis' : 'eco.prop.buy'), detail: this.what(p), price: p.price, fn: () => { if (this.buy(p.id)) M.close() } },
      { icon: 'back', label: t('eco.prop.notNow'), fn: () => M.close() },
    ] }
  }

  sell(id) {
    const p = this.get(id)
    if (!p || !this.own.has(id)) return
    if ((p.type === 'garage' && this.eco.garage.cars.length > this.eco.garage.room() - this.eco.garage.SLOTS) || (BAYS[p.id] && this.eco.garage.cars.length > this.eco.garage.room() - BAYS[p.id])) return this.game.ui.hud.notify(t('eco.prop.carsFirst'), 'warn')
    this.collect(id)
    this.own.delete(id)
    this.eco.earn(tidy(p.price * 0.6), 'sold', p.name)
  }

  collect(id) {
    const p = this.get(id), n = this.due(id)
    if (!p || n < 1) return 0
    this.own.set(id, 0)
    this.eco.earn(n, 'income', p.name)
    this.game.audio?.play('cash')
    return n
  }

  // hours of game time have passed
  accrue(hours) {
    for (const [id, n] of this.own) { const p = this.get(id); if (p?.income && !this.eco.closed(id)) this.own.set(id, Math.min(p.income * FULL, n + p.income / 24 * hours)) }
    const full = this.list.filter((p) => p.income && this.own.has(p.id) && this.own.get(p.id) >= p.income * FULL - 1)
    if (full.length > this.warned) this.game.ui.phone.message({ from: t('eco.prop.manager'), text: t('eco.prop.full', { name: full[full.length - 1].name }) })
    this.warned = full.length
  }
  upkeep() { let n = 0; for (const id of this.own.keys()) n += (this.get(id)?.price || 0) * UPKEEP; return Math.round(n) }

  page(p) {
    const own = this.own.has(p.id), items = []
    if (!own) {
      items.push({ icon: p.home ? 'safehouse' : 'property', label: t('eco.prop.buy'), detail: this.what(p), price: p.price, fn: () => { if (this.buy(p.id)) this.eco.menu.close() } })
      // only where there is an inside to see
      if (this.canView(p)) items.push({ icon: 'view', label: t('eco.prop.view'), detail: t('eco.prop.viewInfo'), fn: () => { this.view(p) } })
    }
    else {
      if (p.income) items.push({ icon: 'cash', label: t('eco.prop.collect', { n: this.due(p.id) }), detail: t('eco.prop.rate', { n: p.income }), disabled: this.due(p.id) < 1, fn: () => this.collect(p.id) })
      items.push({ icon: 'minus', label: t('eco.prop.sell', { n: tidy(p.price * 0.6) }), detail: t('eco.prop.sellInfo'), fn: () => this.eco.menu.push(() => this.sure(p)) })
    }
    return { title: p.name, subtitle: p.zone, items }
  }
  sure(p) {
    return { title: t('eco.prop.sure', { name: p.name }), items: [{ icon: 'back', label: t('eco.no'), fn: () => this.eco.menu.pop() }, { icon: 'check', label: t('eco.prop.sell', { n: tidy(p.price * 0.6) }), fn: () => { this.sell(p.id); this.eco.menu.close() } }] }
  }

  // for the phone: what is owned, then what is for sale, nearest first
  overview() {
    const a = this.game.interiors.current?.at || null, me = a ? { x: a[0], z: a[2] } : this.game.player.pos
    const far = (p) => Math.hypot(p.at[0] - me.x, p.at[2] - me.z)
    const l = [...this.list].sort((p, q) => this.own.has(q.id) - this.own.has(p.id) || far(p) - far(q))
    return {
      title: t('eco.app.property'), subtitle: t('eco.prop.sum', { n: this.own.size, due: this.dueAll() }),
      items: l.map((p) => {
        const own = this.own.has(p.id)
        return { icon: p.home ? 'safehouse' : p.type === 'garage' ? 'garage' : 'property', label: p.name, owned: own, price: own ? undefined : p.price, detail: [p.zone, Math.round(far(p)) + ' m', p.income ? t('eco.prop.rate', { n: p.income }) : '', own && p.income ? t('eco.prop.due', { n: this.due(p.id) }) : ''].filter(Boolean).join(', '), fn: () => { this.game.waypoint = { x: p.at[0], z: p.at[2] }; this.game.ui.hud.notify(t('eco.waypoint', { name: p.name }), 'info'); this.eco.menu.close() } }
      }),
    }
  }

  // free floor beside the door, level with it, nothing between
  _spot(p) {
    const w = this.game.world, [x, y, z, yaw] = p.at, s = Math.sin(yaw), c = Math.cos(yaw), side = Math.min(4.5, Math.max(1.7, p.w / 2 + 0.9))
    for (const [a, f] of [[side, 1.2], [-side, 1.2], [side + 0.8, 1.6], [-side - 0.8, 1.6], [1.6, 2.4], [-1.6, 2.4], [0, 3]]) {
      const px = x + c * a + s * f, pz = z - s * a + c * f, g = w.ground(px, pz, y + 1.4, 2.6, _h)
      if (!g || !(Math.abs(g.y - y) < 0.7)) continue
      const gy = g.y
      _p.set(x + s * 0.6, y + 1, z + c * 0.6); _d.set(px, gy + 1, pz).sub(_p)
      const l = _d.length(); _d.multiplyScalar(1 / l)
      if (w.raycast(_p, _d, l + 0.45, _h)) continue
      if (w.ground(px + 0.4, pz, gy + 1.2, 2, _h) && Math.abs(_h.y - gy) > 0.35) continue
      return new THREE.Vector3(px, gy, pz)
    }
    return null
  }

  update(dt) {
    const g = this.game, a = g.player
    if (!this.built) this._build()
    // the viewing is over when the player is no longer in that place (died, was thrown out, the match moved them)
    if (this.viewing && !g.interiors?.busy && g.interiors?.current?.id !== this.viewing.id) this.viewing = null
    if (this.after && g.time >= this.after.at) { const { p } = this.after; this.after = null; if (a.alive && !a.vehicle && !g.interiors?.current && !this.eco.menu.isOpen && !this.own.has(p.id) && !g.story?.cinema?.active) this.eco.menu.open(() => this.offer(p)) }
    if ((this.t -= dt) <= 0) {
      this.t = 0.3
      const near = []
      if (!g.interiors?.current) for (const p of this.list) {
        const d = Math.hypot(p.at[0] - a.pos.x, p.at[2] - a.pos.z)
        if (!(d < SEE)) continue
        if (!p.spot && p.tries < 6 && g.world.ready(p.at[0], p.at[2], 12)) { p.tries++; p.spot = this._spot(p) }
        if (p.spot) { p.d = d; near.push(p) }
      }
      near.sort((p, q) => p.d - q.d)
      for (let i = 0; i < 3; i++) this._mark(i, near[i] || null)
      const p = near[0]
      if (p && !a.vehicle && a.alive && this.due(p.id) >= 10 && a.pos.distanceTo(p.spot) < 1.4) this.collect(p.id)
    }
    for (const m of this.pool) if (m.visible) { m.rotation.y += dt * 1.6; m.position.y = m.userData.y + Math.sin(g.time * 2.2) * 0.07 }
  }

  _mark(i, p) {
    let m = this.pool[i]
    if (!p) { if (m) m.visible = false; return }
    // not in the picture while a story scene plays
    const own = this.own.has(p.id), show = (!own || this.due(p.id) >= 10) && !this.game.story?.cinema?.active
    if (!show) { if (m) m.visible = false; return }
    this.kit ||= [houseGeometry(), cashGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x2bff8a, emissiveIntensity: 0.22 })]
    if (!m) { m = this.pool[i] = new THREE.Mesh(this.kit[0], this.kit[2]); m.castShadow = true; m.name = 'property' }
    if (!m.parent) this.game.scene.add(m)
    m.geometry = this.kit[own ? 1 : 0]
    m.position.set(p.spot.x, m.position.y, p.spot.z); m.userData.y = p.spot.y + 0.75; m.visible = true
  }

  stop() {
    this.game.blipSources.delete(this.blips)
    for (const i of this.items.splice(0)) i.remove()
    for (const f of this.offs || []) f(); this.offs = null
    this.viewItem?.remove(); this.viewItem = null; this.viewing = null; this.after = null
    for (const m of this.pool.splice(0)) m.removeFromParent()
    if (this.kit) { for (const k of this.kit) k.dispose(); this.kit = null }
  }

  save() { const o = {}; for (const [id, n] of this.own) o[id] = +n.toFixed(1); return o }
  load(d) { this._build(); this.own.clear(); for (const p of this.list) if (Number.isFinite(d?.[p.id])) this.own.set(p.id, Math.max(0, Math.min(p.income * FULL, d[p.id]))) }
}

const tint = (geo, hex) => { const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g }

function houseGeometry() {
  const s = new THREE.Shape([[-0.24, -0.26], [0.24, -0.26], [0.24, 0.04], [0.34, 0.04], [0, 0.34], [-0.34, 0.04], [-0.24, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)))
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -0.08)
  const l = [tint(body, 0x25d07a)]
  for (const z of [0.105, -0.105]) l.push(tint(new THREE.BoxGeometry(0.13, 0.22, 0.02).translate(0, -0.15, z), 0xf4fff8), tint(new THREE.BoxGeometry(0.1, 0.09, 0.02).translate(0, 0.08, z), 0xf4fff8))
  return mergeGeometries(l)
}
function cashGeometry() {
  const l = []
  for (let i = 0; i < 3; i++) l.push(tint(new THREE.BoxGeometry(0.52, 0.09, 0.27).rotateY((i - 1) * 0.16).translate(0, -0.1 + i * 0.1, 0), i % 2 ? 0x2fc777 : 0x25b56a), tint(new THREE.BoxGeometry(0.12, 0.094, 0.276).rotateY((i - 1) * 0.16).translate(0, -0.1 + i * 0.1, 0), 0xf6f1e0))
  return mergeGeometries(l)
}
