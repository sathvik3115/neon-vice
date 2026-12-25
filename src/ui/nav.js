// Keyboard and gamepad control for panels. The top layer owns every key press until it is removed.
// layer = { el, move(dx, dy), pick(), back(), tab?(d), digit?(n), key?(code), selected?() }
const DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
}
const FIRST = 380
const NEXT = 130

export class Nav {
  constructor(ui) {
    this.ui = ui
    this.stack = []
    this._pad = {}
    window.addEventListener('keydown', (e) => this._key(e), true)
  }

  get active() { return this.stack.length > 0 }

  push(layer) {
    this.remove(layer)
    this.stack.push(layer)
    // Buttons already held must be released before they count.
    for (let i = 0; i < 20; i++) this._pad[i] = Infinity
    if (!this._raf) this._raf = requestAnimationFrame((t) => this._poll(t))
  }

  remove(layer) {
    const i = this.stack.indexOf(layer)
    if (i >= 0) this.stack.splice(i, 1)
  }

  _key(e) {
    const l = this.stack[this.stack.length - 1]
    if (!l || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key) || e.target instanceof HTMLInputElement) return
    e.stopPropagation()
    const d = DIRS[e.code]
    if (d) {
      e.preventDefault()
      l.move(d[0], d[1])
      return
    }
    if (e.repeat) return
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault()
      l.back()
    } else if (e.key === 'Enter' || e.key === ' ') {
      // A button reached with Tab keeps its own click.
      const f = document.activeElement
      if (f instanceof HTMLButtonElement && l.el.contains(f) && f !== l.selected?.()) return
      e.preventDefault()
      l.pick()
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') l.tab?.(e.code === 'KeyQ' ? -1 : 1)
    else if (/^[0-9]$/.test(e.key)) l.digit?.(+e.key)
    else l.key?.(e.code)
  }

  _poll(now) {
    this._raf = 0
    if (!this.stack.length) return
    this._raf = requestAnimationFrame((t) => this._poll(t))
    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    let p = null
    for (const g of pads) if (g && g.connected) { p = g; break }
    if (!p) return
    const b = (i) => !!p.buttons[i]?.pressed
    const ax = p.axes[0] || 0
    const ay = p.axes[1] || 0
    const hit = (id, on, repeat) => {
      const at = this._pad[id]
      if (!on) { this._pad[id] = 0; return false }
      if (!at) { this._pad[id] = now + FIRST; return true }
      if (!repeat || now < at) return false
      this._pad[id] = now + NEXT
      return true
    }
    const l = this.stack[this.stack.length - 1]
    if (hit(12, b(12) || ay < -0.6, true)) l.move(0, -1)
    if (hit(13, b(13) || ay > 0.6, true)) l.move(0, 1)
    if (hit(14, b(14) || ax < -0.6, true)) l.move(-1, 0)
    if (hit(15, b(15) || ax > 0.6, true)) l.move(1, 0)
    if (hit(4, b(4))) l.tab?.(-1)
    if (hit(5, b(5))) l.tab?.(1)
    if (hit(0, b(0))) l.pick()
    else if (hit(1, b(1))) l.back()
    else if (hit(2, b(2))) l.key?.('KeyX')
  }
}

// Index after a step in a grid; stays put at the edges, wraps in a single column.
export function step(i, dx, dy, n, cols) {
  if (n < 1) return -1
  if (i < 0) return 0
  if (cols === 1) return dy ? (i + dy + n) % n : i
  if (dx) {
    const j = i + dx
    return j >= 0 && j < n && Math.floor(j / cols) === Math.floor(i / cols) ? j : i
  }
  const j = i + dy * cols
  if (j >= 0 && j < n) return j
  return dy > 0 && Math.floor(i / cols) < Math.floor((n - 1) / cols) ? n - 1 : i
}
