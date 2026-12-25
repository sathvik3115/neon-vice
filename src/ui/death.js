import { h, btn, clear } from './dom.js'
import { t } from './i18n.js'

export class DeathOverlay {
  constructor(ui) {
    this.ui = ui
    this.o = null
    this.title = h('h1')
    this.by = h('p.dby')
    this.count = h('p.dcount')
    this.btn = btn('primary', 'death.respawn', () => ui.emit('respawn'))
    this.el = h('div.death', { hidden: true }, h('div.dbox', null, this.title, this.by, this.count, this.btn))
  }

  get visible() { return !this.el.hidden }
  get spectating() { return this.visible && !!this.o && this.o.respawnIn == null }

  show(o) {
    this.o = o || {}
    const spec = this.o.respawnIn == null
    this._end = spec ? 0 : performance.now() + this.o.respawnIn * 1000
    this.el.classList.toggle('nv-spec', spec)
    this.relang()
    this.el.hidden = false
    this.ui.root.classList.add('nv-dead')
    clearInterval(this._timer)
    if (!spec) this._timer = setInterval(() => this._tick(), 100)
  }

  hide() {
    if (this.el.hidden) return
    this.el.hidden = true
    clearInterval(this._timer)
    this.ui.root.classList.remove('nv-dead')
  }

  relang() {
    if (!this.o) return
    const spec = this.o.respawnIn == null
    this.title.textContent = t(spec ? 'death.eliminated' : 'death.title')
    clear(this.by)
    if (this.o.killer) {
      const [a, b] = t('death.by').split('{killer}')
      this.by.append(a, h('b', null, this.o.killer), b || '')
    } else this.by.append(t('death.noKiller'))
    this._last = null
    if (spec) {
      this.count.hidden = false
      this.count.textContent = t('death.spectating')
      this.btn.hidden = true
    } else this._tick()
  }

  _tick() {
    const left = Math.max(0, Math.ceil((this._end - performance.now()) / 1000))
    if (left === this._last) return
    this._last = left
    this.count.hidden = left === 0
    this.btn.hidden = left > 0
    if (left) this.count.textContent = t('death.respawnIn', { n: left })
    else clearInterval(this._timer)
  }
}
