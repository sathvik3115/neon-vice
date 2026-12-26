import { h, btn, clear, tx } from '../dom.js'
import { creditsPanel } from '../credits.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { SubPanel } from './subpanel.js'

const NICKS = ['Rico', 'Sonny', 'Dex', 'Carmen', 'Nico', 'Lola', 'Vega', 'Marlo']

export class MenuScreen {
  constructor(ui) {
    this.ui = ui
    this.guest = NICKS[(Math.random() * NICKS.length) | 0] + ((Math.random() * 90 + 10) | 0)
    this.missions = []
    this.sub = new SubPanel(ui, (id) => {
      this.el.classList.toggle('nv-hassub', !!id)
      for (const k in this.items) this.items[k].classList.toggle('nv-on', k === id)
    })

    this.name = h('input.input', {
      type: 'text', maxlength: 16, placeholder: this.guest, aria: 'menu.name', spellcheck: 'false', autocomplete: 'off',
      on: { change: () => ui.settings.set('name', this.name.value.trim()) },
    })
    this.name.value = ui.settings.get('name')
    this.code = h('input.input.codein', {
      type: 'text', maxlength: 12, ph: 'menu.codePlaceholder', aria: 'menu.code', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'characters',
      on: { keydown: (e) => { if (e.key === 'Enter') this._join() } },
    })
    this.joinRow = h('div.joinrow', { hidden: true }, this.code, btn('primary', 'menu.joinGo', () => this._join()))

    const item = (id, key, hint, fn, cls) => h('button.mitem' + (cls ? '.' + cls : ''), { type: 'button', on: { click: fn } },
      h('span.mtext', null, h('b', { t: key }), hint && h('small', { t: hint })))
    this.items = {
      continue: item('continue', 'menu.continue', 'menu.continueHint', () => this._continue(), 'big'),
      solo: item('solo', 'menu.solo', 'menu.soloHint', () => this._solo(), 'big.first'),
      host: item('host', 'menu.host', 'menu.hostHint', () => this._host(), 'big'),
      join: item('join', 'menu.join', 'menu.joinHint', () => this._toggleJoin(), 'big'),
      settings: item('settings', 'menu.settings', null, () => this.sub.open('settings', 'settings.title')),
      controls: item('controls', 'menu.controls', null, () => this.sub.open('controls', 'controls.title')),
      credits: item('credits', 'menu.credits', null, () => this.sub.open('credits', 'menu.credits', creditsPanel())),
    }
    this.items.continue.hidden = true
    this.oldLabel = h('span')
    this.old = h('button.mold', { type: 'button', hidden: true, on: { click: () => this._continueOld() } }, icon('back'), this.oldLabel)
    this.status = h('div.status', { role: 'status', 'aria-live': 'polite' })

    this.el = h('div.screen.menu', { hidden: true },
      h('div.menucol', null,
        h('div.brand', null, h('h1.logo', { t: 'app.logo' }), h('p.tag', { t: 'app.tagline' })),
        h('label.namerow', null, h('span', { t: 'menu.name' }), this.name),
        h('nav.mlist', null,
          this.items.continue, this.old, this.items.solo, this.items.host, this.items.join, this.joinRow,
          h('div.mpair', null, this.items.settings, this.items.controls, this.items.credits)),
        this.status),
      this.sub.el)
  }

  show() { this.el.hidden = false; this._paintOld() }

  hide() {
    this._commitName()
    this.el.hidden = true
    this.sub.close()
  }

  back() { return this.sub.close() }

  relang() { this.sub.relang(); this._paintOld() }

  setMissions(m) {
    this.missions = m.filter((x) => !x.modes || !x.modes.length || x.modes.includes('solo') || !m.some((y) => y.modes?.includes('solo')))
  }

  setContinue({ available, label }) {
    const c = this.items.continue
    c.hidden = !available
    c.classList.toggle('nv-first', !!available)
    this.items.solo.classList.toggle('nv-first', !available)
    const small = c.querySelector('small')
    if (label) { small.removeAttribute('data-nv-t'); small.textContent = label } else tx(small, 'menu.continueHint')
    this._paintOld()
  }

  // The game from before the newest one, when the save system kept it.
  _paintOld() {
    const o = this.items.continue.hidden ? null : this.ui.link.oldSave()
    this.old.hidden = !o
    if (o) tx(this.oldLabel, 'menu.previous', { day: o.day, clock: o.clock, cash: '$' + this.ui.number(o.cash) })
  }

  _continueOld() {
    if (this.ui.link.swapSaves()) this._continue()
  }

  _continue() {
    this._commitName()
    this.ui.touch.requestLandscape()
    this.ui.emit('continue', { name: this.ui.playerName(), character: this.ui.character })
  }

  setStatus(text, kind) { paintStatus(this.status, text, kind) }

  _commitName() { this.ui.settings.set('name', this.name.value.trim()) }

  _solo() {
    this._commitName()
    const own = this.missions.some((m) => m.id === 'freeroam' || m.id === 'free')
    if (this.ui.characters.length) {
      this.sub.close()
      this.ui._chars.open('solo', own ? this.missions : [{ id: null, key: 'menu.freeRoam' }, ...this.missions])
      return
    }
    if (!this.missions.length) return this._playSolo(null)
    const list = h('div.mcards')
    const card = (id, title, desc) => h('button.mcard', { type: 'button', on: { click: () => this._playSolo(id) } }, title, desc, h('i.go', null, icon('play')))
    if (!own) list.append(card(null, h('b', { t: 'menu.freeRoam' }), h('span', { t: 'menu.freeRoamDesc' })))
    for (const m of this.missions) list.append(card(m.id, h('b', null, this.ui.label('mission', m)), h('span', null, this.ui.label('mission', m, 'desc'))))
    this.sub.open('solo', 'menu.chooseMission', list)
  }

  _playSolo(missionId) {
    this.ui.touch.requestLandscape()
    this.ui.emit('solo', { name: this.ui.playerName(), missionId, character: this.ui.character })
  }

  _host() {
    this._commitName()
    this.ui.touch.requestLandscape()
    this.ui.emit('host', { name: this.ui.playerName(), character: this.ui.character })
  }

  _toggleJoin() {
    this.joinRow.hidden = !this.joinRow.hidden
    this.items.join.classList.toggle('nv-on', !this.joinRow.hidden)
    if (!this.joinRow.hidden) this.code.focus()
  }

  _join() {
    this._commitName()
    const code = this.code.value.trim().toUpperCase()
    if (!code) {
      this.setStatus(t('menu.codeMissing'), 'warn')
      this.code.focus()
      return
    }
    this.ui.touch.requestLandscape()
    this.ui.emit('join', { name: this.ui.playerName(), code, character: this.ui.character })
  }
}

export function paintStatus(el, text, kind) {
  clear(el)
  el.className = 'nv-status' + (text ? ' nv-show nv-k-' + kind : '')
  if (text) el.append(text)
}
