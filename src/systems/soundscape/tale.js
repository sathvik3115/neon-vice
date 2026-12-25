// Music for the story: which mood belongs to what is going on. The stingers are played by the story itself.
const LAST = new Set(['closing', 'starfish'])
const MOOD = { tail: 'tension', guard: 'tension', chase: 'chase', lose: 'chase' }
const FIGHT = new Set(['kill', 'hold', 'guard', 'chase', 'lose', 'fetch', 'race'])

export class Tale {
  constructor(S) { this.S = S; this.game = S.game; this.now = null; this.gone = 0 }
  start() { this.set(null) }
  stop() { this.set(null) }
  set(m) { if (m === this.now) return; this.now = m; this.game.audio?.setMood?.(m) }

  _mood() {
    const st = this.game.story
    if (!st?.on) return null
    if (st.cinema?.active) return 'scene'
    const R = st.run
    if (R?.state === 'failed') return null
    // a guest knows only what the host shows
    const [k, id] = R ? [R.stage?.k, R.m.id] : st.view?.kind || []
    if (LAST.has(id) && FIGHT.has(k)) return 'finale'
    return MOOD[k] || null
  }
  update(dt) {
    const m = this._mood()
    // between two stages there is a breath without one; the music holds on
    if (m) { this.gone = 0; this.set(m) } else if (this.now && ((this.gone += dt) > 1.6 || this.game.story?.run?.state === 'failed')) this.set(null)
  }
}
