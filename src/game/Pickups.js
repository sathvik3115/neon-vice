import * as THREE from 'three'
import { createPickupModel } from '../chars/WeaponModels.js'
import { MASK } from '../world/Nav.js'

const SEEN = 95, SPARE = 10   // models of one kind kept for the next one

// World pickups: weapons, health, armour, cash, ammo and mission packages. The host decides who gets one.
export class Pickups {
  constructor(game) {
    this.game = game
    this.list = []
    this.byId = new Map()
    this.seq = 0
    this.spare = new Map()
  }

  _model(kind) {
    const m = this.spare.get(kind)?.pop() || createPickupModel(kind)
    m.visible = true
    return m
  }
  _keep(p) {
    let l = this.spare.get(p.kind)
    if (!l) this.spare.set(p.kind, l = [])
    if (l.length < SPARE) l.push(p.model)
    p.model = null
  }

  add(kind, x, y, z, opts = {}) {
    const id = opts.id || 'p' + (++this.seq)
    const model = this._model(kind)
    model.position.set(x, y + 0.75, z)
    this.game.scene.add(model)
    const p = { id, kind, pos: new THREE.Vector3(x, y, z), model, active: true, respawn: opts.respawn ?? 0, timer: 0, value: opts.value, tag: opts.tag || null, ttl: opts.ttl ?? 0, settled: false }
    this.list.push(p)
    this.byId.set(id, p)
    if (!opts.silent) this.game.net?.sendPickup(p)
    return p
  }

  remove(p, silent = false) {
    const i = this.list.indexOf(p)
    if (i < 0) return
    this.list.splice(i, 1)
    this.byId.delete(p.id)
    this.game.scene.remove(p.model)
    this._keep(p)
    if (!silent) this.game.net?.sendPickupRemove(p)
  }

  clear() { for (const p of [...this.list]) this.remove(p, true) }

  // scatter useful things around a point
  scatter(x, z, radius, kinds, tag = null, respawn = 75) {
    const nav = this.game.nav
    for (const kind of kinds) {
      const c = nav.findNear(x, z, 3, radius, MASK.walk, Math.random, 30)
      if (c && c.y > 0.1) this.add(kind, c.x, c.y, c.z, { respawn, tag })
    }
  }

  tryCollect(p, actor) {
    const g = this.game
    if (!p.active) return
    if (g.isHost) this.collect(p, actor)
    else if (!p.pending || g.time - p.pending > 1) { p.pending = g.time; g.net.send({ t: 'take', id: p.id }) }
  }

  // host: grant and broadcast
  collect(p, actor) {
    const g = this.game
    if (!p.active) return
    if (p.kind === 'package' && g.mission && !g.mission.canTakePackage(p, actor)) return
    p.active = false
    p.model.visible = false
    p.timer = p.respawn
    g.net?.broadcast({ t: 'took', id: p.id, by: actor.id, kind: p.kind, value: p.value })
    g.onPickupTaken(p, actor)
    if (!p.respawn) this.remove(p, true)
  }

  update(dt) {
    const g = this.game
    const t = g.time, cam = g.camera.position, look = (this._look = (this._look || 0) + 1) % 30
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      if (p.active) {
        // too small to make out from further away
        const near = (p.pos.x - cam.x) ** 2 + (p.pos.z - cam.z) ** 2 < SEEN * SEEN
        p.model.visible = near
        if (near) {
          p.model.rotation.y = t * 1.6 + p.pos.x
          p.model.position.y = p.pos.y + 0.75 + Math.sin(t * 2.4 + p.pos.z) * 0.08
        }
        if (!p.settled && i % 30 === look && g.world.ready(p.pos.x, p.pos.z, 12)) {
          const gr = g.world.ground(p.pos.x, p.pos.z, p.pos.y + 2, 6)
          if (gr) p.pos.y = gr.y
          p.settled = true
        }
        if (p.ttl && g.isHost) { p.ttl -= dt; if (p.ttl <= 0) this.remove(p) }
      } else if (g.isHost && p.respawn) {
        p.timer -= dt
        if (p.timer <= 0) { p.active = true; p.model.visible = true; g.net?.broadcast({ t: 'pk', on: p.id }) }
      }
    }
  }

  state(p) { return { id: p.id, kind: p.kind, p: p.pos.toArray(), a: p.active ? 1 : 0, v: p.value, tag: p.tag } }
}
