// Cutscenes. The host steps through the shots and tells everybody which one is on; every machine frames it by itself from
// where the actors stand. A scene:
//   { at: place, you: [x, z, degrees], cast: { odette: [x, z, degrees] }, shots: [[speaker, [en, nl], options], ...] }
// Places on the set are metres from `at`: z in front of it, x to its left. Options of a shot: v (view), of ([a, b] who is
// framed), do ({ who: emote }), go ({ who: [x, z] }), run, s (seconds), cam and look (own framing, [x, y, z] on the set).
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { nameOf } from './cast.js'

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hit = {}
const RAD = Math.PI / 180
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const spotOn = (b, x, z) => ({ x: b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, y: b.y, z: b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z })
export const readTime = (s) => Math.min(8, Math.max(2.3, 1.2 + String(s).length * 0.058))

export class Cinema {
  constructor(story) {
    this.story = story; this.game = story.game
    this.on = null           // the scene that is on this machine's screen
    this.host = null         // host: the scene that is being directed
    this.key = (e) => { if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.skip() } }
    this.pad = false
  }
  get active() { return !!this.on }

  // ---- host: direct a scene ------------------------------------------------------------------------------------------
  async play(scene, base, who = {}) {
    const S = this.story, g = this.game, run = S.runId, H = this.host = { scene, skipped: false, wake: null }
    const y = scene.you
    S.tellAll({ k: 'cut', c: scene.id, b: [base.x, base.y, base.z, base.yaw], me: S.myName() })
    await S.wait(0.6)
    if (y) for (let i = 0; i < 60 && base.y < 500 && !g.world.ready(base.x, base.z, 30); i++) await S.wait(0.15)
    if (run !== S.runId) return
    this._clear(base)
    const ids = { you: g.player.id }, cast = {}
    for (const id in scene.cast || {}) {
      const [x, z, deg = 180, kind, seed = 1] = scene.cast[id], at = spotOn(base, x, z), yaw = base.yaw + deg * RAD
      let p = who[id]
      if (p?.alive) { if (p.aboard) p.leave({ x: at.x, z: at.z }); p.n.pos.set(at.x, this._floor(at.x, at.z, base.y), at.z); p.n.yaw = yaw; p.n.vel.set(0, 0, 0) } else p = S.hire(kind || 'cast:' + id, { ...at, y: this._floor(at.x, at.z, base.y) }, { yaw, seed, floor: false })
      p.wasMode = p.mode; p.mode = 'act'; p.mark = null; p.look = null; p.n.emote = null; p.own = who[id] === p
      cast[id] = p; ids[id] = p.n.id
    }
    H.cast = cast
    await S.wait(0.5)
    S.tellAll({ k: 'cast', a: ids })
    let last = null
    for (let i = 0; i < scene.shots.length && !H.skipped && run === S.runId; i++) {
      const q = scene.shots[i], sp = q.who, to = q.to || (sp === 'you' || !y ? (last !== sp && last) || Object.keys(cast).find((k) => k !== sp) : 'you')
      if (i) this._clear(base, 5)
      S.tellAll({ k: 'shot', i, l: last })
      for (const id in cast) {
        const p = cast[id], n = p.n, at = id === sp ? to : sp
        if (!n) continue
        n.emote = q.do?.[id] !== undefined ? q.do[id] : id === sp ? 'talk' : null
        const other = at && at !== id ? (at === 'you' ? g.player : cast[at]?.n) : null
        if (other) p.look = other
        if (q.go?.[id]) { const m = spotOn(base, ...q.go[id]); p.mark = { ...m, run: q.run } }
      }
      if (sp && sp !== 'you') last = sp
      const secs = q.s || (q.key ? readTime(t(q.key)) : 3)
      await new Promise((r) => { H.wake = r; S.wait(secs).then(r) })
    }
    S.tellAll({ k: 'cutend' })
    await S.wait(0.4)
    if (run !== S.runId) return
    for (const id in cast) { const p = cast[id]; if (p.own) { p.mode = p.wasMode === 'act' ? 'stay' : p.wasMode; if (p.n) p.n.emote = null; p.home = { x: p.n?.pos.x, z: p.n?.pos.z } } else p.remove() }
    if (this.host === H) this.host = null
    return !H.skipped
  }
  skip() { const H = this.host; if (H && this.on?.ids) { H.skipped = true; H.wake?.() } }

  _floor(x, z, y) { return this.game.world.ground(x, z, y + 1.3, 4, _hit)?.y ?? y }
  // passers-by and parked cars are kept off the set
  _clear(b, r = 9) {
    const g = this.game
    for (const n of [...g.npcs.list]) if (n.kind === 'ped' && !n.group && !n.vehicle && flat(n.pos, b) < r && Math.abs(n.pos.y - b.y) < 5) g.npcs.remove(n)
    if (r < 9) return
    g.weatherEvents?.calm(b)
    for (const v of [...g.vehicles.list]) if (!v.mission && !v.occupants.some(Boolean) && flat(v.pos, b) < 6.5 && Math.abs(v.pos.y - b.y) < 5 && b.y < 500) { if (v.bay) v.bay.car = null; g.net?.sendVehicleRemove(v); g.vehicles.remove(v) }
  }

  // ---- every machine -------------------------------------------------------------------------------------------------
  async hear(m) {
    const g = this.game, H = g.ui.hud
    if (m.k === 'cut') {
      const scene = this.story.scenes.get(m.c)
      if (!scene) return
      const C = this.on = { scene, base: { x: m.b[0], y: m.b[1], z: m.b[2], yaw: m.b[3] }, me: m.me, ids: null, hp: g.player.hp, side: 1, i: -1 }
      g.local.frozen = true
      if (g.ui.phone.isOpen) g.ui.phone.close()
      if (g.modal.isOpen) g.modal.close()
      addEventListener('keydown', this.key, true)
      if (g.player.alive) g.player.hp = Math.max(C.hp, 100)
      await H.fade(true, 0.4)
      if (this.on !== C) return
      H.letterbox(true); H.clearSubtitle()
      this._hint(true)
      const y = scene.you
      if (y) {
        const mates = g.isHost ? 0 : 1 + [...g.remotePlayers.keys(), g.net?.id].sort().indexOf(g.net?.id)
        const p = C.spot = spotOn(C.base, y[0] + (mates ? (mates % 2 ? 1.1 : -1.1) * Math.ceil(mates / 2) : 0), y[1] + (mates ? 1 : 0))
        if (g.player.vehicle) { try { g.local.entry.leave(true) } catch { /* the car is gone */ } }
        g.local.teleport(p.x, this._floor(p.x, p.z, C.base.y) + 0.03, p.z, C.base.yaw + (y[2] ?? 180) * RAD)
      }
    } else if (m.k === 'cast') {
      const C = this.on
      if (!C) return
      C.ids = m.a
      // the street was still loading when we got here: put our feet on it now
      const p = C.spot, f = p && this._floor(p.x, p.z, C.base.y)
      if (p && Math.abs(g.player.pos.y - f) > 0.25) g.local.teleport(p.x, f + 0.02, p.z, g.player.yaw)
      H.fade(false, 0.5)
    } else if (m.k === 'shot') this._shot(m)
    else if (m.k === 'cutend') this._end()
  }

  actor(id) { const C = this.on, a = C?.ids?.[id]; return a ? this.game.actorById(a) || this.game.npcs.byId.get(a) || (a === this.game.player.id ? this.game.player : null) : null }

  _shot({ i, l }) {
    const C = this.on, g = this.game, H = g.ui.hud
    if (!C?.ids) return
    const q = C.scene.shots[i], sp = q.who
    C.i = i; C.t = 0; C.look = null
    H.clearSubtitle()
    if (q.key) H.subtitle(sp === 'you' ? C.me : nameOf(sp), t(q.key), q.s || readTime(t(q.key)))
    const you = this.actor('you')
    if (you) { C.emote = q.do?.you !== undefined ? q.do.you : sp === 'you' ? 'talk' : null; C.face = this.actor(sp && sp !== 'you' ? sp : q.to || l) }
    if (q.go?.you && you === g.player) C.goal = spotOn(C.base, ...q.go.you)
    this._frame(q, sp, l)
  }

  // Which way the lens looks. Everything is measured from the people in the shot, then moved out of walls.
  _frame(q, sp, last) {
    const C = this.on, g = this.game, b = C.base, W = (p) => { const s = spotOn(b, p[0], p[2]); return new THREE.Vector3(s.x, b.y + p[1], s.z) }
    const secs = (q.s || (q.key ? readTime(t(q.key)) : 3)) + 0.6
    if (q.cam) { const l = q.look; g.cam.cinematic({ from: W(q.cam), to: W(q.to2 || q.cam), lookAt: typeof l === 'string' ? this._eye(l) : W(l), seconds: secs, fov: q.fov || 42, hold: 60 }); return }
    let [one, two] = q.of || []
    one ||= sp || 'you'; two ||= q.to || (one === 'you' || !C.scene.you ? (last !== one && last) || Object.keys(C.ids).find((k) => k !== 'you' && k !== one) : 'you') || one
    const A = this.actor(one), B = this.actor(two) || A
    if (!A) return
    let v = q.v
    if (!v) v = C.i === 0 || C.pair !== [one, two].sort().join() ? 'two' : C.was === one ? 'close' : 'over'
    C.pair = [one, two].sort().join(); C.was = one
    const ay = eyes(A), by = eyes(B)
    let dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, l = Math.hypot(dx, dz)
    if (l < 0.2 || A === B) { dx = Math.sin(A.yaw); dz = Math.cos(A.yaw); l = 1 }
    dx /= l; dz /= l
    const px = dz, pz = -dx      // to the side of the line between the two
    const far = Math.min(l, 6)
    const tries = []
    const add = (x, y, z, tx, ty, tz, push) => tries.push([x, y, z, tx, ty, tz, push])
    for (const s of [C.side, -C.side]) for (const k of [1, 0.8, 1.35, 0.6]) {
      const s1 = s * k
      if (v === 'two') { const mx = (A.pos.x + B.pos.x) / 2, mz = (A.pos.z + B.pos.z) / 2, d = 2 + far * 0.75; add(mx + px * d * s1 - dx * 0.7, ay - 0.05, mz + pz * d * s1 - dz * 0.7, mx, (ay + by) / 2 - 0.22, mz, 0.3) }
      else if (v === 'over') add(B.pos.x + dx * 1.05 + px * 0.62 * s1, by + 0.14, B.pos.z + dz * 1.05 + pz * 0.62 * s1, A.pos.x, ay - 0.02, A.pos.z, 0.18)
      else if (v === 'close') add(A.pos.x + dx * 1.25 + px * 0.55 * s1, ay + 0.02, A.pos.z + dz * 1.25 + pz * 0.55 * s1, A.pos.x, ay - 0.1, A.pos.z, 0.12)
      else if (v === 'low') add(A.pos.x + dx * 2 + px * 1.1 * s1, A.pos.y + 0.45, A.pos.z + dz * 2 + pz * 1.1 * s1, A.pos.x, ay - 0.35, A.pos.z, 0.25)
      else if (v === 'back') add(A.pos.x - dx * 2.6 + px * 0.9 * s1, ay + 0.35, A.pos.z - dz * 2.6 + pz * 0.9 * s1, B.pos.x, by - 0.2, B.pos.z, 0.5)
      else if (v === 'high') add(b.x + Math.sin(b.yaw + 0.6 * s1) * 15, b.y + 11, b.z + Math.cos(b.yaw + 0.6 * s1) * 15, A.pos.x, A.pos.y + 1, A.pos.z, 2.5)
      else add(b.x + Math.sin(b.yaw + 0.55 * s1) * 7.5, b.y + 2.6, b.z + Math.cos(b.yaw + 0.55 * s1) * 7.5, A.pos.x, A.pos.y + 1.1, A.pos.z, 1.2)
    }
    let best = null, bs = -1
    for (const c of tries) {
      _o.set(c[3], c[4], c[5]); _d.set(c[0] - c[3], c[1] - c[4], c[2] - c[5])
      const d = _d.length(); _d.multiplyScalar(1 / d)
      const h = g.world.raycast(_o, _d, d + 0.35, _hit), free = h ? Math.max(0.5, h.distance - 0.35) : d
      // nobody else between the lens and the faces
      let sc = free / d
      for (const id in C.ids) { const o = this.actor(id); if (!o || o === A || o === B && (v === 'over' || v === 'back')) continue; const ends = v === 'two' ? [A, B] : [A]; for (const e of ends) if (o !== e && between(o.pos, c, e.pos)) sc -= 0.45 }
      if (sc > bs + 0.02) { bs = sc; best = [c, free, d] }
      if (sc >= 1) break
    }
    const [c, free, d] = best, k = free / d
    if (tries.indexOf(c) >= 4) C.side = -C.side
    _a.set(c[3] + (c[0] - c[3]) * k, c[4] + (c[1] - c[4]) * k, c[5] + (c[2] - c[5]) * k)
    _b.set(c[3], c[4], c[5]).sub(_a).normalize().multiplyScalar(c[6] * k).add(_a)
    const fov = q.fov || { two: 36, over: 32, close: 33, low: 40, back: 44, high: 46 }[v] || 44
    const follow = q.go && (q.go[one] || q.go[two]) && v !== 'two'
    const tx = c[3], ty = c[4], tz = c[5], look = _look.set(tx, ty, tz).clone(), a0 = follow ? A.pos.clone() : null
    g.cam.cinematic({ from: _a, to: _b, lookAt: a0 ? () => look.set(tx + A.pos.x - a0.x, ty, tz + A.pos.z - a0.z) : look, seconds: secs, fov: k < 0.6 || (v === 'two' && tries.indexOf(c) % 4 === 3) ? fov + 16 : fov, hold: 60 })
  }
  _eye(id) { const v = new THREE.Vector3(); return () => { const a = this.actor(id); return a ? v.set(a.pos.x, a.pos.y + 1.5, a.pos.z) : v } }

  async _end() {
    const C = this.on, g = this.game, H = g.ui.hud
    if (!C) return
    this.on = null
    removeEventListener('keydown', this.key, true)
    this._hint(false)
    H.clearSubtitle()
    await H.fade(true, 0.3)
    this._back(C)
    H.fade(false, 0.5)
    this.story.showTitle()
  }
  _back(C) {
    const g = this.game
    if (this.on) return
    g.cam.release(0)
    g.ui.hud.letterbox(false)
    g.ui.phone.release()
    if (g.player) { g.player.emote = null; if (g.player.alive) g.player.hp = C.hp }
    if (g.local) g.local.frozen = false
  }

  // the skip hint; on a touch screen it is a button
  _hint(on) {
    this.tag?.remove(); this.tag = null
    if (!on || !this.game.isHost) return
    const touch = this.game.input.touch?.active, e = this.tag = document.createElement(touch ? 'button' : 'div')
    e.textContent = t(touch ? 'story.skip.touch' : 'story.skip')
    e.style.cssText = `position:absolute;right:2.2em;bottom:calc(11.5vh - 2.6em);z-index:9;font:500 .82rem/1.2 inherit;letter-spacing:.04em;color:#fffc;background:${touch ? '#0009' : 'none'};border:0;border-radius:.5em;padding:${touch ? '.7em 1.1em' : '0'};pointer-events:${touch ? 'auto' : 'none'}`
    if (touch) e.addEventListener('click', () => this.skip())
    this.game.ui.root.append(e)
  }

  update(dt) {
    const C = this.on, g = this.game
    if (!C) return
    g.local.frozen = true
    const y = this.actor('you')
    if (y) {
      y.emote = C.emote || null
      if (y === g.player) {
        if (C.goal) this._walk(y, C, dt)
        else if (C.face && !y.vehicle && C.scene.you) { const w = Math.atan2(C.face.pos.x - y.pos.x, C.face.pos.z - y.pos.z); y.yaw += Math.atan2(Math.sin(w - y.yaw), Math.cos(w - y.yaw)) * Math.min(1, dt * 7) }
      }
    }
    if (g.isHost) { const p = navigator.getGamepads?.()[0], d = !!p?.buttons[0]?.pressed; if (d && !this.pad) this.skip(); this.pad = d }
  }
  _walk(y, C, dt) {
    const b = this.game.local.body, dx = C.goal.x - y.pos.x, dz = C.goal.z - y.pos.z, d = Math.hypot(dx, dz)
    if (d < 0.2) { C.goal = null; return }
    y.yaw = Math.atan2(dx, dz)
    const k = Math.min(1, 1.5 * dt / d)
    b.pos.x += dx * k; b.pos.z += dz * k; y.pos.x = b.pos.x; y.pos.z = b.pos.z
  }

  stop() {
    const C = this.on
    this.on = null; this.host = null
    removeEventListener('keydown', this.key, true)
    this._hint(false)
    if (C) { this._back(C); this.game.ui.hud.resetCinema() }
  }
}
const _look = new THREE.Vector3(), _head = new THREE.Vector3()
// the height somebody looks from; close-ups of a tall man need it exactly
function eyes(a) { const y = a.headPos ? a.headPos(_head).y + 0.07 : NaN; return y > a.pos.y + 0.2 && y < a.pos.y + 2.4 ? y : a.pos.y + 1.58 }
function between(o, cam, to) {
  const dx = to.x - cam[0], dz = to.z - cam[2], l2 = dx * dx + dz * dz || 1, k = ((o.x - cam[0]) * dx + (o.z - cam[2]) * dz) / l2
  return k > -0.1 && k < 0.95 && Math.hypot(cam[0] + dx * k - o.x, cam[2] + dz * k - o.z) < 0.48
}
