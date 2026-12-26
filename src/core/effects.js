// Which of the extra effects run. Everyone who builds one says so with add() and asks has() before every use, so that the
// quality level, the player's setting, the governor in Renderer.js, ?fx= and the measuring tool all switch in one place.
const LEVELS = { low: 0, medium: 1, high: 2 }

export class Effects {
  constructor(quality) {
    this.level = LEVELS[quality.name] ?? 1
    this.post = !!quality.post
    this.list = new Map()
    this.mode = 'auto'  // the setting: auto (the governor may switch), full (it may not), light (cheap ones only), off (only what makes the picture right)
    const q = new URLSearchParams(globalThis.location?.search || '').get('fx')
    const words = q ? q.split(',').map((s) => s.trim()).filter(Boolean) : []
    this.none = words.includes('none')
    this.off = new Set(words.filter((s) => s[0] === '-').map((s) => s.slice(1)))
    this.only = new Set(words.filter((s) => s[0] !== '-' && s !== 'none').map((s) => s.replace('+', '')))
  }

  // level: the lowest quality it runs on (0 low, 1 medium, 2 high). cost: ms of graphics card on medium, as measured.
  // post: it needs the picture chain, which low does not have. keep: the governor leaves it alone.
  // change(on): called when it goes on or off, and once now.
  add(name, { level = 1, cost = 0, post = false, keep = false, change = null } = {}) {
    let e = this.list.get(name)
    if (!e) this.list.set(name, e = { name, on: null, tired: false, forced: null })
    Object.assign(e, { level, cost, post, keep })
    if (change) (e.calls ??= []).push(change)
    const was = e.on
    this._set(e)
    if (change && was === e.on) change(e.on)
    return e
  }

  setLevel(quality) {
    this.level = LEVELS[quality.name] ?? 1; this.post = !!quality.post
    for (const e of this.list.values()) { e.tired = false; this._set(e) }
  }

  has(name) { const e = this.list.get(name); return e ? e.on : false }

  // for measuring: true or false whatever the rest says (never above the level it can run on), null: as usual again
  force(name, on = null) { const e = this.list.get(name); if (e) { e.forced = on; this._set(e) } }

  setMode(mode) {
    if (mode === this.mode) return
    this.mode = mode
    for (const e of this.list.values()) { e.tired = false; this._set(e) }
  }

  // the governor: the dearest one that runs goes, the last one that went comes back
  tire() {
    if (this.mode === 'full') return null
    let d = null
    for (const e of this.list.values()) if (e.on && !e.keep && e.forced === null && e.cost > 0.05 && (!d || e.cost > d.cost)) d = e
    if (d) { d.tired = this._n = (this._n || 0) + 1; this._set(d) }
    return d
  }
  rest() {
    let d = null
    for (const e of this.list.values()) if (e.tired && (!d || e.tired > d.tired)) d = e
    if (d) { d.tired = false; this._set(d) }
    return d
  }
  get tiredOnes() { let n = 0; for (const e of this.list.values()) if (e.tired) n++; return n }

  _set(e) {
    const can = this.level >= e.level && (!e.post || this.post) && !this.off.has(e.name) && (!this.none || this.only.has(e.name))
    const on = can && (e.forced ?? (!e.tired && (this.mode !== 'off' || (e.keep && e.cost <= 0.5)) && !(this.mode === 'light' && e.cost > 0.5 && !e.keep)))
    if (on === e.on) return
    e.on = on
    if (e.calls) for (const f of e.calls) f(on)
  }
}
