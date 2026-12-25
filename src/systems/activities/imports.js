// The import garage in Neonport: lists of cars somebody overseas wants. Condition decides the price.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { money } from '../../ui/dom.js'
import { getCarDef } from '../../vehicles/CarModels.js'

const LISTS = [
  ['regent', 'pico', 'palmetto', 'hauler', 'taxi', 'marrow'],
  ['stallion', 'riptide', 'razor', 'limo', 'packhorse', 'police'],
  ['kestrel', 'belmonte', 'navaja', 'bayline', 'ambulance', 'gravelback'],
  ['phantasma', 'navaja', 'belmonte', 'swat', 'firetruck', 'limo'],
]
const WORTH = { regent: 500, pico: 400, palmetto: 650, hauler: 550, taxi: 600, marrow: 700, stallion: 1100, riptide: 1100, razor: 1300, limo: 1600, packhorse: 1200, police: 1800, kestrel: 1800, belmonte: 1700, navaja: 2600, bayline: 1500, ambulance: 1500, gravelback: 1600, phantasma: 3500, swat: 3000, firetruck: 2600 }
const BONUS = [2500, 5000, 8000, 15000]

export class Imports {
  constructor(game, progress, send) { this.game = game; this.progress = progress; this.send = send }

  start(yard) {
    this.stop()
    if (!yard) return
    const g = this.game, [x, y, z, yaw] = yard, at = this.at = { x, y, z, yaw }
    this.blips = (l) => l.push({ x, z, kind: 'garage', label: t('jobs.import') })
    g.blipSources.add(this.blips)
    const pos = new THREE.Vector3(x, y, z)
    this.items = [
      g.interact.add({ pos, radius: 5, inVehicle: true, priority: 0.3, label: () => (this.wants(g.player.vehicle) ? t('jobs.import.sell', { name: g.player.vehicle.def.name }) : t('jobs.import.open')), canUse: (a) => !g.races?.active && (!a.vehicle || a.seat === 0), onUse: () => (this.wants(g.player.vehicle) ? this.sell(g.player.vehicle) : this.board()) }),
    ]
    this.at = at
  }
  stop() { if (this.blips) this.game.blipSources.delete(this.blips); this.blips = null; for (const i of this.items || []) i.remove(); this.items = null; this.mark?.remove(); this.mark = null }

  get all() { return this.progress.imports.list >= LISTS.length }
  get list() { return LISTS[Math.min(this.progress.imports.list, LISTS.length - 1)] }
  worth(id) { return Math.round((WORTH[id] || 500) * (this.all ? 0.5 : 1)) }
  wants(v) { return !!v && !v.wrecked && this.list.includes(v.carId) && (this.all || !this.progress.imports.done.includes(v.carId)) }

  board() {
    const g = this.game, P = this.progress.imports
    g.modal.open('imports', { onClose: () => { if (g.ui.menuPanel.isOpen) g.ui.menuPanel.close() } })
    g.ui.menuPanel.open({
      title: t('jobs.import'), subtitle: this.all ? t('jobs.import.finished') : t('jobs.import.sub', { l: P.list + 1, of: LISTS.length }), columns: 2,
      items: this.list.map(id => { const done = !this.all && P.done.includes(id); return { id, label: getCarDef(id)?.name || id, detail: done ? t('jobs.import.done') : t('jobs.import.want', { c: money(this.worth(id)) }), owned: done } }),
      onPick: () => {}, onClose: () => { if (g.modal.id === 'imports') g.modal.close() },
    })
  }

  sell(v) {
    const g = this.game, P = this.progress.imports, H = g.ui.hud
    if ((g.player.wanted || 0) > 0) { H.notify(t('jobs.import.hot'), 'warn'); return }
    if (!this.wants(v) || Math.abs(v.speed) > 5) return
    const cash = Math.round(this.worth(v.carId) * Math.max(0.35, Math.min(1, v.hp / 1000) * (1 - 0.06 * (v.dmg.flat || 0))) / 5) * 5, name = v.def.name, id = v.carId
    g.jobs?.quit?.()
    const e = v.exitPoint(0, new THREE.Vector3())
    v.removeOccupant(g.player)
    if (g.net) g.net.sendExit?.(v)
    g.local.teleport(e.x, v.pos.y + 0.4, e.z, v.yaw)
    if (g.isHost) this.take(v); else this.send({ k: 'take', v: v.id })
    g.addCash(cash, true)
    g.audio?.play('cash')
    H.notify(t('jobs.import.paid', { name, c: money(cash) }), 'ok')
    g.events.emit('carDelivered', { car: id, cash, by: g.player })
    if (this.all) return
    P.done.push(id)
    if (this.list.every(c => P.done.includes(c))) {
      const b = BONUS[P.list] || 5000
      P.list++; P.done = []
      g.addCash(b, true)
      H.banner(t('jobs.import.full'), t('jobs.import.full.sub', { c: money(b) }), 'passed')
      g.audio?.play('missionPassed')
    }
  }

  // host: the car goes behind the door
  take(v) {
    const g = this.game
    if (!v || v.occupants.some(o => o?.isPlayer)) return
    if (Math.hypot(v.pos.x - this.at.x, v.pos.z - this.at.z) > 14) return
    if (v.ai) g.traffic?.drop?.(v.ai)
    g.net?.sendVehicleRemove(v)
    g.vehicles.remove(v)
  }

  update() {
    const g = this.game, p = g.player.pos, near = this.at && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 110
    if (near && !this.mark) this.mark = g.fx.marker(0xffd23e, 4, false).set(this.at.x, this.at.y + 0.05, this.at.z)
    else if (!near && this.mark) { this.mark.remove(); this.mark = null }
  }
}
