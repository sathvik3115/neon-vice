import { h, tx, clamp } from '../dom.js'
import { t } from '../i18n.js'

const TIPS = 5

export class LoadingScreen {
  constructor(ui) {
    this.ui = ui
    this.bar = h('i')
    this.pct = h('b.lpct', null, '0%')
    this.text = h('span', { t: 'loading.default' })
    this.tip = h('p')
    this.el = h('div.screen.loading', { hidden: true },
      h('h1.logo', { t: 'app.logo' }),
      h('div.lbox', null,
        h('div.lrow', null, this.text, this.pct),
        h('div.lbar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, this.bar),
        h('div.ltip', null, h('b', { t: 'loading.tip' }), this.tip)))
  }

  show() {
    this.el.hidden = false
    this._i = (Math.random() * TIPS) | 0
    this._next()
    this._timer = setInterval(() => this._next(), 6000)
  }

  hide() {
    this.el.hidden = true
    clearInterval(this._timer)
  }

  _next() {
    tx(this.tip, 'loading.tip' + ((this._i++ % TIPS) + 1))
  }

  set(fraction, text) {
    const p = Math.round(clamp(fraction || 0, 0, 1) * 100)
    if (p !== this._p) {
      this._p = p
      this.bar.style.transform = `scaleX(${p / 100})`
      this.pct.textContent = p + '%'
      this.bar.parentNode.setAttribute('aria-valuenow', p)
    }
    if (text !== undefined && text !== this._t) {
      this._t = text
      if (text) {
        this.text.removeAttribute('data-nv-t')
        this.text.textContent = t(text)
      } else tx(this.text, 'loading.default')
    }
  }
}
