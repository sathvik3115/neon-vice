import { h } from './dom.js'

// Owns the one live character canvas and moves it to whichever picker is on screen.
export class Stage {
  constructor() {
    this.make = null
    this.api = null
    this.host = null
    this.ro = new ResizeObserver(() => this._size())
  }

  mount(host, look) {
    if (!this.make) return
    if (this.host && this.host !== host) this.unmount(this.host)
    if (!this.canvas) this.canvas = h('canvas.charcv')
    this.host = host
    host.prepend(this.canvas)
    try {
      if (!this.api) this.api = this.make(this.canvas)
      this._size()
      if (look) this.api.setLook(look)
      this.api.start()
      this.ro.observe(host)
    } catch (e) {
      console.warn('[ui] character preview failed', e)
      this.make = null
      this.canvas.remove()
    }
  }

  unmount(host) {
    if (!this.host || this.host !== host) return
    this.ro.disconnect()
    this.host = null
    this.api?.stop()
    this.canvas?.remove()
  }

  view(name) { this.api?.view?.(name) }

  look(id) { if (this.host) this.api?.setLook(id) }

  // Frees the 3D context while a match runs; the next mount builds a new one.
  release() {
    if (this.host) this.unmount(this.host)
    this.api?.dispose()
    this.api = null
    this.canvas = null
  }

  _size() {
    const w = this.host?.clientWidth
    const hh = this.host?.clientHeight
    if (w && hh) this.api?.setSize(w, hh)
  }
}
