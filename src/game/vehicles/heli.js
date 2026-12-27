// Helicopters: up and down, tilt, turn, and they level and stop themselves when the controls are let go.
import * as THREE from 'three'
import { contacts } from '../../physics/contacts.js'
import { SURF } from '../../world/World.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _hit = {}, _g = {}
const UP = new THREE.Vector3(0, 1, 0)
const CEILING = 260, SPOOL = 3.4
let discMat = null

export function init(v) { v.rotor = 0; v.pitch = 0; v.roll = 0; v.alt = 0; v.landed = true; v.grounded = true; v.blade = Math.random() * 6 }

// top of whatever lies below: street, roof or sea
export function floor(v) {
  const h = v.game.world.ground(v.pos.x, v.pos.z, v.pos.y + 1.4, 400, _g)
  v.overSea = !h || h.y < -0.6
  return v.overSea ? 0 : h.y
}

// ctl adds up and down (0..1) to the car controls; without them the handbrake is up
export function simulate(v, dt, ctl) {
  const g = v.game, def = v.def, manned = !!v.driver || !!v.controller
  if ((v._rdT = (v._rdT ?? 0) - dt) <= 0 || !v.onWorld) { v._rdT = 0.3; v.onWorld = g.world.ready(v.pos.x, v.pos.z, 20) }
  if (!v.onWorld && v.landed) return
  const power = v.wrecked ? 0 : v.engineOn(ctl), run = manned && power > 0
  v.rotor = clamp(v.rotor + (run ? dt / SPOOL : -dt / 8), 0, 1)
  const lift = clamp((v.rotor - 0.7) / 0.3, 0, 1) * (run ? Math.min(1, power + 0.25) : 0)
  const y0 = v.onWorld ? floor(v) : -1e3
  v.alt = v.pos.y - y0
  const up = manned ? clamp((ctl.up ?? (ctl.handbrake ? 1 : 0)) - (ctl.down ?? 0), -1, 1) : 0
  v.throttle = run ? 0.35 + 0.4 * Math.max(0, up) + 0.25 * Math.abs(ctl.throttle) : 0
  v.forward(_p)
  const fx = _p.x, fz = _p.z
  let vf = v.vel.x * fx + v.vel.z * fz, vl = v.vel.x * fz - v.vel.z * fx

  if (v.landed) {
    vf *= Math.exp(-6 * dt); vl *= Math.exp(-6 * dt); v.vel.y = 0; v.yawRate *= Math.exp(-6 * dt)
    v.pitch *= Math.exp(-8 * dt); v.roll *= Math.exp(-8 * dt)
    if (y0 > -900) v.pos.y += (y0 - v.pos.y) * Math.min(1, dt * 14)
    if (v.alt > 0.6) v.landed = false
    if (up > 0 && lift > 0.55) { v.landed = false; v.vel.y = 0.6; v.pos.y += 0.05 }
  } else {
    // height: hold it when nothing is pressed
    const wantY = lift < 0.3 ? -26 : (up > 0 ? up * 9.5 : up * (v.alt < 7 ? 3.2 : 8)) * lift - (1 - lift) * 9
    const push = lift < 0.3 ? 11 : 9
    v.vel.y += clamp(wantY - v.vel.y, -push * dt, push * dt)
    if (v.pos.y > CEILING) v.vel.y = Math.min(v.vel.y, (CEILING + 12 - v.pos.y) * 0.5)
    const fly = lift * (v.alt < 1.2 ? 0.45 : 1)
    const wantP = ctl.throttle * 0.36 * fly, side = clamp(vf / 24, 0, 1)
    v.steer += (ctl.steer - v.steer) * Math.min(1, dt * 5)
    v.pitch += (wantP - v.pitch) * Math.min(1, dt * 2.3)
    v.roll += (-v.steer * (0.1 + 0.42 * side) * fly - v.roll) * Math.min(1, dt * 2.5)
    const wild = lift < 0.3 && !v.wrecked ? 1.6 : 0      // out of control it spins
    v.yawRate += (v.steer * (1.25 - 0.45 * side) * fly + wild - v.yawRate) * Math.min(1, dt * 2.6)
    v.yaw = wrap(v.yaw + v.yawRate * dt)
    vf += Math.tan(v.pitch) * 9.81 * 1.75 * lift * dt
    // full tilt settles at the top speed, hands off comes to a stop
    const kd = Math.tan(0.36) * 9.81 * 1.75 / def.topSpeed
    vf -= vf * (Math.abs(ctl.throttle) > 0.1 ? kd : kd + 0.42) * dt
    vl -= vl * 1.5 * dt
  }
  const nx = Math.sin(v.yaw), nz = Math.cos(v.yaw)
  v.vel.x = nx * vf + nz * vl; v.vel.z = nz * vf - nx * vl
  if (!v.landed && v.pos.y <= y0 + 0.03) {
    const fall = -v.vel.y, run2 = Math.hypot(v.vel.x, v.vel.z)
    if (v.overSea) { if (v.pos.y < -0.9) { v.sunk = true; g.onVehicleSunk(v) } else v.vel.multiplyScalar(Math.exp(-3 * dt)) } else {
      v.pos.y = y0
      if (fall > 5.5 || run2 > 9) {
        const hit = Math.max(fall - 4, (run2 - 7) * 0.7) + 2
        contacts.emit({ kind: 'hit', a: v.rb, matB: 'concrete', pos: v.pos, normal: UP, speed: Math.max(fall, run2), impulse: hit * v.def.mass, dvA: hit })
      }
      if (fall > 15) v.explode()
      v.vel.y = 0
      v.landed = true
    }
  }
  _q.setFromEuler(_e.set(v.pitch, v.yaw, v.roll))
  v.quat.slerp(_q, Math.min(1, dt * 10))
  v.speed = vf
  v.slip = 0
  v.grounded = v.landed
  if (v.onWorld) { if (v.rotor > 0.4) strike(v, dt) }
  if (v.sunk) v.rotor = 0
}

// two feelers turn with the blades
function strike(v, dt) {
  const r = v.def.rotorRadius * 0.95, hub = v.def.mainRotor
  _p.set(hub[0], hub[1], hub[2]).applyQuaternion(v.quat).add(v.pos)
  v._feel = (v._feel || 0) + 2.4
  for (let i = 0; i < 2; i++) {
    const a = v._feel + i * Math.PI
    _d.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(v.quat)
    const h = v.game.world.raycast(_p, _d, r, _hit)
    if (!h) continue
    _n.copy(_d).negate()
    v.vel.addScaledVector(_n, 5); v.vel.y = Math.max(v.vel.y, 0)
    v.damage(26)
    v.yawRate += (Math.random() - 0.5) * 1.2
    v.game.fx.spark(_n.copy(_p).addScaledVector(_d, r * 0.95), UP)
    if (v.game.time - (v._strT ?? -9) > 0.25) { v._strT = v.game.time; contacts.emit({ kind: 'hit', a: v.rb, matA: 'metal', matB: 'concrete', pos: _p, normal: UP, speed: 9, impulse: 90, dvA: 0 }) }
    return
  }
}

export function visual(v, dt) {
  const n = v.vis.userData.nodes, r = v.rotor
  v.blade = (v.blade + r * r * dt * 34) % (Math.PI * 2)
  if (n.rotor_main) n.rotor_main.rotation.y = v.blade
  if (n.rotor_tail) n.rotor_tail.rotation.x = v.blade * 4.3
  // the turning blades blur into a disc
  if (r > 0.35 && !v.disc) {
    discMat ||= new THREE.MeshBasicMaterial({ color: 0x9aa4a8, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })
    v.disc = new THREE.Mesh(new THREE.RingGeometry(v.def.rotorRadius * 0.12, v.def.rotorRadius, 40).rotateX(-Math.PI / 2), discMat)
    v.disc.position.fromArray(v.def.mainRotor)
    v.vis.add(v.disc)
  }
  if (v.disc) v.disc.visible = r > 0.35
  if (!v.near && v.pos.distanceToSquared(v.game.camera.position) > 140 * 140) return
  // wash
  const h = v.pos.y - (v.washY ?? v.pos.y)
  if ((v.washT = (v.washT ?? 0) - dt) <= 0) { v.washT = 0.2; if (r > 0.6) v.washY = floor(v) }
  if (r > 0.6 && h < 12 && Math.random() < dt * 44 * (1 - h / 13)) {
    const a = Math.random() * 6.283, d = 2.5 + Math.random() * 3.5, k = 5.5 + Math.random() * 3
    const col = v.overSea ? 0xd9eef5 : _g.surf === SURF.sand ? 0xd8cfae : _g.surf === SURF.grass ? 0xa99c74 : 0xb9b4a8
    v.game.fx.particle(v.pos.x + Math.sin(a) * d, v.washY + 0.15, v.pos.z + Math.cos(a) * d, Math.sin(a) * k, 0.7, Math.cos(a) * k, 0.9, 0.5, col, 0.3, -0.3, 2.2)
  }
}
export function dispose(v) { if (v.disc) { v.disc.geometry.dispose(); v.disc.removeFromParent() } }
