import { h, clear, tx, retranslate } from '../dom.js'
import { icon } from '../icons.js'
import { settingsPanel, controlsPanel } from '../panels.js'

// Right-hand panel shared by the menu and the pause screen.
export class SubPanel {
  constructor(ui, onChange) {
    this.ui = ui
    this.onChange = onChange
    this.current = null
    this.title = h('h2')
    this.body = h('div.subbody')
    this.el = h('div.sub', { hidden: true },
      h('header.subhead', null, this.title,
        h('button.iconbtn', { type: 'button', aria: 'common.close', on: { click: () => this.close() } }, icon('close'))),
      this.body)
  }

  open(id, titleKey, content) {
    if (this.current === id) return this.close()
    this.current = id
    tx(this.title, titleKey)
    clear(this.body)
    this.parts = null
    if (id === 'settings') this.body.append(settingsPanel(this.ui).el)
    else if (id === 'controls') {
      const c = controlsPanel(this.ui)
      this.parts = c.parts
      this.body.append(c.el)
    } else this.body.append(content)
    this.body.scrollTop = 0
    this.el.hidden = false
    this.el.classList.remove('nv-in')
    void this.el.offsetWidth
    this.el.classList.add('nv-in')
    this.onChange(id)
  }

  close() {
    if (!this.current) return false
    this.current = null
    this.el.hidden = true
    this.onChange(null)
    return true
  }

  relang() {
    if (this.parts) this.parts.forEach(retranslate)
  }
}
