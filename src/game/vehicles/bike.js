// Motorcycles: how they show, and their riders. Leaning, lifting a wheel and falling over is done by src/physics/car.js;
// `pose` is only for those led along the road far away.
import * as THREE from 'three'
import { SEAT, RIDE } from '../../chars/Humanoid.js'

const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function init(v) { v.lean = -0.2; v.wheelie = 0; v.fallen = 0; v.poses = new Map() }

// wanted lean (radians, + right) and lifted front wheel; multiplies the ground orientation in `q`
export function pose(v, dt, q, throttle = 0) {
  const ridden = !!v.driver || !!v.ai || v.aiCar, sp = v.speed
  let to = v.fallen ? v.fallen * 1.34 : ridden ? clamp(-Math.atan(sp * v.yawRate / 11.5) * 0.95, -0.82, 0.82) : -0.2
  if (ridden && Math.abs(sp) < 1.2) to = -0.07
  // a quad stands on four wheels and only tips a little to the outside
  if (v.def.quad && !v.fallen) to = clamp(Math.atan(sp * v.yawRate / 11.5) * 0.1, -0.07, 0.07)
  v.lean += (to - v.lean) * Math.min(1, dt * (v.fallen ? 5 : 7))
  const def = v.def, lift = ridden && v.grounded && throttle > 0.85 && sp > 1.5 && sp < def.topSpeed * 0.42 && Math.abs(v.lean) < 0.25 ? (def.accel - 5) * 0.036 * (1 - sp / (def.topSpeed * 0.42)) + 0.03 : 0
  v.wheelie += (lift - v.wheelie) * Math.min(1, dt * (lift > v.wheelie ? 2.4 : 5))
  if (v.wheelie > 0.002) q.multiply(_q.setFromAxisAngle(_x, -v.wheelie))
  q.multiply(_q.setFromAxisAngle(_z, v.lean))
  return q
}

// Wheels on their springs (W: the wheels of the physics). Models with joints: the front one slides along the fork, the rear one
// swings on its arm; without them the wheel itself goes up and down.
export function springs(v, W, full) {
  const n = v.vis.userData.nodes, w = v.vis.userData.wheels, k = v._ms, sag = v.motion.car.spec.sag, two = W.length === 2
  const f = full ? clamp((two ? W[0].c : (W[0].c + W[1].c) / 2) - sag, -0.12, 0.12) : 0, r = full ? clamp((two ? W[1].c : (W[2].c + W[3].c) / 2) - sag, -0.12, 0.12) : 0
  if (n.slider && n.slider.parent === n.fork && n.swing && w.r) {
    n.slider.position.y += (f / k / Math.cos(v.def.rake || 0.4) - n.slider.position.y) * 0.6
    const to = r / k / Math.max(0.2, Math.abs(w.r.position.z))
    n.swing.rotation.x += (to - n.swing.rotation.x) * 0.6
    return
  }
  if (w.f && v._wb.f !== undefined) w.f.position.y += (v._wb.f + f / k - w.f.position.y) * 0.6
  if (w.r && v._wb.r !== undefined) w.r.position.y += (v._wb.r + r / k - w.r.position.y) * 0.6
}

// what moves for the eye alone, every frame
export function visual(v, dt) { stand(v, dt); pedals(v, dt) }

// the cranks of a bicycle; the rider's feet follow v.crank
function pedals(v, dt) {
  const c = v.vis.userData.nodes.crank
  if (!v.def.pedal || !c || !(v.throttle > 0.05 || v.ai) || v.speed < 0.3) return
  v.crank = ((v.crank || 0) + Math.min(9, v.speed / v.def.wheelRadius * 0.42) * dt) % (Math.PI * 2)
  c.rotation.x = v.crank
}

// the side stand is down while nobody rides
function stand(v, dt) {
  const s = v.vis.userData.nodes.stand
  if (!s) return
  const up = v.driver || v.ai || v.aiCar || v.fallen || Math.abs(v.speed) > 1 ? 1.5 : 0, a = s.rotation.x
  if (a !== up) s.rotation.x = Math.abs(up - a) < 0.02 ? up : a + (up - a) * Math.min(1, dt * 7)
}

// The rider pose of the character replaces the car seat while somebody is on a motorcycle.
export function mount(v, actor, seat) {
  const vis = actor.vis
  if (!vis?.setState || v.poses.has(actor)) return
  const def = v.def, s = def.seats[seat] || def.seats[0], h = def.handlebar[0], p = def.pegs[0]
  const mine = seat === 0
    ? { bars: [h[0], h[1] - s[1] + 0.03, h[2] - s[2]], pegs: [p[0], p[1] - s[1], p[2] - s[2]], saddle: s[1], knee: (def.knee || 0.125) * (v._ms || 1), pillion: !!def.quad, crank: v.vis.userData.nodes.crank ? 0.17 * (v._ms || 1) : 0 }
    : { bars: [0.22, 0.24, 0.32], pegs: [p[0], p[1] - s[1] + 0.1, p[2] - s[2] + 0.05], saddle: s[1], knee: 0.18, pillion: true }
  if (vis.c) vis.c.bike = mine
  const base = vis.setState
  vis.setState = (st) => {
    if (st.inVehicle && actor.vehicle === v) {
      st.inVehicle = null; st.ride = 'bike'; st.lean = v.fallen ? 0 : v.lean; st.speed = v.speed
      if (mine.crank) mine.turn = v.crank || 0
      // the seat of a car is the hip, the seat of a motorcycle the saddle
      vis.root.position.addScaledVector(_z.set(0, 1, 0).applyQuaternion(v.quat), SEAT.hipHeight * vis.scale); _z.set(0, 0, 1)
    }
    return base.call(vis, st)
  }
  v.poses.set(actor, true)
}

export function dismount(v, actor) {
  if (!v.poses.delete(actor)) return
  const vis = actor.vis
  delete vis.setState
  if (vis.c) vis.c.bike = RIDE.bike
  if (vis.gone) return // the character is already gone
  vis.setState({ ride: null, lean: 0, inVehicle: null })
}
