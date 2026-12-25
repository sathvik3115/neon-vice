import { h, btn } from '../dom.js'
import { SubPanel } from './subpanel.js'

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

  _quit() {
    this.sub.open('quit', 'pause.quitTitle', h('div.confirm', null,
      h('p', { t: 'pause.quitText' }),
      h('div.crow', null,
        btn('danger', 'pause.quitConfirm', () => this.ui.emit('quitToMenu')),
        btn('ghost', 'common.cancel', () => this.sub.close()))))
  }

  show() { this.el.hidden = false }
  hide() { this.el.hidden = true; this.sub.close() }
  back() { return this.sub.close() }
  relang() { this.sub.relang() }
}
