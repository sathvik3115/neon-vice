// What the player carries: weapons and ammunition, food and drink, keys, and things found or bought. It only shows what the
// weapons, economy, malls, vendors and story keep; using or dropping goes through them. Key I, the phone, or a touch button.
import { h, clear, reveal } from './dom.js'
import { addStrings, hasKey, t } from './i18n.js'
import { icon, itemIcon } from './icons.js'

const S = {
  'bag.title': ['Inventory', 'Inventaris'], 'bag.weapons': ['Weapons', 'Wapens'], 'bag.food': ['Food', 'Eten'], 'bag.keys': ['Keys', 'Sleutels'], 'bag.things': ['Things', 'Spullen'],
  'bag.use': ['Use', 'Gebruik'], 'bag.drop': ['Drop', 'Laat vallen'], 'bag.tabs': ['Switch page', 'Ander tabblad'],
  'bag.take': ['Take in hand', 'In de hand nemen'], 'bag.away': ['Put away', 'Wegstoppen'], 'bag.eat': ['Eat', 'Opeten'], 'bag.drink': ['Drink', 'Opdrinken'], 'bag.heal': ['Patch up', 'Verbinden'], 'bag.way': ['Show the way', 'Wijs de weg'], 'bag.look': ['Look', 'Bekijken'],
  'bag.ammo': ['{clip} loaded, {spare} spare', '{clip} geladen, {spare} reserve'], 'bag.pieces': ['{n} pieces', '{n} stuks'], 'bag.melee': ['Needs no ammunition', 'Heeft geen munitie nodig'], 'bag.hand': ['In your hand', 'In je hand'],
  'bag.hp': ['+{n} health', '+{n} gezondheid'], 'bag.kept': ['{name} kept for later', '{name} bewaard voor later'], 'bag.full': ['You are not hungry', 'Je hebt geen honger'],
  'bag.gift': ['Greet somebody to give it away', 'Groet iemand om het weg te geven'], 'bag.map': ['Stands stay on your map for {n} min', 'Kramen staan nog {n} min op je kaart'],
  'bag.home': ['Property in {zone}', 'Pand in {zone}'], 'bag.car': ['Car key. {st}', 'Autosleutel. {st}'], 'bag.found': ['Found in a tin box', 'Gevonden in een blikken doos'], 'bag.clue': ['Shows where the next box is', 'Toont waar de volgende doos ligt'],
  'bag.shelf': ['Stands on the shelf at home', 'Staat thuis op de plank'], 'bag.packages': ['Hidden packages', 'Verborgen pakketjes'], 'bag.packagesn': ['{n} of {of} found', '{n} van {of} gevonden'],
  'bag.nodrop': ['You cannot drop this', 'Dit kun je niet laten vallen'], 'bag.dropped': ['{name} dropped', '{name} laten vallen'], 'bag.incar': ['Not from a vehicle', 'Niet vanuit een voertuig'], 'bag.nouse': ['Nothing to do with this', 'Hier kun je niets mee doen'],
  'bag.none.weapons': ['Nothing but your fists', 'Alleen je vuisten'], 'bag.none.food': ['Nothing to eat. Food you buy with full health is kept here.', 'Niets te eten. Eten dat je met volle gezondheid koopt, wordt hier bewaard.'],
  'bag.none.keys': ['No keys yet. Buy a home or a car.', 'Nog geen sleutels. Koop een huis of een auto.'], 'bag.none.things': ['Nothing found yet', 'Nog niets gevonden'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[i]])))

const TABS = [['weapons', 'ammo'], ['food', 'food'], ['keys', 'key'], ['things', 'photo']]
const PACKAGES = 60

export class Inventory {
  constructor(ui) {
    this.ui = ui
    this.isOpen = false
    this.tab = 'weapons'
    this.sel = 0
    this.items = []
    this.rows = []
    this.tabs = {}
    this.list = h('div.mplist', { role: 'listbox' })
    this.note = h('p.mpnote', { 'aria-live': 'polite' })
    this.useText = h('span')
    this.useBtn = h('button.btn.primary.bgbtn', { type: 'button', on: { click: () => this._use() } }, h('kbd', { t: 'controls.key.enter' }), this.useText)
    this.dropBtn = h('button.btn.bgbtn', { type: 'button', on: { click: () => this._drop() } }, h('kbd', null, 'X'), h('span', { t: 'bag.drop' }))
    this.el = h('div.mpanel.bag', { hidden: true, role: 'dialog', aria: 'bag.title', style: '--w:38em;--cols:1' },
      h('header.mphead', null, h('div', null, h('h2.mptitle', { t: 'bag.title' })),
        h('button.iconbtn', { type: 'button', aria: 'common.close', on: { click: () => this.close() } }, icon('close'))),
      h('div.bgtabs', { role: 'tablist' }, TABS.map(([id, ic]) => (this.tabs[id] = h('button.bgtab', { type: 'button', role: 'tab', on: { click: () => this._tab(id) } }, icon(ic), h('span', { t: 'bag.' + id }))))),
      this.list,
      h('footer.bgfoot', null, this.note, h('div.bgacts', null, this.dropBtn, this.useBtn)))
    this.el.addEventListener('mousedown', (e) => e.preventDefault())
    this.layer = {
      el: this.el,
      move: (dx, dy) => { if (dy && this.items.length) this._select((this.sel + dy + this.items.length) % this.items.length); else if (dx) this._step(dx) },
      pick: () => this._use(), back: () => this.close(), tab: (d) => this._step(d),
      key: (code) => { if (code === 'KeyX' || code === 'Delete') this._drop(); else if (code === 'KeyI') this.close() },
      selected: () => this.rows[this.sel],
    }
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyI' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || ui.nav.active) return
      this.open()
    })
  }

  connect(game) {
    this.game = game
    this.ensure()
  }

  ensure() {
    const P = this.game?.phoneApps
    if (this.apps === P || !P) return
    this.apps = P
    P.add({ id: 'bag', icon: 'bag', label: () => t('bag.title'), open: () => { this.ui.phone.close(); this.open() } })
  }

  get allowed() {
    const g = this.game
    const ui = this.ui
    return !!g && g.state === 'playing' && ui.screen === 'game' && ui.link.live && g.player.alive && !g.modal.isOpen && !g.local.frozen && !ui.bigMap.isOpen && !ui.hud.chatOpen && !ui.hud.cinema && !ui.hud.dark && !ui.wheel.isOpen
  }

  open() {
    if (this.isOpen || !this.allowed) return
    this.game.modal.open('bag', { onClose: () => this.close() })
    this.isOpen = true
    this.el.hidden = false
    this.el.classList.remove('nv-in')
    void this.el.offsetWidth
    this.el.classList.add('nv-in')
    this.ui.nav.push(this.layer)
    this._tab(this.tab)
    this.ui.overlayChanged()
    // eating, a stolen car, the clock of the street map: the page follows
    this._t = setInterval(() => this._refresh(), 700)
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    clearInterval(this._t)
    this.el.hidden = true
    if (this.el.contains(document.activeElement)) document.activeElement.blur()
    this.ui.nav.remove(this.layer)
    this.ui.overlayChanged()
    if (this.game?.modal.id === 'bag') this.game.modal.close()
  }

  relang() { if (this.isOpen) { this.sig = ''; this._refresh() } }

  _step(d) {
    const i = TABS.findIndex(([id]) => id === this.tab)
    this._tab(TABS[(i + d + TABS.length) % TABS.length][0])
  }

  _tab(id) {
    this.tab = id
    this.sel = 0
    this.sig = ''
    for (const k in this.tabs) { this.tabs[k].classList.toggle('nv-on', k === id); this.tabs[k].setAttribute('aria-selected', String(k === id)) }
    this._refresh()
    this.list.scrollTop = 0
  }

  // ---- what there is
  weapons() {
    const g = this.game
    const inv = g.local.inv
    return this.ui.link.weapons().filter((w) => w.have && w.id !== 'fist').map((w) => ({
      id: w.id, icon: w.id, name: w.name, on: w.current,
      text: w.kind === 'melee' ? t('bag.melee') : w.kind === 'thrown' ? t('bag.pieces', { n: w.clip }) : t('bag.ammo', { clip: w.clip, spare: w.reserve }),
      verb: w.current ? 'bag.away' : 'bag.take', use: () => (w.current ? inv.select('fist') : this.ui.link.arm(w.id)),
      drop: g.economy?.bag?.dropWeapon ? () => g.economy.bag.dropWeapon(w.id) : null,
    }))
  }

  food() {
    const g = this.game
    const B = g.economy?.bag
    return (B?.list || []).map((i) => ({
      id: i.key, icon: i.sound === 'gulp' ? 'drink' : i.sound === 'repair' ? 'hospital' : 'food', name: t(i.key), count: i.n, text: t('bag.hp', { n: i.hp }),
      verb: i.sound === 'gulp' ? 'bag.drink' : i.sound === 'repair' ? 'bag.heal' : 'bag.eat', use: () => B.use(i.key) || 'bag.full', drop: () => B.drop(i.key),
    }))
  }

  keys() {
    const g = this.game
    const E = g.economy
    const l = []
    const go = (x, z) => () => { g.waypoint = { x, z }; g.ui.hud.notify(t('season.route'), 'info'); this.close() }
    for (const id of E?.property?.own?.keys() || []) {
      const p = E.property.get(id)
      if (p) l.push({ id: 'p' + id, icon: p.type === 'garage' ? 'garage' : 'property', name: p.name, text: t('bag.home', { zone: p.zone || g.nav.zoneAt(p.at[0], p.at[2]) }), verb: 'bag.way', use: go(p.at[0], p.at[2]) })
    }
    for (const c of E?.garage?.cars || []) {
      const v = E.garage.live?.(c)
      const at = v ? [v.pos.x, 0, v.pos.z] : c.at
      l.push({ id: 'c' + (c.id ?? l.length), icon: 'car', name: E.garage.name(c) + (c.plate ? '  ' + c.plate : ''), text: t('bag.car', { st: t('eco.gar.st.' + c.st) }), verb: 'bag.way', use: c.st === 'out' && at ? go(at[0], at[2]) : null })
    }
    return l
  }

  things() {
    const g = this.game
    const l = []
    const V = g.vendors
    if (V?.gift) l.push({ id: 'gift', icon: 'heart', name: t('vend.i.' + V.gift), text: t('bag.gift'), drop: () => { V.gift = null; return true } })
    if (V?.mapT > g.time) l.push({ id: 'map', icon: 'map', name: t('vend.i.map'), text: t('bag.map', { n: Math.max(1, Math.ceil((V.mapT - g.time) / 60)) }), verb: 'bag.look', use: () => { this.close(); this.ui.bigMap.open() } })
    const H = g.story?.hunt
    // the first photograph lies in the phone from the start; box n holds the one after it
    if (H?.open) for (let i = Math.min(H.n, 5); i >= 0; i--) l.push({ id: 'f' + i, icon: 'photo', name: t('story.d.photo', { n: i + 1 }), text: t(i < H.n ? 'bag.found' : 'bag.clue'), verb: 'bag.look', use: () => { this.close(); H.show(i) } })
    for (const id of g.interiors?.goods?.own || []) if (hasKey('in.good.' + id)) l.push({ id: 'g' + id, icon: 'star', name: t('in.good.' + id), text: t('bag.shelf') })
    const n = g.jobs?.progress?.packages?.size
    if (n) l.push({ id: 'packages', icon: 'collectible', name: t('bag.packages'), text: t('bag.packagesn', { n, of: PACKAGES }) })
    return l
  }

  // ---- drawing: only when something changed
  _refresh() {
    if (!this.isOpen) return
    const id = this.items[this.sel]?.id
    const l = this[this.tab]()
    const sig = l.map((i) => [i.id, i.name, i.count, i.text, i.on, !!i.use].join('|')).join('\n') + this.ui.settings.get('lang')
    if (sig === this.sig) { this.items = l; return }
    this.sig = sig
    this.items = l
    clear(this.list)
    this.rows = l.map((it, i) => {
      const row = h('button.mpitem', {
        type: 'button', role: 'option',
        on: { click: () => this._select(i), dblclick: () => this._use(), pointermove: (e) => { if (e.pointerType === 'mouse' && this.sel !== i) this._select(i, false) } },
      }, h('i.mpicon', null, itemIcon(it.icon)), h('span.mptext', null, h('b', null, it.name), h('small', null, it.text)),
      it.on ? h('span.mpown', null, icon('check'), h('span', { t: 'bag.hand' })) : it.count > 1 ? h('b.mpprice', null, '×' + it.count) : null)
      this.list.append(row)
      return row
    })
    if (!l.length) this.list.append(h('p.none', { t: 'bag.none.' + this.tab }))
    const at = l.findIndex((i) => i.id === id)
    this._select(at >= 0 ? at : Math.min(this.sel, Math.max(0, l.length - 1)))
  }

  _select(i, scroll = true) {
    this.rows[this.sel]?.classList.remove('nv-sel')
    if (i !== this.sel) this._say('')
    this.sel = i
    const it = this.items[i]
    this.useBtn.hidden = !it?.use
    this.dropBtn.hidden = !it?.drop
    this.useText.textContent = t(it?.verb || 'bag.use')
    const row = this.rows[i]
    if (!row) return
    row.classList.add('nv-sel')
    row.focus({ preventScroll: true })
    if (scroll) reveal(row, this.list)
  }

  _say(key, vars) { this.note.textContent = key ? t(key, vars) : '' }

  _use() {
    const it = this.items[this.sel]
    if (!it) return
    if (!it.use) return this._say('bag.nouse')
    const r = it.use()
    if (typeof r === 'string') this._say(r)
    this._refresh()
  }

  _drop() {
    const it = this.items[this.sel]
    if (!it) return
    if (!it.drop) return this._say('bag.nodrop')
    if (this.game.player.vehicle && this.tab === 'weapons') return this._say('bag.incar')
    if (it.drop()) { this._refresh(); this._say('bag.dropped', { name: it.name }) }
  }
}
