// Everything the local player can do inside. Registered on entering, removed on leaving. Other systems take over a kind
// with interiors.handle(kind, fn); what stands here is the plain default.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { SEAT_H } from '../../game/NPCs.js'
import { COUNT, SONGS } from './strings.js'
import { MENUS } from './kinds.js'

const R = Math.random, _l = new THREE.Vector3(), _w = new THREE.Vector3()
const LOCKED = { vault: 1 }
const RADIUS = { door: 1.25, drawer: 0.95, cupboard: 0.95, fridge: 1.15, vault: 2, lift: 1.1, liftcall: 0.75, sleep: 1.25, dance: 3.2, switch: 0.9 }
const MENU = {
  food: [['burger', 8, 45, 'bite'], ['pancakes', 6, 35, 'bite'], ['coffee', 2, 12, 'gulp']],
  drink: [['beer', 4, 10, 'gulp'], ['daiquiri', 7, 15, 'gulp'], ['cola', 2, 12, 'gulp']],
  grocery: [['sandwich', 4, 25, 'bite'], ['milk', 2, 12, 'gulp'], ['firstaid', 30, 100, 'repair']],
  gym: [['shake', 5, 25, 'gulp'], ['cola', 2, 12, 'gulp']],
}
const secs = (n) => new Promise(r => setTimeout(r, n * 1000))

export class Uses {
  constructor(sys, room) {
    this.sys = sys; this.room = room; this.game = sys.game; this.list = []; this.seat = null; this.juke = null; this.busyT = 0
    const h = room.head, add = (d) => this.list.push(this.game.interact.add(d)), free = () => !this.seat && !sys.busy && this.game.time > this.busyT
    const door = h.anchors.door?.[0] || [0, 0, 0.55, 0]
    add({ pos: room.out(door), radius: 1.35, label: () => t('in.leave'), canUse: free, onUse: () => sys.exit(), priority: 0.02 })
    if (h.anchors.garageBay) add({ pos: room.out(h.anchors.garageBay[0]), radius: 7, inVehicle: true, priority: 0.1, label: () => t('in.driveout'), canUse: (a) => a.seat === 0 && !sys.busy, onUse: () => sys.exit() })
    for (const p of h.parts) {
      if (p.kind === 'lift' || !p.at) continue
      const name = () => t('in.part.' + thing(p)), pos = room.out(p.at)
      add({ pos, radius: RADIUS[p.kind] || 1.1, canUse: free, label: () => t('in.do', { what: t(room.isOpen(p.id) ? 'in.close' : 'in.open').toLowerCase(), thing: name() }).replace(/^./, c => c.toUpperCase()), onUse: () => this.part(p, pos) })
    }
    for (const u of h.uses) {
      const pos = room.out(u.at)
      if (u.bed) pos.lerp(room.out(u.bed, _w).setY(pos.y), 0.4)
      add({ pos, radius: u.r || RADIUS[u.kind] || 0.95, canUse: () => free() && this.can(u), label: () => this.label(u), onUse: () => this.use(u, pos), priority: u.kind === 'dance' ? -0.4 : 0 })
    }
    h.seats.forEach((s, i) => add({ pos: room.out(s.exit || s.at).lerp(room.out(s.at, _w), 0.45), radius: 1, canUse: () => free() && !this.taken(s), label: () => t('in.sit'), onUse: () => this.sit(s), priority: -0.03 }))
    if (h.uses.some(u => u.kind === 'jukebox')) this._music()
  }

  dispose() { if (this.seat) this.stand(true); if (this.emoteT && this.game.player) this.game.player.emote = null; for (const i of this.list) i.remove(); this.list.length = 0; this.juke?.stop?.(); this.juke = null }

  // ---- doors, drawers, cupboards, fridges ----------------------------------------------------------
  part(p, pos) {
    const g = this.game, room = this.room, open = !room.isOpen(p.id)
    if (this.sys.taken('part.' + p.kind, { part: p })) return
    if (p.kind === 'shutter') { this.busyT = g.time + 3; return this.sys.throughBay(p.id) }
    if (LOCKED[p.kind] && open && !room.state.unlocked?.[p.id]) { g.audio?.play('wood', { pos, volume: 0.5 }); g.ui.hud.notify(t('in.locked'), 'warn'); return }
    g.player.vis.reach?.()
    this.sys.setPart(room.place.id, p.id, open)
    g.audio?.play(open ? p.sound || 'wood' : p.kind === 'door' || p.kind === 'fridge' ? 'door' : 'wood', { pos, volume: 0.7 })
    if (!open || !p.loot) return
    const key = room.place.id + ':' + p.id
    if (this.sys.looted.has(key)) return
    this.sys.looted.add(key)
    if (p.loot === 'food') { this.feed(15, 'bite'); g.ui.hud.notify(t('in.snack'), 'ok') } else if (R() < 0.45) { const n = 5 + Math.floor(R() * 36); g.addCash(n, true); g.ui.hud.notify(t('in.loot', { n }), 'ok') } else g.ui.hud.notify(t('in.empty'), 'info')
  }

  feed(hp, sound, emote) {
    const g = this.game, a = g.player
    a.hp = Math.min(a.maxHp || 100, a.hp + hp)
    g.audio?.play(sound || 'gulp', { pos: a.pos })
    this.act(emote || (sound === 'bite' ? 'eat' : 'drink'), 1.8)
  }
  // a short gesture; walking off breaks it
  act(emote, seconds) { const a = this.game.player; a.emote = emote; this.emoteT = this.game.time + seconds; this.busyT = this.game.time + 0.6; this.sys.tell({ em: emote, s: seconds }) }

  // ---- uses ------------------------------------------------------------------------------------------
  can(u) {
    if (u.kind === 'lift' || u.kind === 'liftcall') return !this.room.ride
    return true
  }

  label(u) {
    const st = this.room.state
    if (u.kind === 'tv') return t(st.tv ? 'in.tvoff' : 'in.tv')
    if (u.kind === 'jukebox') return t(st.song ? 'in.jukeoff' : 'in.jukebox')
    if (u.kind === 'lift') return t(u.floor ? 'in.lift0' : 'in.lift1')
    if (u.kind === 'switch') return t('in.light')
    if (u.label) return t('in.' + u.label)
    if (u.kind === 'service') return t('in.service.' + u.id, { n: u.price || 0 })
    return t('in.' + u.kind)
  }

  use(u, pos) {
    const g = this.game, room = this.room, hud = g.ui.hud, id = room.place.id
    this.busyT = g.time + 0.35
    if (this.sys.taken(u.kind, { use: u, pos })) return
    switch (u.kind) {
      case 'service': return this.service(u, pos)
      case 'sleep': return this.sleep(u)
      case 'tap': case 'water': return this.feed(3, 'gulp')
      case 'vending': if (!g.spend(2)) return hud.notify(t('in.poor'), 'warn'); g.audio?.play('vending', { pos }); this.busyT = g.time + 2.2; return void this.sys.later(1.3, () => { if (this.list.length) this.feed(12, 'gulp') })
      case 'tv': this.sys.set(id, { tv: st(room.state.tv) }); g.audio?.play('click', { pos }); if (room.state.tv) this.chatter(); return
      case 'jukebox': this.sys.set(id, { song: room.state.song ? 0 : 1 + Math.floor(R() * SONGS.length) }); g.audio?.play('uiPick', { pos }); if (room.state.song) hud.notify(t('in.song', { name: SONGS[room.state.song - 1] }), 'info'); return
      case 'switch': this.sys.set(id, { dark: { ...room.state.dark, [u.group]: !room.state.dark[u.group] } }); g.audio?.play('click', { pos }); return
      case 'lift': return this.sys.lift(id, u.floor, u.floor ? 0 : 1)
      case 'liftcall': g.audio?.play('click', { pos }); return this.sys.lift(id, null, u.floor)
      case 'knock': return this.sys.knock(pos)
      case 'pole': return this.pole(u)
      case 'firebell': { const w = /* nv-audio */ g.audio?.play('fireBell', { loop: true, pos, volume: 0.9 }); this.busyT = g.time + 4; this.sys.later(3.5, () => { w?.stop?.(); if (this.list.length) hud.notify(t('in.drill'), 'info') }); return this.sys.drill() }
      case 'bell': g.audio?.play('phoneRing', { pos, volume: 0.35 }); { const a = this.staff(); if (a) this.sys.call(a) } return
      case 'phone': return this.phone()
      case 'atm': g.audio?.play('atm', { pos }); return this.panel('in.atm.title', [t('in.atm.cash', { n: g.local.cash }), t('in.atm.down')])
      case 'terminal': g.audio?.play('phoneDial', { pos, volume: 0.25 }); return this.panel('in.sys.' + u.sys, [0, 1, 2].map(i => t(`in.sys.${u.sys}.${i}`, { n: g.player.wanted || 0 })))
      case 'wardrobe': g.audio?.play('doorSlide', { pos, volume: 0.5 }); this.act('shrug', 1.6); g.events.emit('wardrobe', { id }); return
      case 'shower': g.audio?.play('splash', { pos, volume: 0.35 }); this.busyT = g.time + 2.5; g.player.hp = Math.min(g.player.maxHp || 100, g.player.hp + 5); return this.act('clap', 2.4)
      case 'shop': return this.shop(u, pos)
      case 'pool': g.audio?.play('click', { pos }); this.act('point', 0.9); this.sys.later(0.35, () => g.audio?.play('wood', { pos, volume: 0.5 })); return
      case 'dance': return this.act('dance', 60)
      case 'copier': g.audio?.play('camera', { pos }); this.sys.later(0.6, () => g.audio?.play('till', { pos, volume: 0.25 })); return
      case 'weights': g.audio?.play('metal', { pos, volume: 0.4 }); return this.act('handsup', 2.2)
      case 'bag': g.player.vis.punch?.(); g.audio?.play('punch', { pos }); this.sys.tell({ hit: 1 }); return
      case 'heal': {
        const a = g.player
        if (a.hp >= (a.maxHp || 100)) return hud.notify(t('in.fine'), 'info')
        if (!g.spend(50)) return hud.notify(t('in.poor'), 'warn')
        a.hp = a.maxHp || 100; g.audio?.play('repair', { pos, volume: 0.4 }); return hud.notify(t('in.healed'), 'ok')
      }
    }
  }

  staff() { const id = `in:${this.room.place.id}:`; let best = null, bd = 9; for (const n of this.game.npcs.list) if (n.alive && String(n.id).startsWith(id) && this.staffRole(n)) { const d = n.pos.distanceTo(this.game.player.pos); if (d < bd) { bd = d; best = n } } return best }
  staffRole(n) { const k = +String(n.id).split(':')[2]; let i = 0; for (const d of this.room.head.npcs) { const c = d.n || d.seats || 1; if (k < i + c) return d.does === 'serve'; i += c } return false }

  chatter() { this.tvT = this.game.time + 1.2 }

  _music() {
    const u = this.room.head.uses.find(q => q.kind === 'jukebox')
    this.jukeAt = this.room.out([u.at[0], 1, u.at[2]])
  }

  // list panel through the shared overlay
  panel(title, rows, onPick) {
    const g = this.game
    g.modal.open('interior', { onClose: () => { if (g.ui.menuPanel.isOpen) g.ui.menuPanel.close() } })
    const items = rows.map((r, i) => typeof r === 'string' ? { id: 'r' + i, label: r } : r)
    g.ui.menuPanel.open({ title: t(title), items, cash: onPick ? g.local.cash : undefined, onPick: (id) => { if (onPick) onPick(id); else g.ui.menuPanel.close() }, onClose: () => { if (g.modal.id === 'interior') g.modal.close() } })
  }

  shop(u, pos) {
    const g = this.game, hud = g.ui.hud, a = this.staff()
    if (a) this.sys.call(a)
    const look = { id: 'look', label: t('in.item.look') }, done = () => g.ui.menuPanel.close()
    const menu = MENU[u.shop] || MENUS[u.shop]
    if (menu) return this.panel('in.shop.' + u.shop, [...menu.map(([id, price, hp]) => ({ id, price, label: t('in.item.' + id), detail: hp ? t('in.item.hp', { n: hp }) : '' })), look], (id) => {
      const m = menu.find(q => q[0] === id); done()
      if (!m) return
      if (!g.spend(m[1])) return hud.notify(t('in.poor'), 'warn')
      g.audio?.play('till', { pos }); this.sys.later(0.5, () => { if (m[2]) this.feed(m[2], m[3]); else { if (m[3]) g.audio?.play(m[3], { pos }); hud.notify(t('in.bought', { name: t('in.item.' + m[0]) }), 'ok') } })
    })
    if (u.shop === 'ammo') return this.panel('in.shop.ammo', [{ id: 'ammo', price: 60, label: t('in.item.ammo') }, look], (id) => {
      done()
      if (id !== 'ammo') return
      if (!Object.keys(g.local.inv.items).some(k => k !== 'fist' && k !== 'bat')) return hud.notify(t('in.noguns'), 'warn')
      if (!g.spend(60)) return hud.notify(t('in.poor'), 'warn')
      g.local.inv.addAmmo(0.5); g.audio?.play('till', { pos }); g.audio?.play('reload', { pos })
    })
    if (u.shop === 'garage') return this.panel('in.shop.garage', [{ id: 'fix', price: 100, label: t('in.item.repair') }, look], (id) => {
      done()
      if (id !== 'fix') return
      const v = g.vehicles.list.find(q => this.room.holds(q.pos))
      if (!v) return hud.notify(t('in.nocar'), 'warn')
      if (!g.spend(100)) return hud.notify(t('in.poor'), 'warn')
      g.vehicles.repair(v); hud.notify(t('in.repaired'), 'ok')
    })
    this.panel('in.shop.' + u.shop, [look], done)
  }

  // something the house does for you or lets you do: pay, a gesture, a sound, a line about it
  // u: { id, price, hp, emote, sound, time, sit (a seat index you take meanwhile) }
  service(u, pos) {
    const g = this.game, hud = g.ui.hud
    if (u.price && !g.spend(u.price)) return hud.notify(t('in.poor'), 'warn')
    const a = this.staff()
    if (a) this.sys.call(a)
    const time = u.time || 2
    g.audio?.play(u.sound || (u.price ? 'till' : 'uiPick'), { pos, volume: 0.6 })
    // a drum kit: beat = how many hits
    for (let i = 1; i < (u.beat || 0); i++) this.sys.later(i * 0.27, () => { if (this.list.length) g.audio?.play(['thud', 'wood', 'thud', 'metal'][i % 4], { pos, volume: i % 2 ? 0.45 : 0.8 }) })
    this.act(u.emote || 'point', time)
    this.busyT = g.time + time
    this.sys.later(time, () => {
      if (!this.list.length) return
      if (u.hp) g.player.hp = Math.min(g.player.maxHp || 100, g.player.hp + u.hp)
      // a game of chance: win: [odds, how many times the stake comes back]
      if (u.win && Math.random() < u.win[0]) { const n = u.price * u.win[1]; g.addCash(n, true); g.audio?.play('cash', { pos }); return hud.notify(t('in.done.' + u.id + '.win', { n }), 'ok') }
      hud.notify(t('in.done.' + u.id), u.win ? 'info' : 'ok')
    })
  }

  // down the pole: hands on, a second of falling, a soft landing
  pole(u) {
    const g = this.game, l = g.local, a = g.player, top = this.room.out(u.top, new THREE.Vector3()), foot = this.room.out(u.foot, new THREE.Vector3()), T = 1.15
    const yaw = Math.atan2(foot.x - top.x, foot.z - top.z) + Math.PI
    let k = 0
    top.addScaledVector(_w.set(foot.x - top.x, 0, foot.z - top.z).normalize(), 0.34)
    this.busyT = g.time + T + 0.6; a.emote = 'handsup'; this.sys.tell({ em: 'handsup', s: T })
    /* nv-audio */ g.audio?.play('poleSlide', { pos: a.pos, volume: 0.9 })
    l.mover.update = (dt) => {
      k += dt
      const q = Math.min(1, k / T), y = top.y + (foot.y - top.y) * q * q * (1.6 - 0.6 * q)
      l.body.pos.set(top.x, y, top.z); l.body.vel.set(0, 0, 0); a.pos.copy(l.body.pos); a.vel.set(0, 0, 0); a.yaw = yaw; a.grounded = true
      if (q < 1 && !this.sys.moved && a.alive) return
      delete l.mover.update
      a.emote = null
      if (a.alive && !this.sys.moved) { l.body.pos.copy(foot); a.pos.copy(foot); l.mover.settle?.(); g.audio?.play('step', { surf: 0, pos: foot, volume: 0.8 }) }
    }
  }

  phone() {
    const g = this.game, say = (text) => { g.audio?.play('phoneDial'); this.act('phone', 5); this.sys.later(1.3, () => g.ui.hud.subtitle(t('in.phone.who'), text, 4)) }
    this.panel('in.phone.title', ['time', 'weather', 'wrong'].map(id => ({ id, label: t('in.phone.' + id) })), (id) => {
      g.ui.menuPanel.close()
      say(id === 'time' ? t('in.phone.time.say', { n: g.sky.clock }) : id === 'weather' ? t('in.wx.' + (g.weather?.state || 'clear')) : t('in.say.wrong.' + Math.floor(R() * COUNT.wrong)))
    })
  }

  // ---- seats and beds -----------------------------------------------------------------------------------
  taken(s) {
    this.room.out(s.at, _w)
    const g = this.game
    for (const n of g.npcs.list) if (n.sit && n.alive && Math.abs(n.pos.y - _w.y) < 1.2 && (n.pos.x - _w.x) ** 2 + (n.pos.z - _w.z) ** 2 < 0.2) return true
    for (const n of g.remotePlayers.values()) if (n.sit && Math.abs(n.pos.y - _w.y) < 1.2 && (n.pos.x - _w.x) ** 2 + (n.pos.z - _w.z) ** 2 < 0.2) return true
    return false
  }

  sit(s) {
    const kind = s.kind === 'stool' ? 'stool' : s.kind === 'bench' ? 'bench' : 'chair'
    this.hold({ at: this.room.out(s.at, new THREE.Vector3()), yaw: this.room.dir(s.yaw), kind, up: SEAT_H[kind], exit: this.room.out(s.exit || s.at, new THREE.Vector3()) })
    this.game.audio?.play('step', { surf: 0, volume: 0.3 })
    this.game.ui.hud.notify(t('in.stand'), 'info')
  }

  // the body stays where it is put until the player asks to move
  hold(seat) {
    if (this.seat) this.stand(true)
    const inv = this.game.local.inv
    seat.gun = inv.current; if (inv.current !== 'fist') inv.select('fist')
    const g = this.game, l = g.local, m = l.mover, a = g.player
    a.emote = null
    this.seat = seat; seat.t = 0
    g.npcs.setSit(a, seat.kind)
    m.update = (dt, cmd) => {
      seat.t += dt
      l.body.pos.copy(seat.at); l.body.vel.set(0, 0, 0)
      a.pos.copy(seat.at); a.vel.set(0, 0, 0); a.yaw = seat.yaw; a.grounded = true; a.crouch = false; a.aiming = false
      if (seat.t > 0.45 && !this.sys.busy && !l.frozen && (cmd.mag > 0.3 || cmd.jump) && !seat.stay) this.stand()
    }
    this.sys.tell({ sit: seat.kind, y: seat.yaw })
  }

  stand(quiet) {
    const g = this.game, s = this.seat, l = g.local, a = g.player
    this.seat = null
    if (!s || !l) return
    delete l.mover.update
    if (s.gun && s.gun !== 'fist' && l.inv.current === 'fist') l.inv.select(s.gun)
    g.npcs.setSit(a, null)
    if (!quiet || this.room.holds(l.body.pos)) { l.body.pos.copy(s.exit); l.body.vel.set(0, 0, 0); a.pos.copy(s.exit); l.mover.settle?.() }
    this.busyT = g.time + 0.4
    this.sys.tell({ sit: 0 })
  }

  async sleep(u) {
    const g = this.game, run = this.sys.run, exit = this.room.out(u.exit, new THREE.Vector3())
    this.hold({ at: this.room.out(u.bed, new THREE.Vector3()), yaw: this.room.dir(u.bedYaw), kind: 'lie', up: 0, exit, stay: true })
    this.busyT = g.time + 5
    await secs(1.4); if (this.sys.run !== run || !this.seat) return
    await g.ui.hud.fade(true, 0.9); if (this.sys.run !== run) return g.ui.hud.fade(false, 0)
    if (this.seat) { g.player.hp = g.player.maxHp || 100; g.events.emit('sleep', { hours: 6, id: this.room.place.id }) }
    await secs(0.7)
    if (this.sys.run === run && this.seat) this.stand()
    await g.ui.hud.fade(false, 0.9)
    if (this.sys.run === run && g.player?.alive) g.ui.hud.notify(t('in.slept'), 'ok')
  }

  // after everybody has been posed
  update() {
    const g = this.game, a = g.player, st = this.room.state
    if (this.seat) {
      if (a.vehicle || !a.alive || this.sys.moved) this.stand(true)
      else this.sys.lay(a, this.seat.kind, this.seat.up)
    }
    if (this.emoteT) { const s = Math.hypot(a.vel.x, a.vel.z); if (g.time > this.emoteT || s > 0.6 || !a.alive) { this.emoteT = 0; a.emote = null; this.sys.tell({ em: 0 }) } }
    if (this.jukeAt) {
      if (st.song && !this.juke) this.juke = g.audio?.play('club', { loop: true, pos: this.jukeAt, volume: 0.5 }) || { stop() {} }
      else if (!st.song && this.juke) { this.juke.stop?.(); this.juke = null }
    }
    if (st.tv && this.tvT && g.time > this.tvT) {
      this.tvT = g.time + 9 + R() * 7
      const u = this.room.head.uses.find(q => q.kind === 'tv')
      if (u && this.room.out(u.at, _l).distanceTo(a.pos) < 5) g.ui.hud.subtitle('TV', t('in.say.tv.' + Math.floor(R() * COUNT.tv)), 4)
    }
  }
}
const st = (v) => v ? 0 : 1
const thing = (p) => p.kind === 'door' ? (p.label === 'staff' || p.label === 'room' || p.label === 'cell' ? p.label : 'door') : p.label === 'locker' ? 'locker' : p.kind
