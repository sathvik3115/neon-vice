// Arms, buckets, blades and dump bodies of the building machines, and trailers that follow their truck.
// def.arms: [node, axis, least, most, speed] with angles from how the model stands; def.hitch: [x, y, z of the pin, length].
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// The driver holds jump to work the levers while the machine stands; on a site the crew does it by itself.
export function visual(v, dt) {
  if (v.def.hitch) hitch(v, dt)
  const A = v.def.arms
  if (!A || v.wrecked || !(v.near || v.driver)) return
  const N = v.vis.userData.nodes, g = v.game, mine = v.driver === g.player && !!v.driver
  if (mine) v.dig = Math.abs(v.speed) < 1.5 && g.carControl?.handbrake && v.engineOn(g.carControl) > 0 ? 1 : 0
  // somebody of the site sits in it: they dig for a while and wait for a while
  const crew = v._op && v.driver === v._op
  if (crew) { v.dig = (g.time + (v.netPhase || 0) * 9) % 34 < 25 ? 1 : 0; if (v.dig) { v.active = true; v.idle = 0 } }
  let on = v.driver ? (mine || crew ? v.dig : v.net?.ro > 0 ? 1 : 0) : 0
  // the ladder of a fire engine at work stays up
  if (v.def.ladder && v.sirenOn && !v.driver?.isPlayer && Math.abs(v.speed) < 0.3) on = 1
  v.rotor = mine || crew ? v.dig : 0                      // travels in the field the helicopters use
  if (!on && !v._arm) return
  // a machine moves slowly: the level of work comes and goes, the arms swing after each other
  v._work = clamp((v._work || 0) + (on ? dt : -dt) * 0.7, 0, 1)
  v._armT = (v._armT || 0) + dt * (on ? 1 : 0.3)
  v._arm ||= A.map(() => 0)
  let still = !on && v._work === 0
  A.forEach(([name, axis, lo, hi, speed, hold], i) => {
    const n = N[name]
    if (!n?.rotation) return
    const s = Math.sin(v._armT * 0.55 - i * 1.15), one = hi < 0.06 ? lo : lo > -0.06 ? hi : 0, to = !on ? 0 : hold ? lo : one ? one * (0.5 - 0.5 * Math.cos(v._armT * 0.5)) : (s > 0 ? hi : -lo) * s, was = v._arm[i]
    v._arm[i] += clamp(to - was, -speed * dt, speed * dt)
    if (!on && Math.abs(v._arm[i]) > 0.004) still = false
    n.userData.a0 ??= n.rotation[axis]
    n.rotation[axis] = n.userData.a0 + v._arm[i]
  })
  if (still) v._arm = null
}

function hitch(v, dt) {
  const n = v.vis.userData.nodes.trailer, L = v.def.hitch[3] * (v._ms || 1)
  if (!n?.rotation) return
  if (v._pull === undefined || Math.abs(wrap(v.yaw - v._pull)) > 1.7) v._pull = v.yaw
  v._pull = wrap(v._pull + v.speed * Math.sin(wrap(v.yaw - v._pull)) / L * dt)
  n.rotation.y = clamp(wrap(v._pull - v.yaw), -1.25, 1.25)
}
