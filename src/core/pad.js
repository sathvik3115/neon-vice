// A game controller (standard layout) for walking and driving; panels have their own in ui/nav.js.
//   driving   right trigger gas, left trigger brake and reverse, left stick steers, A handbrake, B horn, X look back,
//             Y in and out, LB with RB shoots, cross up camera
//   flying    A up, B down (aeroplane: nose up, nose down)
//   walking   left stick walks, press it to run, A jump, B crouch, X reload, Y vehicle, left trigger aims, right one fires,
//             LB and RB change weapon, cross up uses things
const DEAD = 0.16, LOOK = 760      // mouse points a second at full deflection
const curve = (v, dead = DEAD) => { const a = Math.abs(v); return a < dead ? 0 : Math.sign(v) * Math.pow((a - dead) / (1 - dead), 1.4) }
const WALK = { 0: 'jump', 2: 'reload', 3: 'enterExit', 4: 'prevWeapon', 5: 'nextWeapon', 8: 'map', 9: 'pause', 11: 'lookBack', 12: 'interact' }
const DRIVE = { 1: 'horn', 3: 'enterExit', 8: 'map', 9: 'pause', 11: 'radio', 12: 'camera', 13: 'lights', 15: 'interact' }

export class Pad {
  constructor() { this.was = new Uint8Array(17); this.t = 0; this.crouch = false; this.used = false; this.out = { x: 0, y: 0, lookX: 0, lookY: 0, fire: false, aim: false, jump: false, sprint: false, crouch: false, lookBack: false, horn: false, interact: false, pressed: [] } }

  // null when there is none, or nobody touches it
  read(driving, flying) {
    const list = navigator.getGamepads?.()
    let p = null
    if (list) for (const g of list) if (g?.connected && g.mapping === 'standard') { p = g; break }
    if (!p) return null
    const now = performance.now(), dt = Math.min(0.05, (now - this.t) / 1000), o = this.out, b = (i) => (p.buttons[i]?.value || 0)
    this.t = now
    o.pressed.length = 0
    const map = driving ? DRIVE : WALK
    let any = false
    for (let i = 0; i < 17; i++) { const on = b(i) > 0.5 ? 1 : 0; if (on && !this.was[i] && map[i] && !(flying && i === 1)) o.pressed.push(map[i]); if (on && !this.was[i] && i === 1 && !driving) this.crouch = !this.crouch; this.was[i] = on; any ||= on > 0 }
    o.x = curve(p.axes[0] || 0); o.y = -curve(p.axes[1] || 0)
    o.lookX = curve(p.axes[2] || 0) * LOOK * dt; o.lookY = curve(p.axes[3] || 0) * LOOK * 0.6 * dt
    if (driving) {
      const gas = b(7), brake = b(6)
      o.y = (gas > 0.03 ? gas : 0) - (brake > 0.03 ? brake : 0)
      o.jump = b(0) > 0.5; o.lookBack = b(2) > 0.5; o.horn = b(1) > 0.5; o.aim = b(4) > 0.5; o.fire = b(5) > 0.5; o.sprint = false; o.crouch = !!flying && o.horn; o.horn &&= !flying
      this.crouch = false
    } else { o.aim = b(6) > 0.4; o.fire = b(7) > 0.4; o.jump = b(0) > 0.5; o.sprint = b(10) > 0.5 || (this.run && Math.hypot(o.x, o.y) > 0.6); this.run = o.sprint; o.crouch = this.crouch; o.lookBack = false; o.horn = false }
    o.interact = b(driving ? 15 : 12) > 0.5
    if (any || o.x || o.y || o.lookX || o.lookY) this.used = true
    return o
  }
}
