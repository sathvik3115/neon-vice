// The editor behind the character screen: one row per slot of chars/custom.js, grouped in tabs. Up and down pick a row,
// left and right change it, Q and E change the group. The result is a character code, kept in the settings per character.
import { h, btn, clear, reveal } from '../dom.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { GROUPS, SLOTS, current, decode, encode, shows } from '../../chars/custom.js'
import { characterLook } from '../../chars/presets.js'
import { optionName, slotName } from '../../chars/customStrings.js'
import { lookFor } from '../../systems/economy/outfits.js'

const CLOSE = new Set(['face', 'hair', 'extras'])
const hex = (n) => '#' + n.toString(16).padStart(6, '0')

export class Customiser {
  constructor(ui) {
    this.ui = ui
    this.group = GROUPS[0]
    this.sel = 0
    this.rows = []
    this.tabs = GROUPS.map((g) => h('button.cutab', { type: 'button', role: 'tab', on: { click: () => this.tab(g) } }, h('span', { t: 'cu.g.' + g })))
    this.list = h('div.culist', { role: 'group' })
    this.el = h('section.cuedit', { hidden: true, 'aria-label': t('char.custom') },
      h('div.cutabs', { role: 'tablist' }, this.tabs), this.list,
      h('div.cufoot', null, btn('ghost', 'char.random', () => this.random()), btn('ghost', 'char.reset', () => this.reset())))
  }

  get isOpen() { return !this.el.hidden }
  open() { this.el.hidden = false; this.render() }
  close() { this.el.hidden = true; this.ui.stage.look(this.ui.character); this.ui.stage.view('body') }

  get id() { return this.ui.characterId }
  slots(g = this.group) { const l = characterLook(this.id); return SLOTS.filter((s) => s.group === g && shows(l, s.id)) } // people: only what the model can show
  groups() { return GROUPS.filter((g) => this.slots(g).length) }

  // the choices of a slot: null first when the character's own is not on the list
  choices(s) {
    const own = current(characterLook(this.id), {}, s.id), ids = s.options.map((o) => o.id)
    return { own, ids: own === null ? [null, ...ids] : ids }
  }
  value(s) { const c = this.ui.character; return current(characterLook(c), decode(c), s.id) }

  set(s, id) {
    const picks = decode(this.ui.character)
    if (id === this.choices(s).own) delete picks[s.id]; else picks[s.id] = id
    this.ui.keepLook(encode(this.id, picks))
  }

  tab(g) { this.group = g; this.sel = 0; this.render() }
  stepTab(d) { const l = this.groups(); this.tab(l[(l.indexOf(this.group) + d + l.length) % l.length]) }

  move(dx, dy) {
    const l = this.slots()
    if (dy) { this.sel = (this.sel + dy + l.length) % l.length; this._mark() } else if (dx) this.step(l[this.sel], dx)
  }
  step(s, d) {
    const { ids } = this.choices(s), i = Math.max(0, ids.indexOf(decode(this.ui.character)[s.id] ?? this.choices(s).own)), n = ids.length
    this.set(s, ids[s.range ? Math.max(0, Math.min(n - 1, i + d)) : (i + d + n) % n])
  }

  reset() { this.ui.keepLook(this.id) }
  random() {
    const picks = decode(this.ui.character), R = Math.random
    for (const s of this.slots()) {
      if (this.group === 'extras' || this.group === 'ink' ? R() < 0.55 && s.options[0].id === 'none' : false) { picks[s.id] = 'none'; continue }
      picks[s.id] = s.options[Math.floor(R() * s.options.length)].id
    }
    if (picks.mask && R() < 0.8) picks.mask = 'none'
    this.ui.keepLook(encode(this.id, picks))
  }

  changed() { if (this.isOpen) this.render() }
  // tattoos are shown on a body in swimwear, or most of them would be under the clothes
  _dress() { const c = this.ui.character; this.ui.stage.look(this.group === 'ink' ? lookFor(characterLook(c), { o: 'swim' }) : c) }

  render() {
    if (!this.slots().length) { this.group = GROUPS[0]; this.sel = 0 }
    this.sel = Math.min(this.sel, this.slots().length - 1)
    this.tabs.forEach((b, i) => { b.hidden = !this.slots(GROUPS[i]).length; b.classList.toggle('nv-on', GROUPS[i] === this.group); b.setAttribute('aria-selected', String(GROUPS[i] === this.group)) })
    const l = this.slots(), top = this.list.scrollTop
    clear(this.list)
    this.rows = l.map((s, i) => {
      const v = this.value(s), name = optionName(s, v), at = () => { this.sel = i; this._mark() }
      const arrow = (d) => h('button.cuarrow' + (d > 0 ? '.cunext' : ''), { type: 'button', tabindex: -1, 'aria-label': `${slotName(s)}: ${t(d < 0 ? 'char.less' : 'char.more')}`, on: { click: () => { at(); this.step(s, d) } } }, icon('back'))
      const row = h('div.curow', { tabindex: -1, role: 'group', 'aria-label': `${slotName(s)}: ${name}`, on: { pointerdown: at } },
        h('span.cuname', null, slotName(s)), arrow(-1), h('b.cuval', { 'aria-live': 'polite' }, name), arrow(1))
      if (s.swatch) {
        row.classList.add('nv-cuwide')
        row.append(h('div.cusw', null, s.options.map((o) => { const c = Object.values(o.look).find((q) => typeof q === 'number'); return h('button.cudot' + (o.id === v ? '.on' : ''), { type: 'button', tabindex: -1, 'aria-label': optionName(s, o.id), style: c === undefined ? null : `--c:${hex(c)}`, on: { click: () => { at(); this.set(s, o.id) } } }) })))
      } else if (s.range) row.append(h('i.cubar', { style: `--k:${s.options.findIndex((o) => o.id === v) / (s.options.length - 1)}` }))
      return row
    })
    this.list.append(...this.rows)
    this.list.scrollTop = top
    this._mark()
    this._dress()
    this.ui.stage.view(CLOSE.has(this.group) ? 'head' : 'body')
  }
  _mark() {
    this.rows.forEach((r, i) => r.classList.toggle('nv-on', i === this.sel))
    this.rows[this.sel]?.focus({ preventScroll: true })
    reveal(this.rows[this.sel], this.list)
  }
}
