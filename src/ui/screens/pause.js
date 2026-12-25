import { h, btn } from '../dom.js'
import { SubPanel } from './subpanel.js'
import { statsPanel } from '../panels.js'

export class PauseScreen {
  constructor(ui) {
    this.ui = ui
    this.sub = new SubPanel(ui, (id) => {
      this.el.classList.toggle('nv-hassub', !!id)
      for (const k in this.items) this.items[k].classList.toggle('nv-on', k === id)
    })
    const item = (key, fn, big) => h('button.mitem' + (big ? '.big.first' : ''), { type: 'button', on: { click: fn } }, h('span.mtext', null, h('b', { t: key })))
    this.items = {
      resume: item('pause.resume', () => ui.emit('resume'), true),
      map: item('pause.map', () => ui.bigMap.open()),
      stats: item('pause.stats', () => this._stats()),
      settings: item('pause.settings', () => this.sub.open('settings', 'settings.title')),
      controls: item('pause.controls', () => this.sub.open('controls', 'controls.title')),
      quit: item('pause.quit', () => this._quit()),
    }
    this.el = h('div.screen.pause', { hidden: true },
      h('div.menucol', null,
        h('div.brand', null, h('div.logo.small', { t: 'app.logo' }), h('h1.ptitle', { t: 'pause.title' })),
        h('nav.mlist', null, Object.values(this.items))),
      this.sub.el)
  }

  _stats() {
    const s = this.ui.link.stats()
    if (s) this.sub.open('stats', 'stats.title', statsPanel(this.ui, s))
  }

  _quit() {
    this.sub.open('quit', 'pause.quitTitle', h('div.confirm', null,
      h('p', { t: 'pause.quitText' }),
      h('div.crow', null,
        btn('danger', 'pause.quitConfirm', () => this.ui.emit('quitToMenu')),
        btn('ghost', 'common.cancel', () => this.sub.close()))))
  }

  show() { this.el.hidden = false; this.items.stats.hidden = !this.ui.link.stats() }
  hide() { this.el.hidden = true; this.sub.close() }
  back() { return this.sub.close() }
  relang() {
    this.sub.relang()
    if (this.sub.current === 'stats') { this.sub.close(); this._stats() }
  }
}
