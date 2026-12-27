// Where bullets land, what passes the ears, what a blow is made of, and things that are thrown.
import * as THREE from 'three'
import { WEAPONS, likeOf } from '../../game/Weapons.js'

const GROUND = ['impact:stone', 'impact:stone', 'impact:stone', 'impact:dirt', 'impact:dirt', 'impact:dirt', 'impact:water', 'impact:stone']
const FAST = 14          // impacts a second, whatever the number of guns
const _from = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _hit = {}

export class Fight {
  constructor(S) { this.S = S; this.game = S.game; this.near = new THREE.Vector3(); this.known = new Map() }

  start(on) {
    this.left = FAST; this.pass = false; this.known.clear()
    on('shot', (e) => this._shot(e)); on('shotSeen', (e) => this._shot(e))
    on('melee', (e) => this._blow(e))
    // blows by anybody but the player on this machine
    on('npcHurt', (e) => { if (e.by !== this.game.player) this._weapon(e.weapon, e.npc?.pos) })
    on('playerHurt', (e) => this._weapon(e.cause, e.actor?.pos))
  }
  stop() { this.known.clear(); this.pass = false }

  _shot({ by, from, to, dir, hit, weapon }) {
    if (!from || !to || !dir || weapon?.melee || weapon?.thrown) return
    const g = this.game, S = this.S
    if (by !== g.player) this._passes(from, dir, from.distanceTo(to))
    if (this.left < 1 || !hit || S.away(to) > 75) return
    let name = null
    if (hit.actor) name = 'impact:flesh'
    else if (hit.vehicle) name = 'impact:metal'
    else if (hit.world) {
      // the event does not say what was struck: look once more, just in front of the mark
      const w = g.world.raycast(_from.copy(to).addScaledVector(dir, -0.4), _d.copy(dir), 0.9, _hit)
      if (w?.collider?.props) return
      name = GROUND[w?.surf] || GROUND[0]
    }
    if (!name) return
    this.left--
    this.S.play(name, { pos: { x: to.x, y: to.y, z: to.z }, volume: weapon?.pellets ? 0.6 : 0.9, pitch: likeOf(weapon?.id) === 'rifle' ? 0.88 : 1 })
  }

  // closest point of the bullet's way to the head; played next frame, in place of the old whoosh
  _passes(from, dir, len) {
    _c.copy(this.game.camera.position).sub(from)
    const along = _c.dot(dir)
    if (along < 3 || along > len) return
    if (_c.addScaledVector(dir, -along).lengthSq() > 7) return
    this.near.copy(from).addScaledVector(dir, along); this.pass = true
  }

  _blow({ target, weapon, kind }) {
    const S = this.S, pos = target?.pos, id = WEAPONS[weapon] && likeOf(weapon)
    if (!pos) return
    if (kind === 'takedown') S.swap('punch', id === 'knife' ? 'knife' : 'takedown', { pos })
    else if (kind === 'block') { if (id === 'bat') S.play('bat', { pos, volume: 0.5 }) }
    else if (id === 'knife') S.swap('punch', 'knife', { pos })
    else if (id === 'bat') S.swap('block', 'bat', { pos })
  }
  _weapon(id, pos) { if (pos && (id === 'knife' || id === 'bat' || id === 'baton')) this.S.play(id === 'knife' ? 'knife' : 'bat', { pos, pitch: id === 'baton' ? 1.25 : 1, volume: 0.85 }) }

  update(dt) {
    const S = this.S
    this.left = Math.min(FAST, this.left + dt * FAST)
    if (this.pass) { this.pass = false; S.swap('whoosh', 'whizz', { pos: { x: this.near.x, y: this.near.y, z: this.near.z }, pitch: 0.9 + Math.random() * 0.25 }) }
    const l = this.game.combat?.grenades?.list
    if (!l?.length) { if (this.known.size) this.known.clear(); return }
    for (const o of l) {
      const was = this.known.get(o)
      if (was === undefined) { this.known.set(o, o.v.y); continue }
      if (was === null) continue
      if (o.kind === 'molotov') { if (o.done) { this.known.set(o, null); S.swap('whoosh', null); S.swap('glass:small', 'molotov', { pos: { x: o.p.x, y: o.p.y, z: o.p.z } }) } continue }
      // falling, and now it is not
      if (was < -1.2 && o.v.y > was * 0.6 + 0.4) S.swap('metal:light', 'grenadeBounce', { pos: { x: o.p.x, y: o.p.y, z: o.p.z }, volume: Math.min(1, 0.3 - was * 0.09) })
      this.known.set(o, o.done ? null : o.v.y)
    }
  }
}
