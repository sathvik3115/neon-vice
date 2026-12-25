// The bank: a balance that death, fines and hospitals cannot touch, cash machines, the counter and a statement.
import { t } from '../../ui/i18n.js'
import { money } from '../../ui/dom.js' // ui: amounts in the player's own notation

const RATE = 0.004, MOST = 400, KEEP = 24
const STEPS = [100, 500, 1000, 5000]

export class Bank {
  constructor(eco) { this.eco = eco; this.game = eco.game; this.n = 0; this.log = [] }
  start() { this.n = 0; this.log = [] }

  note(key, n, what = '') { this.log.unshift({ d: this.eco.day, h: this.game.sky.clock, k: key, n: Math.round(n), w: String(what).slice(0, 40) }); if (this.log.length > KEEP) this.log.pop() }

  // moving money between pocket and account is neither income nor cost, so no `cash` event
  move(n, out) {
    const g = this.game, l = g.local
    n = Math.floor(Math.min(n, out ? this.n : l.cash))
    if (!(n > 0)) return 0
    this.n += out ? -n : n; l.cash += out ? n : -n
    this.note(out ? 'withdraw' : 'deposit', out ? -n : n)
    g.audio?.play(out ? 'atm' : 'cash')
    g.ui.hud.notify(t(out ? 'eco.bank.out' : 'eco.bank.in', { n, bal: this.n }), 'ok')
    return n
  }
  deposit(n) { return this.move(n, false) }
  withdraw(n) { return this.move(n, true) }

  interest() { const n = Math.min(MOST, Math.floor(this.n * RATE)); if (n > 0) { this.n += n; this.note('interest', n) } return n }
  // bills come from the account first, then from the pocket
  charge(n, key) { const a = Math.min(this.n, n); this.n -= a; const b = Math.min(this.game.local.cash, n - a); this.game.local.cash -= b; if (a + b) this.note(key, -(a + b)); return a + b }

  atm({ pos }) { this.game.audio?.play('atm', { pos }); this.eco.menu.open(() => this.page('eco.bank.atm')); return true }
  counter() { this.eco.menu.open(() => this.page('eco.bank.desk')) }

  page(title) {
    const M = this.eco.menu, cash = this.game.local.cash
    return {
      title: t(title), subtitle: t('eco.bank.balance', { n: this.n }), items: [
        { icon: 'plus', label: t('eco.bank.deposit'), detail: t('eco.bank.safe'), disabled: cash < 1, fn: () => M.push(() => this.amounts(title, false)) },
        { icon: 'minus', label: t('eco.bank.withdraw'), disabled: this.n < 1, fn: () => M.push(() => this.amounts(title, true)) },
        { icon: 'stats', label: t('eco.bank.log'), fn: () => M.push(() => this.statement()) },
      ],
    }
  }
  amounts(title, out) {
    const max = out ? this.n : this.game.local.cash, go = (n) => { this.move(n, out); if (!(out ? this.n : this.game.local.cash)) this.eco.menu.pop() }
    return {
      title: t(out ? 'eco.bank.withdraw' : 'eco.bank.deposit'), subtitle: t('eco.bank.balance', { n: this.n }), columns: 2,
      items: [...STEPS.map((n) => ({ icon: 'cash', label: '$' + n, disabled: n > max, fn: () => go(n) })), { icon: 'cash', label: t('eco.bank.all', { n: max }), disabled: max < 1, fn: () => go(max) }],
    }
  }
  statement() {
    return { title: t('eco.bank.log'), subtitle: t('eco.bank.balance', { n: this.n }), items: this.log.map((e) => ({ icon: e.n >= 0 ? 'plus' : 'minus', label: `${e.n >= 0 ? '+' : ''}${money(e.n)}  ${t('eco.log.' + e.k)}`, detail: [t('eco.day', { n: e.d }) + ', ' + e.h, e.w].filter(Boolean).join(', ') })) }
  }

  save() { return { n: this.n, log: this.log } }
  load(d) {
    this.n = Number.isFinite(d?.n) ? Math.max(0, Math.floor(d.n)) : 0
    this.log = (Array.isArray(d?.log) ? d.log : []).filter((e) => e && Number.isFinite(e.n)).slice(0, KEEP).map((e) => ({ d: +e.d || 1, h: String(e.h || ''), k: String(e.k || 'shop'), n: e.n, w: String(e.w || '').slice(0, 40) }))
  }
}
