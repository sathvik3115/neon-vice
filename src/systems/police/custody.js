// Arrests: baton, handcuffs, being pulled out of a car, the ride to the station and the hospital bill.
// The host decides; what happens to a player's own body runs on that player's machine (`local*`).
import * as THREE from 'three'
import { addStrings, t } from '../../ui/i18n.js'
import { LEVELS, difficulty } from './levels.js'

addStrings('en', { 'police.busted': 'BUSTED', 'police.fine': 'Fine paid: ${n}. Weapons taken.', 'police.release': 'Released from the {name} station', 'police.bill': 'Hospital bill: ${n}', 'police.ward': 'Discharged from the {name} hospital' })
addStrings('nl', { 'police.busted': 'GEPAKT', 'police.fine': 'Boete betaald: ${n}. Wapens afgenomen.', 'police.release': 'Vrijgelaten uit bureau {name}', 'police.bill': 'Ziekenhuisrekening: ${n}', 'police.ward': 'Ontslagen uit ziekenhuis {name}' })

const BILL = 250
const _d = new THREE.Vector3()

export class Custody {
  constructor(S) { this.S = S; this.game = S.game; this.trip = null }

  isDown(p) {
    if (p === this.game.player) { const s = this.game.local.mover?.state; return s === 'ragdoll' || s === 'getup' }
    return !!(p._mvF & 64) || !!p.vis.ragdollActive
  }

  // ---- host ----
  strike(n, p) {
    const g = this.game, k = g.wanted.info(p.id), dx = p.pos.x - n.pos.x, dz = p.pos.z - n.pos.z, l = Math.hypot(dx, dz) || 1
    n.playFire()
    g.sysSend('police', { k: 'sw', i: n.id })
    g.audio?.play('whoosh', { pos: n.pos })
    _d.set(dx / l, 0, dz / l)
    const fast = Math.hypot(p.vel.x, p.vel.z) > 5.5
    if (Math.random() < (fast ? 0.45 : 0.15)) return
    k.blows = g.time - (k.blowT ?? -9) < 9 ? (k.blows || 0) + 1 : 1
    k.blowT = g.time
    const floor = k.blows >= 3
    if (floor) k.blows = 0
    g.hurt(p, 7 * difficulty(g).dmg, { by: n, dir: _d, zone: 'torso', weapon: 'baton' })
    const m = { k: 'hit', d: [+_d.x.toFixed(2), +_d.z.toFixed(2)], f: floor ? 1 : 0 }
    if (p === g.player) this.localHit(m); else g.sysSend('police', m, p.id)
  }

  cuff(p, n, dt, down) {
    const g = this.game, k = g.wanted.info(p.id)
    if (p.wanted > 2 || p.busted > g.time) return
    if (g.time - (k.cuffAt ?? -9) > 0.35) k.cuffT = 0
    if (k.cuffAt !== g.time) { k.cuffAt = g.time; k.cuffT += dt }
    if (k.cuffT > (down ? 0.7 : 1.3)) this.bust(p, n)
  }

  pullOut(p, n) {
    const g = this.game
    if (!p.vehicle) return
    if (p === g.player) g.local.entry.leave(true); else g.sysSend('police', { k: 'out' }, p.id)
    g.wanted.info(p.id).blowT = g.time
  }

  bust(p, n) {
    const g = this.game, stars = p.wanted || 1, fine = LEVELS[Math.min(stars, 6)].fine
    p.busted = g.time + 9
    this.S.voice.say('cuffed', n ? n.pos : p.pos, n?.seed)
    g.wanted.clear(p, 'busted')
    g.events.emit('busted', { actor: p, fine })
    const m = { k: 'bust', f: fine }
    if (g.mission?.def?.stages?.length) g.mission.playerDied?.(p)
    if (p === g.player) this.localBust(m); else g.sysSend('police', m, p.id)
  }

  // ---- the player's own machine ----
  localHit(m) {
    const g = this.game, mv = g.local?.mover
    if (!mv || g.player.vehicle || mv.scripted) return
    if (m.f) mv.ragdoll(new THREE.Vector3(m.d[0] * 3.2, 1.6, m.d[1] * 3.2)); else mv.stagger(new THREE.Vector3(m.d[0], 0, m.d[1]), 0.4)
    g.audio?.play('thud', { pos: g.player.pos, volume: 0.7 })
  }

  localBust(m) {
    const g = this.game, l = g.local, a = g.player
    if (!l || !a.alive || this.trip) return
    const staged = !!g.mission?.def?.stages?.length
    if (a.vehicle) l.entry.leave(true)
    l.frozen = true
    g.ui.hud.banner(t('police.busted'), '', 'wasted')
    g.audio?.play('busted')
    const pay = Math.min(m.f, l.cash)
    let to = null
    if (staged) { const s = g.mission.spawnFor(a, true); to = { at: s } } else to = this.S.places.nearest('stations', a.pos.x, a.pos.z)
    this.trip = { t: 0, step: 0, to, emote: 'handsup', wait: 2.8, done: () => {
      if (staged) l.giveLoadout(g.mission.loadout || ['pistol'])
      if (pay) g.spend(pay)
      if (!staged) { g.ui.hud.notify(t('police.fine', { n: pay }), 'warn'); g.ui.hud.notify(t('police.release', { name: to.name }), 'info') }
      a.hp = Math.max(a.hp, 60)
    } }
    l.giveLoadout([])
  }

  // after dying in free roam alone: the nearest hospital instead of the street
  localWard(from) {
    const g = this.game, l = g.local, to = this.S.places.nearest('hospitals', from.x, from.z)
    if (!to || this.trip) return
    l.frozen = true
    const pay = Math.min(Math.max(0, BILL - 100), l.cash)
    g.ui.hud.fade?.(true, 0.01)
    this.trip = { t: 9, step: 1, to, emote: null, wait: 0, done: () => { if (pay) l.cash -= pay; g.ui.hud.notify(t('police.bill', { n: BILL }), 'warn'); g.ui.hud.notify(t('police.ward', { name: to.name }), 'info') } }
  }

  update(dt) {
    const T = this.trip, g = this.game
    if (!T) return
    const l = g.local, a = g.player
    T.t += dt
    a.emote = T.step < 2 ? T.emote : null
    if (T.step === 0 && T.t > T.wait) { T.step = 1; T.t = 0; g.ui.hud.fade?.(true, 0.7) } else if (T.step === 1 && T.t > 0.8) {
      const p = T.to.at
      T.step = 2; T.t = 0
      l.teleport(p.x, p.y + 0.6, p.z, p.yaw || 0)
    } else if (T.step === 2) {
      const p = T.to.at
      const ok = g.world.ready(p.x, p.z, 45)
      if (!ok && T.t < 20) { l.body.pos.set(p.x, p.y + 0.6, p.z); l.body.vel.set(0, 0, 0); return }
      const gr = g.world.ground(p.x, p.z, p.y + 3, 12)
      l.teleport(p.x, (gr ? gr.y : p.y) + 0.05, p.z, p.yaw || 0)
      this.finish()
      g.ui.hud.fade?.(false, 0.8)
    }
  }

  finish() {
    const T = this.trip
    if (!T) return
    this.trip = null
    this.game.player.emote = null
    this.game.local.frozen = false
    T.done()
  }

  stop() { this.trip = null; if (this.game.local) this.game.local.frozen = false }
}
