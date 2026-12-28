import * as THREE from 'three'
import { Particles } from '../core/particles/Particles.js'
import { KIND } from '../core/particles/kinds.js'
import { WheelsAndSmoke } from '../core/particles/vehicles.js'
import { Ambience } from '../core/particles/ambience.js'
import { SURF } from '../world/World.js'

const MAX_T = 48
const R = Math.random, PLAIN = {}, UP = new THREE.Vector3(0, 1, 0)
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _o = {}
const hsl = {}

export const groundColor = (s) => (s === SURF.sand ? 0xdccfa6 : s === SURF.grass ? 0x8b7a54 : s === SURF.dirt ? 0x94795a : 0xb4aea2)
const soft = (s) => s === SURF.sand || s === SURF.grass || s === SURF.dirt

// What the older calls mean by their numbers: a colour, a weight and a growth say whether it is fire, smoke or water
const KNOWN = new Map()
function meant(color, size, gravity, grow, life) {
  const key = color * 64 + (size > 0.3 ? 1 : 0) + (gravity > 2 ? 2 : 0) + (gravity > 0 ? 4 : 0) + (grow >= 0.45 ? 8 : 0) + (life < 0.13 ? 16 : 0) + (life > 1.3 ? 32 : 0)
  let k = KNOWN.get(key)
  if (k) return k
  _c.setHex(color).getHSL(hsl, THREE.SRGBColorSpace)
  const warm = hsl.h > 0.01 && hsl.h < 0.16 && hsl.s > 0.85 && hsl.l > 0.42 && hsl.l < 0.86
  const wet = hsl.h > 0.42 && hsl.h < 0.68 && hsl.l > 0.7
  if (life < 0.13) k = KIND.dot
  else if (warm && gravity <= 0) k = KIND.flame
  else if (warm) k = KIND.spark
  else if (gravity > 2) k = wet || color === 0xffffff ? (size > 0.22 ? KIND.spray : KIND.drop) : KIND.chip
  else if (grow >= 0.45) k = hsl.l < 0.25 ? KIND.soot : hsl.l > 0.86 ? KIND.steam : hsl.s > 0.12 ? KIND.dust : KIND.smoke
  else if (size < 0.06) k = KIND.bead
  else if (size > 0.3) k = KIND.dust
  else k = KIND.flake
  KNOWN.set(key, k)
  return k
}

// The effects the game asks for by name, bullet tracers, flashes and world markers. All particles go to
// core/particles, which moves and lights them on the graphics card.
export class FX {
  constructor(scene, game) {
    this.scene = scene
    this.game = game
    const P = this.p = game.particles = new Particles(game, scene)
    this.rich = P.amount
    this.vehicles = new WheelsAndSmoke(game, P)
    this.ambience = new Ambience(game, P)

    // tracers
    this.tPos = new Float32Array(MAX_T * 8) // both ends, each with the moment it goes out
    this.tNext = 0; this.tEnd = 0
    const tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_T * 6), 3))
    this.tBuf = new THREE.BufferAttribute(this.tPos, 4).setUsage(THREE.DynamicDrawUsage)
    tg.setAttribute('end', this.tBuf)
    this.tracers = new THREE.LineSegments(tg, new THREE.ShaderMaterial({
      name: 'nv-tracer', uniforms: { uNow: P.u.uNow }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 end; uniform float uNow; void main() { gl_Position = end.w > uNow ? projectionMatrix * viewMatrix * vec4( end.xyz, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); }',
      fragmentShader: `void main() { gl_FragColor = vec4( 3.2, 2.5, 1.2, 0.85 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }))
    this.tracers.frustumCulled = false
    this.tracers.visible = false
    this.tracers.renderOrder = 12
    scene.add(this.tracers)

    this.light = new THREE.PointLight(0xffc070, 0, 14, 2)
    scene.add(this.light)
    this.lightT = 0
    this.fired = new THREE.Vector3(0, -999, 0)
    this.markers = new Set()
    game.events.on('matchStart', () => this.ambience.start())
    game.events.on('matchStop', () => { this.ambience.stop(); P.start(); this._dark() })
    game.events.on('quality', () => { this.rich = P.amount; game.weather?.fx?.fit?.(game.quality) })
  }

  _dark() { this.tPos.fill(0); this.tEnd = 0; this.tBuf.needsUpdate = true }

  // out of sight nothing is let go; what turns up within a step or two stays
  _hidden(p) { return this._away(p.x, p.y, p.z) }
  _away(x, y, z) { const P = this.p; return !!P.eye && !P.worth(x, y, z, 260) }

  // any single particle with its numbers given
  particle(x, y, z, vx, vy, vz, life, size, color, alpha = 1, gravity = 0, grow = 0) {
    const P = this.p, K = meant(color, size, gravity, grow, life)
    if (!P.on || this._away(x, y, z)) return
    P.tint(color)
    if (K === KIND.flame) { P.tint(0xffffff); if (R() < 0.12) P.shine(x, y, z, 1.2 * size) }
    else if (K === KIND.dot) P.tint(color, 5)
    else if (K === KIND.spark) P.tint(color, 6)
    const puff = K === KIND.smoke || K === KIND.soot || K === KIND.steam || K === KIND.dust
    // what falls keeps to the numbers it was given, what floats meets the air
    P.put(K, x, y, z, vx, vy, vz, puff ? life * 1.35 : life, K === KIND.flame ? size * 1.9 : puff ? size * 1.25 : K === KIND.spray ? size * 1.7 : size, grow, puff ? gravity * 0.8 : gravity, puff ? 0.7 : 0.05, alpha, P.ground(x, y, z), 1)
  }

  burst(p, n, speed, life, size, color, o = PLAIN) {
    if (this._hidden(p)) return
    const P = this.p, K = speed > 8 && size < 0.2 ? KIND.spark : meant(color, size, o.gravity || 0, o.grow || 0, life)
    _o.n = n; _o.speed = speed; _o.life = life * 1.2; _o.size = K === KIND.flame ? size * 1.7 : size * 1.2; _o.color = K === KIND.flame ? 0xffffff : color; _o.gain = K === KIND.spark ? 6 : 1
    _o.dir = o.dir || null; _o.up = o.up || 0; _o.weight = o.gravity || 0; _o.alpha = o.alpha ?? 1; _o.grow = o.grow || 0; _o.spread = 0.7
    P.emit(K, p, _o)
  }

  tracer(a, b) {
    const i = this.tNext
    this.tNext = (i + 1) % MAX_T
    const t = this.tPos, k = i * 8, end = this.tEnd = this.p.now + 0.075
    t[k] = a.x; t[k + 1] = a.y; t[k + 2] = a.z; t[k + 4] = b.x; t[k + 5] = b.y; t[k + 6] = b.z; t[k + 3] = t[k + 7] = end
    this.tBuf.needsUpdate = true
    // the first tracer after a flash says which way the gun points
    if (this.fired.x === a.x && this.fired.z === a.z) { this.fired.y = -999; this.fired.x = 1e9; this._jet(a, _d.subVectors(b, a).normalize()) }
  }
  _jet(a, dir) {
    const P = this.p, w = P.worth(a.x, a.y, a.z, 90)
    if (!w) return
    P.emit('jet', a, { n: 3, dir, spread: 0.12, speed: 14, size: 0.2, life: 0.055, rank: 2, floor: -1000 })
    if (w > 0.4) {
      P.emit('spark', a, { n: 3, dir, spread: 0.35, speed: 11, size: 0.02, life: 0.16, weight: 6, color: 0xffc26a, gain: 5, floor: -1000 })
      if (!P.lean) P.emit('smoke', a, { n: 2, dir, spread: 0.3, speed: 2.2, size: 0.12, grow: 0.5, life: 0.8, alpha: 0.2, color: 0xc8c8c4, floor: -1000, weight: -0.25 })
    }
  }

  muzzle(p) {
    this.p.emit('dot', p, { size: 0.42, life: 0.05, color: 0xffd08a, gain: 7, rank: 2, floor: -1000 })
    this.p.shine(p.x, p.y, p.z, 2.4)
    this.fired.copy(p)
    this._flash(p, 0, 14, 0.06)
  }
  _flash(p, up, k, t) { if (k < this.light.intensity) return; this.light.position.copy(p).y += up; this.light.intensity = this.lightK = k; this.lightT = this.lightLen = t }

  // what a bullet knocks out of the thing it hits
  impact(p, n, surf = 0) {
    const P = this.p, w = P.worth(p.x, p.y, p.z, 110)
    if (!w) return
    const few = w < 0.45 ? 0.5 : 1, floor = P.ground(p.x + n.x * 0.3, p.y, p.z + n.z * 0.3)
    if (!surf && n.y > 0.7) surf = P.floorSurf // shots of others arrive without it
    if (surf === 255 || surf === SURF.water) return this.splash(p)
    const mat = surf === 0 ? this.game.props?.nearest?.(p, 0.75)?.K.mat : null
    if (mat === 'sheet' || mat === 'metal') return this.spark(p, n) // damage: names of physics/materials.js
    if (mat === 'wood' || mat === 'card') {
      P.emit('chip', p, { n: 7 * few, dir: n, spread: 0.8, speed: 3.6, up: 1, size: 0.055, life: 1.6, weight: 9.8, color: mat === 'wood' ? 0xb98d55 : 0xc9a877, floor, rank: 2, shade: 0.4 })
      P.emit('dust', p, { n: 2, dir: n, spread: 0.5, speed: 1.2, size: 0.16, grow: 0.5, life: 0.7, alpha: 0.35, color: 0xc2a478, floor })
      return
    }
    if (mat === 'glass') { P.emit('chip', p, { n: 9, dir: n, spread: 1, speed: 3, up: 1, size: 0.035, life: 1.2, weight: 9.8, color: 0xd6efe6, alpha: 0.75, floor, rank: 2 }); return }
    const col = surf === SURF.grass ? 0x6f7a3e : groundColor(surf), loose = soft(surf)
    P.emit('dust', p, { n: (loose ? 5 : 3) * few, dir: n, spread: 0.45, speed: loose ? 3.2 : 2.2, size: 0.14, grow: loose ? 1.1 : 0.8, life: 0.95, alpha: 0.6, color: col, floor, rank: 2, weight: loose ? 1.5 : 0.2 })
    P.emit('chip', p, { n: (loose ? 6 : 4) * few, dir: n, spread: 0.7, speed: 3.8, up: 0.8, size: loose ? 0.045 : 0.05, life: 1.5, weight: 9.8, color: loose ? 0x5d4c35 : 0x98938a, floor, rank: 2, shade: 0.4 })
    if (!loose) P.emit('spark', p, { n: 2, dir: n, spread: 0.6, speed: 6, size: 0.022, life: 0.22, weight: 9, color: 0xffc878, gain: 5, floor })
  }

  blood(p, dir) {
    const P = this.p, floor = P.ground(p.x, p.y, p.z)
    P.emit('dust', p, { n: 2, dir, spread: 0.4, speed: 1.4, size: 0.12, grow: 0.5, life: 0.4, alpha: 0.5, color: 0x7d0e16, floor, rank: 2 })
    P.emit('drop', p, { n: 7, dir, spread: 0.5, speed: 2.8, up: 0.6, size: 0.045, life: 0.8, weight: 9.8, color: 0x8a0c14, floor, rank: 2 })
  }

  spark(p, n) {
    const P = this.p, w = P.worth(p.x, p.y, p.z, 110)
    if (!w) return
    P.emit('spark', p, { n: w > 0.5 ? 9 : 4, dir: n, spread: 0.85, speed: 6.5, up: 0.8, size: 0.026, life: 0.6, weight: 9.8, color: 0xffbe62, gain: 7, rank: 2 })
    P.emit('dot', p, { size: 0.22, life: 0.05, color: 0xffd9a0, gain: 3, rank: 2, floor: -1000 })
  }

  // soot has embers in it: only for what really burns
  smoke(p, dark = false, size = 0.7, burns = dark) {
    if (this._hidden(p)) return
    this.p.emit(burns ? 'soot' : 'smoke', p, { speed: 0.3, up: 1.7, box: 0.3, life: dark ? 2.6 : 2, size, grow: 1, weight: -0.35, color: dark ? 0x211f1d : 0xa8a6a2, alpha: dark ? 0.6 : 0.36 })
  }

  dust(p, vx, vz, col = 0xcabf9f) { if (this._hidden(p)) return; _p.set(p.x, p.y + 0.1, p.z); this.p.emit('dust', _p, { vel: _v.set(vx, 0, vz), carry: 0.2, up: 0.5, speed: 0.4, size: 0.45, grow: 1.3, life: 1, color: col, alpha: 0.35 }) }

  // something falls into the water or strikes it
  splash(p, k = 1) {
    const P = this.p, w = P.worth(p.x, p.y, p.z, 120)
    if (!w) return
    const floor = p.y - 0.12
    P.emit('crown', p, { size: 0.7 * k, grow: 1.6 * k, life: 0.42, color: 0xdcebf0, alpha: 0.75, floor, rank: 2 })
    P.emit('drop', p, { n: 10 * w, dir: UP, spread: 0.55, speed: 5 * Math.sqrt(k), size: 0.05 * Math.sqrt(k), life: 1.1, weight: 9.8, color: 0xd9e9ee, alpha: 0.85, floor, rank: 1 })
    P.emit('spray', p, { n: 2, up: 1.6, speed: 0.8, size: 0.5 * k, grow: 1.3, life: 0.65, weight: 5, color: 0xdfecf0, alpha: 0.5, floor })
    P.emit('foam', _p.set(p.x, p.y + 0.02, p.z), { n: 2, speed: 0.4, flat: 0, box: 0.3, size: 0.6 * k, grow: 0.9, life: 1.6, color: 0xe6f0f2, alpha: 0.4, floor })
  }

  // light first, then the fire ball, the rolling smoke, what is thrown about and the ring of dust along the ground
  explosion(p, power = 1) {
    this.onBoom?.(p)
    const P = this.p, m = this.rich, s = Math.sqrt(power), floor = P.ground(p.x, p.y, p.z), surf = P.floorSurf, low = p.y - floor < 4, wet = surf === 255 && low
    if (!P.on) { this._flash(p, 1.5, 120, 0.35); return }
    P.emit('dot', p, { size: 8 * s, life: 0.13, color: 0xffd9a0, gain: 5, rank: 2, floor: -1000 })
    P.emit('ball', p, { n: 9 * m, speed: 8 * s, up: 2.5, size: 2.2 * s, grow: 4.6 * s, life: 0.5, rank: 2, floor, box: 0.7 })
    P.emit('blast', p, { n: P.lean ? 8 : 18 * m, speed: 10 * s, up: 4.5, flat: 0.7, size: 2 * s, grow: 3 * s, life: P.lean ? 1.9 : 1.6, color: 0x463a2e, alpha: 0.95, weight: -1.2, floor, box: 0.8, rank: 2 })
    P.emit('soot', p, { n: P.lean ? 5 : 14 * m, speed: 4.6 * s, up: 5, size: 2.2 * s, grow: 1.35 * s, life: 5, over: 0.5, color: 0x4a443e, alpha: 0.7, weight: -0.7, drag: 1, floor, box: 1, rank: 2 })
    P.emit('spark', p, { n: 30 * m, speed: 19 * s, up: 5, size: 0.055, life: 1.1, weight: 10, color: 0xffb04a, gain: 7, floor, rank: 2 })
    P.emit('ember', p, { n: 16 * m, speed: 6, up: 5, size: 0.05, life: 3, weight: 0.4, color: 0xff8a34, gain: 5, over: 0.4, floor })
    P.emit('chip', p, { n: 16 * m, speed: 13 * s, up: 6, size: 0.13, life: 3.2, weight: 12, color: 0x3a342d, shade: 0.6, floor, rank: 2 })
    if (low && !wet && !P.lean) {
      const n = Math.round(24 * m), col = groundColor(surf)
      for (let i = 0; i < n; i++) {
        const a = (i + R()) / n * 6.2832, k = (10 + R() * 4) * s
        _p.set(p.x + Math.sin(a) * 0.8, floor + 0.35, p.z + Math.cos(a) * 0.8)
        P.tint(col); P.put(KIND.dust, _p.x, _p.y, _p.z, Math.sin(a) * k, 0.7 + R(), Math.cos(a) * k, 2 + R(), 1 * s, 2.1 * s, -0.1, 2.3, 0.6, floor, 2)
      }
    } else if (wet) {
      P.emit('spray', p, { n: 26 * m, dir: UP, spread: 0.35, speed: 15 * s, size: 1.2, grow: 2.4, life: 1.6, weight: 10, color: 0xe4eef0, alpha: 0.7, floor, rank: 2 })
      P.emit('foam', _p.set(p.x, floor + 0.03, p.z), { n: 10, speed: 5, flat: 0, size: 2, grow: 2, life: 3, color: 0xe6f0f2, alpha: 0.5, floor })
    }
    // burning pieces with a tail: puffs that wait along the way until the piece has passed
    if (!P.lean) for (let i = 0; i < 4 * m; i++) {
      const a = R() * 6.2832, h = (5 + R() * 6) * s, vy = (7 + R() * 5) * s, vx = Math.sin(a) * h, vz = Math.cos(a) * h
      P.tint(0xff9a3a, 8); P.put(KIND.ember, p.x, p.y, p.z, vx, vy, vz, 1, 0.16, 0, 9.8, 0.05, 1, floor, 2)
      P.tint(0x4a443d)
      for (let j = 1; j < 9; j++) { const t = j * 0.1, y = p.y + vy * t - 4.9 * t * t; if (y < floor) break; P.put(KIND.soot, p.x + vx * t, y, p.z + vz * t, vx * 0.1, 0.4, vz * 0.1, 1.5 + R() * 0.6, 0.42, 0.8, -0.2, 1, 0.4, floor, 1, t) }
    }
    P.shine(p.x, p.y + 1, p.z, 22 * power)
    if (P.hazy) {
      P.emit('ring', p, { size: 1.5, grow: 52 * s, life: 0.36, alpha: 15, rank: 2, floor: -1000 })
      P.emit('hot', p, { n: 3, up: 3, speed: 1, box: 2 * s, size: 5 * s, grow: 1.6, life: 3.4, weight: -0.6, alpha: 7, over: 0.3, rank: 2, floor: -1000 })
    }
    this._flash(p, 1.5, 150 * power, 0.45)
  }

  // glowing ground marker with a light beam: returns a handle { set(x, y, z), color(hex), remove() }
  marker(color = 0xffd23e, radius = 3, beam = true) {
    const grp = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.9, 40, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }),
    )
    ring.position.y = 0.45
    grp.add(ring)
    let pole = null
    if (beam) {
      pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 90, 8, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, fog: false }),
      )
      pole.position.y = 45
      grp.add(pole)
    }
    grp.renderOrder = 4
    this.scene.add(grp)
    const h = {
      grp, ring, t: Math.random() * 6,
      set: (x, y, z) => { grp.position.set(x, y, z); return h },
      color: (hex) => { ring.material.color.setHex(hex); pole?.material.color.setHex(hex); return h },
      remove: () => { this.scene.remove(grp); ring.geometry.dispose(); ring.material.dispose(); pole?.geometry.dispose(); pole?.material.dispose(); this.markers.delete(h) },
    }
    this.markers.add(h)
    return h
  }

  update(dt) {
    const t0 = performance.now(), playing = this.game.state === 'playing' || this.game.state === 'ended'
    if (playing && this.p.eye) { this.vehicles.update(dt); this.ambience.update(dt) }
    this.p.update(dt)

    if (this.tEnd - this.p.now > 1) this._dark() // the clock began again
    this.tracers.visible = this.tEnd > this.p.now

    if (this.lightT > 0) { this.lightT -= dt; this.light.intensity = this.lightT <= 0 ? 0 : this.lightK * (this.lightT / this.lightLen) ** 2 }
    for (const m of this.markers) {
      m.t += dt
      m.ring.material.opacity = 0.24 + 0.12 * Math.sin(m.t * 3)
      m.ring.scale.y = 1 + 0.25 * Math.sin(m.t * 2)
    }
    this.ms = (this.ms || 0) * 0.98 + (performance.now() - t0) * 0.02
  }
}
