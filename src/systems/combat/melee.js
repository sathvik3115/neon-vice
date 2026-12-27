// The local player with fists, a bat or a knife: a combo of three blows, kick, guard, dodge and the takedown from behind.
import * as THREE from 'three'
import { WEAPONS, likeOf } from '../../game/Weapons.js'
import { t } from '../../ui/i18n.js'

const _c = new THREE.Vector3(), _d = new THREE.Vector3()
const R = Math.random
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// t: length, hit: when it lands, dmg: factor, push: lunge in m/s, fx: what a landed blow does; one-shot 7 punch, 8 kick
const MOVES = {
  fist: [{ shot: 7, t: 0.36, hit: 0.12, dmg: 1, push: 1.6 }, { shot: 7, t: 0.36, hit: 0.12, dmg: 1.1, push: 1.8 }, { shot: 8, t: 0.6, hit: 0.24, dmg: 1.9, push: 2.4, fx: 'floor' }],
  bat: [{ shot: 7, t: 0.55, hit: 0.27, dmg: 1, push: 1.6 }, { shot: 7, t: 0.55, hit: 0.27, dmg: 1.1, push: 1.8, fx: 'reel' }, { shot: 7, t: 0.62, hit: 0.27, dmg: 1.6, push: 2.6, fx: 'floor' }],
  knife: [{ shot: 7, t: 0.4, hit: 0.19, dmg: 1, push: 2 }, { shot: 7, t: 0.4, hit: 0.19, dmg: 1.1, push: 2 }, { shot: 7, t: 0.45, hit: 0.2, dmg: 1.7, push: 2.8, fx: 'reel' }],
}
const KICK = { shot: 8, t: 0.6, hit: 0.24, dmg: 1.3, push: 2, fx: 'reel', base: 16 }
const BUTT = { shot: 7, t: 0.45, hit: 0.16, dmg: 1, push: 1.2, fx: 'reel', base: 22 }

export class Melee {
  constructor(local) {
    this.local = local; this.game = local.game
    this.move = null; this.t = 0; this.stage = 0; this.gapT = 0; this.want = 0; this.landed = false
    this.lock = null; this.guarding = false; this.guardT = 0; this.dodgeT = 0; this.kill = null; this.wasFire = false
    this.spot = this.game.interact.add({
      radius: 1.75, priority: 0.09, pos: (out) => this._victim(out),
      label: () => t('combat.takedown'), onUse: () => this._takedown(),
    })
  }
  dispose() { this.spot.remove() }

  get busy() { return !!this.move || !!this.kill || this.dodgeT > 0 }

  cancel() { this.move = null; this.want = 0; this.stage = 0; this.kill = null; this._guard(false) }

  // who a blow is meant for: near, and where the stick or the view points
  _pick(range, yaw) {
    const g = this.game, a = this.local.actor
    let best = null, bs = 1e9
    for (const n of g.targets()) {
      if (n === a || !n.alive || n.vehicle || n.downT || !g.canHurt(a, n)) continue
      const dx = n.pos.x - a.pos.x, dz = n.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (!(d < range) || !(Math.abs(n.pos.y - a.pos.y) < 1.5)) continue
      const off = Math.abs(wrap(Math.atan2(dx, dz) - yaw))
      if (off > 1.25 && d > 0.6) continue
      const s = d + off * 1.4 + (n.kind === 'ped' && !n.ped?.foe ? 0.5 : 0)
      if (s < bs) { bs = s; best = n }
    }
    return best
  }

  // cmd is changed so the mover turns towards the target; returns true while the hands are taken
  update(dt, input, cmd, w, free) {
    const g = this.game, l = this.local, a = l.actor, b = l.body, m = l.mover
    this.gapT -= dt
    this.dodgeT = Math.max(0, this.dodgeT - dt)
    if (this.kill) return this._killing(dt, cmd)
    if (!free) { this.cancel(); this.wasFire = input.fire; return false }
    const melee = w.melee, edge = input.fire && !this.wasFire
    this.wasFire = input.fire
    // guard: right mouse without a gun; a push of the stick with Space is a dodge
    this._guard(melee && input.aim && !this.move)
    if (this.guarding) {
      this.guardT += dt
      cmd.slow = 0.55; cmd.crouch = false
      const foe = this._pick(4.5, g.cam.viewYaw)
      cmd.yaw = foe ? Math.atan2(foe.pos.x - a.pos.x, foe.pos.z - a.pos.z) : cmd.yaw
      cmd.firing = true
      if (cmd.jump && b.grounded) {
        const h = cmd.mag > 0.2 ? Math.atan2(cmd.x, cmd.z) : a.yaw + Math.PI, s = 6.4
        b.vel.x = Math.sin(h) * s; b.vel.z = Math.cos(h) * s
        m.play(9, wrap(h - a.yaw), 0.45); this.dodgeT = 0.42; this._guard(false)
        g.audio?.play('whoosh', { pos: a.pos, volume: 0.6 })
      }
      if (cmd.jump) { cmd.jump = false; m.jumpBuf = 0 }
    }
    if (this.dodgeT > 0) { cmd.jump = false; cmd.mag = 0; m.jumpBuf = 0; b.vel.multiplyScalar(Math.exp(-dt * 2.2)); return true }
    const kick = input.pressed.has('lookBack')
    if (kick && !this.move) this._start(melee || l.gun.shown === null ? KICK : BUTT, cmd, w)
    else if (melee && (edge || (input.fire && w.auto))) { if (!this.move) this._combo(cmd, w); else if (edge || this.t > this.move.t * 0.6) this.want = 0.35 }
    if (!this.move) return this.guarding
    this.want -= dt
    this.t += dt
    if (this.lock && (!this.lock.alive || this.lock.downT)) this.lock = null
    cmd.yaw = this.lock ? Math.atan2(this.lock.pos.x - a.pos.x, this.lock.pos.z - a.pos.z) : this.yaw
    cmd.firing = true; cmd.aiming = false; cmd.sprint = false; cmd.jump = false; cmd.slow = 0.35
    if (!this.landed && this.t >= this.move.hit) { this.landed = true; this._land() }
    if (this.t >= this.move.t) { const again = this.want > 0; this.move = null; this.gapT = 0.45; if (again && melee) this._combo(cmd, w) }
    return true
  }

  _combo(cmd, w) {
    const set = MOVES[likeOf(w.id)] || MOVES.fist
    this.stage = this.gapT > 0 ? (this.stage + 1) % set.length : 0
    this._start(set[this.stage], cmd, w)
  }

  _start(mv, cmd, w) {
    const g = this.game, l = this.local, a = l.actor, b = l.body
    const yaw = cmd.mag > 0.3 ? Math.atan2(cmd.x, cmd.z) : g.cam.viewYaw
    this.move = mv; this.t = 0; this.landed = false; this.want = 0; this.weapon = w
    this.lock = this._pick(3.1, yaw)
    this.yaw = yaw
    if (l.crouchLock) l.crouchLock = false
    l.mover.play(mv.shot, 0, mv.t)
    if (a.vis.act?.type === 'swing') a.vis.act.dur = mv.t
    g.audio?.play('whoosh', { pos: a.pos, volume: 0.5 })
    const d = this.lock ? Math.hypot(this.lock.pos.x - a.pos.x, this.lock.pos.z - a.pos.z) : 2
    const h = this.lock ? Math.atan2(this.lock.pos.x - a.pos.x, this.lock.pos.z - a.pos.z) : yaw
    if (b.grounded && d > 1.05) { const s = Math.min(mv.push * (1 + d * 0.5), (d - 0.9) / mv.hit); b.vel.x = Math.sin(h) * s; b.vel.z = Math.cos(h) * s } else if (d < 0.85) { b.vel.x *= 0.2; b.vel.z *= 0.2 }
  }

  _land() {
    const g = this.game, a = this.local.actor, mv = this.move, w = this.weapon, reach = (mv.base ? 1.9 : w.range) + 0.15
    _d.set(Math.sin(a.yaw), 0, Math.cos(a.yaw))
    const n = this._pick(reach, a.yaw)
    if (!n) { this._thing(reach); return }
    const id = mv.base ? 'fist' : w.id
    let dmg = (mv.base || w.dmg) * mv.dmg * (1 + 0.25 * (g.skills?.get?.('strength') ?? 0))
    if (n.reelT > g.time) dmg *= 1.25
    // blades do little to somebody who has not noticed anything: that is what the takedown is for
    const blocked = !n.isPlayer && g.combat.brains.guards(n, a, WEAPONS[id])
    g.hurt(n, Math.round(dmg), { by: a, dir: _d.clone(), zone: 'torso', weapon: id })
    n.chestPos(_c)
    if (blocked) { this.local.body.vel.addScaledVector(_d, -2.5); this.stage = 0; this.want = 0; this.gapT = 0; g.events.emit('melee', { by: a, target: n, weapon: id, kind: 'block' }); return }
    g.audio?.play(mv.shot === 8 ? 'kick' : likeOf(id) === 'bat' ? 'block' : 'punch', { pos: n.pos })
    if (id !== 'fist' || R() < 0.4) g.fx.blood(_c, _d)
    if (mv.fx && n.alive && (mv.fx !== 'floor' || n.kind !== 'enemy' || n.hp < n.maxHp * 0.7 || R() < 0.5)) g.combat.effect(n, mv.fx, _d.x, _d.z)
    else if (n.alive && R() < 0.35) g.combat.effect(n, 'reel', _d.x, _d.z)
    g.cam.impulse(_d, mv.shot === 8 || likeOf(id) === 'bat' ? 0.35 : 0.16)
    g.ui.hud.hitmarker(!n.alive)
    g.events.emit('melee', { by: a, target: n, weapon: id, kind: 'hit' })
  }

  // nobody there: cars, doors and loose things take the blow
  _thing(reach) {
    const g = this.game, a = this.local.actor, w = this.weapon
    _c.set(a.pos.x, a.pos.y + 1.05, a.pos.z)
    const r = g.traceShot(_c, _d, reach, a)
    if (r.vehicle) { g.hurtVehicle(r.vehicle, likeOf(w.id) === 'bat' ? 45 : 12, a); _c.addScaledVector(_d, r.dist); g.fx.spark(_c, _d.clone().negate()); g.audio?.play('metal:light', { pos: _c }) } else if (r.world) {
      _c.addScaledVector(_d, r.dist)
      g.audio?.play(likeOf(w.id) === 'bat' ? 'wood' : 'block', { pos: _c, volume: 0.6 })
      if (r.collider?.props) g.combat.shot(a, a.chestPos(new THREE.Vector3()), _c.clone(), _d.clone(), WEAPONS[w.id], { actor: null, zone: null, vehicle: null, world: true }, 0)
    }
  }

  _guard(on) {
    if (on === this.guarding) return
    this.guarding = on; this.guardT = 0
    this.local.actor.guard = on
    this.local.actor.vis.block?.(on)
  }

  // what is left of a blow or a blast after guard and dodge
  soak(amount, by, dir, cause) {
    const g = this.game, a = this.local.actor, blow = WEAPONS[cause]?.melee || cause === 'baton'
    if (!blow) return amount
    if (this.dodgeT > 0.08) return 0
    if (!this.guarding || !by?.pos) return amount
    if (Math.abs(wrap(Math.atan2(by.pos.x - a.pos.x, by.pos.z - a.pos.z) - a.yaw)) > 1.2) return amount
    g.audio?.play('block', { pos: a.pos })
    g.cam.impulse(_d.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)), 0.2)
    // just in time: the attacker is open
    if (this.guardT < 0.3) { g.combat.effect(by, 'reel', Math.sin(a.yaw), Math.cos(a.yaw)); return 0 }
    return amount * 0.2
  }

  // a blow with weight behind it, decided by whoever dealt it
  struck(what, dx, dz) {
    const l = this.local
    if (!l.actor.alive || l.actor.vehicle || this.guarding || this.dodgeT > 0.08) return
    this.cancel()
    if (what === 'floor') l.mover.ragdoll(_d.set(dx * 3, 1.8, dz * 3)); else l.mover.stagger(_d.set(dx, 0, dz), 0.45)
  }

  // ---- from behind -----------------------------------------------------------------------------
  _victim(out) {
    const g = this.game, l = this.local, a = l.actor
    this.mark = null
    if (this.kill || this.move || l.handsFull || l.mover.state !== 'ground' || l.entry.active || Math.hypot(a.vel.x, a.vel.z) > 3.2) return null
    let bd = 1.7
    for (const n of g.npcs.list) {
      if (!n.alive || n.vehicle || n.downT || n.sit || n.emote === 'handsup' || !g.canHurt(a, n)) continue
      const dx = n.pos.x - a.pos.x, dz = n.pos.z - a.pos.z, d = Math.hypot(dx, dz)
      if (!(d < bd) || !(Math.abs(n.pos.y - a.pos.y) < 0.9)) continue
      // behind the back, facing it, and unnoticed. Passers-by only while sneaking, so the prompt does not follow the player down the street
      if ((dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw)) / (d || 1) < 0.45 || Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) > 1.1) continue
      if (n.kind === 'ped' && !a.crouch) continue
      if ((n.ai?.state === 'combat' && g.isHost && n.ai.vis) || n.cop?.engaged) continue
      bd = d; this.mark = n
    }
    return this.mark ? out.copy(this.mark.pos) : null
  }

  _takedown() {
    const n = this.mark, g = this.game, l = this.local
    if (!n?.alive) return
    this.cancel()
    const w = l.inv.def
    this.kill = { n, t: 0, done: false, knife: likeOf(w.id) === 'knife', w }
    g.combat.hold(n, l.actor, 1.4)
    l.mover.play(6, 1)
    g.audio?.play('whoosh', { pos: n.pos, volume: 0.35 })
  }

  _killing(dt, cmd) {
    const k = this.kill, g = this.game, l = this.local, a = l.actor, b = l.body, n = k.n
    k.t += dt
    if (!g.targets().includes(n)) { this.kill = null; return true }
    cmd.mag = 0; cmd.jump = false; cmd.sprint = false; cmd.crouch = false; cmd.firing = true; cmd.slow = 0.3
    const dx = n.pos.x - a.pos.x, dz = n.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1
    cmd.yaw = Math.atan2(dx, dz)
    if (!k.done && k.t < 0.6) { const s = Math.max(-3, Math.min(5, (d - 0.62) * 9)); b.vel.x = dx / d * s; b.vel.z = dz / d * s } else { b.vel.x = b.vel.z = 0 }
    if (!k.struck && k.t > 0.34) { k.struck = true; l.mover.play(7, 0, 0.4); g.audio?.play('whoosh', { pos: n.pos, volume: 0.4 }) }
    if (!k.done && k.t > 0.52) {
      k.done = true
      if (n.alive && d < 2.2) {
        _d.set(dx / d, 0, dz / d)
        g.hurt(n, 999, { by: a, dir: _d.clone(), zone: 'torso', weapon: 'takedown' })
        g.audio?.play('punch', { pos: n.pos, volume: 0.4 })
        if (k.knife) g.fx.blood(n.chestPos(_c), _d)
        g.ui.hud.hitmarker(true)
        g.events.emit('melee', { by: a, target: n, weapon: k.w.id, kind: 'takedown' })
      }
    }
    if (k.t > 0.95) this.kill = null
    return true
  }
}
