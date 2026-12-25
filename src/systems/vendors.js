// Street vendors: carts on the pavement with somebody behind them, a queue in front and something to buy for the player.
// The host runs people and carts (carts are props, so cars, blows and blasts work on them); guests get a list of stands.
// game.vendors: near(x, z, r), join(actor, ped), stats(); events: vendorOpen, vendorWrecked { stand, by }
import { Vector3 } from 'three'
import { t } from '../ui/i18n.js'
import { hashSeed } from '../chars/looks.js'
import './vendors/strings.js'
import { floorAt } from './peds/move.js'
import { drop, start } from './peds/tasks.js'
import { prime } from './peds/brain.js'
import { KIND, openAt } from './vendors/goods.js'
import { CARTS } from './vendors/models.js'
import { KINDS, geometryOf } from './props/kinds.js'
import { sites } from './vendors/sites.js'
import { Van } from './vendors/van.js'
import { News } from './city/news.js'

const R = Math.random, one = (l) => l[Math.floor(R() * l.length)]
const NEAR = 112, FAR = 165, QUEUE = 3
const _p = { x: 0, y: 0, z: 0 }, _hit = {}, V = new Vector3(), P = new Vector3()
const LINE = [[0.05, 1.05], [0.85, 1.35], [1.75, 1.45]], STEP = 1   // customers come up from this far in front of their place

export default class Vendors {
  static id = 'vendors'
  static order = 48

  constructor(game) { this.game = game; game.vendors = this; this.list = []; this.on = false; this.ms = 0; this.count = { served: 0, sold: 0, wrecked: 0 } }

  start() {
    const g = this.game
    this.on = true
    this.list = []; this.plan = null; this.live = []; this.shared = []; this.items = new Map(); this.t = 0; this.tellT = 0; this.mapT = 0; this.gift = null
    this.news = new News(g); this.news.start()
    if (g.city) g.city.news = this.news
    this.van = new Van(this)
    this.first = 6
    this.blip = (l) => { if (g.time < this.mapT) for (const s of this.shared) l.push({ x: s.x, z: s.z, kind: 'vendor', label: name(s).replace(/^./, (c) => c.toUpperCase()) }) } // ui: own map icon
    g.blipSources?.add(this.blip)
    this.offs = [g.events.on('robbed', (e) => { const s = e.npc?.stand; if (s && g.isHost) { s.shut = this.clock + 14; this.leave(s) } }), g.events.on('npcKilled', ({ npc }) => { const s = npc?.stand; if (s && g.isHost) { s.shut = this.clock + 22; s.vendor = null; s.manned = false; this._disperse(s); this.changed = true } })]
  }
  stop() {
    if (!this.on) return
    this.on = false
    for (const f of this.offs) f()
    for (const s of this.live) this._unclaim(s)
    for (const i of this.items.values()) i.remove()
    this.items.clear(); this.van.stop(); this.news.stop()
    this.game.blipSources?.delete(this.blip)
    this.list = []; this.live = []; this.shared = []
  }

  // behind the loading screen
  warm() {
    if (!this.on) return []
    const S = this.game.props?.on ? this.game.props.stock : null
    for (const k in CARTS) {
      if (S?.kinds[k]) continue
      KINDS[k].ready ||= geometryOf(k)
      if (S) { const mesh = S._mesh(k, KINDS[k].max || 8); mesh.count = 0; mesh.visible = false; S.kinds[k] = { mesh, list: [] } }
    }
    this.van.build()
    return this.van.mesh.parent ? [] : [this.van.mesh]
  }

  get clock() { return this.game.city?.memory.clock ?? 0 }
  near(x, z, r = 30) { let b = null, bd = r; for (const s of this.shared) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s } } return b }

  // ---- open or not ----
  _open(s) {
    const g = this.game
    if (s.shut > this.clock || s.wreck > this.clock) return false
    if (s.match) return !!this.news.matchOn()
    // half of them do not come to a district that is afraid
    if (s.seed % 2 && (g.city?.deeds?.fear(s.zone) || 0) > 0.5) return false
    const rain = g.weather?.rain ?? 0
    return openAt(s.kind, g.sky.hour) && rain < (KIND[s.kind].shade ? 0.85 : 0.45)
  }

  // ---- standing them up and clearing them away (host) ----
  _raise(s) {
    const g = this.game, w = g.world, c = g.npcs.crowd
    while (s.i < s.cands.length) {
      const q = s.cands[s.i], y0 = g.nav.heightAt(q.x, q.z), f = y0 === null ? null : w.ground(q.x, q.z, y0 + 1.6, 3.4, _hit), y = f?.y
      let ok = !!f && f.normal.y > 0.94 && Math.abs(y - y0) < 1.2
      if (ok) for (let k = 0; k < 8 && ok; k++) { const a = q.yaw + k * 0.785; V.set(Math.sin(a), 0, Math.cos(a)); if (w.raycast(P.set(q.x, y + 0.9, q.z), V, 1.25, _hit) || w.raycast(P.set(q.x, y + 2.1, q.z), V, 1.1, _hit)) ok = false; const h = w.ground(q.x + V.x * 0.8, q.z + V.z * 0.8, y + 1, 2, _hit); if (!h || Math.abs(h.y - y) > 0.16) ok = false }
      if (ok && w.raycast(P.set(q.x, y + 1, q.z), V.set(0, 1, 0), 2.2, _hit)) ok = false
      if (ok) { s.x = q.x; s.y = y; s.z = q.z; s.yaw = q.yaw; s.ok = true; return }
      s.i++
    }
    s.bad = true
  }
  at(s, lx, lz) { const a = Math.sin(s.yaw), c = Math.cos(s.yaw); return { x: s.x + lx * c + lz * a, z: s.z - lx * a + lz * c } }

  _cart(s) {
    const g = this.game, p = g.props?.spawn('cart_' + s.kind, s.x, s.y, s.z, { yaw: s.yaw, tint: s.tint })
    if (!p) return false
    p.keep = true
    s.cart = p
    this._claim(s)
    return true
  }
  // walkers go round the cart, and nobody's bump closes the pavement in front of it
  _claim(s) {
    const c = this.game.npcs.crowd, G = c.grid, q = (x, z) => this.at(s, x, z)
    this._unclaim(s)
    s.things = [-0.4, 0.4].map(x => ({ ...q(x, 0), r: 0.45, stand: s }))
    c.things.push(...s.things)
    s.kept = LINE.flatMap(([x, z]) => [q(x, z), q(x, z + STEP)]).map(p => G.keep(p.x, p.z))
    s.held = [-0.7, 0, 0.7].map(x => { const p = q(x, 0); return G.hold(p.x, p.z) }); s.grid = G   // it often stands across two squares
  }
  _unclaim(s) {
    const c = this.game.npcs.crowd
    if (!s.things) return
    if (c) c.things = c.things.filter(t => t.stand !== s)
    for (const i of s.kept) if (i >= 0) s.grid.unkeep(i)
    for (const i of s.held) if (i >= 0) s.grid.release(i)
    s.things = null
  }
  _staff(s) {
    const g = this.game, c = g.npcs.crowd, q = this.at(s, 0, -0.8), y = floorAt(g, q.x, q.z, s.y)
    if (y === null) return
    const a = g.npcs.spawn('ped', q.x, y, q.z, { lookKind: 'vendor', seed: s.seed, yaw: s.yaw })
    prime(c, a)
    a.ped.traits.umbrella = !KIND[s.kind].shade
    a.ped.traits.jaywalk = false
    a.stand = s; s.vendor = a
    g.city?.memory.meet(a)
    this._post(s, a, false)
    this.changed = true
  }
  _post(s, a, walk) {
    const c = this.game.npcs.crowd, q = this.at(s, 0, -0.8), base = { x: q.x, z: q.z, yaw: s.yaw, hug: true, free: true, acts: [[null, 1e9]] }
    if (!walk) { start(a, a.ped, 'vend', base); return true }
    if (!c.maySearch()) return false
    const path = c.path(a, a.ped, q.x, q.z)
    if (!path) return false
    start(a, a.ped, 'vend', { path, ...base })
    return true
  }
  // the vendor goes home on foot like anybody else
  leave(s) {
    const a = s.vendor
    s.vendor = null; s.manned = false
    this._disperse(s)
    this.changed = true
    if (!a) return
    a.stand = null; a.crowd = true; a.fixed = false
    if (a.alive && a.ped?.task?.id === 'vend') drop(a, a.ped)
  }
  _disperse(s) { for (const a of s.line) if (a.ped?.task?.id === 'queue') drop(a, a.ped); s.line.length = 0; s.serveT = 0 }
  _clear(s) {
    const g = this.game, a = s.vendor
    this._disperse(s); this._unclaim(s)
    if (a) { a.stand = null; if (g.npcs.byId.has(a.id)) g.npcs.remove(a) }
    if (s.cart && !s.cart.gone) g.props?.remove(s.cart)
    s.vendor = s.cart = null; s.live = false
    this.live.splice(this.live.indexOf(s), 1)
    this.changed = true
  }

  // ---- customers ----
  // the kiosk habit and passers-by: stand in line. Returns a task or null
  join(a, p, s = null) {
    const c = this.game.npcs.crowd
    if (!s) { let bd = 36; for (const q of this.live) { if (!q.vendor || !q.open || q.line.length >= QUEUE) continue; const d = Math.hypot(q.x - a.pos.x, q.z - a.pos.z); if (d < bd) { bd = d; s = q } } }
    if (!s || s.line.length >= QUEUE || s.line.includes(a) || p.lead || p.mates || !c.maySearch() || !this.handy(a, s.x, s.z)) return null
    const i = s.line.length, l = LINE[i], w = this.at(s, l[0], l[1] + STEP), path = c.path(a, p, w.x, w.z, 900)   // a short walk or none: a long search costs a frame
    if (!path) return null
    s.line.push(a)
    return { path, ...this._place(s, i), i0: i, free: true, goal: { x: w.x, z: w.z, n: 2 }, acts: [[null, 1e9]] }
  }
  // on the same pavement? Looking for a way across the street costs a frame and mostly fails
  handy(a, x, z) {
    const G = this.game.npcs.crowd.grid, dx = x - a.pos.x, dz = z - a.pos.z, n = Math.ceil(Math.hypot(dx, dz) / 1.4)
    let road = 0
    for (let i = 1; i < n; i++) if (G.isRoad(G.at(a.pos.x + dx * i / n, a.pos.z + dz * i / n)) && ++road > 1) return false
    return true
  }
  _place(s, i) { const l = LINE[Math.min(i, 2)], q = this.at(s, l[0], l[1]), n = i ? this.at(s, ...LINE[i - 1]) : s; return { x: q.x, z: q.z, yaw: Math.atan2(n.x - q.x, n.z - q.z) } }

  // the order of a queue: who is there first is served first, everybody moves up. place(i): the i-th spot
  lineUp(l, place) {
    for (let i = l.length - 1; i >= 0; i--) { const a = l[i], p = a.ped; if (a.alive && p?.task?.id === 'queue' && (p.mode === 'calm' || p.mode === 'dodge')) continue; l.splice(i, 1); if (p?.task?.id === 'queue') drop(a, p) }
    const away = (a) => a.ped.task.step === 'go' || a.ped.task.step === 'seek' ? 1 : 0
    l.sort((a, b) => away(a) - away(b))
    l.forEach((a, i) => {
      const t0 = a.ped.task
      if (t0.i0 === i) return
      if (away(a)) Object.assign(t0, place(i), { i0: i })
      else start(a, a.ped, 'queue', { ...place(i), i0: i, free: true, acts: [[null, 1e9]] })
    })
  }
  _serve(s, dt) {
    const g = this.game, c = g.npcs.crowd, K = KIND[s.kind], v = s.vendor, l = s.line
    this.lineUp(l, (i) => this._place(s, i))
    const a = l[0], here = a && a.ped.task.step === 'act'
    if (!here) { s.serveT = 0; if (v.ped.task?.step === 'act') v.emote = s.busy; if ((s.idleT -= dt) <= 0) { s.idleT = 5 + R() * 8; s.busy = R() < 0.25 ? one(['wave', 'text', 'watch']) : null; if (R() < 0.4 && c.nearest(s.x, s.z) < 20) c.say(v, 'cry.' + s.kind) } return }
    s.serveT += dt
    const k = s.serveT / K.serve
    a.gaze = v; v.gaze = a
    a.emote = k < 0.2 ? 'point' : k < 0.45 ? 'talk' : null
    v.emote = k > 0.4 && k < 0.65 ? 'talk' : null
    if (k > 0.05 && !s.asked) { s.asked = true; if (R() < 0.6) c.say(a, 'order') }
    if (k < 1) return
    s.serveT = 0; s.asked = false; this.count.served++
    l.shift()
    v.gaze = null; v.vis.reach?.()
    if (R() < 0.6) c.say(R() < 0.5 ? a : v, 'served')
    const walk = one(K.walk), p = a.ped, path = c.stroll(a, p)
    if (path) start(a, p, 'eat', { path, walk: walk === 'photo' ? null : walk, bought: s.kind }); else drop(a, p)
  }

  // ---- one stand, four times a second (host) ----
  _tick(s, dt) {
    const g = this.game, c = g.npcs.crowd, d = c.nearest(s.x, s.z), k = s.cart
    if (d > FAR) { this._clear(s); return }
    const seen = () => c.seen(s.x, s.y, s.z)
    // pushed over, driven through or shot to pieces
    if (k) {
      const b = k.body
      if (k.gone || (b.R[4] < 0.8 || Math.hypot(b.x - s.x, b.z - s.z) > 0.7) && !k.towed) { this._wrecked(s); return }
    }
    const open = this._open(s)
    if (open !== s.open) { s.open = open; this.changed = true; if (open) g.events.emit('vendorOpen', { stand: s }) }
    if (!k) { if (s.wreck <= this.clock && (open || s.shut > this.clock) && (this.first > 0 || d > 60 || !seen()) && !g.vehicles.list.some(v => Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 4)) this._cart(s); return }
    if (s.vendor && !g.npcs.byId.has(s.vendor.id)) { s.vendor = null; s.manned = false; this.changed = true }
    if (!open) {
      if (s.vendor && s.vendor.ped?.mode === 'calm') { const v = s.vendor; if (s.vendor.ped.task?.id === 'vend' && (g.weather?.rain ?? 0) > 0.4) c.say(v, 'rain', true); this.leave(s) }
      // the cart is wheeled away when nobody looks
      if (!s.vendor && s.shut <= this.clock && (d > 70 || !seen())) { g.props.remove(k); s.cart = null; this._unclaim(s) }
      return
    }
    if (!s.vendor) { if (d < NEAR && (this.first > 0 || d > 55 || !seen()) && g.room('people')) this._staff(s); return }
    const v = s.vendor, p = v.ped
    if (!p || v.downT || v.vehicle) return
    if (p.task?.id !== 'vend') {
      if (s.manned) { s.manned = false; this.changed = true; this._disperse(s) }
      if (p.mode !== 'calm') { s.backT = 6 + R() * 6; return }
      if ((s.backT -= dt) <= 0 && c.maySearch()) { s.backT = 3; if (Math.hypot(v.pos.x - s.x, v.pos.z - s.z) > 90 || !this._post(s, v, true)) { if (++s.tries > 5) { s.tries = 0; this.leave(s); s.shut = this.clock + 3 } } else s.tries = 0 }
      return
    }
    const m = p.task.step === 'act'
    if (m !== s.manned) { s.manned = m; this.changed = true }
    if (!m) { this.lineUp(s.line, (i) => this._place(s, i)); return }
    this._serve(s, dt)
    if ((s.callT -= dt) <= 0 && s.vendor && s.open) {
      s.callT = 2 + R() * 4
      if (s.line.length >= (g.weather?.rain > 0.3 ? 1 : QUEUE) || d > 80) return
      const l = c.walkers.filter(a => { const q = a.ped; return q && !a.stand && !a.gang && !a.scene && !a.brain && q.mode === 'calm' && q.task?.id === 'stroll' && !q.crossing && !(q.boughtT > g.time) && Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < 38 && Math.abs(a.pos.y - s.y) < 2 && this.handy(a, s.x, s.z) })
      const a = l.length ? one(l) : null, job = a && this.join(a, a.ped, s)
      if (job) { a.ped.boughtT = g.time + 180; start(a, a.ped, 'queue', job) }
    }
  }

  _wrecked(s) {
    const g = this.game, k = s.cart, by = k.by || (g.vehicles.list.find(v => v.driver?.isPlayer && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 9)?.driver) || null, b = k.body, v = s.vendor
    this._unclaim(s)
    s.cart = null; s.wreck = this.clock + 20; s.open = false; this.count.wrecked++
    k.keep = false
    if (!k.gone) for (const q of (k.K.loot || []).slice(0, 4)) g.props.spawn(q, b.x + (R() - 0.5), b.y + 0.5, b.z + (R() - 0.5), { yaw: R() * 6, tint: s.tint, by, vel: { x: (R() - 0.5) * 3, y: 2 + R() * 1.5, z: (R() - 0.5) * 3 } })
    if (v?.alive && by?.isPlayer) { g.city?.memory.note(v, 'ruined', by); g.wanted.crime(by, 1, { kind: 'vandalism', pos: v.pos }); g.npcs.crowd.say(v, 'ruined', true) }
    this.leave(s)
    this.news.add('stand', s)
    g.events.emit('vendorWrecked', { stand: s, by })
  }

  // ---- the player buys ----
  _use(id) {
    const g = this.game, s = this.shared.find(q => q.id === id)
    if (!s) return
    if (!s.manned) { g.player.vis.reach?.(); this._ask('take', s.id); return }
    this._ask('hello', s.id)
    const K = KIND[s.kind], eco = g.economy
    eco.menu.open(() => ({
      title: name(s), subtitle: eco.mood?.(K.price) || '',
      items: K.items.map(([i, base, hp, sound]) => { const price = s.free ? 0 : eco.price(base, K.price); return { icon: hp ? 'food' : i === 'paper' ? 'message' : i === 'map' ? 'map' : 'heart', label: t('vend.i.' + i), detail: hp ? t('eco.shop.health', { n: hp }) : t('vend.d.' + i), price: price || undefined, fn: () => this._buy(s, i, price, hp, sound) } }),
    }))
  }
  _buy(s, i, price, hp, sound) {
    const g = this.game, me = g.player, hud = g.ui.hud
    if (i === 'disguise' && g.wanted.stars(me.id) > 2) { hud.notify(t('vend.known'), 'warn'); return }
    if (price && !g.economy.pay(price, 'shop', t('vend.i.' + i))) return
    g.economy.menu.close()
    this.count.sold++
    g.audio?.play('till', { pos: me.pos })
    me.vis.reach?.()
    this._ask('buy', s.id, i)
    if (hp && g.economy.bag?.keep('vend.i.' + i, hp, sound)) return   // ui: kept when not hungry
    if (hp) { this.eatT = g.time + 0.5; this.meal = [hp, sound] } else if (i === 'paper') g.economy.menu.open(() => this.news.page())
    else if (i === 'map') { this.mapT = g.time + 300; hud.notify(t('vend.mapped'), 'ok') } else if (i === 'flamingo') hud.notify(t('vend.proud'), 'ok')
    else if (i === 'bouquet' || i === 'rose') { this.gift = i; hud.notify(t('vend.hold'), 'info') }
  }
  _ask(q, id, what = 0) { if (this.game.isHost) this._did(this.game.player, q, id, what); else this.game.sysSend('vendors', { q, i: id, w: what }) }
  _did(actor, q, id, what) {
    const g = this.game, c = g.npcs.crowd, s = id === 'van' ? this.van.stand : Number.isInteger(id) ? this.list[id] : null
    if (!s || !actor || !(Math.hypot(actor.pos.x - s.x, actor.pos.z - s.z) <= 6)) return
    const v = s.vendor
    if (q === 'take') { if (s.manned || !s.cart && s !== this.van.stand) return; g.city?.pay(actor, 0, 'vend.took'); g.props.spawn(one(s.cart?.K.loot || ['can']), s.x, s.y + 1.3, s.z, { by: actor, vel: { x: Math.sin(s.yaw), y: 1.5, z: Math.cos(s.yaw) } }); g.wanted.crime(actor, 1, { kind: 'theft', pos: actor.pos }); return }
    if (v?.ped) { v.gaze = actor; if (q === 'buy') { v.vis.reach?.(); c.say(v, 'served', true); g.city?.memory.word(actor, s.x, s.z, 0.004) } }
    if (q === 'buy' && what === 'disguise' && g.wanted.stars(actor.id) <= 2) { g.wanted.drop(actor, 1); g.city?.pay(actor, 0, 'vend.disguised') }
    if (q === 'buy' && what === 'flamingo') { g.city?.memory.word(actor, s.x, s.z, 0.03); for (const a of c.walkers) if (a.ped && Math.hypot(a.pos.x - actor.pos.x, a.pos.z - actor.pos.z) < 14) { a.gaze = actor; a.ped.gazeT = g.time + 4 } }
  }
  // does this vendor want anything to do with that player?
  _mood(s, actor) { const o = s.vendor?.ped?.mem?.get(actor.id); return !o ? 0 : o.s < -0.4 ? -1 : o.s > 0.6 ? 1 : 0 }

  // ---- what everybody knows: where the stands are ----
  _share() {
    const g = this.game, l = this.live.filter(s => s.cart && (s.open || s.vendor || s.shut > this.clock)).map(s => ({ id: s.id, kind: s.kind, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(3), manned: !!(s.manned && s.open) }))
    const v = this.van.info()
    if (v) l.push(v)
    this._take(l)
    if (g.net) g.sysSend('vendors', { l })
  }
  _take(l) {
    const g = this.game, ids = new Set(l.map(s => s.id))
    this.shared = l
    for (const [id, i] of this.items) if (!ids.has(id)) { i.remove(); this.items.delete(id) }
    for (const s of l) if (!this.items.has(s.id)) this.items.set(s.id, g.interact.add({
      pos: () => { const q = this.shared.find(e => e.id === s.id); if (!q) return null; const p = this.at(q, 0, 0.75); _p.x = p.x; _p.y = q.y; _p.z = p.z; return _p },
      act: 'buy', // ui: the touch button shows a stand
      radius: 1.9, label: () => { const q = this.shared.find(e => e.id === s.id); return q?.manned ? t('vend.buy', { name: name(q) }) : t('vend.take') },
      canUse: () => { const q = this.shared.find(e => e.id === s.id); return !!q && !g.player.aiming && (q.manned || q.id !== 'van') }, onUse: () => this._hello(s.id),
    }))
  }
  _hello(id) {
    const g = this.game, s = this.shared.find(q => q.id === id), live = g.isHost && (id === 'van' ? this.van.stand : this.list[id]), mood = live ? this._mood(live, g.player) : 0
    if (s && s.manned && mood < 0) { g.ui.hud.notify(t('vend.refuse'), 'warn'); g.npcs.crowd.say(live.vendor, 'refuse', true); return }
    if (s) s.free = mood > 0
    if (s?.free) g.ui.hud.notify(t('vend.free'), 'ok')
    this._use(id)
  }
  onNet(from, m) {
    const g = this.game
    if (m.q) { if (g.isHost) this._did(g.actorById(from), m.q, m.i, m.w) } else if (Array.isArray(m.l) && !g.isHost) { this._take(m.l); this.van.told(m.l.find(q => q.id === 'van')) }
  }
  snapshot() { return this.on ? { l: this.shared } : null }
  restore(d) { if (d?.l) { this._take(d.l); this.van.told(d.l.find(q => q.id === 'van')) } }

  update(dt) {
    const g = this.game
    if (!this.on || !g.player) return
    if (this.meal && g.time > this.eatT) { const [hp, sound] = this.meal; this.meal = null; const a = g.player; if (a.alive) { a.hp = Math.min(a.maxHp || 100, a.hp + hp); g.audio?.play(sound, { pos: a.pos }); a.emote = sound === 'bite' ? 'eat' : 'drink'; this.stopT = g.time + 1.8 } }
    if (this.stopT && (g.time > this.stopT || Math.hypot(g.player.vel.x, g.player.vel.z) > 2.5)) { this.stopT = 0; if (g.player.emote === 'eat' || g.player.emote === 'drink') g.player.emote = null }
    this.van.show(dt)
    if (!g.isHost || !g.npcs.crowd?.grid?.ready || !g.props?.on) return
    const t0 = performance.now()
    if (this.first > 0) this.first -= dt
    if (g.npcs.crowd.fill > 0) this.first = Math.max(this.first, 2.5)
    if (!this.plan) {
      if (!g.routines?.doors?.length || !g.room('vendors', 6)) return
      this.work ||= sites(g.npcs.crowd.grid, g.routines.doors)
      const end = performance.now() + 1
      let s
      do s = this.work.next(); while (!s.done && performance.now() < end)
      if (!s.done) return
      this.plan = true; this.work = null
      this.list = s.value.map(q => { const seed = hashSeed('vendor:' + q.id) % 1000; return { ...q, i: 0, y: 0, yaw: 0, seed, tint: KIND[q.kind].tint[seed % 2], line: [], serveT: 0, idleT: 3, callT: 2, backT: 0, tries: 0, shut: -1, wreck: -1, open: false, live: false, manned: false, busy: null } })
    }
    this.van.update(dt)
    if ((this.t -= dt) > 0) return
    const step = 0.25 - this.t
    this.t = 0.25
    if (g.room('vendors', 3)) {
      // one more or one less stand at a time
      let best = null, bd = NEAR
      for (const s of this.list) { if (s.live || s.bad) continue; const q = s.ok ? s : s.cands[s.i], d = g.npcs.crowd.nearest(q.x, q.z); if (d < bd && g.world.ready(q.x, q.z, 8)) { bd = d; best = s } }
      if (best) { if (!best.ok) this._raise(best); if (best.ok) { best.live = true; best.open = false; best.manned = false; this.live.push(best) } }
    }
    for (const s of [...this.live]) this._tick(s, step)
    if ((this.tellT -= step) <= 0 || this.changed) { this.tellT = 4; this.changed = false; this._share() }
    this.ms += (performance.now() - t0 - this.ms) * 0.05
  }

  stats() { return { sites: this.list.length, bad: this.list.filter(s => s.bad).length, live: this.live.map(s => `${s.kind}:${s.cart ? 'cart' : '-'}:${s.vendor ? (s.manned ? 'on' : 'away') : '-'}:${s.line.length}:${s.open ? 1 : 0}`), van: this.van.stats(), ...this.count, ms: +this.ms.toFixed(4) } }
}
const name = (s) => t('vend.' + (s.id === 'van' ? 'van' : s.kind))


