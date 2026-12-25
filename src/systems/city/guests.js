// The good name of a guest: kept on their own machine, handed to the host on arrival and handed back when it changes.
// Within one match the host's own notes win, so leaving and coming back neither loses nor launders anything.
const KEY = 'nv.guest.1', ID = /^[a-z0-9]{16}$/, MAX = 40
const num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0)
const clean = (r) => ({ g: Object.fromEntries(Object.entries(r?.g && typeof r.g === 'object' ? r.g : {}).slice(0, 8).filter(([k]) => /^[a-z]{3,12}$/.test(k)).map(([k, v]) => [k, +num(v).toFixed(3)])), l: +num(r?.l).toFixed(3) })

export class Guests {
  constructor(city) { this.city = city; this.game = city.game }
  start() { this.book = new Map(); this.ids = new Map(); this.t = 0; this.tries = 0; this.known = false }
  stop() { if (this.game.isHost) this._note() }

  // ---- the guest's side ----
  _own() {
    let d = null
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { d = null }
    if (!d || !ID.test(d.k)) { const b = crypto.getRandomValues(new Uint8Array(16)); d = { k: [...b].map(v => (v % 36).toString(36)).join(''), r: null }; this._keep(d) }
    return d
  }
  _keep(d) { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* private window: this visit only */ } }
  told(r) { this.known = true; const d = this._own(); d.r = clean(r); this._keep(d); this.record = d.r }

  // ---- the host's side ----
  hello(from, m) {
    const g = this.game, who = g.remotePlayers.get(from)
    if (!who || !ID.test(m.k)) return
    const e = this.book.get(m.k), old = e?.id
    if (old && old !== from && g.remotePlayers.has(old)) return   // still here under that name
    if (this.ids.get(from) && this.ids.get(from) !== m.k) return
    let r
    if (e) { this._read(e); r = e.r } else { if (this.book.size >= MAX) this.book.delete(this.book.keys().next().value); r = clean(m.r) }
    this.ids.delete(old); this.ids.set(from, m.k)
    this.book.set(m.k, { id: from, r, sent: null })
    if (g.gangs) { g.gangs.reps.delete(old); g.gangs.reps.set(from, g.gangs._cleanRep(r.g)); g.sysSend('gangs', { k: 'rep', r: g.gangs._rep(from) }, from) }
    const D = this.city.deeds
    D.laws.delete(old); D.laws.set(from, r.l)
    // people who met them before know them again
    if (old && old !== from) for (const a of g.npcs.list) { const q = a.ped?.mem?.get(old); if (q) { a.ped.mem.delete(old); a.ped.mem.set(from, q) } }
    this._note()
  }
  _read(e) { const g = this.game; if (g.gangs?.reps.has(e.id)) e.r = clean({ g: g.gangs.reps.get(e.id), l: this.city.deeds.law(e.id) }) }
  _note() {
    for (const e of this.book?.values() || []) {
      this._read(e)
      if (!this.game.remotePlayers.has(e.id)) continue
      const s = JSON.stringify(e.r)
      if (s !== e.sent) { e.sent = s; this.game.sysSend('city', { rec: e.r }, e.id) }
    }
  }

  update(dt) {
    if ((this.t -= dt) > 0) return
    const g = this.game
    if (g.isHost) { this.t = 5; if (g.net) this._note(); return }
    this.t = 2
    if (this.known || !g.net || ++this.tries > 15) return
    const d = this._own()
    g.sysSend('city', { q: 'me', k: d.k, r: d.r })
  }
}
