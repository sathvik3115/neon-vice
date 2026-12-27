// Small aeroplanes: they roll, take off, climb, bank into turns, stall and land. Controls as in the helicopter: forward is
// throttle, back closes it and brakes on the ground, jump pulls the nose up, crouch pushes it down, left and right bank.
import * as THREE from 'three'
import { contacts } from '../../physics/contacts.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _hit = {}, _g = {}
const UP = new THREE.Vector3(0, 1, 0)
const STALL = 19, LIFTOFF = 23, CEILING = 420
let discMat = null

export function init(v) { v.pw = 0; v.pitch = 0; v.roll = 0; v.climb = 0; v.alt = 0; v.landed = true; v.grounded = true; v.turns = Math.random() * 6 }

// top of whatever lies below: runway, roof or sea
export function floor(v) {
  const h = v.game.world.ground(v.pos.x, v.pos.z, v.pos.y + 1.4, 400, _g)
  v.overSea = !h || h.y < -0.6
  return v.overSea ? 0 : h.y
}

export function simulate(v, dt, ctl) {
  const g = v.game, def = v.def, manned = !!v.driver || !!v.controller, thr = manned ? ctl.throttle : 0
  if ((v._rdT = (v._rdT ?? 0) - dt) <= 0 || !v.onWorld) { v._rdT = 0.2; v.onWorld = g.world.ready(v.pos.x, v.pos.z, 24) }
  if (!v.onWorld && v.landed) return
  const power = v.wrecked ? 0 : v.engineOn(ctl), run = manned && power > 0
  // in the air the engine keeps cruising when nobody touches the lever
  const want = !run ? 0 : (thr > 0.05 ? 0.35 + 0.65 * thr : thr < -0.05 ? 0.06 : v.landed ? 0.05 : 0.6) * power
  v.pw += clamp(want - v.pw, -dt * 0.7, dt * 0.55)
  v.throttle = v.pw
  const y0 = v.onWorld ? floor(v) : -1e3
  v.alt = v.pos.y - y0
  const stick = manned ? clamp((ctl.up ?? (ctl.handbrake ? 1 : 0)) - (ctl.down ?? 0), -1, 1) : 0
  v.steer += ((manned ? ctl.steer : 0) - v.steer) * Math.min(1, dt * 5)
  v.forward(_p)
  let vf = v.vel.x * _p.x + v.vel.z * _p.z
  if (!v.landed) vf = Math.hypot(vf, v.vel.y) * (vf < 0 ? -1 : 1)
  vf += (def.accel * v.pw - def.accel * vf * Math.abs(vf) / def.topSpeed ** 2) * dt

  if (v.landed) {
    const brake = thr < -0.05 && vf > 0.3 ? 8 : 0
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.35 + brake + (manned ? 0 : 3)) * dt)
    if (thr < -0.05 && vf <= 0.3) vf = Math.max(-2.2, vf - 1.5 * dt)
    v.yawRate = v.steer * clamp(vf * 0.22, -0.5, 0.9) / (1 + Math.max(0, vf - 6) * 0.09)
    v.pitch += ((stick > 0 && vf > LIFTOFF - 5 ? -0.09 : 0) - v.pitch) * Math.min(1, dt * 3)
    v.roll *= Math.exp(-8 * dt); v.climb = 0; v.vel.y = 0
    if (y0 > -900) v.pos.y += (y0 - v.pos.y) * Math.min(1, dt * 14)
    if (v.alt > 0.7) v.landed = false
    if (stick > 0 && vf > LIFTOFF) { v.landed = false; v.climb = 0.05; v.pos.y += 0.06 }
  } else {
    const slow = clamp((STALL + 3 - vf) / 8, 0, 1)
    v.roll += (-v.steer * 0.95 * (1 - slow * 0.5) - v.roll) * Math.min(1, dt * 1.9)
    v.yawRate += (-Math.tan(clamp(v.roll, -1.1, 1.1)) * 9.81 / Math.max(vf, 20) * 1.35 + v.steer * 0.14 - v.yawRate) * Math.min(1, dt * 4)
    // where the nose goes, the plane goes; too slow, and it drops whatever the pilot wants
    let up = stick > 0 ? 0.42 : stick < 0 ? -0.5 : v.pw < 0.12 ? -0.1 : 0    // engine idle: a long glide down
    if (up < 0 && v.alt < 5 && !v.overSea) up = Math.max(up, -0.02 - v.alt * 0.02)   // the ground carries it for the last metres
    if (v.pos.y > CEILING) up = Math.min(up, (CEILING + 30 - v.pos.y) * 0.01)
    if (v.wrecked) up = -0.9
    up -= slow * (0.5 + 0.35 * (stick > 0))
    v.climb += (up - v.climb) * Math.min(1, dt * (v.wrecked ? 0.8 : 1.5))
    vf -= 9.81 * Math.sin(v.climb) * 0.75 * dt
    v.pitch += (-v.climb - slow * 0.1 - v.pitch) * Math.min(1, dt * 5)
  }
  v.yaw = wrap(v.yaw + v.yawRate * dt)
  const nx = Math.sin(v.yaw), nz = Math.cos(v.yaw), flat = v.landed ? 1 : Math.cos(v.climb)
  v.vel.x = nx * vf * flat; v.vel.z = nz * vf * flat
  if (!v.landed) v.vel.y = vf * Math.sin(v.climb) - Math.max(0, STALL - vf) * 0.5

  if (!v.landed && v.pos.y <= y0 + 0.02) {
    const fall = -v.vel.y, bank = Math.abs(v.roll)
    if (v.overSea) { v.vel.multiplyScalar(Math.exp(-2.5 * dt)); if (fall > 14) contacts.emit({ kind: 'hit', a: v.rb, matB: 'water', pos: v.pos, normal: UP, speed: fall, impulse: fall * v.def.mass, dvA: fall - 5 }); if (v.pos.y < -0.9) { v.sunk = true; g.onVehicleSunk(v) } } else {
      v.pos.y = y0
      if (fall > 5 || bank > 0.45) {
        const hit = Math.max(fall - 3.5, 0) * 1.1 + Math.max(0, bank - 0.35) * 15 + 1.5
        contacts.emit({ kind: 'hit', a: v.rb, matB: 'asphalt', pos: v.pos, normal: UP, speed: fall, impulse: hit * v.def.mass, dvA: hit })
      }
      if (fall > 15 || v.wrecked) v.explode()
      v.vel.y = 0; v.landed = true
    }
  }
  _q.setFromEuler(_e.set(v.pitch, v.yaw, v.roll))
  v.quat.slerp(_q, Math.min(1, dt * 10))
  v.speed = vf; v.slip = 0; v.grounded = v.landed
  if (v.landed) { v.spin += vf / def.wheelRadius * dt; v.spinR = (v.spinR || 0) + vf / def.wheelRadius * dt }
  if (v.onWorld) { if (Math.abs(vf) > 2 && def.wing) wings(v, vf) }
  if (v.sunk) v.pw = 0
}

// walls, masts and trees at the height of the wings
function wings(v, vf) {
  const k = v._ms || 1, [half, y, z] = v.def.wing, side = (v._feel = -(v._feel || 1))
  _p.set(0, y * k, z * k).applyQuaternion(v.quat).add(v.pos)
  _d.set(side, 0, 0).applyQuaternion(v.quat)
  const h = v.game.world.raycast(_p, _d, half * k, _hit)
  if (!h) return
  _n.copy(_p).addScaledVector(_d, half * k * 0.9)
  v.yawRate += side * 0.9; v.yaw += side * 0.05; v.vel.multiplyScalar(0.7)
  const dv = Math.min(12, Math.abs(vf) * 0.3)
  contacts.emit({ kind: 'hit', a: v.rb, matB: 'concrete', pos: _n, normal: { x: -_d.x, y: 0, z: -_d.z }, speed: Math.abs(vf), impulse: dv * v.def.mass, dvA: dv })
  v.game.fx.spark(_n, UP)
}

export function visual(v, dt) {
  const n = v.vis.userData.nodes, k = v.pw || 0
  v.turns = (v.turns + dt * (k > 0.01 ? 5 + k * 46 : 0)) % (Math.PI * 2)
  if (n.propeller) n.propeller.rotation.z = v.turns
  if (k > 0.2 && !v.disc && v.def.propRadius) {
    discMat ||= new THREE.MeshBasicMaterial({ color: 0x9aa4a8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
    v.disc = new THREE.Mesh(new THREE.RingGeometry(v.def.propRadius * 0.16 * v._ms, v.def.propRadius * v._ms, 32), discMat)
    v.disc.position.fromArray(v.def.propeller)
    v.vis.add(v.disc)
  }
  if (v.disc) v.disc.visible = k > 0.2
}
export function dispose(v) { if (v.disc) { v.disc.geometry.dispose(); v.disc.removeFromParent() } }
