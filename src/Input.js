export class Input {
  constructor() {
    this.keys = {}
    this.mouse = { dx: 0, dy: 0, locked: false, lmb: false, rmb: false }
    this._pendingDx = 0
    this._pendingDy = 0

    window.addEventListener('keydown', e => {
      this.keys[e.code] = true
      if (e.code === 'KeyE') this.keys._ePressed = true
      if (e.code === 'KeyF') this.keys._fPressed = true
      if (e.code === 'Space') { e.preventDefault(); this.keys._jumpPressed = true }
    })
    window.addEventListener('keyup', e => { this.keys[e.code] = false })
    window.addEventListener('mousemove', e => {
      if (this.mouse.locked) {
        this._pendingDx += e.movementX
        this._pendingDy += e.movementY
      }
    })
    window.addEventListener('mousedown', e => {
      if (e.button === 0) this.mouse.lmb = true
      if (e.button === 2) this.mouse.rmb = true
    })
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.mouse.lmb = false
      if (e.button === 2) this.mouse.rmb = false
    })
    window.addEventListener('contextmenu', e => e.preventDefault())

    document.addEventListener('pointerlockchange', () => {
      this.mouse.locked = document.pointerLockElement != null
    })
  }

  requestLock(el) { el.requestPointerLock() }

  // Call once per frame — transfers pending mouse delta and clears it
  flush() {
    this.mouse.dx = this._pendingDx
    this.mouse.dy = this._pendingDy
    this._pendingDx = 0
    this._pendingDy = 0
    // one-shot flags
    this.keys._ePressed = false
    this.keys._fPressed = false
    this.keys._jumpPressed = false
  }

  get forward()  { return !!(this.keys['KeyW'] || this.keys['ArrowUp']) }
  get backward() { return !!(this.keys['KeyS'] || this.keys['ArrowDown']) }
  get left()     { return !!(this.keys['KeyA'] || this.keys['ArrowLeft']) }
  get right()    { return !!(this.keys['KeyD'] || this.keys['ArrowRight']) }
  get run()      { return !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']) }
  get jump()     { return !!this.keys['Space'] }
  get action()   { return !!this.keys._ePressed }
  get fire()     { return !!this.keys._fPressed || this.mouse.lmb }
}
