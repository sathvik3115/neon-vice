// Virtual joystick + tap controls for mobile
export class TouchControls {
  constructor(input) {
    this.input = input
    this.active = 'ontouchstart' in window
    if (!this.active) return

    this._moveTouch = null
    this._lookTouch = null
    this._moveOrigin = { x: 0, y: 0 }
    this._lookOrigin = { x: 0, y: 0 }

    const overlay = document.getElementById('touch-overlay')
    if (!overlay) return

    overlay.style.display = 'block'
    overlay.addEventListener('touchstart',  e => this._onStart(e),  { passive: false })
    overlay.addEventListener('touchmove',   e => this._onMove(e),   { passive: false })
    overlay.addEventListener('touchend',    e => this._onEnd(e),    { passive: false })
    overlay.addEventListener('touchcancel', e => this._onEnd(e),    { passive: false })

    // Fire button
    const fireBtn = document.getElementById('btn-fire')
    if (fireBtn) {
      fireBtn.addEventListener('touchstart', () => { input.mouse.lmb = true },  { passive: true })
      fireBtn.addEventListener('touchend',   () => { input.mouse.lmb = false }, { passive: true })
    }

    // Action button
    const actionBtn = document.getElementById('btn-action')
    if (actionBtn) {
      actionBtn.addEventListener('touchstart', () => { input.keys._ePressed = true }, { passive: true })
    }
  }

  _onStart(e) {
    e.preventDefault()
    for (const t of e.changedTouches) {
      const isLeft = t.clientX < window.innerWidth / 2
      if (isLeft && !this._moveTouch) {
        this._moveTouch = t.identifier
        this._moveOrigin = { x: t.clientX, y: t.clientY }
        this._showStick('move-stick', t.clientX, t.clientY)
      } else if (!isLeft && !this._lookTouch) {
        this._lookTouch = t.identifier
        this._lookOrigin = { x: t.clientX, y: t.clientY }
      }
    }
  }

  _onMove(e) {
    e.preventDefault()
    for (const t of e.changedTouches) {
      if (t.identifier === this._moveTouch) {
        const dx = t.clientX - this._moveOrigin.x
        const dy = t.clientY - this._moveOrigin.y
        const len = Math.sqrt(dx * dx + dy * dy)
        const max = 60
        const nx = len > max ? dx / len * max : dx
        const ny = len > max ? dy / len * max : dy
        const thr = 10
        this.input.keys['KeyW'] = ny < -thr
        this.input.keys['KeyS'] = ny >  thr
        this.input.keys['KeyA'] = nx < -thr
        this.input.keys['KeyD'] = nx >  thr
        this._moveStick('move-stick', this._moveOrigin.x + nx, this._moveOrigin.y + ny)
      }
      if (t.identifier === this._lookTouch) {
        const sens = 0.4
        this.input._pendingDx += (t.clientX - this._lookOrigin.x) * sens
        this.input._pendingDy += (t.clientY - this._lookOrigin.y) * sens
        this._lookOrigin = { x: t.clientX, y: t.clientY }
      }
    }
  }

  _onEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this._moveTouch) {
        this._moveTouch = null
        this.input.keys['KeyW'] = false
        this.input.keys['KeyS'] = false
        this.input.keys['KeyA'] = false
        this.input.keys['KeyD'] = false
        this._hideStick('move-stick')
      }
      if (t.identifier === this._lookTouch) {
        this._lookTouch = null
      }
    }
  }

  _showStick(id, x, y) {
    const el = document.getElementById(id)
    if (!el) return
    el.style.display = 'block'
    el.style.left = (x - 40) + 'px'
    el.style.top  = (y - 40) + 'px'
  }

  _moveStick(id, x, y) {
    const inner = document.getElementById(id + '-inner')
    if (!inner) return
    inner.style.left = (x - 20) + 'px'
    inner.style.top  = (y - 20) + 'px'
  }

  _hideStick(id) {
    const el = document.getElementById(id)
    if (el) el.style.display = 'none'
  }
}
