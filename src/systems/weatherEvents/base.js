// What every weather event shares. The host picks the place and the moment; the data that goes over the line is enough
// for every machine to build and play the same thing. data must be plain JSON.
export const R = Math.random
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

export class Happening {
  // t: seconds it has already been going on, for somebody who joins late
  constructor(sys, id, kind, data, t = 0, phase = 'start') { this.sys = sys; this.game = sys.game; this.id = id; this.kind = kind; this.data = data; this.t = t; this.phase = phase; this.pt = 0; this.over = false }
  // host: where and what, or null when it cannot happen now. near: a player's position or a wanted place
  static plan() { return null }
  get at() { return this.data.at || null }
  show() {}                 // everybody: build it
  host() {}                 // host, every frame
  frame() {}                // everybody, every frame
  turned() {}               // everybody: the phase changed
  end() {}                  // everybody: take it down
}

// Slower traffic: what each car would like to drive times the smallest factor that applies to it.
export class Pace {
  constructor(game) { this.game = game; this.was = new Map(); this.rules = new Map(); this.t = 0 }
  set(id, f) { if (f) this.rules.set(id, f); else { this.rules.delete(id); if (!this.rules.size) this.free() } }
  update(dt) {
    if (!this.rules.size || (this.t -= dt) > 0) return
    this.t = 0.2
    const l = this.game.traffic?.agents
    if (!l) return
    for (const a of l) {
      let k = 1
      for (const f of this.rules.values()) k = Math.min(k, f(a))
      const w = this.was.get(a)
      if (k < 1) { if (w === undefined) this.was.set(a, a.temper); a.temper = (w ?? a.temper) * k } else if (w !== undefined) { a.temper = w; this.was.delete(a) }
    }
    if (this.was.size > l.length) for (const a of this.was.keys()) if (!l.includes(a)) this.was.delete(a)
  }
  free() { for (const [a, w] of this.was) a.temper = w; this.was.clear() }
}
