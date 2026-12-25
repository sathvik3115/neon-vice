// Ringing at ordinary homes. The host decides who is in: somebody opens and has a word, a voice answers through the door,
// nobody is home, or you are told to go away at night. The same house gives the same answer for a few hours.
import { t } from '../../ui/i18n.js'
import { hashSeed } from '../../chars/looks.js'
import { WEAPONS } from '../../game/Weapons.js'
import { COUNT } from './strings.js'

const R = Math.random, _h = {}
const pick = (a) => a[Math.floor(R() * a.length)]
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const FOLK = ['local', 'pensioner', 'local', 'shopper', 'labourer', 'office']

export class Homes {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.at = new Map(); this.out = new Map() }

  // the local player presses the bell of home i
  ring(i) {
    const g = this.game
    g.player.vis.reach?.()
    // nobody opens for a gun: it goes away when you ring
    const gun = g.local.gun
    if (gun && !gun.away && WEAPONS[gun.hand]?.model) gun.holster()
    if (g.isHost) this.answer(i, g.player); else this.sys.tell({ ring: i })
  }

  // who is in: 'nobody' | 'voice' | 'open', by house, day and part of the day
  who(i) {
    const S = this.game.sky, h = S.hour, night = h >= 22.5 || h < 6.5, part = night ? 'n' : Math.floor(h / 4), r = hashSeed(`home:${i}:${part}:${this.game.economy?.day || 0}`) % 100
    if (night) return r < 40 ? 'nobody' : 'night'
    const away = h > 9 && h < 17 ? 42 : 18
    return r < away ? 'nobody' : r < away + 22 ? 'voice' : 'open'
  }

  // host
  answer(i, by) {
    const g = this.game, now = g.time, d = this.sys.homes[i], s = this.at.get(i) || { n: 0, t: -99 }
    if (!d || now - s.t < 2) return
    s.n = now - s.t > 60 ? 1 : s.n + 1; s.t = now; this.at.set(i, s)
    this.say(i, 'bell')
    if (this.out.has(i)) return
    const w = this.who(i), run = this.sys.run, later = (k, fn) => this.sys.later(k, () => { if (this.sys.run === run) fn() })
    if (w === 'nobody') return later(3.2, () => this.say(i, 'none'))
    if (w === 'voice') return later(1.8 + R(), () => this.say(i, s.n > 2 ? 'cross' : 'voice'))
    // at night the first two rings get a shout, the third brings them to the door
    if (w === 'night' && s.n < 3) return later(2.4 + R(), () => this.say(i, 'night'))
    later(1.6 + R() * 1.4, () => this.open(i, by, w === 'night' || s.n > 3))
  }

  open(i, by, cross) {
    const g = this.game, [x, y, z, yaw] = this.sys.homes[i], ox = x + Math.sin(yaw) * 0.55, oz = z + Math.cos(yaw) * 0.55
    if (this.out.has(i) || !by.alive || Math.hypot(by.pos.x - x, by.pos.z - z) > 9) return this.say(i, 'none')
    if (by.wanted > 1 || by.weapon && by.weapon !== 'fist') return this.say(i, 'scared')
    const f = g.world.ready(ox, oz, 6) ? g.world.ground(ox, oz, y + 1.3, 3, _h) : null
    // whoever rings stands on the step: they are asked out beside them, never into them
    if (!f || g.playerList().some(p => Math.hypot(p.pos.x - ox, p.pos.z - oz) < 0.55)) return this.say(i, cross ? 'cross' : 'voice')
    const seed = hashSeed('home:' + i) % 1e6, a = g.npcs.spawn('ped', ox, f.y, oz, { yaw, lookKind: FOLK[seed % FOLK.length], seed, group: 'inside' })
    a.weapon = null; a.fixed = true; a.crowd = false
    this.out.set(i, a)
    g.audio?.play('doorBuilding', { pos: a.pos, volume: 0.5 }); this.sys.tell({ hd: i })
    let k = 0, said = 0
    const gone = () => { this.out.delete(i); g.audio?.play('doorBuilding', { pos: a.pos, volume: 0.5 }); this.sys.tell({ hd: i }); if (g.npcs.byId.has(a.id)) g.npcs.remove(a) }
    a.brain = (n, dt) => {
      k += dt; a.vel.set(0, 0, 0)
      const dx = by.pos.x - a.pos.x, dz = by.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (a.ai.fleeT > 0 || by.wanted > 1) { this.sys.say(a, `in.say.fear.${Math.floor(R() * COUNT.fear)}`); return gone() }
      a.yaw += wrap(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 6); a.gaze = by
      if (!said && k > 0.5) { said = 1; this.sys.say(a, `in.say.${cross ? 'homeCross' : 'homeOpen'}.${Math.floor(R() * COUNT[cross ? 'homeCross' : 'homeOpen'])}`); a.emote = cross ? 'argue' : 'wave' }
      if (said === 1 && k > 3.6) { said = 2; a.emote = cross ? 'point' : 'talk'; this.sys.say(a, `in.say.${cross ? 'homeBye' : 'homeTalk'}.${Math.floor(R() * COUNT[cross ? 'homeBye' : 'homeTalk'])}`) }
      if (k > (cross ? 6 : 8.5) || !(d < 9)) gone()
    }
  }

  // everybody near the door hears it
  say(i, what) { const n = COUNT[KEY[what]] ? Math.floor(R() * COUNT[KEY[what]]) : 0; this.hear(i, what, n); this.sys.tell({ hs: [i, what, n] }) }
  hear(i, what, n) {
    const g = this.game, d = this.sys.homes[i], p = g.player?.pos
    if (!d || !p) return
    const pos = { x: d[0], y: d[1] + 1.4, z: d[2] }, near = Math.hypot(p.x - d[0], p.z - d[2]) < 8
    if (what === 'bell') { /* nv-audio */ g.audio?.play('doorbell', { pos, volume: 0.9 }); return }
    if (!near) return
    if (what === 'none') return g.ui.hud.notify(t('in.nobody'), 'info')
    g.audio?.play('bark', { pos, kind: 'chat', voice: 0.7 + (i % 7) * 0.09, volume: 0.6 })
    g.ui.hud.subtitle(t('in.phone.house'), t(`in.say.${KEY[what]}.${n}`), 3.5)
  }

  stop() { for (const a of this.out.values()) if (this.game.npcs.byId.has(a.id)) this.game.npcs.remove(a); this.out.clear(); this.at.clear() }
}
const KEY = { voice: 'home', night: 'homeNight', cross: 'homeCross', scared: 'homeScared' }
