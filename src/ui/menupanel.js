import { h, clear, money, reveal } from './dom.js'
import { t } from './i18n.js'
import { icon, itemIcon } from './icons.js'
import { step } from './nav.js'

const SHAKE = [0, -0.5, 0.4, -0.2, 0].map((x) => ({ transform: `translateX(${x}em)` }))

// List panel for shops, garages, contacts and dialogue choices.
export class MenuPanel {
  constructor(ui) {
    this.ui = ui
    this.isOpen = false
    this.items = []
    this.sel = -1
    this.title = h('h2.mptitle')
    this.subtitle = h('p.mpsub')
    this.cash = h('b.mpcash', { hidden: true })
    this.list = h('div.mplist', { role: 'listbox' })
    this.note = h('p.mpnote', { 'aria-live': 'polite' })
    this.el = h('div.mpanel', { hidden: true, role: 'dialog' },
      h('header.mphead', null, h('div', null, this.title, this.subtitle), this.cash,
        h('button.iconbtn', { type: 'button', aria: 'common.close', on: { click: () => this.close() } }, icon('close'))),
      this.list,
      h('footer.mpfoot', null, this.note, h('span.keyhelp', null, h('span', null, h('kbd', { t: 'controls.key.enter' }), h('span', { t: 'panel.pick' })), h('span', null, h('kbd', { t: 'controls.key.esc' }), h('span', { t: 'common.close' })))))
    this.el.addEventListener('mousedown', (e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() })
    this.layer = {
      el: this.el,
      move: (dx, dy) => this._select(step(this.sel, dx, dy, this.items.length, this.cols)),
      pick: () => this._pick(this.sel),
      back: () => this.close(),
      digit: (n) => { if (n && n <= this.items.length) { this._select(n - 1); this._pick(n - 1) } },
      selected: () => this.rows[this.sel],
    }
    this.rows = []
    this.drafts = new Map()
  }

  open(o) {
    this.close()
    this.o = o
    this.isOpen = true
    this.cols = Math.max(1, Math.min(4, o.columns || 1))
    this.money = Number.isFinite(o.cash) ? o.cash : null
    this.list.style.setProperty('--cols', this.cols)
    this.el.classList.toggle('nv-grid', this.cols > 1)
    this.el.style.setProperty('--w', this.cols > 1 ? 14 * this.cols + 4 + 'em' : '36em')
    this.title.textContent = o.title || ''
    this.subtitle.textContent = o.subtitle || ''
    this.subtitle.hidden = !o.subtitle
    this.el.setAttribute('aria-label', o.title || '')
    this.note.textContent = ''
    this.sel = -1
    this.drafts.clear()
    this.el.hidden = false
    this.el.classList.remove('nv-in')
    void this.el.offsetWidth
    this.el.classList.add('nv-in')
    this.items = o.items || []
    this._render()
    this.list.scrollTop = 0
    this._select(Math.max(0, this.items.findIndex((i) => !i.disabled)))
    if (document.pointerLockElement) document.exitPointerLock()
    this.ui.nav.push(this.layer)
    this.ui.overlayChanged()
  }

  // Keeps the selection. The optional second argument can carry { cash, title, subtitle }.
  update(items, more) {
    if (!this.isOpen) return
    const id = this.items[this.sel]?.id
    if (items) this.items = items
    if (more) {
      if (Number.isFinite(more.cash)) this.money = more.cash
      if (more.title !== undefined) this.title.textContent = more.title
      if (more.subtitle !== undefined) { this.subtitle.textContent = more.subtitle; this.subtitle.hidden = !more.subtitle }
    }
    const top = this.list.scrollTop
    const typing = this._typing ? id : null
    this._render()
    this.list.scrollTop = top
    const at = this.items.findIndex((i) => i.id === id)
    this._select(at >= 0 ? at : Math.min(this.sel, this.items.length - 1))
    if (typing !== null && at >= 0) this.rows[at].querySelector('input')?.focus({ preventScroll: true })
  }

  // The HUD reports cash changes, so prices recolour right after a purchase.
  follow(cash) {
    if (!this.isOpen || this.money === null || this.money === cash) return
    this.money = cash
    this.update()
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

  relang() { if (this.isOpen) this.update() }

  _poor(it) { return this.money !== null && !it.owned && it.price > this.money }

  get _typing() { return document.activeElement instanceof HTMLInputElement && this.el.contains(document.activeElement) }

  _render() {
    this.cash.hidden = this.money === null
    if (this.money !== null) this.cash.textContent = money(this.money)
    clear(this.list)
    this.rows = this.items.map((it, i) => {
      const hasPrice = Number.isFinite(it.price)
      const tag = it.owned
        ? h('span.mpown', null, icon('check'), h('span', { t: 'panel.owned' }))
        : hasPrice && !it.input && h('b.mpprice' + (this._poor(it) ? '.poor' : ''), null, it.price ? money(it.price) : t('panel.free'))
      if (it.input) return this._field(it, i)
      const row = h('button.mpitem' + (it.disabled ? '.off' : '') + (it.owned ? '.owned' : ''), {
        type: 'button', role: 'option', 'aria-disabled': it.disabled ? 'true' : null,
        on: { click: () => { this._select(i); this._pick(i) }, pointermove: (e) => { if (e.pointerType === 'mouse' && this.sel !== i && !this._typing) this._select(i, false) } },
      },
      it.icon && h('i.mpicon', null, itemIcon(it.icon), it.disabled && h('u', null, icon('lock'))),
      h('span.mptext', null, h('b', null, it.label), it.detail && h('small', null, it.detail)), tag)
      this.list.append(row)
      return row
    })
    if (!this.items.length) this.list.append(this.o?.empty ? h('p.none', null, this.o.empty) : h('p.none', { t: 'panel.empty' }))
  }

  // A row to type in: item.input = { value, max, placeholder, upper, strip (RegExp of what is not allowed), onSubmit(text) }. Enter or the button hands the text over;
  // without onSubmit it goes to onPick(id, text).
  _field(it, i) {
    const f = it.input
    const poor = this._poor(it)
    const inp = h('input.input.mpfield', {
      type: 'text', maxlength: f.max || 24, placeholder: f.placeholder || '', 'aria-label': it.label, spellcheck: 'false', autocomplete: 'off', autocapitalize: f.upper ? 'characters' : 'sentences', enterkeyhint: 'done',
      on: {
        input: () => { if (f.upper || f.strip) { const at = inp.selectionStart; const was = inp.value; const now = (f.upper ? was.toUpperCase() : was).replace(f.strip || /$^/, ''); if (now !== was) { inp.value = now; inp.setSelectionRange(at + now.length - was.length, at + now.length - was.length) } } this.drafts.set(it.id, inp.value); this._say('') },
        focus: () => { if (this.sel !== i) { this.rows[this.sel]?.classList.remove('nv-sel'); this.sel = i; row.classList.add('nv-sel') } },
        keydown: (e) => {
          if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send() } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); row.focus({ preventScroll: true }) } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.layer.move(0, e.key === 'ArrowUp' ? -1 : 1) }
        },
      },
    })
    inp.value = this.drafts.get(it.id) ?? f.value ?? ''
    const send = () => {
      const text = inp.value.trim()
      if (!text || it.disabled || poor) {
        row.animate(SHAKE, 260)
        this._say(it.disabled ? 'panel.locked' : text ? 'panel.poor' : 'panel.type')
        return
      }
      this.drafts.delete(it.id)
      if (f.onSubmit) f.onSubmit(text)
      else this.o?.onPick?.(it.id, text)
      if (this.isOpen) this.update()
    }
    const row = h('div.mpitem.mpinput' + (it.disabled ? '.off' : ''), { role: 'group', tabindex: -1, 'aria-label': it.label },
      it.icon && h('i.mpicon', null, itemIcon(it.icon)),
      h('span.mptext', null, h('b', null, it.label), it.detail && h('small', null, it.detail), inp),
      h('button.btn.primary.mpok' + (poor ? '.poor' : ''), { type: 'button', on: { click: send } }, Number.isFinite(it.price) ? h('span', null, money(it.price)) : h('span', { t: 'panel.ok' })))
    this.list.append(row)
    return row
  }

  _select(i, scroll = true) {
    this.rows[this.sel]?.classList.remove('nv-sel')
    if (i !== this.sel) this._say('')
    this.sel = i
    const row = this.rows[i]
    if (!row) return
    row.classList.add('nv-sel')
    row.focus({ preventScroll: true })
    if (scroll) reveal(row, this.list)
  }

  _say(key) { this.note.textContent = key ? t(key) : '' }

  _pick(i) {
    const it = this.items[i]
    if (!it) return
    if (it.input) { const f = this.rows[i].querySelector('input'); f.focus({ preventScroll: true }); f.select(); return }
    if (it.disabled || this._poor(it)) {
      this.rows[i].animate(SHAKE, 260)
      this._say(it.disabled ? 'panel.locked' : 'panel.poor')
      return
    }
    this.o.onPick?.(it.id)
  }
}
