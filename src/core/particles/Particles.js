// game.particles: everything that floats, flies, burns or splashes, in two draws, and a third for hot air that bends the
// picture (medium and high, only while there is some). The processor pays when something is let go and nothing afterwards. kinds.js says how a kind behaves, shaders.js moves and lights it.
//
//   emit('smoke', pos, { n, size, grow, life, speed, dir, up, spread, vel, color, alpha, weight, drag, rank, floor, delay, box })
//   const e = emitter('steam', { pos, rate, every option of emit });  e.pos, e.rate, e.on, e.remove()
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'
import { KIND, table } from './kinds.js'
import { Pool, STRIDE } from './Pool.js'
import { CLOUD_FRAG, CLOUD_VERT, GLOW_FRAG, GLOW_VERT, HEAT_FRAG, HEAT_VERT } from './shaders.js'
import SheetWorker from './sheet.worker.js?worker&inline'

const R = Math.random, NONE = {}, UP = new THREE.Vector3(0, 1, 0)
const _c = new THREE.Color(), _v = new THREE.Vector3(), _hit = {}
const _n = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3()

export class Particles {
  constructor(game, scene) {
    this.game = game
    this.now = 1
    this.amount = 1 // share of the surroundings that is let go, by quality
    this.emitters = new Set()
    this.wx = this.wz = 0
    this.floorY = -1000; this.floorSurf = 0
    this._f = { x: 1e9, y: 0, z: 0, t: -1, h: -1000, s: 0 }
    const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1); blank.needsUpdate = true
    const U = (v) => ({ value: v })
    this.u = {
      uNow: U(0), uKind: U(table()), uSheet: U(blank),
      uNvCover: WORLD_FX.uNvCover, uNvLamps: WORLD_FX.uNvLamps, uNvRect: WORLD_FX.uNvRect, uNvNight: WORLD_FX.uNvNight,
      uSun: U(new THREE.Color()), uSunTo: U(new THREE.Vector3(0, 1, 0)), uSkyUp: U(new THREE.Color()), uSkyDown: U(new THREE.Color()),
      uGlowAt: U(new THREE.Vector4()), uGlowCol: U(new THREE.Color(1, 0.55, 0.2)), uBeam: U(new THREE.Vector4()), uBeamTo: U(new THREE.Vector3()),
    }
    this.scene = scene
    this.d = new Float32Array(STRIDE)
    this.glowAt = new THREE.Vector3(); this.glowK = 0
    this.effects = game.renderer.effects || null
    this._out = new URLSearchParams(location.search).get('fx') || ''
    this.on = true
    this.fit()
    this.effects?.add?.('particles', { level: 0, cost: 0.6, keep: true, change: (on) => { for (const p of [this.cloud, this.glow]) p.mesh.visible = on && p.top > 0 } })
    game.events?.on('quality', () => this.fit())
    // the picture sheet was let go after it was sent, so it is drawn again; the rest three sends by itself
    game.renderer.three?.domElement.addEventListener('webglcontextrestored', () => this._sheet(this.sheet))
  }

  // to the quality of the moment: room for so many, soft edges or not, hot air or not
  fit() {
    const g = this.game, q = g.quality, N = g.renderer, cap = q.particles || 3000
    this.lean = q.name === 'low' // smaller, shorter and half as many: see put and emit
    this.trim = q.name === 'medium' // clouds a little smaller, shorter and fewer: their size on the screen is what integrated graphics pays for
    this.amount = q.name === 'low' ? 0.35 : q.name === 'high' ? 1.5 : 1
    // soft edges where the picture chain keeps the distance of solid things
    const soft = !!N.post?.solidDepth && !!N.chunks?.solid
    if (!this.cloud) {
      this.cloud = new Pool(cap * 0.62, null, 11); this.glow = new Pool(cap * 0.38, null, 12)
      this.scene.add(this.cloud.mesh, this.glow.mesh)
    } else { this.cloud.fit(cap * 0.62); this.glow.fit(cap * 0.38) }
    if (soft !== this.soft) {
      this.soft = soft
      const mat = (name, vertexShader, fragmentShader, blending) => new THREE.ShaderMaterial({
        name, vertexShader, fragmentShader: fragmentShader.replace('NV_SOLID', soft ? N.chunks.solid : ''), defines: soft ? { NV_SOFT: 1 } : {}, blending, transparent: true, depthWrite: false, fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u, ...(soft ? { nvSolid: N.uniforms.nvSolid, nvWas: N.uniforms.nvWas } : {}) },
      })
      this.cloud.dress(mat('nv-cloud', CLOUD_VERT, CLOUD_FRAG, THREE.NormalBlending))
      this.glow.dress(mat('nv-glow', GLOW_VERT, GLOW_FRAG, THREE.AdditiveBlending))
    }
    this._heat(q.name !== 'low' && !!N.post?.final?.uniforms.uBend, q.name === 'high' ? 512 : 256)
    const sheet = q.name === 'low' ? 512 : 1024
    if (sheet !== this.sheet) this._sheet(sheet)
  }

  // hot air is drawn into the layer of the picture chain that shifts pixels
  _heat(want, cap) {
    if (this.hot && (!want || this.hotPost !== this.game.renderer.post)) { this.hotLayer.remove(); this.hot.dispose(); this.hot = this.hotLayer = this.hotScene = null }
    if (!want) return
    if (this.hot) return this.hot.fit(cap)
    const N = this.game.renderer, S = this.game.sky
    this.hotPost = N.post
    const u = this.hotU = { uNow: this.u.uNow, uKind: this.u.uKind, uNoise: S.uniforms.uNoise, uHigh: { value: 1080 }, uSize: { value: new THREE.Vector2(1, 1) }, ...N.uniforms }
    this.hot = new Pool(cap, new THREE.ShaderMaterial({
      name: 'nv-heat', vertexShader: HEAT_VERT, fragmentShader: HEAT_FRAG.replace('NV_DEPTH', N.chunks.depth), defines: { NV_HEAT: 1 }, uniforms: u, fog: false, toneMapped: false,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }), 0)
    this.hotScene = new THREE.Scene(); this.hotScene.matrixWorldAutoUpdate = false; this.hotScene.add(this.hot.mesh)
    this.hotLayer = N.post.layer({ name: 'heat', order: 90, scale: 0.5, blend: 'distort', level: 1, cost: 0.3, draw: (three, x) => { u.uSize.value.copy(x.size); u.uHigh.value = N.post.scene.height; three.render(this.hotScene, x.camera) } })
    this.hotLayer.on = false
  }
  get hazy() { return !!this.hot && this.has('heat') }

  // the shader of the hot air is not in the scene of the city: built here, while the loading screen is up
  warm() {
    if (!this.hot) return
    const r = this.game.renderer.three, held = r.getRenderTarget()
    r.setRenderTarget(this.game.renderer.post.scene)
    try { r.compile(this.hotScene, this.game.camera) } finally { r.setRenderTarget(held) }
  }

  // is an effect of ours switched on? Works before the pipeline knows them, too
  has(name) { const e = this.effects; if (e?.has) return e.has(name); return !(this._out === 'none' || this._out.split(',').includes('-' + name)) }

  _sheet(size) {
    this.sheet = size
    const w = new SheetWorker(), n = this._drawn = (this._drawn || 0) + 1
    w.onmessage = ({ data }) => {
      w.terminate()
      if (n !== this._drawn) return
      const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
      t.generateMipmaps = true; t.needsUpdate = true
      t.onUpdate = () => { t.image.data = null; t.onUpdate = null }
      this.u.uSheet.value.dispose(); this.u.uSheet.value = t
    }
    w.onerror = (e) => { console.warn('[particles]', e.message); w.terminate() }
    w.postMessage(size)
  }

  // open water, or sand that lies under it
  sea(x, z) { const h = this.game.nav.heightAt(x, z); return h === null || h < 0.05 }

  // Ground under a point, one look for a whole burst. The height map answers in the open, a ray under a roof.
  ground(x, y, z) {
    const f = this._f, g = this.game
    if (Math.abs(x - f.x) < 0.6 && Math.abs(z - f.z) < 0.6 && Math.abs(y - f.y) < 0.8 && this.now - f.t < 0.35) { this.floorSurf = f.s; return f.h }
    let h = g.nav?.h ? g.nav.heightAt(x, z) : -1000, s = h === null || (h < 0.05 && h > -900) ? 255 : g.nav?.h ? g.nav.surfAt(x, z) : 0
    if (s === 255 && h !== null) h = null // sand under water
    if (y > 300 || (h !== null && h > y + 0.35) || (h !== null && y - h < 6 && this._look > 0)) {
      this._look--
      const r = g.world?.ground(x, z, y + 0.25, 24, _hit)
      if (r) { h = Math.max(0, r.y); s = r.y < 0 && y < 300 ? 255 : r.surf } else if (h !== null && h > y + 0.35) h = y > 300 ? -1000 : 0
    }
    if (h === null) h = 0
    f.x = x; f.y = y; f.z = z; f.t = this.now; f.h = h; f.s = this.floorSurf = s
    return h
  }

  // the wind at a point; none inside, little under a roof
  _wind(k, y) { const o = this.game.sky?.indoor || y > 300 ? 0 : k; this.d[18] = this.wx * o; this.d[19] = this.wz * o }

  // one particle with every number given; the short way for callers that count
  put(K, x, y, z, vx, vy, vz, life, size, grow, weight, drag, alpha, floor, rank, delay = 0) {
    if (this.lean && !K.glow) { life *= K.puff ? 0.6 : 0.5; if (K.puff) { size *= 0.8; grow *= 0.55 } }
    else if (this.trim && K.puff) { life *= 0.8; size *= 0.9; grow *= 0.75 }
    const d = this.d
    d[0] = x; d[1] = y; d[2] = z; d[4] = vx; d[5] = vy; d[6] = vz; d[7] = life
    d[8] = size; d[9] = grow; d[10] = weight; d[11] = drag < 0 ? K.drag : drag
    d[12] = _c.r; d[13] = _c.g; d[14] = _c.b; d[15] = alpha; d[16] = floor
    d[17] = K.id + R() * 0.998
    this._wind(K.wind, y)
    const pool = K.bend ? this.hot : K.glow ? this.glow : this.cloud
    return pool ? pool.push(d, this.now, delay, rank) : -1
  }
  tint(color, gain = 1) { if (color.isColor) _c.copy(color); else _c.setHex(color); if (gain !== 1) _c.multiplyScalar(gain) }

  // o.dir: a cone around this direction as wide as `spread` (0 a line, 1 half a ball); without it, all round
  emit(kind, pos, o = NONE) {
    const K = typeof kind === 'string' ? KIND[kind] : kind
    if (!K || !this.on) return 0
    const rank = o.rank ?? 1, n = this.lean && !K.glow && o.n > 1 ? Math.max(1, Math.floor(o.n * 0.4 + R())) : this.trim && K.puff && o.n > 2 ? Math.max(2, Math.floor(o.n * 0.7 + R())) : o.n ?? 1, speed = o.speed ?? 0, spread = o.spread ?? 0.3, up = o.up ?? 0, size = o.size ?? 0.4, life = o.life ?? 1, vel = o.vel, box = o.box
    const floor = o.floor ?? this.ground(pos.x, pos.y, pos.z), alpha = o.alpha ?? 1, gain = o.gain ?? 1
    const dir = o.dir
    let done = 0
    if (dir) { _n.copy(dir).normalize(); _t.crossVectors(_n, Math.abs(_n.y) > 0.9 ? _s.set(1, 0, 0) : UP).normalize(); _s.crossVectors(_n, _t) }
    this.tint(o.color ?? 0xffffff, gain)
    const cr = _c.r, cg = _c.g, cb = _c.b
    for (let i = 0; i < n; i++) {
      let vx = 0, vy = 0, vz = 0
      if (speed) {
        const s = speed * (0.45 + R() * 0.55)
        if (dir) {
          const a = R() * 6.2832, r = Math.sqrt(R()) * spread, c = Math.cos(a) * r, e = Math.sin(a) * r
          vx = _n.x + _t.x * c + _s.x * e; vy = _n.y + _t.y * c + _s.y * e; vz = _n.z + _t.z * c + _s.z * e
        } else { vx = R() * 2 - 1; vy = (R() * 2 - 1) * (o.flat ?? 1); vz = R() * 2 - 1 }
        const l = s / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1)
        vx *= l; vy *= l; vz *= l
      }
      vy += up * (0.7 + R() * 0.6)
      if (vel) { const k = o.carry ?? 0.5; vx += vel.x * k; vy += vel.y * k; vz += vel.z * k }
      const j = 1 - (o.shade ?? 0.12) * R()
      _c.setRGB(cr * j, cg * j, cb * j)
      const b = box || 0
      if (this.put(K, pos.x + (R() - 0.5) * b, pos.y + (R() - 0.5) * b * (o.tall ?? 0.4), pos.z + (R() - 0.5) * b, vx, vy, vz, life * (0.7 + R() * 0.6), size * (0.7 + R() * 0.6), o.grow ?? 0, o.weight ?? 0, o.drag ?? -1, alpha, floor, rank, (o.delay || 0) + (o.over ? R() * o.over : 0)) >= 0) done++
    }
    return done
  }

  // something that keeps giving off: rate is particles a second. Far away it gives less, out of sight nothing
  emitter(kind, o = NONE) {
    const e = { kind: KIND[kind], pos: new THREE.Vector3(), rate: 10, on: true, reach: 70, rank: 0, n: 1, ...o, due: R(), remove: () => { this.emitters.delete(e) } }
    if (o.pos) e.pos = o.pos.isVector3 ? o.pos : new THREE.Vector3(o.pos.x, o.pos.y, o.pos.z)
    this.emitters.add(e)
    return e
  }

  // how much of an effect is worth it there: 1 close by, 0 beyond reach and out of sight
  worth(x, y, z, reach) {
    const e = this.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z, d2 = dx * dx + dy * dy + dz * dz
    if (!(d2 < reach * reach)) return 0
    const d = Math.sqrt(d2)
    return d > 12 && dx * this.to.x + dy * this.to.y + dz * this.to.z < d * -0.1 ? 0 : Math.min(1, 0.25 + (1 - d / reach) * 1.2)
  }

  _emitters(dt) {
    for (const e of this.emitters) {
      if (!e.on) continue
      const w = this.worth(e.pos.x, e.pos.y, e.pos.z, e.reach)
      if (!w) continue
      e.due += dt * e.rate * w * (e.rank ? 1 : this.amount)
      if (e.due < 1) continue
      e.n = Math.min(6, Math.floor(e.due)); e.due = Math.min(1, e.due - e.n)
      this.emit(e.kind, e.pos, e)
    }
  }

  start() { for (const p of [this.cloud, this.glow, this.hot]) p?.clear(); this.now = 1; this._f.t = -1 }

  // called when everything else of the frame has let go what it wants
  update(dt) {
    const g = this.game, sky = g.sky, u = this.u, cam = g.camera
    this.eye = cam.position
    this.to = cam.getWorldDirection(this.to || new THREE.Vector3())
    const w = sky?.wx.wind; if (w) { this.wx = w.x; this.wz = w.y }
    this.on = this.has('particles')
    this._look = 10
    if (this.on) this._emitters(dt)
    this.now += dt
    if (this.now > 2000) { this.now -= 1999; this._f.t = -1; for (const p of [this.cloud, this.glow, this.hot]) p?.shift(1999, this.now) }
    this.cloud.update(this.now, this.on)
    this.glow.update(this.now, this.on)
    if (this.hot) { this.hot.update(this.now, this.on); this.hotLayer.on = this.hot.top > 0 }
    u.uNow.value = this.now
    if (!sky) return
    // the lights the rest of the city stands in, as brightness of a white wall
    const P = 0.3183
    u.uSun.value.copy(sky.atmo.uSunColor.value).multiplyScalar(P * (0.45 + 0.55 * Math.min(1, Math.max(0, sky.sunDir.y) / 0.35))); u.uSunTo.value.copy(sky.atmo.uSunDir.value)
    u.uSkyUp.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * P); u.uSkyDown.value.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity * P)
    if (sky.indoor) u.uSun.value.setScalar(0)
    this.glowK = Math.max(0, this.glowK - this.glowK * dt * 7 - dt * 0.2)
    u.uGlowAt.value.set(this.glowAt.x, this.glowAt.y, this.glowAt.z, this.glowK)
    const h = g.headlamp
    if (h && h.intensity > 0) { u.uBeam.value.set(h.position.x, h.position.y, h.position.z, h.intensity * P * 0.16); u.uBeamTo.value.subVectors(h.target.position, h.position).normalize() } else u.uBeam.value.w = 0
  }

  // light of a flash or a fire on the smoke around it
  shine(x, y, z, k) { if (k >= this.glowK) { this.glowAt.set(x, y, z); this.glowK = k } }

  stats() { return { cloud: this.cloud.live, cloudTop: this.cloud.top, glow: this.glow.live, glowTop: this.glow.top, hot: this.hot?.live ?? -1, emitters: this.emitters.size, sent: this.cloud.sent + this.glow.sent } }
}
