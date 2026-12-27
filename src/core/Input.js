// Unified input: keyboard and mouse (pointer lock) plus an optional touch source with the same shape.
import { Pad } from './pad.js'

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', ControlLeft: 'crouch', KeyC: 'crouch',
  KeyE: 'interact', KeyF: 'enterExit', KeyR: 'reload', KeyQ: 'nextWeapon', KeyH: 'horn', KeyM: 'map', Tab: 'scores',
  KeyT: 'chat', Enter: 'chat', KeyX: 'radio', KeyG: 'lights', KeyV: 'camera', KeyB: 'lookBack',
  AltLeft: 'walk', // movement: hold to walk
  Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'slot5', Escape: 'pause', KeyP: 'pause',
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas
    this.down = new Set()
    this.pressed = new Set()
    this.lookDX = 0
    this.lookDY = 0
    this.wheel = 0
    this.fire = false
    this.aim = false
    this.locked = false
    this.enabled = true
    this.touch = null
    this.pad = new Pad()
    this.flying = false
    this.driving = false        // set by the player: triggers and sticks mean something else at the wheel
    this.onLockChange = null
    this._typing = () => {
      const a = document.activeElement
      return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')
    }
    window.addEventListener('keydown', (e) => {
      const act = KEYMAP[e.code]
      if (this._typing()) { if (e.code === 'Escape') this.pressed.add('pause'); return }
      if (!act) return
      if (['AltLeft', 'Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
      if (!e.repeat) this.pressed.add(act)
      this.down.add(act)
    })
    window.addEventListener('keyup', (e) => { const act = KEYMAP[e.code]; if (e.code === 'AltLeft') e.preventDefault(); if (act) this.down.delete(act) })
    window.addEventListener('blur', () => { this.down.clear(); this.fire = false; this.aim = false })
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return
      this.lookDX += e.movementX
      this.lookDY += e.movementY
    })
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return
      if (!this.locked && !this.touch?.active) { this.requestLock(); return }
      if (e.button === 0) this.fire = true
      if (e.button === 2) this.aim = true
    })
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY) }, { passive: true })
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas
      if (!this.locked) { this.fire = false; this.aim = false }
      this.onLockChange?.(this.locked)
    })
  }

  requestLock() {
    if (this.touch?.active) return
    try { const p = this.canvas.requestPointerLock(); p?.catch?.(() => {}) } catch { /* ignored */ }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock() }

  // call once per frame; returns a snapshot the game reads
  poll() {
    const s = this._snap || (this._snap = { pressed: new Set() })
    const t = this.touch?.active ? this.touch : null
    let mx = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0)
    let my = (this.down.has('up') ? 1 : 0) - (this.down.has('down') ? 1 : 0)
    s.pressed.clear()
    for (const p of this.pressed) s.pressed.add(p)
    this.pressed.clear()
    s.lookDX = this.lookDX; s.lookDY = this.lookDY
    this.lookDX = 0; this.lookDY = 0
    s.fire = this.fire; s.aim = this.aim
    s.jump = this.down.has('jump'); s.sprint = this.down.has('sprint'); s.crouch = this.down.has('crouch')
    s.walk = this.down.has('walk') // movement
    s.scores = this.down.has('scores'); s.lookBack = this.down.has('lookBack'); s.horn = this.down.has('horn')
    if (this.wheel) { s.pressed.add(this.wheel > 0 ? 'nextWeapon' : 'prevWeapon'); this.wheel = 0 }
    if (t) {
      const c = t.consume()
      mx += t.state.moveX; my += t.state.moveY
      s.lookDX += c.lookDX * 1.6; s.lookDY += c.lookDY * 1.6
      s.fire = s.fire || t.state.fire; s.aim = s.aim || t.state.aim
      s.jump = s.jump || t.state.jump; s.sprint = s.sprint || t.state.sprint; s.crouch = s.crouch || t.state.crouch
      for (const p of c.pressed) s.pressed.add(p)
    }
    const p = this.pad.read(this.driving, this.flying)
    s.interact = false
    if (p) {
      mx += p.x; my += p.y; s.lookDX += p.lookX; s.lookDY += p.lookY
      s.fire ||= p.fire; s.aim ||= p.aim; s.jump ||= p.jump; s.sprint ||= p.sprint; s.crouch ||= p.crouch; s.lookBack ||= p.lookBack; s.horn ||= p.horn; s.interact = p.interact
      for (const a of p.pressed) s.pressed.add(a)
    }
    const l = Math.hypot(mx, my)
    // full gas and full lock go together; on foot a diagonal is not faster than straight on
    if (this.driving) { mx = Math.max(-1, Math.min(1, mx)); my = Math.max(-1, Math.min(1, my)) } else if (l > 1) { mx /= l; my /= l }
    s.moveX = mx; s.moveY = my
    if (!this.enabled) { s.moveX = s.moveY = 0; s.fire = s.aim = s.jump = s.sprint = false; s.lookDX = s.lookDY = 0 }
    return s
  }
}
