// Steps for the ground underfoot: stairs, sand, shallow water and a wet floor. Wraps two steps of the pose of a Humanoid, for the
// local player and everybody else on foot. The stride itself stays the same, so the feet never skate.
import { SURF } from '../../world/World.js'
import { plant, lift } from './feet.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

function wrap(vis) {
  const G = { stairs: 0, up: 0, sand: 0, wade: 0, slick: 0, t: 0, run: 0, dp: 0, dh: 0, dr: 0, ds: 0 }, foot = vis._foot, body = vis._emoteBody
  vis._foot = function (p, duty, travel, v, crouch, fwd) {
    const f = foot.call(this, p, duty, travel, v, crouch, fwd)
    G.run = v
    const any = G.stairs + G.sand + G.wade + G.slick
    if (any < 0.01) return f
    if (p >= duty) {
      // the swinging foot: high over the steps and out of the water, dragging in the sand, low and flat on a wet floor
      const s = Math.sin(Math.PI * (p - duty) / (1 - duty))
      f.y += s * (0.1 * G.stairs * (G.up >= 0 ? 1 : 0.35) + 0.2 * G.wade + 0.035 * G.sand - 0.028 * G.slick)
      f.pitch += s * (0.3 * G.wade + 0.16 * G.sand) - f.pitch * 0.5 * Math.max(G.slick, G.stairs * 0.6)
      if (f.y < 0.05) f.y = 0.05
    } else {
      // on the ground: heel sinks into sand, whole sole on a step or on something slippery
      f.pitch *= 1 - 0.75 * G.stairs - 0.6 * G.slick
      f.y -= 0.03 * G.sand * Math.sin(Math.PI * p / duty)
    }
    return f
  }
  vis._emoteBody = function (e, dt) {
    const E = this.em, m = clamp(G.run / 1.6, 0, 1)
    E.p -= G.dp; E.hip -= G.dh; E.r -= G.dr; E.shrug -= G.ds
    body.call(this, e, dt)
    const lean = G.stairs * (G.up > 0 ? 0.2 : -0.07) + 0.08 * G.sand + 0.16 * G.wade - 0.04 * G.slick
    G.dp = m * lean * 0.65; G.dh = m * lean * 0.35
    G.dr = m * (0.05 * G.wade + 0.035 * G.sand) * Math.sin(this.phase * 6.2832)
    G.ds = m * (0.035 * G.wade + 0.02 * G.slick)
    E.p += G.dp; E.hip += G.dh; E.r += G.dr; E.shrug += G.ds
  }
  return G
}

const _hit = {}
export class Gaits {
  constructor(game) { this.game = game }

  // what is under somebody, a few times a second; eased every frame
  one(a, dt, me) {
    const g = this.game, vis = a.vis
    if (!vis?.em || !vis._foot) return
    const G = (vis._gait ??= wrap(vis))
    if ((G.t -= dt) <= 0) {
      G.t = 0.14
      const p = a.pos, inside = g.interiors?.roomAt?.(p), wx = g.weather, still = a.vehicle || a.sit || !a.alive
      G.wStairs = G.wSand = G.wWade = G.wSlick = 0
      if (!still) {
        if (inside) {
          const l = inside.local(p), k = inside.link(l.x, l.y, l.z)
          if (k && !k.belt) G.wStairs = 1
        } else {
          const surf = me ? g.local.body.surf : g.nav.surfAt?.(p.x, p.z), depth = clamp(-p.y, 0, 1.3)
          if (depth > 0.08 && depth < 1.35 && (me ? !g.local.mover.swimming : surf === SURF.water || depth > 0.2)) G.wWade = clamp(depth / 0.55, 0.25, 1)
          else if (surf === SURF.sand) G.wSand = 1
          else if ((wx?.wetness || 0) > 0.35 && surf !== SURF.grass && surf !== SURF.dirt) G.wSlick = clamp((wx.wetness - 0.35) * 2, 0, 1) * 0.8
          // stairs in the open: the height of a step within half a metre, again and again
          if (!G.wWade && !G.wSand) { const dy = p.y - (G.y0 ?? p.y), dd = Math.hypot(p.x - (G.x0 ?? p.x), p.z - (G.z0 ?? p.z)), s = dd > 0.12 && dd < 1.6 ? Math.abs(dy) / dd : 0; G.steep = (G.steep || 0) * 0.6 + (s > 0.32 && s < 1.1 ? 0.4 : 0); if (G.steep > 0.6) G.wStairs = 1 }
        }
        const dy = p.y - (G.y0 ?? p.y); if (Math.abs(dy) > 0.03) G.up = dy > 0 ? 1 : -1
      }
      G.x0 = p.x; G.y0 = p.y; G.z0 = p.z
    }
    const k = 1 - Math.exp(-7 * dt)
    G.stairs += (G.wStairs - G.stairs) * k; G.sand += (G.wSand - G.sand) * k; G.wade += (G.wWade - G.wade) * k; G.slick += (G.wSlick - G.slick) * k
  }

  // the nearest few stand on the real ground, not on a flat floor; indoors there are floors only
  _plant(g, me) {
    const W = this.floor ??= { live: false, ground: (x, z, y, d, o) => g.world.ground(x, z, y, d, o) }, most = g.quality?.name === 'low' ? 3 : 7, cam = g.camera?.position || me.pos
    W.live = true
    const near = this.near ??= []; near.length = 0
    for (const a of g.remotePlayers.values()) near.push(a)
    for (const a of g.npcs.list) { if (!a.alive || a.vehicle || a.sit || a.downT) continue; const dx = a.pos.x - cam.x, dz = a.pos.z - cam.z; if (dx * dx + dz * dz < 196) near.push(a) }
    near.sort((a, b) => a.pos.distanceToSquared(cam) - b.pos.distanceToSquared(cam)); near.length = Math.min(near.length, most)
    if (!me.vehicle) near.push(me)
    for (const a of near) plant(a, W)
    for (const a of this.planted ??= new Set()) if (!near.includes(a)) lift(a)
    this.planted.clear(); for (const a of near) this.planted.add(a)
  }

  // everybody near enough to see their feet
  update(dt) {
    // the camera was inside the character and is out again: Player.js hides them but does not show them again on foot
    const g = this.game, me = g.player, cam = g.cam
    if (me && cam.close) this.hid = true
    else if (this.hid && me && !cam.cinematicActive) { this.hid = false; if (!me.vehicle && me.vis) me.vis.root.visible = true }
    this.one(me, dt, true)
    for (const a of g.remotePlayers.values()) this.one(a, dt, false)
    this._plant(g, me)
    const l = g.npcs.list, c = me.pos, far = g.quality?.name === 'low' ? 10 : 18
    for (let i = 0; i < l.length; i++) { const a = l[i], dx = a.pos.x - c.x, dz = a.pos.z - c.z; if (a.alive && !a.vehicle && !a.sit && dx * dx + dz * dz < far * far) this.one(a, dt, false); else if (a.vis?._gait) { const G = a.vis._gait; G.stairs = G.sand = G.wade = G.slick = 0 } }
  }
}
