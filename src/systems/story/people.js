// Actors of the story: a cast member is a Person of the job kit (they walk, board cars and get out again) that can also
// follow somebody, hold a pose and act in a scene. Host only.
import * as THREE from 'three'
import { Person, flat } from '../jobs/kit.js'
import { walk, faceTo, stand } from '../police/officer.js'

const _v = new THREE.Vector3()

export function actor(kit, look, at, { yaw = 0, hp = 1e6, group = 'story', seed = 0, floor = true } = {}) {
  const g = kit.game, p = Object.create(Person.prototype)
  p.kit = kit
  p.n = g.npcs.spawn('ped', at.x, floor ? kit.floor(at.x, at.z, at.y) : at.y, at.z, { lookKind: look, seed, yaw, group, hp })
  p.home = { x: at.x, z: at.z }
  p.mode = 'stay'; p.t = 0; p.yaw = yaw; p.pose = null
  p.n.person = p
  p.mind = mind
  p.n.brain = (a, dt, npcs) => p.mind(a, dt, npcs)
  kit.people.add(p)
  return p
}

// modes on top of those of Person: stay (home, looks at `look`), act (scene: mark, face), follow (lead), walk (points)
function mind(n, dt, npcs) {
  this.t += dt
  switch (this.mode) {
    case 'act': {
      const m = this.mark
      if (m && flat(m, n.pos) > 0.3) { walk(n, m.x, m.z, m.run ? 4.6 : 1.5, dt, npcs, true); return }
      this.mark = null; stand(n)
      if (this.look) faceTo(n, this.look.pos || this.look, dt, npcs, 7)
      n.gaze = this.look?.pos && this.look !== n ? this.look : null
      return
    }
    case 'follow': {
      const p = this.lead
      if (!p?.alive) { stand(n); return }
      if (p.vehicle) {
        const v = p.vehicle, s = v.freeSeat()
        if (s > 0 && v.kind !== 'boat' && flat(v.pos, n.pos) < 22) this.board(v, s); else stand(n)
        return
      }
      const d = flat(p.pos, n.pos)
      // through a door, or left behind for good: catch up out of sight
      if (d > 60 || Math.abs(p.pos.y - n.pos.y) > 30) { stand(n); if ((this.away = (this.away || 0) + dt) > 1.2 && !p.vehicle) { this.away = 0; n.pos.set(p.pos.x - Math.sin(p.yaw) * 1.3, p.pos.y, p.pos.z - Math.cos(p.yaw) * 1.3) } return }
      this.away = 0
      if (d > 2.6) walk(n, p.pos.x, p.pos.z, d > 6 ? 5 : 2.6, dt, npcs, p.pos.y > 500); else { stand(n); faceTo(n, p.pos, dt, npcs) }
      return
    }
    case 'walk': {
      const w = this.way?.[0]
      if (!w) { stand(n); this.mode = 'stay'; this.home = { x: n.pos.x, z: n.pos.z }; return }
      if (walk(n, w.x, w.z, this.pace || 1.6, dt, npcs) < 1.2) this.way.shift()
      return
    }
    case 'ride':
      if (!n.vehicle && this.keep) { this.mode = 'follow'; return }
      // whoever they came with got out for good
      if (this.keep && this.lead?.alive && !this.lead.vehicle && Math.abs(n.vehicle?.speed || 0) < 1) { if ((this.idle = (this.idle || 0) + dt) > 3) { this.idle = 0; this.leave({ x: n.pos.x, z: n.pos.z }); this.mode = 'follow' } } else this.idle = 0
      break
    case 'board': {
      // on a roof the walking map knows no way: after a moment straight to the door
      const v = this.v
      if (v.wrecked || v.sunk || this.t < 2.5 || Math.abs(v.speed) > 2.5) break
      const e = v.exitPoint(this.seat, _v), dx = e.x - n.pos.x, dz = e.z - n.pos.z, d = Math.hypot(dx, dz)
      if (d < 0.9 || this.t > 12) { this.sit(); return }
      npcs.face(n, Math.atan2(dx, dz), dt, 9)
      n.vel.set(dx / d * 2.6, 0, dz / d * 2.6)
      n.pos.x += n.vel.x * dt; n.pos.z += n.vel.z * dt
      return
    }
    case 'stay': {
      stand(n)
      const h = this.home, w = this.look
      if (Math.hypot(n.pos.x - h.x, n.pos.z - h.z) > 1.4) { walk(n, h.x, h.z, 1.6, dt, npcs); return }
      if (w && flat(w.pos, n.pos) < 9) { faceTo(n, w.pos, dt, npcs, 5); n.gaze = w; n.emote = null } else { npcs.face(n, this.yaw, dt, 4); n.gaze = null; n.emote = this.pose }
      return
    }
  }
  this.t -= dt
  Person.prototype.mind.call(this, n, dt, npcs)
}

// put somebody in a seat at once
export function put(p, v, s) { p.n.pos.copy(v.pos); p.v = v; p.seat = s; p.sit() }

// a spot beside a car where nobody gets run over
export function beside(game, v) { const e = v.exitPoint(1, _v), f = game.world.ground(e.x, e.z, v.pos.y + 1.2, 3, {}); return { x: e.x, y: f ? f.y : v.pos.y, z: e.z } }
