// Pages of the shared list panel: page() returns { title, subtitle, columns, items: [{ id, label, fn, ... }] }.
// Escape goes one page back; picking an item runs its fn and redraws the page that is then on top.
export class Menu {
  constructor(game) { this.game = game; this.stack = []; this.busy = false }
  get isOpen() { return this.stack.length > 0 }

  open(page, { back = null } = {}) {
    this.close()
    const g = this.game
    g.modal.open('eco', { onClose: () => this.close() })
    this.back = back
    this.stack.push(page)
    this._show(true)
  }

  push(page) { this.stack.push(page); this._show(true) }
  pop() { if (this.stack.length > 1) { this.stack.pop(); this._show(true) } else this._end(true) }
  refresh() { if (this.isOpen) this._show(false) }

  close() {
    if (!this.isOpen) return
    this.back = null
    this._end()
  }

  _end(user) {
    const g = this.game, back = user && this.back
    this.stack.length = 0; this.back = null
    this.busy = true
    if (g.ui.menuPanel.isOpen) g.ui.menuPanel.close()
    this.busy = false
    if (g.modal.id === 'eco') g.modal.close()
    back?.()
  }

  _show(fresh) {
    const P = this.game.ui.menuPanel, p = this.stack[this.stack.length - 1]()
    this.items = p.items.map((it, i) => ({ id: String(i), ...it }))
    // the panel squashes a grid that is taller than the screen, so long lists get one column
    const columns = this.items.length > 6 ? 1 : p.columns || 1
    const cash = p.cash === undefined ? this.game.local.cash : p.cash
    if (!fresh && P.isOpen) return P.update(this.items, { cash, title: p.title, subtitle: p.subtitle || '' })
    this.busy = true
    P.open({ title: p.title, subtitle: p.subtitle, columns, cash: cash === null ? undefined : cash, items: this.items, onPick: (id, text) => this._pick(id, text), onClose: () => { if (!this.busy) this.pop() } })
    this.busy = false
  }

  // text: what was typed, for an item with an input (ui)
  _pick(id, text) {
    const it = this.items.find((q) => q.id === id), depth = this.stack.length, top = this.stack[depth - 1]
    if (!it?.fn) return
    it.fn(text)
    if (this.isOpen && this.stack[this.stack.length - 1] === top) this._show(false)
  }
}
