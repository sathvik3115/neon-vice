// Small services that feature systems build on: events, interaction points, modal focus and save data.
import * as THREE from 'three'

export class Emitter {
  constructor() { this.map = new Map() }
  on(name, fn) { if (!this.map.has(name)) this.map.set(name, new Set()); this.map.get(name).add(fn); return () => this.map.get(name)?.delete(fn) }
  emit(name, data) {
    const set = this.map.get(name)
    if (!set) return
    for (const fn of [...set]) { try { fn(data) } catch (e) { console.warn('[event]', name, e) } }
  }
}

const _p = new THREE.Vector3()

// World points the local player can use with the interact key (E, or the touch button).
export class Interactions {
  constructor(game) {
    this.game = game
    this.list = new Set()
    this.current = null
    this.prompt = null
    this.holdT = 0
  }

  // { pos: Vector3 | () => Vector3, radius = 1.6, label: string | () => string, canUse?(actor), onUse(actor), hold?: seconds, inVehicle?: bool, priority?: number }
  add(def) {
    const it = { radius: 1.6, hold: 0, inVehicle: false, priority: 0, ...def }
    it.remove = () => this.list.delete(it)
    this.list.add(it)
    return it
  }

  clear() { this.list.clear(); this.current = null; this.prompt = null }

  update(dt, input) {
    const g = this.game, a = g.player
    this.current = null
    this.prompt = null
    if (!a || !a.alive || g.modal.isOpen) return
    let best = null, bs = Infinity
    for (const it of this.list) {
      if (!!a.vehicle !== !!it.inVehicle) continue
      const p = typeof it.pos === 'function' ? it.pos(_p) : it.pos
      if (!p) continue
      const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z)
      if (d > it.radius || Math.abs(p.y - a.pos.y) > 2.6) continue
      if (it.canUse && !it.canUse(a)) continue
      const score = d - it.priority * 10
      if (score < bs) { bs = score; best = it }
    }
    if (!best) { this.holdT = 0; return }
    this.current = best
    const label = typeof best.label === 'function' ? best.label() : best.label
    this.prompt = label ? (g.input.touch?.active ? label : 'E  ' + label) : null
    if (best.hold > 0) {
      if (g.input.down.has('interact') || input.interact || input.pressed.has('interact')) { this.holdT += dt; if (this.holdT >= best.hold) { this.holdT = 0; best.onUse(a) } } else this.holdT = 0
    } else if (input.pressed.has('interact')) best.onUse(a)
  }
}

// One overlay at a time may take the mouse and keyboard away from the player (shop, phone, dialogue).
export class Modal {
  constructor(game) { this.game = game; this.id = null; this.onClose = null }
  get isOpen() { return this.id !== null }
  open(id, { onClose = null } = {}) {
    if (this.id) this.close()
    this.id = id
    this.onClose = onClose
    this.game.input.exitLock()
  }
  close() {
    if (!this.id) return
    const cb = this.onClose
    this.id = null
    this.onClose = null
    cb?.()
    if (this.game.state === 'playing' && this.game.ui.screen === 'game') this.game.input.requestLock()
  }
}

// Solo and host progress kept in localStorage. Systems register a section and are handed it back on load.
export class SaveStore {
  constructor(key = 'nv.save.1') { this.key = key; this.parts = new Map(); this.data = null }
  register(id, { get, set }) { this.parts.set(id, { get, set }); if (this.data && this.data[id] !== undefined) { try { set(this.data[id]) } catch (e) { console.warn('[save]', id, e) } } }
  read() {
    try { this.data = JSON.parse(localStorage.getItem(this.key) || 'null') } catch { this.data = null }
    if (this.data) for (const [id, p] of this.parts) if (this.data[id] !== undefined) { try { p.set(this.data[id]) } catch (e) { console.warn('[save]', id, e) } }
    return !!this.data
  }
  write() {
    const out = { t: Date.now() }
    for (const [id, p] of this.parts) { try { out[id] = p.get() } catch (e) { console.warn('[save]', id, e) } }
    this.data = out
    try { localStorage.setItem(this.key, JSON.stringify(out)) } catch { /* storage full or blocked */ }
  }
  has() { try { return !!localStorage.getItem(this.key) } catch { return false } }
  erase() { this.data = null; try { localStorage.removeItem(this.key) } catch { /* ignored */ } }
}
