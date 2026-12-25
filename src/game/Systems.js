// Feature systems live in src/systems/*.js and register themselves just by existing.
// A system is `export default class X { static id = 'name'; static order = 50; constructor(game) {} ... }`
// with any of: init() (async, once), start(info) (a match begins), update(dt) (every frame of a match),
// stop() (match ends: remove everything you added), onNet(from, msg), snapshot() / restore(data) (late joiners).
const mods = import.meta.glob('../systems/*.js', { eager: true })

export class Systems {
  constructor(game) {
    this.game = game
    this.list = []
    this.byId = new Map()
    this.broken = new Set()
    const classes = Object.values(mods).map(m => m.default).filter(c => typeof c === 'function' && c.id)
    classes.sort((a, b) => (a.order ?? 50) - (b.order ?? 50))
    for (const C of classes) {
      try { const s = new C(game); s.id = C.id; this.list.push(s); this.byId.set(C.id, s) } catch (e) { console.warn('[system]', C.id, 'failed to construct', e) }
    }
  }
  get(id) { return this.byId.get(id) || null }
  _each(fn, what) {
    for (const s of this.list) {
      if (this.broken.has(s)) continue
      try { fn(s) } catch (e) { console.warn('[system]', s.id, what, e); if (what === 'update') this.broken.add(s) }
    }
  }
  async init() { await Promise.allSettled(this.list.map(async s => { try { await s.init?.() } catch (e) { console.warn('[system]', s.id, 'init', e) } })) }
  start(info) { this.broken.clear(); this._each(s => s.start?.(info), 'start') }
  update(dt) { this._each(s => s.update?.(dt), 'update') }
  stop() { this._each(s => s.stop?.(), 'stop') }
  snapshot() { const out = {}; this._each(s => { const d = s.snapshot?.(); if (d !== undefined) out[s.id] = d }, 'snapshot'); return out }
  restore(data) { if (data) this._each(s => { if (data[s.id] !== undefined) s.restore?.(data[s.id]) }, 'restore') }
}
