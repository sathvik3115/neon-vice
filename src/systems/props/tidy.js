// Streets recover: somebody nearby stands the furniture back up, and what nobody looks at is simply right again later.
import { start } from '../peds/tasks.js'

const PARTS = 4e6, GLIDE = 1.1
const TIDY = new Set(['cafe', 'bin', 'bench', 'newsbox', 'kiosk', 'lounger', 'parasol', 'board', 'cone', 'barrier', 'trolley', 'fruit'])

export class Tidy {
  constructor(props) { this.props = props; this.game = props.game; this.moves = []; this.job = null }
  stop() { this.moves.length = 0; this.job = null }

  // host, once a second
  recover() {
    const P = this.props, g = this.game, now = g.time, crowd = g.systems.get('peds')
    if (this.job && (now > this.job.until || !this.job.a.alive)) this.job = null
    for (const [id, m] of P.mods) {
      if (id >= PARTS || m.busy) continue
      const home = this._home(id)
      if (!home) continue
      const age = now - m.t
      if (age < 22) continue
      let near = 1e9
      for (const p of g.playerList()) near = Math.min(near, Math.hypot(p.pos.x - home.x, p.pos.z - home.z))
      const cam = g.camera, dx = home.x - cam.position.x, dz = home.z - cam.position.z, e = cam.matrixWorld.elements, seen = near < 60 && -(dx * e[8] + dz * e[10]) > 0
      if (P.byId.get(id)?.held) continue
      if (age > 100 && near > 25 && !seen || age > 420 && near > 12) { P.reset(id); return }
      if (m.fine || this.job || !crowd || near > 45 || near < 2 || !TIDY.has(home.kind)) continue
      if (crowd.incidents.some(i => i.kind !== 'show' && Math.hypot(i.x - home.x, i.z - home.z) < 25)) continue
      // the one who lives closest by, and has nothing on their mind
      let who = null, bd = 22
      for (const a of crowd.walkers) { const p = a.ped; if (!p || a.stand || p.task?.id === 'queue' || p.task?.id === 'errand' || p.mode !== 'calm' || a.sit || p.mates || p.task?.slot || p.task?.talk || a.downT) continue; const d = Math.hypot(a.pos.x - home.x, a.pos.z - home.z); if (d < bd) { bd = d; who = a } }
      if (!who) continue
      const from = Math.atan2(who.pos.x - home.x, who.pos.z - home.z), x = home.x + Math.sin(from) * 1.35, z = home.z + Math.cos(from) * 1.35, path = crowd.path(who, who.ped, x, z)
      if (!path) { m.t = now - 12; continue }
      const job = this.job = { a: who, id, until: now + 30 }
      m.busy = true
      let done = false
      start(who, who.ped, 'tidy', { path, x, z, at: { x: home.x, y: home.y, z: home.z }, acts: [['sweep', 2.6], [null, 2.2], ['sweep', 2.5]], onEnd: () => { m.busy = false; if (!done && this.job === job) this.job = null } })
      crowd.say(who, 'tidy', true)
      // once they are at work the thing goes back to its place
      const watch = () => {
        if (this.job !== job || !P.on || who.ped?.task?.id !== 'tidy') return
        if (who.ped.task.step === 'act') { done = true; this.job = null; g.sysSend('props', { k: 't', id, g: 1 }); this.glide(id) } else crowd.later(0.4, watch)
      }
      crowd.later(0.4, watch)
      return
    }
  }

  _home(id) { const f = this.props.fixtures?.home(id); if (f) return f; for (const e of this.props.chunks.values()) { const it = e.items.get(id); if (it) return { kind: it.type, x: it.x, y: it.y, z: it.z }; const d = e.defs.get(id); if (d) return d.of ? null : d } return null }

  // what is still lying about slides back upright, then the original takes over
  glide(id) {
    const P = this.props, list = []
    for (const k of [id, PARTS + id * 4, PARTS + id * 4 + 1, PARTS + id * 4 + 2, PARTS + id * 4 + 3]) {
      const p = P.byId.get(k), h = p?.home
      if (!p || !h || p.item || p.held || Math.hypot(p.body.x - h.x, p.body.z - h.z) > 9) continue
      const b = p.body
      if (b.asleep) P._unrest(p); else P.solver.drop(b)
      b.asleep = true; p.held = this; p.cell = 0
      list.push({ p, x: b.x, y: b.y, z: b.z, q: [b.qx, b.qy, b.qz, b.qw], h })
    }
    this.moves.push({ id, list, t: 0 })
  }

  update(dt) {
    for (let i = this.moves.length - 1; i >= 0; i--) {
      const m = this.moves[i]
      m.t += dt / GLIDE
      const k = Math.min(1, m.t), e = k * k * (3 - 2 * k)
      for (const { p, x, y, z, q, h } of m.list) {
        if (p.gone) continue
        const b = p.body, qy = Math.sin(h.yaw / 2), qw = Math.cos(h.yaw / 2), s = q[1] * qy + q[3] * qw < 0 ? -1 : 1
        b.x = x + (h.x - x) * e; b.z = z + (h.z - z) * e; b.y = y + (h.y - y) * e + Math.sin(k * Math.PI) * 0.25
        b.qx = q[0] * (1 - e); b.qy = q[1] + (qy * s - q[1]) * e; b.qz = q[2] * (1 - e); b.qw = q[3] + (qw * s - q[3]) * e
        const l = 1 / (Math.hypot(b.qx, b.qy, b.qz, b.qw) || 1)
        b.qx *= l; b.qy *= l; b.qz *= l; b.qw *= l
        b.turn()
        this.props.stock.write(p)
      }
      if (k < 1) continue
      this.moves.splice(i, 1)
      for (const { p } of m.list) p.held = null
      this.props.reset(m.id, true)
    }
  }
}
