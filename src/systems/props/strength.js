// What things stand. Two numbers, both in newton seconds: `root`, what it takes to tear a thing off its foot, and `ns`,
// what it takes to break it. A blow gives a thing no more than that, so whoever drives through a post or a crate loses just
// the momentum it cost, and what cannot spare it is stopped. Works on any Solver: every contact with something asleep
// passes `_tight`, after a step `tell` hands over what gave way. Nothing here knows the game.
//   body.root   > 0: stands on a foot (`plant`); the solver takes it for immovable up to that impulse
//   body.ns     > 0: breaks there; Infinity: never
const BEND = 0.3              // from this share of the root on, a post stays bent
const EDGE = 1.8              // a bumper is a hard edge: against breaking (not against tearing loose) its blows count more
const SHOVE = 1.12            // a loose sleeper takes a little more than its weight asks for

// put on its foot, or taken off it
export function plant(b, root) { b.root = root; b.fixed = true; b.im = 0; b.turn() }
export function uproot(b) { b.root = 0; b.fixed = false; b.im = 1 / b.mass; b.V.fill(0); b.turn() }

export class Strength {
  constructor(solver) {
    this.solver = solver
    this.held = []            // sleepers touched in this step
    this.sum = []             // bodies struck in this step, with what they took
    const make = solver.contact.bind(solver), me = this
    solver.contact = function (a, b, px, py, pz, nx, ny, nz, pen, friction, bounce, sx, sy, sz, cap, surf) {
      const c = make(a, b, px, py, pz, nx, ny, nz, pen, friction, bounce, sx, sy, sz, cap, surf)
      if (b && b.prop && b.asleep) me._tight(c, b, a); else if (a.prop && a.asleep) me._tight(c, a, b)   // cars come second
      return c
    }
  }

  // share what the sleeper can take over its contact points
  _tight(c, b, a) {
    let most = Infinity
    if (b.root > 0) most = b.root
    // as second body a sleeper would be immovable for the solver: no more than its weight asks for
    else if (c.b === b && c.v0 < -0.6 && a) most = Math.max(-c.v0 * SHOVE / (a.im + b.im), a.mass * 0.35)
    if (b.ns > 0 && c.v0 < -0.6) { const n = a?.car ? b.ns / EDGE : b.ns; if (n < most) most = n }
    if (most === Infinity) return
    if (!b.grips) b.grips = []
    if (!b.grips.length) { this.held.push(b); b.most = 0 }
    b.most = Math.max(b.most, most)
    b.grips.push(c)
    const each = b.most / b.grips.length
    for (let i = 0; i < b.grips.length; i++) b.grips[i].cap = each
  }

  // after Solver.step. out(body, what, J, contact): 'wake' a sleeper was struck by something it could not wake by itself,
  // 'break' it is in pieces, 'loose' it left its foot, 'bend' it gave a little.
  // J in Ns, contact: the hardest one; the push on the thing goes along its normal times (contact.a === body ? 1 : -1)
  tell(out) {
    const S = this.solver, L = this.sum
    for (let i = 0; i < S.n; i++) {
      const c = S.pool[i]
      if (!(c.jn > 0)) continue
      this._add(c.a, c, c.jn, c.b); if (c.b) this._add(c.b, c, c.jn, c.a)
    }
    for (let i = 0; i < this.held.length; i++) this.held[i].grips.length = 0
    this.held.length = 0
    for (let i = 0; i < L.length; i++) {
      const b = L[i], J = b.took, c = b.worst, hard = b.edge
      b.took = b.edge = 0; b.worst = null
      if (b.gone || b.prop?.gone) continue
      if (b.ns > 0 && hard >= b.ns * 0.97) out(b, 'break', J, c)
      else if (!(b.root > 0)) { if (b.asleep && c.a === b) { if (J * b.im > 0.35) out(b, 'wake', J, c); else b.V.fill(0) } } else {
        if (J >= b.root * 0.97) out(b, 'loose', J, c)
        else if (J > b.root * BEND && c.v0 < -0.8) out(b, 'bend', J, c)
      }
    }
    L.length = 0
  }
  _add(b, c, j, other) {
    if (!b.prop) return
    if (!(b.took > 0)) { b.took = b.edge = 0; b.worst = c; this.sum.push(b) }
    b.took += j; b.edge += other?.car ? j * EDGE : j
    if (c.jn > b.worst.jn) b.worst = c
  }
}

// how far a post leans after a blow of J that it survived: a few degrees at first, up to about 35 before it goes
export const leanOf = (J, root) => { const k = Math.min(1, Math.max(0, (J / root - BEND) / (1 - BEND))); return 0.05 + 0.4 * k * k }
