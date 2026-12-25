// What the malls sell beside clothes and food: electronics and gifts. Most of it goes on a shelf at home; whoever has the
// whole shelf gets a reward. A police scanner tells you what the officers in a building are up to.
import { t } from '../../ui/i18n.js'

// [id, price, effect]: keep = one of the collection
const STOCK = {
  electronics: [['radio', 45, 'keep'], ['handheld', 90, 'keep'], ['minitv', 160, 'keep'], ['scanner', 240, 'keep'], ['batteries', 4, 'none']],
  gifts: [['crab', 18, 'keep'], ['globe', 12, 'keep'], ['lamp', 65, 'keep'], ['cards', 5, 'keep'], ['chocolate', 9, 'eat'], ['flowers', 14, 'give']],
}
const SHELF = [...STOCK.electronics, ...STOCK.gifts].filter(q => q[2] === 'keep').map(q => q[0]), REWARD = 1500

export class Goods {
  constructor(sys) {
    this.sys = sys; this.game = sys.game; this.own = new Set(); this.done = false
    sys.game.save?.register('mallGoods', { get: () => ({ own: [...this.own], done: this.done }), set: (d) => { this.own = new Set((d?.own || []).filter(q => SHELF.includes(q))); this.done = !!d?.done } })
  }
  start() { this.own.clear(); this.done = false; this.off = this.sys.handle('shop', (o) => this.counter(o)) }
  stop() { this.off?.(); this.off = null }
  has(id) { return this.own.has(id) }

  counter({ use, pos }) {
    const g = this.game, k = use.shop, E = g.economy
    if (!STOCK[k] || !E?.menu) return false
    const a = this.sys.uses?.staff(); if (a) this.sys.call(a)
    E.menu.open(() => this.page(k, pos))
    return true
  }

  page(k, pos) {
    const E = this.game.economy
    return {
      title: t('in.shop.' + k), subtitle: t('in.shelf', { n: this.own.size, m: SHELF.length }),
      items: STOCK[k].map(([id, base, fx]) => {
        const price = E.price(base, 'clothes'), mine = this.own.has(id)
        return { icon: k === 'gifts' ? 'star' : 'phone', label: t('in.good.' + id), detail: t(`in.good.${id}.info`), price: mine ? undefined : price, owned: mine, disabled: mine, fn: () => { if (!mine && E.pay(price, 'shop', t('in.good.' + id))) this.got(id, fx, pos) } }
      }),
    }
  }

  got(id, fx, pos) {
    const g = this.game, U = this.sys.uses
    g.audio?.play('till', { pos })
    if (fx === 'eat') { g.economy.menu.close(); if (g.economy.bag?.keep('in.good.' + id, 20, 'bite')) return; /* ui: kept when not hungry */ return void this.sys.later(0.4, () => U?.feed(20, 'bite')) }
    if (fx === 'give') { g.economy.menu.close(); return this.give() }
    if (fx !== 'keep') return
    this.own.add(id)
    if (!this.done && SHELF.every(q => this.own.has(q))) { this.done = true; g.addCash(REWARD, true); g.ui.hud.banner(t('in.shelf.full'), t('in.shelf.prize', { n: REWARD }), 'mission') }
  }

  // flowers go to whoever is closest
  give() {
    const g = this.game, me = g.player
    let best = null, bd = 6
    for (const n of g.npcs.list) if (n.alive && !n.cop && Math.abs(n.pos.y - me.pos.y) < 2) { const d = n.pos.distanceTo(me.pos); if (d < bd) { bd = d; best = n } }
    if (!best) return
    this.sys.uses?.act('wave', 1.6)
    this.sys.later(1, () => { if (best.alive) { if (g.isHost) best.gaze = me; this.sys.say(best, 'in.say.flowers.' + Math.floor(Math.random() * 3)) } })
  }

  // the scanner chatters: key under in.scan.*
  scan(key, o) { if (this.has('scanner')) { this.game.audio?.play('radio', { volume: 0.3 }); this.game.ui.hud.notify(t('in.scan.' + key, o), 'info') } }
}
