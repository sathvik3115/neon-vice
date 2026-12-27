// Boats: they float on a gentle swell, climb onto the plane, bank in turns and leave a wake.
import * as THREE from 'three'
import { contacts } from '../../physics/contacts.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _hit = {}

export const swell = (game, x, z) => {
  const t = game.time, w = game.weather?.wind, k = 0.04 + 0.011 * (w ? Math.hypot(w.x, w.z) : 2)
  return k * (Math.sin(x * 0.11 + t * 0.9) + Math.sin(z * 0.14 - t * 0.7 + x * 0.05))
}

export function init(v) { v.plane = 0; v.pitch = 0; v.roll = 0; v.dip = 0; v.settled = true; v.grounded = true }

// lies still at its moorings
export function float(v, dt) {
  const g = v.game, d = v.def, s = swell(g, v.pos.x, v.pos.z), t = g.time
  if (v.wrecked) return sink(v, dt)
  const y = -d.waterline + s
  v.pos.y += (y - v.pos.y) * Math.min(1, dt * 4)
  v.pitch = (swell(g, v.pos.x + Math.sin(v.yaw) * 3, v.pos.z + Math.cos(v.yaw) * 3) - s) / -3
  v.roll = Math.sin(t * 0.8 + v.netPhase) * 0.022
  v.quat.setFromEuler(_e.set(v.pitch, v.yaw, v.roll))
}

function sink(v, dt) {
  v.pos.y -= dt * 0.35
  v.roll += (0.5 - v.roll) * dt * 0.2; v.pitch += (-0.35 - v.pitch) * dt * 0.2
  v.vel.multiplyScalar(Math.exp(-dt)); v.speed = 0
  v.quat.setFromEuler(_e.set(v.pitch, v.yaw, v.roll))
  if (v.pos.y < -4) { v.sunk = true; v.pos.y = -4 }
}

// highest bottom, beach or slipway under the hull ahead of or behind the middle
function shore(v, z) {
  _p.set(0, 0, z).applyQuaternion(v.quat).add(v.pos)
  const h = v.game.world.ground(_p.x, _p.z, 1.2, 6, _hit)
  return h ? h.y : -9
}

export function simulate(v, dt, ctl) {
  const g = v.game, def = v.def
  if (v.wrecked) { sink(v, dt); return }
  if ((v._rdT = (v._rdT ?? 0) - dt) <= 0 || !v.onWorld) { v._rdT = 0.3; v.onWorld = g.world.ready(v.pos.x, v.pos.z, 24) }
  const power = v.engineOn(ctl), thr = power * ctl.throttle
  v.throttle = Math.abs(thr)
  v.forward(_p)
  const fx = _p.x, fz = _p.z
  let vf = v.vel.x * fx + v.vel.z * fz, vl = v.vel.x * fz - v.vel.z * fx
  const top = def.topSpeed * (thr >= 0 ? 1 : 0.22), light = clamp((5000 - def.mass) / 3500, 0, 1)
  // climbing over the bow wave costs power, on the plane it runs free
  const planing = smooth(0.24, 0.5, vf / def.topSpeed) * light
  const hump = 1 - 0.35 * light * Math.sin(clamp(vf / def.topSpeed / 0.42, 0, 1) * Math.PI)
  if (thr) vf += def.accel * thr * hump * (1 - Math.min(1, Math.max(0, vf * Math.sign(thr)) / top) ** 1.7) * dt
  vf -= vf * (thr ? 0.05 : 0.32) * dt + vf * Math.abs(vf) * 0.0014 * dt
  if (ctl.handbrake && vf > 0) vf -= vf * 0.7 * dt
  vl -= vl * (0.9 + 1.2 * light) * dt
  v.steer += (ctl.steer - v.steer) * Math.min(1, dt * 3)
  // the propeller steers: hardly any answer without way or throttle
  const bite = clamp(Math.abs(vf) / 7 + Math.abs(thr) * 0.35, 0, 1), dir = vf < -0.4 ? -1 : 1
  const rate = v.steer * dir * bite * (0.55 + 0.5 * light) / (1 + Math.max(0, vf) * 0.012)
  v.yawRate += (rate - v.yawRate) * Math.min(1, dt * (1.2 + light))
  v.yaw = wrap(v.yaw + v.yawRate * dt)
  const nx = Math.sin(v.yaw), nz = Math.cos(v.yaw)
  v.vel.set(nx * vf + nz * vl, 0, nz * vf - nx * vl)
  if (v.onWorld) {
    // running onto a beach
    const e = v.halfLen * 0.75, keel = -def.waterline * 0.55
    for (const s of [1, -1]) {
      const h = shore(v, e * s)
      if (h < keel) continue
      const into = v.vel.x * nx * s + v.vel.z * nz * s
      if (into > 3) contacts.emit({ kind: 'hit', a: v.rb, matB: _hit.surf === 4 ? 'sand' : 'concrete', pos: _p, normal: { x: -nx * s, y: 0, z: -nz * s }, speed: into, impulse: into * def.mass, dvA: into * (_hit.surf === 4 || _hit.surf === 5 ? 0.3 : 0.55) })
      if (into > 0) { v.vel.x -= nx * s * into; v.vel.z -= nz * s * into }
      v.pos.x -= nx * s * dt * clamp((h - keel) * 3, 0.3, 3); v.pos.z -= nz * s * dt * clamp((h - keel) * 3, 0.3, 3)
    }
  }
  vf = v.vel.x * nx + v.vel.z * nz
  v.speed = vf
  v.slip = Math.abs(v.vel.x * nz - v.vel.z * nx)
  v.plane += (planing - v.plane) * Math.min(1, dt * 1.6)
  const chop = Math.sin(g.time * 7.3 + v.pos.x * 0.6) * 0.035 * v.plane
  const sw = swell(g, v.pos.x, v.pos.z)
  v.pos.y += (-def.waterline + sw * (1 - 0.5 * v.plane) + v.plane * def.waterline * 0.42 + chop - v.pos.y) * Math.min(1, dt * 6)
  // bow up under power, level again on the plane
  const nose = -(Math.max(0, thr) * 0.05 + 0.11 * light * Math.sin(clamp(vf / def.topSpeed / 0.5, 0, 1) * Math.PI) + 0.045 * v.plane) - chop * 0.4
  v.pitch += (nose - v.pitch) * Math.min(1, dt * 2.2)
  v.roll += (clamp(-v.yawRate * Math.abs(vf) * 0.034, -0.38, 0.38) * (0.4 + 0.6 * light) + Math.sin(g.time * 1.1 + v.netPhase) * 0.015 - v.roll) * Math.min(1, dt * 2.6)
  _q.setFromEuler(_e.set(v.pitch, v.yaw, v.roll))
  v.quat.slerp(_q, Math.min(1, dt * 12))
  v.grounded = true
}

export function visual(v, dt) {
  const n = v.vis.userData.nodes.propeller, fx = v.game.fx, sp = Math.abs(v.speed)
  if (n) n.rotation.z += (v.driver ? 6 : 0) * dt + v.speed * dt * 3
  if (!v.near || v.wrecked || sp < 5) { if (!v.near) return } else {
    if (Math.random() < sp * dt * 2.2) {
      const s = Math.random() < 0.5 ? 1 : -1
      _p.set(s * v.def.bodyWidth * 0.42, v.def.waterline + 0.1, v.halfLen * (0.45 - 0.5 * v.plane)).applyQuaternion(v.quat).add(v.pos)
      const ox = Math.cos(v.yaw) * s, oz = -Math.sin(v.yaw) * s, k = 1.5 + sp * 0.12
      fx.particle(_p.x, Math.max(0.05, _p.y), _p.z, ox * k + v.vel.x * 0.45, 1.2 + sp * 0.06, oz * k + v.vel.z * 0.45, 0.5, 0.16 + sp * 0.008, 0xe8f6fb, 0.45, 7, 1.2)
    }
    if (Math.random() < sp * dt * 1.6) {
      _p.set((Math.random() - 0.5) * 1.2, v.def.waterline, -v.halfLen).applyQuaternion(v.quat).add(v.pos)
      fx.particle(_p.x, 0.12, _p.z, v.vel.x * 0.2, 1 + sp * 0.1, v.vel.z * 0.2, 0.6, 0.28, 0xffffff, 0.42, 6, 1.4)
    }
  }
}

// ---- wake ---------------------------------------------------------------------------------
const N = 46
let mat = null
function material() {
  return (mat ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uT: { value: 0 }, uLight: { value: 1 } },
    vertexShader: 'attribute vec3 aW; varying vec3 vW; varying vec2 vP; void main(){ vW = aW; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uLight; varying vec3 vW; varying vec2 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float s = abs(vW.x), age = vW.y;
        float f = n(vP * 1.7 + uT * .15) * .6 + n(vP * 4.3 - uT * .2) * .4;
        float edge = smoothstep(.52, .9, s) * smoothstep(1., .93, s), mid = smoothstep(.42, 0., s) * (1. - age * .6);
        float a = (edge * .8 + mid) * smoothstep(.25 + age * .4, .8, f + (1. - age) * .3) * vW.z * (1. - age) * .85;
        if (a < .01) discard; gl_FragColor = vec4(vec3(.86, .95, .98) * uLight, a); }`,
  }))
}

export class Wake {
  constructor(game) {
    this.game = game; this.n = 0; this.t = 0
    this.pts = Array.from({ length: N }, () => ({ x: 0, z: 0, rx: 0, rz: 0, w: 0, s: 0, born: 0 }))
    const g = this.geo = new THREE.BufferGeometry(), idx = []
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
    g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, material())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    game.scene.add(this.mesh)
  }

  update(dt, v) {
    const now = this.game.time, P = this.pts, sp = Math.abs(v.speed), LIFE = 5.5
    if (sp > 1.5 && (this.t -= dt) <= 0) {
      this.t = Math.max(0.05, Math.min(0.2, 1.7 / sp))
      const o = P.pop()
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
      o.x = v.pos.x - fx * v.halfLen * 0.8; o.z = v.pos.z - fz * v.halfLen * 0.8
      o.rx = fz; o.rz = -fx; o.w = v.def.bodyWidth * 0.45; o.s = Math.min(1, sp / 9); o.born = now
      P.unshift(o)
      if (this.n < N) this.n++
    }
    while (this.n && now - P[this.n - 1].born > LIFE) this.n--
    this.mesh.visible = this.n > 1
    if (this.n < 2) return
    const p = this.geo.attributes.position, a = this.geo.attributes.aW
    for (let i = 0; i < this.n; i++) {
      const o = P[i], age = (now - o.born) / LIFE, w = o.w * (1 + age * 4.5)
      for (const s of [0, 1]) { const k = s ? 1 : -1; p.setXYZ(i * 2 + s, o.x + o.rx * w * k, 0.05, o.z + o.rz * w * k); a.setXYZ(i * 2 + s, k, age, o.s) }
    }
    this.geo.setDrawRange(0, (this.n - 1) * 6)
    p.needsUpdate = a.needsUpdate = true
    mat.uniforms.uT.value = now
    mat.uniforms.uLight.value = 1 - 0.72 * this.game.sky.night
  }

  dispose() { this.mesh.removeFromParent(); this.geo.dispose() }
}
