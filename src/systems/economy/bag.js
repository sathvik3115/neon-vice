// Food and drink kept for later (made for the interface's inventory panel). Things bought with full health go in here
// instead of being eaten for nothing. Lives in the economy's part of the save.
import { hasKey, t } from '../../ui/i18n.js'
import { WEAPONS } from '../../game/Weapons.js'
import { MASK } from '../../world/Nav.js'

const MOST = 12
const NAME = /^(eco\.item|vend\.i|in\.good)\.\w+$/
const SOUNDS = new Set(['bite', 'gulp', 'repair'])

export class Bag {
  constructor(eco) { this.game = eco.game; this.map = new Map() }
  clear() { this.map.clear() }
  get size() { let n = 0; for (const it of this.map.values()) n += it.n; return n }
  get list() { return [...this.map].map(([key, it]) => ({ key, ...it })) }

  // true: it was put away. key is the string key of its name
  keep(key, hp, sound) {
    const a = this.game.player
    if (!a || !(hp > 0) || a.hp < (a.maxHp || 100) || this.size >= MOST || !NAME.test(key)) return false
    const it = this.map.get(key)
    if (it) it.n++; else this.map.set(key, { n: 1, hp, sound })
    this.game.ui.hud.notify(t('bag.kept', { name: t(key) }), 'ok')
    return true
  }
  drop(key) { const it = this.map.get(key); if (!it) return false; if (--it.n < 1) this.map.delete(key); return true }

  use(key) {
    const g = this.game, a = g.player, it = this.map.get(key)
    if (!it || !a?.alive || a.hp >= (a.maxHp || 100)) return false
    this.drop(key)
    a.hp = Math.min(a.maxHp || 100, a.hp + it.hp)
    g.audio?.play(it.sound, { pos: a.pos })
    if (!a.vehicle) { const e = it.sound === 'gulp' ? 'drink' : 'eat'; if (it.sound !== 'repair') { a.emote = e; clearTimeout(this.off); this.off = setTimeout(() => { if (a.emote === e) a.emote = null }, 1800) } }
    return true
  }

  // ---- a weapon goes on the ground with the ammunition that was in it; the host puts it there for everybody
  dropWeapon(id) {
    const g = this.game, a = g.player, inv = g.local.inv, it = inv.items[id], w = WEAPONS[id]
    if (!it || !w || id === 'fist' || a.vehicle || !a.alive) return false
    const m = { k: 'drop', w: id, n: w.melee ? 0 : it.clip + it.reserve }
    if (inv.current === id) inv.select('fist')
    if (inv.last === id) inv.last = null
    delete inv.items[id]
    if (g.isHost) this.place(a, m); else g.sysSend('economy', m)
    g.audio?.play('pickup', { pos: a.pos, volume: 0.5 })
    return true
  }
  place(a, m) {
    const g = this.game, w = WEAPONS[m?.w], P = g.pickups
    if (!a?.alive || !w || w.id === 'fist' || !Number.isInteger(m.n) || m.n < 0) return
    const old = P.list.filter((p) => p.tag === 'dropped')
    if (old.length >= 10) P.remove(old[0])
    // a step away, or it would be picked up again at once
    let at = null
    for (let i = 0; i < 8 && !at; i++) { const y = a.yaw + i * 0.785, x = a.pos.x + Math.sin(y) * 2.6, z = a.pos.z + Math.cos(y) * 2.6; if (a.pos.y > 500 || (g.nav.isOpen(x, z, MASK.walk) && Math.abs((g.nav.heightAt(x, z) ?? 1e3) - a.pos.y) < 1.5)) at = { x, y: a.pos.y > 500 ? a.pos.y : g.nav.heightAt(x, z), z } }
    at ||= { x: a.pos.x + Math.sin(a.yaw) * 2.6, y: a.pos.y, z: a.pos.z + Math.cos(a.yaw) * 2.6 }
    P.add('weapon:' + w.id, at.x, at.y, at.z, { ttl: 90, value: Math.min(m.n, 999), tag: 'dropped' })
  }

  save() { return this.list.map((i) => [i.key, i.n, i.hp, i.sound]) }
  load(l) {
    this.map.clear()
    for (const q of Array.isArray(l) ? l.slice(0, MOST) : []) {
      const [key, n, hp, sound] = Array.isArray(q) ? q : []
      if (typeof key === 'string' && NAME.test(key) && hasKey(key) && Number.isInteger(n) && n > 0 && this.size + n <= MOST && hp > 0 && hp <= 100 && SOUNDS.has(sound)) this.map.set(key, { n, hp, sound })
    }
  }
}
