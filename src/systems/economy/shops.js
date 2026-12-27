// What stands on the counters: guns, meals, clothes. Sold through interiors.handle('shop'), so every place keeps its own staff.
import { t } from '../../ui/i18n.js'
import { WEAPONS, WEAPON_ORDER } from '../../game/Weapons.js'
import { OUTFITS, HATS, GLASSES, HAT_COLOURS } from './outfits.js'
import { current, decode, slot } from '../../chars/custom.js'
import { optionName, slotName } from '../../chars/customStrings.js'
import { HAPPY, hash } from './prices.js'

const HEAVY = new Set(['rifle', 'sniper', 'minigun', 'rocket', 'flamethrower'])
// id, price, health, sound, hours it is served (from, to)
const MENU = {
  food: [['burger', 8, 45, 'bite', 10, 5], ['pancakes', 6, 35, 'bite', 5, 12], ['steak', 19, 80, 'bite', 17, 24], ['pie', 5, 25, 'bite'], ['coffee', 2, 12, 'gulp'], ['cola', 2, 12, 'gulp']],
  drink: [['espresso', 2, 10, 'gulp', 6, 18], ['beer', 4, 10, 'gulp', 11, 5], ['daiquiri', 7, 15, 'gulp', 16, 5], ['champagne', 45, 40, 'gulp', 20, 5], ['cola', 2, 12, 'gulp'], ['nuts', 3, 15, 'bite']],
  grocery: [['sandwich', 4, 25, 'bite'], ['fruit', 2, 15, 'bite'], ['milk', 2, 12, 'gulp'], ['energy', 5, 30, 'gulp'], ['firstaid', 30, 100, 'repair']],
  gym: [['shake', 5, 25, 'gulp'], ['cola', 2, 12, 'gulp']],
}
const KIND = { food: 'food', drink: 'drink', grocery: 'food', gym: 'food' }
const served = (h, a, b) => a === undefined || (a < b ? h >= a && h < b : h >= a || h < b)
const pretty = (id) => id.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
export const gunName = (id) => { const k = 'eco.gun.' + id, s = t(k); return s === k ? pretty(id) : s }

export class Shops {
  constructor(eco) { this.eco = eco; this.game = eco.game }

  start() {
    const I = this.game.interiors
    this.offs = [
      I.handle('shop', (o) => this.counter(o)),
      I.handle('wardrobe', (o) => this.wardrobe(o)),
      I.handle('sleep', (o) => this.bed(o)),
      I.handle('atm', (o) => this.eco.bank.atm(o)),
    ]
  }
  stop() { for (const f of this.offs || []) f(); this.offs = null }

  counter({ id, type, use, pos }) {
    const g = this.game, k = use.shop, U = g.interiors.uses
    if (this.eco.closed(id)) { g.ui.hud.notify(t('eco.shut.inside'), 'warn'); return true }
    const a = U?.staff()
    if (a) g.interiors.call(a)
    if (k === 'garage') this.eco.garage.open(id)
    else if (k === 'bank') this.eco.bank.counter(pos)
    else if (k === 'ammo') this.eco.menu.open(() => this.guns(pos))
    else if (k === 'clothes') this.eco.menu.open(() => this.clothes(true))
    else if (MENU[k]) this.eco.menu.open(() => this.meals(k, type, pos))
    else return false
    return true
  }

  // ---- food and drink ---------------------------------------------------------------------------------------------
  meals(k, type, pos) {
    const g = this.game, h = g.sky.hour, happy = KIND[k] === 'drink' && served(h, ...HAPPY)
    return {
      title: t('in.shop.' + k), subtitle: happy ? t('eco.shop.happy') : this.eco.mood(KIND[k]),
      items: MENU[k].filter((m) => served(h, m[4], m[5])).map(([id, base, hp, sound]) => {
        const price = this.eco.price(base, KIND[k])
        return { icon: hp >= 100 ? 'heart' : 'food', label: t('eco.item.' + id), detail: t('eco.shop.health', { n: hp }), price, fn: () => { if (!this.eco.pay(price, 'shop', t('eco.item.' + id))) return; this.eco.menu.close(); g.audio?.play('till', { pos }); if (this.eco.bag?.keep('eco.item.' + id, hp, sound)) return; /* ui: kept when not hungry */ g.interiors.later(0.4, () => g.interiors.uses?.feed(hp, sound)) } }
      }),
    }
  }

  // ---- guns -------------------------------------------------------------------------------------------------------
  gunPrice(id) { const w = WEAPONS[id]; return w.price ?? Math.round(120 + (w.dmg || 20) * (w.pellets || 1) / Math.max(0.05, w.rate || 0.5) * 4) }
  // heavy guns are not on the shelf every day
  stocked(id) { const p = this.game.interiors.current; return !HEAVY.has(id) || hash(id + (p?.id || '') + this.eco.day) > 0.35 }

  guns(pos) {
    const g = this.game, inv = g.local.inv, items = [], ring = () => g.audio?.play('till', { pos })
    const armour = this.eco.price(200, 'guns')
    items.push({ icon: 'armor', label: t('eco.gun.armour'), detail: t('eco.gun.armourInfo'), owned: g.player.armor >= 100, price: g.player.armor >= 100 ? undefined : armour, fn: () => { if (g.player.armor < 100 && this.eco.pay(armour, 'armour')) { g.player.armor = 100; ring() } } })
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id]
      if (id === 'fist' || !w || w.find) continue
      const base = this.gunPrice(id), have = inv.has ? inv.has(id) : !!inv.items[id]
      if (have && !w.melee) {
        const n = w.ammo || w.clip || 1, price = this.eco.price(w.ammoPrice ?? Math.max(8, base * 0.12), 'guns'), top = w.thrown && inv.items[id].clip >= w.clip
        items.push({ icon: id, label: t('eco.gun.ammo', { name: gunName(id) }), detail: t('eco.gun.ammoInfo', { n, have: (inv.items[id].clip || 0) + (inv.items[id].reserve || 0) }), price: top ? undefined : price, disabled: top, fn: () => { if (this.eco.pay(price, 'ammo', gunName(id))) { inv.give(id, n); g.audio?.play('reload', { pos }); ring() } } })
      } else if (have) items.push({ icon: id, label: gunName(id), owned: true })
      else {
        const price = this.eco.price(base, 'guns'), here = this.stocked(id)
        items.push({ icon: id, label: gunName(id), detail: here ? t(w.melee ? 'eco.gun.melee' : w.thrown ? 'eco.gun.thrown' : 'eco.gun.info', { dmg: w.dmg * (w.pellets || 1), clip: w.clip, n: w.ammo }) : t('eco.gun.none'), price: here ? price : undefined, disabled: !here, fn: () => { if (this.eco.pay(price, 'gun', gunName(id))) { inv.give(id); inv.select(id); g.audio?.play('reload', { pos }); ring() } } })
      }
    }
    return { title: t('in.shop.ammo'), subtitle: this.eco.mood('guns'), items }
  }

  // ---- clothes ----------------------------------------------------------------------------------------------------
  clothes(shop) {
    const w = this.eco.wear, W = this.eco.wardrobe, M = this.eco.menu
    const items = [{ icon: 'person', label: t('eco.wear.own'), detail: t('eco.wear.ownInfo'), owned: !w.o, fn: () => this.eco.dress({}) }]
    for (const o of OUTFITS) {
      const mine = W.has(o.id), price = this.eco.price(o.price, 'clothes')
      if (!mine && !shop) continue
      items.push({ icon: 'clothes', label: t('eco.wear.' + o.id), detail: w.o === o.id ? t('eco.wear.on') : t('eco.wear.colours', { n: o.colours.length }), price: mine ? undefined : price, owned: mine && w.o === o.id, fn: () => {
        if (!mine) { if (!this.eco.pay(price, 'clothes', t('eco.wear.' + o.id))) return; W.add(o.id); this.game.audio?.play('till') }
        if (w.o !== o.id) this.eco.dress({ ...this.eco.wear, o: o.id, c: 0 })
        M.push(() => this.colours(o))
      } })
    }
    items.push({ icon: 'clothes', label: t('eco.wear.hats'), detail: t('eco.wear.hatsInfo'), fn: () => M.push(() => this.extras('h', HATS, shop)) })
    items.push({ icon: 'clothes', label: t('eco.wear.glasses'), detail: t('eco.wear.glassesInfo'), fn: () => M.push(() => this.extras('g', GLASSES, shop)) })
    for (const id of ['neck', 'ears', 'wrists', 'metal', 'mask']) items.push({ icon: 'clothes', label: slotName(slot(id)), detail: optionName(slot(id), this.has(id)), fn: () => M.push(() => this.styles(id, shop, true)) })
    return { title: t(shop ? 'in.shop.clothes' : 'eco.wear.title'), subtitle: shop ? this.eco.mood('clothes') : '', items }
  }
  colours(o) {
    const w = this.eco.wear
    return { title: t('eco.wear.' + o.id), subtitle: t('eco.wear.pick'), columns: 2, items: o.colours.map(([name], c) => ({ icon: 'paint', label: t('eco.col.' + name), owned: w.o === o.id && w.c === c, fn: () => this.eco.dress({ ...this.eco.wear, o: o.id, c }) })) }
  }
  // what the player has in a slot of chars/custom.js, with the clothes of the moment on
  has(id) { const g = this.game; return current(g.player.look, decode(g.character), id) }
  // one slot of the character itself. keep: what was bought once stays in the wardrobe and is free to change into
  styles(id, shop, keep) {
    const s = slot(id), now = this.has(id), W = this.eco.wardrobe, kind = keep ? 'clothes' : 'style'
    return {
      title: slotName(s), subtitle: shop ? this.eco.mood('clothes') : '', columns: 2,
      items: s.options.filter((o) => shop || o.id === 'none' || o.id === now || W.has(`${id}:${o.id}`)).map((o) => {
        const key = `${id}:${o.id}`, mine = o.id === now, price = this.eco.price(s.price, 'clothes'), free = mine || (keep && (o.id === 'none' || W.has(key))), name = optionName(s, o.id)
        return { icon: keep ? 'clothes' : s.shop, label: name, owned: mine, price: free ? undefined : price, fn: () => {
          if (o.id === this.has(id)) return
          if (!free && !this.eco.pay(price, kind, name)) return
          if (keep) { if (now && now !== 'none') W.add(`${id}:${now}`); W.add(key) }
          if (!free) this.game.audio?.play('till')
          this.eco.restyle(id, o.id)
        } }
      }),
    }
  }

  extras(k, list, shop) {
    const w = this.eco.wear, W = this.eco.wardrobe, dyed = k === 'h' && w.h && w.h !== 'none'
    return {
      title: t(k === 'h' ? 'eco.wear.hats' : 'eco.wear.glasses'), columns: 2,
      items: (dyed ? [{ icon: 'paint', label: t('eco.wear.hatColour'), detail: w.k === null ? '' : t('cu.hatColour.' + HAT_COLOURS[w.k][0]), fn: () => this.eco.menu.push(() => this.hatColours()) }] : []).concat(list.filter((o) => shop || !o.price || W.has(k + o.id)).map((o) => {
        const mine = !o.price || W.has(k + o.id), price = this.eco.price(o.price, 'clothes')
        return { icon: 'clothes', label: t(`eco.wear.${k}.${o.id}`), owned: mine && w[k] === o.id, price: mine ? undefined : price, fn: () => { if (!mine) { if (!this.eco.pay(price, 'clothes', t(`eco.wear.${k}.${o.id}`))) return; W.add(k + o.id) } this.eco.dress({ ...this.eco.wear, [k]: o.id }) } }
      })),
    }
  }
  hatColours() {
    return { title: t('eco.wear.hatColour'), columns: 2, items: HAT_COLOURS.map(([id], k) => ({ icon: 'paint', label: t('cu.hatColour.' + id), owned: this.eco.wear.k === k, fn: () => this.eco.dress({ ...this.eco.wear, k }) })) }
  }

  // ---- barber and tattoo parlour ----------------------------------------------------------------------------------
  parlour(kind, name) {
    const M = this.eco.menu, ids = kind === 'barber' ? ['hair', 'hairColour', 'beard'] : ['inkArms', 'inkStyle', 'inkBody', 'inkNeck', 'inkLegs', 'inkColour']
    return {
      title: name, subtitle: this.eco.mood('clothes'),
      items: ids.map((id) => ({ icon: kind, label: slotName(slot(id)), detail: optionName(slot(id), this.has(id)), disabled: id === 'inkStyle' && !['left', 'right', 'both'].includes(this.has('inkArms')), fn: () => M.push(() => this.styles(id, true, false)) })),
    }
  }

  // ---- safehouses and hotels --------------------------------------------------------------------------------------
  locked(id, type) {
    if (type !== 'safehouse' || this.eco.owns(id) || !this.eco.property.get(id)) return false
    this.game.ui.hud.notify(t('eco.prop.first', { n: this.eco.property.get(id).price }), 'warn')
    return true
  }
  wardrobe({ id, type }) {
    if (this.locked(id, type)) return true
    this.game.audio?.play('doorSlide', { volume: 0.5 })
    this.eco.menu.open(() => this.clothes(false))
    return true
  }
  bed({ id, type }) {
    if (this.locked(id, type)) return true
    if (type !== 'hotel') return false
    if (this.eco.owns(id) || this.room === id + this.eco.day) return false
    const n = this.eco.price(45, 'hotel')
    if (this.game.local.cash < n) { this.game.ui.hud.notify(t('eco.shop.poor', { n }), 'warn'); return true }
    this.eco.pay(n, 'room'); this.room = id + this.eco.day
    return false
  }
}
