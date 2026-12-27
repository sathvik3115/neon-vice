// What the player feels of a fight: the edge of the screen at low health, near misses, a sight while shooting out of a car
// and a short look at the last enemy of a stage going down.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { WEAPONS } from '../../game/Weapons.js'

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _hit = {}
const LOW = 34

export class Feedback {
  constructor(C) { this.C = C; this.game = C.game }

  start() {
    const g = this.game, root = g.ui.root, el = (css, text = '') => { const d = document.createElement('div'); d.style.cssText = css; d.textContent = text; return d }
    this.edge = el('position:fixed;inset:0;pointer-events:none;display:none;background:radial-gradient(ellipse at 50% 50%,rgba(120,0,16,0) 42%,rgba(130,4,20,.42) 78%,rgba(60,0,10,.85))')
    this.sight = el('position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid rgba(255,255,255,.85);border-radius:50%;box-shadow:0 0 3px #000,inset 0 0 3px #000;pointer-events:none;display:none')
    this.word = el('position:fixed;left:50%;top:44%;transform:translateX(-50%);font:700 15px/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#ffd23e;text-shadow:0 1px 4px #000;pointer-events:none;opacity:0')
    this.skipEl = el('position:fixed;right:28px;bottom:112px;font:600 13px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px #000;pointer-events:none;display:none', '')
    this.scope = el('position:fixed;inset:0;pointer-events:none;display:none;background:radial-gradient(circle at 50% 50%,rgba(4,5,9,0) 36vmin,rgba(4,5,9,.75) 37.2vmin,#04050a 38.4vmin)')
    if (root.parentElement?.parentElement === document.body) { document.body.insertBefore(this.edge, root.parentElement); document.body.insertBefore(this.scope, root.parentElement) }
    document.body.append(this.sight, this.word, this.skipEl)
    this.w = -1; this.beat = 0; this.setT = 0; this.cam = null
    this.off = g.events.on('npcKilled', (e) => this._killed(e))
  }
  stop() { this.off?.(); for (const e of [this.edge, this.scope, this.sight, this.word, this.skipEl]) e?.remove(); if (this.cam) this.game.cam.release(0); this.cam = null; this.game.cam.shakeScale = 1 }

  update(dt) {
    const g = this.game, a = g.player
    if ((this.setT -= dt) <= 0) { this.setT = 0.5; g.cam.shakeScale = g.ui.settings.get('cameraShake') === false ? 0 : 1 }
    // low health: a red edge that beats with the heart
    const low = a.alive && a.hp < LOW ? 1 - a.hp / LOW : 0
    let w = 0
    if (low) {
      const every = 1.05 - low * 0.42
      if ((this.beat += dt) > every) { this.beat = 0; g.audio?.play('heart', { volume: 0.5 + low * 0.5 }) }
      const k = this.beat / every
      w = Math.round((0.45 + low * 0.4 + Math.max(0, 1 - k * 3) * 0.18) * 25) / 25
    }
    if (w !== this.w) { this.w = w; this.edge.style.opacity = w; this.edge.style.display = w ? '' : 'none' }
    const s = !!a.driveBy && !!a.vehicle && !g.cam.cinematicActive
    if (s !== this.sighted) { this.sighted = s; this.sight.style.display = s ? '' : 'none' }
    // looking through a scope: a dark ring once the view has narrowed
    const z = a.alive && a.aiming && !a.vehicle && !g.cam.cinematicActive && !!WEAPONS[g.local?.gun?.hand]?.zoom && g.camera.fov < g.cam.baseFov - 20
    if (z !== this.scoped) { this.scoped = a.scoped = z; this.scope.style.display = z ? '' : 'none' }
    if (this.cam) this._watch(dt)
  }

  headshot() { this.word.textContent = t('combat.headshot'); this.word.animate([{ opacity: 1, transform: 'translateX(-50%) scale(1.25)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.25 }, { opacity: 0, transform: 'translateX(-50%) translateY(-8px)' }], { duration: 800 }) }

  // a bullet that passes the head
  whizz(from, dir, len) {
    const g = this.game
    if (g.time < (this.whizzT || 0)) return
    _p.copy(g.camera.position).sub(from)
    const along = Math.max(0, Math.min(len, _p.dot(dir)))
    if (_p.addScaledVector(dir, -along).lengthSq() > 4) return
    this.whizzT = g.time + 0.12
    g.audio?.play('whoosh', { volume: 0.5, pitch: 1.7 })
    g.cam.shake = Math.max(g.cam.shake, 0.02)
  }

  // ---- the last one of a stage (host decides, the killer's screen shows it)
  _killed({ npc, by, weapon }) {
    const g = this.game, m = g.mission
    if (!g.isHost || !by?.isPlayer || npc.kind !== 'enemy' || npc.group !== 'm' + m?.stage || m.cur?.type !== 'kill' || by.vehicle || by.wanted > 1) return
    for (const n of g.npcs.list) if (n !== npc && n.alive && n.kind !== 'ped' && (n.group === npc.group || (n.ai?.state === 'combat' && n.pos.distanceToSquared(by.pos) < 45 * 45))) return
    if (by === g.player) this.killcam(npc); else this.C.tell({ k: 'kc', i: npc.id }, by.id)
  }

  killcam(n) {
    const g = this.game, a = g.player
    if (!n || !a?.alive || a.vehicle || g.cam.cinematicActive || g.modal.isOpen || n.pos.distanceToSquared(a.pos) > 90 * 90) return
    // beside the line of the shot, where nothing is in the way
    const y = Math.atan2(n.pos.x - a.pos.x, n.pos.z - a.pos.z)
    _p.set(n.pos.x, n.pos.y + 1.1, n.pos.z)
    for (const o of [2.2, -2.2, 2.8, -2.8, 1.4, -1.4, 0.6, 3.14]) {
      _d.set(Math.sin(y + o), 0.16, Math.cos(y + o)).normalize()
      if (g.world.raycast(_p, _d, 4.4, _hit)) continue
      const from = _p.clone().addScaledVector(_d, 3.9), side = new THREE.Vector3(_d.z, 0, -_d.x), look = new THREE.Vector3(), root = new THREE.Vector3()
      const at = () => { if (n.vis.ragdollActive && n.vis.ragdollRoot) { n.vis.ragdollRoot(root); if (root.distanceToSquared(n.pos) < 64) return look.set(root.x, root.y + 0.35, root.z) } return look.set(n.pos.x, n.pos.y + 0.6, n.pos.z) }
      this.cam = { t: 0, keys: new Set(g.input.down), fire: true }
      g.cam.cinematic({ from, to: from.clone().addScaledVector(side, 0.8).setY(from.y - 0.35), lookAt: at, seconds: 1.8, fov: 42, hold: 0.05 })
      this.skipEl.textContent = t('combat.skip'); this.skipEl.style.display = ''
      g.events.emit('killcam', { npc: n })
      return
    }
  }
  _watch(dt) {
    const g = this.game, c = this.cam, i = g.input
    c.t += dt
    let skip = c.t > 1.75 || !g.player.alive
    if (!i.fire) c.fire = false; else if (!c.fire) skip = true
    for (const k of c.keys) if (!i.down.has(k)) c.keys.delete(k)
    for (const k of i.down) if (!c.keys.has(k)) skip = true
    if (i.touch?.active && c.t > 0.4 && i.touch.state.fire) skip = true
    if (!g.cam.cinematicActive) skip = true
    if (!skip) return
    this.cam = null; this.skipEl.style.display = 'none'
    g.cam.release(0.4)
  }
}
