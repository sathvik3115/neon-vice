import { h, clamp, clear, reveal } from './dom.js'
import { icon, itemIcon } from './icons.js'
import { step } from './nav.js'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']
const KEEP = 20
const COLS = 3

// A 1980s brick handset. The Messages app is built in and is added when the game does not list it.
export class Phone {
  constructor(ui) {
    this.ui = ui
    this.isOpen = false
    this.apps = []
    this.history = []
    this.unread = 0
    this.view = 'home'
    this.sel = 0
    this.cells = []
    this.clock = h('span')
    this.heading = h('b')
    this.body = h('div.lcdbody')
    this.lcd = h('div.lcd', null, h('div.lcdtop', null, this.heading, this.clock), this.body)
    this.backBtn = h('button.pkey.pwide', { type: 'button', on: { click: () => this._back() } }, h('span', { t: 'phone.back' }))
    this.endBtn = h('button.pkey.pwide.pend', { type: 'button', on: { click: () => this.close() } }, h('span', { t: 'common.close' }))
    this.el = h('div.phone', { hidden: true, role: 'dialog', aria: 'phone.title' },
      h('i.antenna'),
      h('div.pbody', null,
        h('div.ear', null, h('i'), h('i'), h('i')),
        this.lcd,
        h('div.pkeys', null, this.backBtn, this.endBtn),
        h('div.keypad', null, KEYS.map((k) => h('button.pkey', { type: 'button', tabindex: -1, on: { click: () => this._digit(k) } }, k)))))
    this.el.addEventListener('mousedown', (e) => e.preventDefault())
    this.layer = {
      el: this.el,
      move: (dx, dy) => this._move(dx, dy),
      pick: () => (this.view === 'home' ? this._pick(this.sel) : this.view === 'page' ? this._run(this.sel) : this._back()),
      back: () => this._back(),
      digit: (n) => this._digit(String(n)),
      selected: () => this.cells[this.sel],
    }
  }

  open(o) {
    this.close()
    this.o = o
    this.isOpen = true
    this.view = 'home'
    this.sel = 0
    this._setApps(o.apps)
    this.el.hidden = false
    this.el.classList.remove('nv-in')
    void this.el.offsetWidth
    this.el.classList.add('nv-in')
    if (document.pointerLockElement) document.exitPointerLock()
    this.ui.nav.push(this.layer)
    this._render()
    this.ui.overlayChanged()
  }

  // Replaces the apps while the phone is open, for new badges.
  update(apps) {
    if (!this.isOpen) return
    this._setApps(apps)
    this._render()
  }

  message({ from, text }) {
    this.history.unshift({ from: String(from ?? ''), text: String(text ?? ''), at: this.ui.hud.c.clock || '' })
    if (this.history.length > KEEP) this.history.pop()
    if (this.isOpen && this.view === 'messages') this._render()
    else {
      this.unread++
      // story: during a scene it waits, so nobody misses it
      if (this.ui.hud.cinema) (this.held ||= []).push([from, text]); else this.ui.hud.sms(from, text)
      if (this.isOpen) this._render()
    }
  }
  release() { for (const m of this.held?.splice(0) || []) this.ui.hud.sms(...m) }

  clearHistory() {
    this.history.length = 0
    this.unread = 0
    if (this.isOpen) this._render()
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    this.el.hidden = true
    if (this.el.contains(document.activeElement)) document.activeElement.blur()
    this.ui.nav.remove(this.layer)
    this.ui.overlayChanged()
    const o = this.o
    this.o = null
    o.onClose?.()
  }

  setClock(v) { this.clock.textContent = v || '' }

  relang() { if (this.isOpen) this._render() }

  _setApps(apps = []) {
    this.apps = apps.some((a) => a.id === 'messages') ? apps : [{ id: 'messages', icon: 'message' }, ...apps]
  }

  _back() {
    if (this.view === 'home') return this.close()
    if (this.view === 'page') this.sel = this.homeSel || 0
    this.view = 'home'
    this._render()
  }

  // An app that lives on the little screen: make() returns { title, rows: [{ icon, head, meta, text, now, fn }], none }.
  // The rows are asked for again whenever the page is drawn, so they follow the language.
  page(make) {
    if (!this.isOpen) return
    this.view = 'page'
    this.homeSel = this.sel
    this.sel = 0
    this.make = make
    this._render()
  }

  _run(i) { this.rows?.[i]?.fn?.() }

  _digit(k) {
    if (this.view === 'home' && +k > 0) this._pick(+k - 1)
  }

  _move(dx, dy) {
    if (this.view === 'page' && this.cells.length) { if (dy) this._select(clamp(this.sel + dy, 0, this.cells.length - 1)); return }
    if (this.view !== 'home') { this.body.scrollTop += dy * 40; return }
    this._select(step(this.sel, dx, dy, this.apps.length, COLS))
  }

  _select(i) {
    this.cells[this.sel]?.classList.remove('nv-sel')
    this.sel = i
    const c = this.cells[i]
    if (!c) return
    c.classList.add('nv-sel')
    c.focus({ preventScroll: true })
    reveal(c, this.body)
  }

  _pick(i) {
    const a = this.apps[i]
    if (!a) return
    this._select(i)
    if (a.id !== 'messages') return this.o.onApp?.(a.id)
    this.view = 'messages'
    this.unread = 0
    this.ui.hud.clearSms()
    this._render()
  }

  _page() {
    const p = this.make()
    this.rows = p.rows
    this.heading.append(h('span', null, p.title))
    clear(this.body)
    this.body.classList.remove('nv-home')
    this.cells = p.rows.map((r, i) => h('button.sms1.prow' + (r.now ? '.now' : '') + (r.fn ? '' : '.plain'), {
      type: 'button', on: { click: () => { this._select(i); this._run(i) }, pointermove: (e) => { if (e.pointerType === 'mouse' && this.sel !== i) this._select(i) } },
    }, r.icon && icon(r.icon), h('span', null, (r.head || r.meta) && h('span.prtop', null, r.head && h('b', null, r.head), r.meta && h('em', null, r.meta)), r.text && h('span', null, r.text))))
    this.body.append(...this.cells)
    if (!this.cells.length) this.body.append(h('p', null, p.none || ''))
    this.body.scrollTop = 0
    this._select(clamp(this.sel, 0, Math.max(0, this.cells.length - 1)))
  }

  _render() {
    const home = this.view === 'home'
    clear(this.heading)
    if (this.view === 'page') return this._page()
    this.heading.append(h('span', { t: home ? 'phone.signal' : 'phone.messages' }))
    clear(this.body)
    this.cells = []
    this.body.classList.toggle('nv-home', home)
    if (!home) {
      this.body.append(...this.history.map((m) => h('div.sms1', null, h('div', null, h('b', null, m.from), h('span', null, m.at)), h('p', null, m.text))))
      if (!this.history.length) this.body.append(h('p', { t: 'phone.none' }))
      this.body.scrollTop = 0
      return
    }
    this.cells = this.apps.map((a, i) => {
      const badge = a.id === 'messages' ? a.badge || this.unread : a.badge
      return h('button.app', {
        type: 'button',
        on: { click: () => this._pick(i), pointermove: (e) => { if (e.pointerType === 'mouse' && this.sel !== i) this._select(i) } },
      }, h('i', null, itemIcon(a.icon || a.id), badge ? h('em', null, badge) : null),
      a.label ? h('span', null, a.label) : h('span', { t: 'phone.messages' }))
    })
    this.body.append(...this.cells)
    this._select(Math.min(this.sel, this.apps.length - 1))
  }
}
