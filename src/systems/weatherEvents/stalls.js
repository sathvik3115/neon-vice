// Cars of the traffic that give up for a while: hazard lights, steam or a cough, the driver waits, and then it goes on.
// Host only; guests see the hazard lights through the ordinary mirror and get the steam from the event.
export class Stalls {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.list = [] }
  add(agent, why, seconds) {
    const v = agent.v
    if (this.list.some((s) => s.v === v) || this.list.length >= 4 || !agent.npc) return false
    const m = { a: agent, v, why, t: seconds, was: agent.update, steam: 0 }
    // it stands in its lane, so whoever comes behind queues up or drives round
    agent.update = () => { agent.speed = 0; v.speed = 0; v.vel.set(0, 0, 0); v.signal = 3; v.throttle = 0 }
    this.list.push(m)
    this.game.audio?.play(why === 'heat' ? 'steam' : 'sputter', { pos: v.pos, volume: 0.8 })
    this.game.sysSend('weatherEvents', { st: [v.id, why, Math.round(seconds)] })
    this.steam(v, why, seconds)
    return true
  }
  // everybody
  steam(v, why, seconds) { (this.hot ??= []).push({ v, why, t: seconds, n: 0 }) }

  update(dt) {
    const g = this.game
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i], gone = !g.traffic.agents.includes(s.a) || s.v.wrecked || s.v.driver !== s.a.npc
      if ((s.t -= dt) > 0 && !gone) continue
      s.a.update = s.was
      if (Object.hasOwn(s.a, 'update') && s.was === Object.getPrototypeOf(s.a).update) delete s.a.update
      if (!gone) s.v.signal = 0
      this.list.splice(i, 1)
    }
    if (this.hot) for (let i = this.hot.length - 1; i >= 0; i--) {
      const s = this.hot[i], v = s.v
      if ((s.t -= dt) <= 0 || !g.vehicles.byId.has(v.id)) { this.hot.splice(i, 1); continue }
      if ((s.n += dt) < 0.09 || !(v.pos.distanceTo(g.camera.position) < 90)) continue
      s.n = 0
      const l = v.halfLen * 0.75, w = (Math.random() - 0.5) * 0.9, sn = Math.sin(v.yaw), c = Math.cos(v.yaw)
      g.fx.particle(v.pos.x + sn * l + c * w, v.pos.y + 1, v.pos.z + c * l - sn * w, (Math.random() - 0.5) * 0.4, 1.1 + Math.random(), (Math.random() - 0.5) * 0.4, 1.2, 0.35, s.why === 'heat' ? 0xf4f4f4 : 0xc4ccd0, s.why === 'heat' ? 0.26 : 0.16, -0.4, 1.1)
    }
  }
  clear() { for (const s of this.list) { s.a.update = s.was; delete s.a.update; s.v.signal = 0 } this.list.length = 0; this.hot = null }
}
