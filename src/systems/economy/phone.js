// What the player's phone can do. Other systems add an app with
// game.phoneApps.add({ id, icon, label: string | () => string, badge?: () => number | string, open() }) -> remove()
import { t } from '../../ui/i18n.js'
import { money } from '../../ui/dom.js' // ui: amounts in the player's own notation

export class PhoneApps {
  constructor(eco) {
    this.eco = eco; this.game = eco.game; this.list = []
    eco.game.phoneApps = this
    this.onKey = (e) => { if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey) return; const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; if (this.game.ui.phone.isOpen) this.game.ui.phone.close(); else this.open() }
    const L = (id, icon, open, badge) => this.add({ id, icon, label: () => t('eco.app.' + id), open, badge })
    L('bank', 'cash', () => this._page(() => this.bank()))
    L('property', 'property', () => this._page(() => eco.property.overview()), () => (eco.property.dueAll() >= 100 ? '$' : 0))
    L('cars', 'car', () => this._page(() => this.cars()))
    L('stats', 'stats', () => this._page(() => this.stats()))
  }

  add(app) { this.list = this.list.filter((a) => a.id !== app.id); this.list.push(app); return () => { this.list = this.list.filter((a) => a !== app) } }

  start() { addEventListener('keydown', this.onKey) }
  stop() { removeEventListener('keydown', this.onKey); if (this.game.ui.phone.isOpen) this.game.ui.phone.close() }

  open() {
    const g = this.game, P = g.ui.phone
    if (g.state !== 'playing' || g.ui.screen !== 'game' || !g.player?.alive || g.modal.isOpen || g.local.frozen || P.isOpen) return
    g.modal.open('phone', { onClose: () => { if (P.isOpen) P.close() } })
    P.open({
      apps: this.list.map((a) => ({ id: a.id, icon: a.icon, label: typeof a.label === 'function' ? a.label() : a.label, badge: a.badge?.() || undefined })),
      onApp: (id) => this.list.find((a) => a.id === id)?.open(),
      onClose: () => { if (g.modal.id === 'phone') g.modal.close() },
    })
  }

  _page(page) { this.eco.menu.open(page, { back: () => this.open() }) }

  bank() {
    const B = this.eco.bank, s = B.statement()
    return { title: t('eco.app.bank'), subtitle: t('eco.bank.both', { n: B.n, cash: this.game.local.cash }), items: s.items, empty: t('eco.bank.none') /* ui */ }
  }
  cars() {
    const G = this.eco.garage, g = this.game
    return {
      title: t('eco.app.cars'), subtitle: t('eco.gar.mine', { n: G.cars.length, max: G.room() }), cash: null, empty: t('eco.gar.none'), // ui
      items: G.cars.map((c) => ({ icon: 'car', label: G.name(c) + (c.plate ? '  ' + c.plate : ''), detail: t('eco.gar.st.' + c.st), fn: () => { const v = G.live(c), at = v ? [v.pos.x, 0, v.pos.z] : c.at; if (c.st !== 'out' || !at) return; g.waypoint = { x: at[0], z: at[2] }; g.ui.hud.notify(t('eco.waypoint', { name: G.name(c) }), 'info'); this.eco.menu.close() } })),
    }
  }
  stats() {
    const g = this.game, n = (id) => g.stats.get(id), km = (id) => (n(id) / 1000).toFixed(1) + ' km', s = n('time')
    const val = { time: `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`, walked: km('walked'), driven: km('driven'), sailed: km('sailed'), flown: km('flown'), earned: money(Math.round(n('earned'))), spent: money(Math.round(n('spent'))), hits: n('shots') ? `${n('hits')} (${Math.min(100, Math.round(n('hits') / n('shots') * 100))}%)` : '0' }
    const ICON = { driving: 'car', shooting: 'pistol', stamina: 'heart', strength: 'fist', flying: 'star' }
    return {
      title: t('eco.app.stats'), subtitle: t('eco.day', { n: this.eco.day }), cash: null,
      items: [
        ...g.skills.ids.map((id) => { const p = Math.round(g.skills.get(id) * 100); return { icon: ICON[id], label: `${t('eco.skill.' + id)}  ${p}%`, detail: t('eco.skill.' + id + '.d') } }),
        ...g.stats.ids.map((id) => ({ icon: 'stats', label: String(val[id] ?? Math.round(n(id))), detail: t('eco.stat.' + id) })),
      ],
    }
  }
}
