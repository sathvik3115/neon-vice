import { h, btn, clear, tx, reveal } from '../dom.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { step } from '../nav.js'
import { Customiser } from './customise.js' // chars

const COLS = 2

// Full-screen picker. Opened from the menu (with missions) or from the lobby (character only).
export class CharacterScreen {
  constructor(ui) {
    this.ui = ui
    this.mode = null
    this.missionId = null
    this.missions = []
    this.cards = []
    this.cards2 = []
    this.host = h('div.stagecv', null, h('i.podium'))
    this.name = h('h2.cname')
    this.tag = h('p.ctag')
    this.roster = h('div.roster', { role: 'listbox', aria: 'char.title' })
    this.mlist = h('div.cmlist', { role: 'radiogroup', aria: 'char.mission' })
    this.go = btn('primary.start', 'char.start', () => this._go())
    this.goLabel = this.go.querySelector('span')
    this.mbox = h('section.cmission', null, h('h3', { t: 'char.mission' }), this.mlist)
    const arrow = (d) => h('button.carrow.' + (d < 0 ? 'cprev' : 'cnext'), { type: 'button', aria: d < 0 ? 'char.prev' : 'char.next', on: { click: () => this.step(d) } }, icon('back'))
    const key = (k, label) => h('span', null, k.map((x) => (x[0] === '@' ? h('kbd', { t: 'controls.key.' + x.slice(1) }) : h('kbd', null, x))), h('span', { t: label }))
    this.missionKey = key(['Q', 'E'], 'char.keyMission')
    // chars: the editor takes the place of the roster
    this.edit = new Customiser(ui)
    this.editBtn = btn('ghost.cuopen', 'char.custom', () => this._edit(!this.edit.isOpen), icon('person'))
    this.pickKeys = h('span.cukeys', null, key(['←', '→'], 'char.keyMove'), this.missionKey, key(['C'], 'char.custom'), key(['@enter'], 'char.keyStart'), key(['@esc'], 'char.keyBack'))
    this.editKeys = h('span.cukeys', { hidden: true }, key(['↑', '↓'], 'char.keyRow'), key(['←', '→'], 'char.keyChange'), key(['Q', 'E'], 'char.keyGroup'), key(['@enter'], 'char.done'))
    this.el = h('div.screen.chars', { hidden: true },
      h('header.chead', null, btn('ghost', 'common.back', () => this.close(), icon('back')), h('h1', { t: 'char.title' })),
      h('div.cmain', null,
        this.roster, this.edit.el,
        h('section.cstage', null, this.host, arrow(-1), arrow(1), h('div.cinfo', { 'aria-live': 'polite' }, this.name, this.tag)),
        h('aside.cside', null, this.mbox, this.editBtn, this.go)),
      h('footer.keyhelp', null, this.pickKeys, this.editKeys))
    this.el.addEventListener('mousedown', (e) => e.preventDefault())
    this.layer = {
      el: this.el,
      move: (dx, dy) => (this.edit.isOpen ? this.edit.move(dx, dy) : this._pick(step(this._index(), dx, dy, this.ui.characters.length, COLS))),
      pick: () => (this.edit.isOpen ? this._edit(false) : this._go()),
      back: () => (this.edit.isOpen ? this._edit(false) : this.close()),
      tab: (d) => (this.edit.isOpen ? this.edit.stepTab(d) : this._stepMission(d)),
      key: (code) => { if (code === 'KeyC' || code === 'KeyX') this._edit(!this.edit.isOpen) },
      selected: () => (this.edit.isOpen ? this.edit.rows[this.edit.sel] : this.cards[this._index()]),
    }
  }

  get isOpen() { return !this.el.hidden }

  open(mode, missions = []) {
    this.mode = mode
    this.missions = missions
    if (!missions.some((m) => m.id === this.missionId)) this.missionId = missions[0]?.id ?? null
    this.mbox.hidden = mode !== 'solo'
    this.missionKey.hidden = mode !== 'solo' || missions.length < 2
    this.el.classList.toggle('nv-plain', mode !== 'solo')
    tx(this.goLabel, mode === 'solo' ? 'char.start' : 'char.done')
    this.el.hidden = false
    this._render()
    this.ui.stage.mount(this.host, this.ui.character)
    this.ui.nav.push(this.layer)
    this.ui.root.classList.add('nv-choosing')
  }

  _edit(on) {
    if (on === this.edit.isOpen) return
    this.roster.hidden = on
    this.pickKeys.hidden = on; this.editKeys.hidden = !on
    tx(this.editBtn.querySelector('span'), on ? 'char.done' : 'char.custom')
    if (on) this.edit.open(); else { this.edit.close(); this._paint(false) }
  }

  close() {
    if (!this.isOpen) return false
    if (this.edit.isOpen) this._edit(false)
    this.el.hidden = true
    this.ui.nav.remove(this.layer)
    this.ui.stage.unmount(this.host)
    this.ui.root.classList.remove('nv-choosing')
    if (this.ui.screen === 'lobby') this.ui._screens.lobby.stageOn()
    return true
  }

  relang() { if (this.isOpen) { this._render(); this.edit.changed() } }

  // The setting changed, here or in the lobby picker.
  changed() {
    if (!this.isOpen) return
    const id = this.ui.characterId
    this._paint(id !== this.shown)
    this.shown = id
    this.edit.changed()
  }

  step(d) {
    const n = this.ui.characters.length
    if (n) this._pick((this._index() + d + n) % n)
  }

  _index() { return this.ui.characters.findIndex((c) => c.id === this.ui.characterId) }

  _pick(i) {
    const c = this.ui.characters[i]
    if (c) this.ui.settings.set('character', c.id)
  }

  _go() {
    if (this.mode !== 'solo') return this.close()
    this.ui.touch.requestLandscape()
    this.ui.emit('solo', { name: this.ui.playerName(), missionId: this.missionId, character: this.ui.character })
  }

  _stepMission(d) {
    const n = this.missions.length
    if (this.mode !== 'solo' || n < 2) return
    const i = this.missions.findIndex((m) => m.id === this.missionId)
    this._mission((i + d + n) % n)
  }

  _mission(i) {
    this.missionId = this.missions[i].id
    this.cards2.forEach((el, j) => {
      el.classList.toggle('nv-on', i === j)
      el.setAttribute('aria-checked', String(i === j))
    })
    reveal(this.cards2[i], this.mlist)
  }

  _render() {
    clear(this.roster)
    this.cards = this.ui.characters.map((c, i) => h('button.ccard', { type: 'button', role: 'option', on: { click: () => this._pick(i) } },
      h('i.cnum', null, String(i + 1).padStart(2, '0')), h('span', null, h('b', null, t(c.name)), h('small', null, t(c.tagline || '')))))
    this.roster.append(...this.cards)
    clear(this.mlist)
    this.cards2 = this.missions.map((m, i) => h('button.mission', { type: 'button', role: 'radio', on: { click: () => this._mission(i) } },
      h('b', null, this.ui.label('mission', m)), h('span', null, this.ui.label('mission', m, 'desc'))))
    this.mlist.append(...this.cards2)
    if (this.missions.length) this._mission(Math.max(0, this.missions.findIndex((m) => m.id === this.missionId)))
    this._paint(false)
  }

  _paint(animate) {
    const i = this._index()
    const c = this.ui.characters[i]
    this.cards.forEach((el, j) => {
      el.classList.toggle('nv-on', i === j)
      el.setAttribute('aria-selected', String(i === j))
    })
    if (!c) return
    if (!this.edit.isOpen) { this.cards[i].focus({ preventScroll: true }); reveal(this.cards[i], this.roster) }
    this.cards[i].classList.toggle('nv-own', this.ui.character !== c.id)
    this.name.textContent = t(c.name)
    this.tag.textContent = t(c.tagline || '')
    if (animate) this.name.animate([{ opacity: 0, transform: 'translateY(.25em)' }, { opacity: 1, transform: 'none' }], 200)
  }
}

// Compact version shown in the lobby.
export class CharacterPicker {
  constructor(ui) {
    this.ui = ui
    this.host = h('div.stagecv', null, h('i.podium'))
    this.name = h('b')
    this.tag = h('p')
    const arrow = (d) => h('button.carrow.' + (d < 0 ? 'cprev' : 'cnext'), { type: 'button', aria: d < 0 ? 'char.prev' : 'char.next', on: { click: () => ui._chars.step(d) } }, icon('back'))
    this.el = h('section.mychar', { hidden: true },
      h('h3', { t: 'char.yours' }),
      h('div.cstage', null, this.host, arrow(-1), arrow(1)),
      h('div.cinfo', { 'aria-live': 'polite' }, this.name, this.tag),
      btn('ghost', 'char.all', () => { ui.stage.unmount(this.host); ui._chars.open('lobby') }))
  }

  mount() {
    if (this.ui.characters.length) this.ui.stage.mount(this.host, this.ui.character)
  }

  unmount() { this.ui.stage.unmount(this.host) }

  paint() {
    const c = this.ui.characterInfo(this.ui.character)
    this.el.hidden = !c
    if (!c) return
    this.name.textContent = t(c.name)
    this.tag.textContent = t(c.tagline || '')
  }
}
