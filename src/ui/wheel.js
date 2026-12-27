import { h, svg, clear } from './dom.js'
import { weaponIcon, icon } from './icons.js'
import { WHEEL } from './link.js'

const N = WHEEL.length
const STEP = (Math.PI * 2) / N
const HOLD = 190
const OUT = 200
const IN = 84
const DEAD = 26
const at = (r, a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`

// Hold Q (or the weapon button on a touch screen): the weapons lie in a ring, always in the same place. Moving the mouse or
// the finger points at one, letting go takes it. A short press on the same key still takes the next weapon.
export class WeaponWheel {
  constructor(ui) {
    this.ui = ui
    this.isOpen = false
    this.sel = -1
    this.x = this.y = 0
    this.cells = []
    this.name = h('b')
    this.ammo = h('span')
    this.ring = svg(`<svg class="nv-wwring" viewBox="-206 -206 412 412">${WHEEL.map((_, i) => {
      const a = i * STEP - STEP / 2 + 0.018
      const b = i * STEP + STEP / 2 - 0.018
      const c = 0.018 * (OUT / IN - 1)
      return `<path d="M${at(IN, a + c)}L${at(OUT, a)}A${OUT} ${OUT} 0 0 1 ${at(OUT, b)}L${at(IN, b - c)}A${IN} ${IN} 0 0 0 ${at(IN, a + c)}Z"/>`
    }).join('')}</svg>`)
    this.arcs = [...this.ring.children]
    this.icons = h('div.wwicons')
    this.el = h('div.wheel', { hidden: true, role: 'dialog', aria: 'wheel.title' },
      h('div.wwbox', null, this.ring, this.icons, h('div.wwmid', null, this.name, this.ammo)),
      h('p.wwhint', { t: 'wheel.hint' }))

    // Q belongs to the wheel while the game runs: short is the next weapon, long opens the ring.
    window.addEventListener('keydown', (e) => this._key(e), true)
    window.addEventListener('keyup', (e) => {
      if (e.code !== 'KeyQ' || !this.key) return
      this.key = false
      clearTimeout(this._t)
      if (this.isOpen) this.close(true)
      else if (this.ui.link.canArm) this.ui.link.press('nextWeapon')
    }, true)
    const eat = (fn) => (e) => { if (this.isOpen && !this.touching) { e.stopPropagation(); fn(e) } }
    window.addEventListener('mousemove', eat((e) => this._push(e.movementX, e.movementY)), true)
    window.addEventListener('mousedown', eat((e) => { e.preventDefault(); this.close(e.button === 0) }), true)
    window.addEventListener('wheel', eat((e) => this._turn(Math.sign(e.deltaY))), { capture: true, passive: true })
    window.addEventListener('blur', () => { this.key = false; clearTimeout(this._t); this.close(false) })
    // A finger may also open the ring first and tap a weapon after.
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this._point(e.clientX, e.clientY)
      this.close(true)
    })
  }

  get allowed() {
    const ui = this.ui
    return ui.screen === 'game' && !ui.nav.active && !ui.bigMap.isOpen && !ui.hud.chatOpen && !ui.hud.dark && !ui.hud.cinema && !ui._death.visible && ui.link.canArm
  }

  _key(e) {
    if (this.isOpen && e.key === 'Escape') {
      e.stopPropagation()
      e.preventDefault()
      this.close(false)
      return
    }
    if (e.code !== 'KeyQ' || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement || !(this.key || this.allowed)) return
    e.stopPropagation()
    if (e.repeat || this.key) return
    this.key = true
    this._t = setTimeout(() => { if (this.key) this.open() }, HOLD)
  }

  open(touching = false) {
    if (this.isOpen || !this.allowed) return false
    this.list = this.ui.link.ring()
    if (this.list.filter((w) => w.usable).length < 1) return false
    this.isOpen = true
    this.touching = touching
    this.x = this.y = 0
    clear(this.icons)
    this.cells = this.list.map((w, i) => {
      const a = i * STEP
      const r = (IN + OUT) / 2 / 4.12
      const count = w.clip === null ? null : w.kind === 'thrown' ? '×' + w.clip : `${w.clip}/${w.reserve}`
      const el = h('div.wwcell' + (w.usable ? '' : '.none'), { style: `left:${(50 + Math.sin(a) * r).toFixed(2)}%;top:${(50 - Math.cos(a) * r).toFixed(2)}%` },
        weaponIcon(w.id), w.have ? count && h('small', null, count) : icon('lock'))
      this.icons.append(el)
      return el
    })
    this.arcs.forEach((p, i) => p.setAttribute('class', this.list[i].usable ? '' : 'nv-none'))
    this.sel = -1
    this._select(this.list.findIndex((w) => w.current))
    this.el.hidden = false
    this.ui.root.classList.add('nv-wheeling')
    this.ui.link.slow(true)
    this._raf = requestAnimationFrame(() => this._watch())
    return true
  }

  // Death, a cutscene or a panel ends it without a choice.
  _watch() {
    if (!this.isOpen) return
    if (!this.allowed) return this.close(false)
    this._raf = requestAnimationFrame(() => this._watch())
  }

  close(take) {
    if (!this.isOpen) return
    this.isOpen = false
    cancelAnimationFrame(this._raf)
    this.el.hidden = true
    this.ui.root.classList.remove('nv-wheeling')
    this.ui.link.slow(false)
    const w = this.list[this.sel]
    if (take && w?.usable && !w.current) this.ui.link.choose(w.id)
    // the mouse button that chose must not also fire
    const i = this.ui.link.game?.input
    if (i) i.fire = false
  }

  // Relative movement, as the pointer is locked: a short flick is enough.
  _push(dx, dy) {
    this.x += dx
    this.y += dy
    const d = Math.hypot(this.x, this.y)
    if (d > 90) { this.x *= 90 / d; this.y *= 90 / d }
    if (d > DEAD) this._aim(this.x, this.y)
  }

  // A finger on the screen; true when it points at a weapon.
  _point(cx, cy) {
    const r = this.ring.getBoundingClientRect()
    const x = cx - (r.left + r.right) / 2
    const y = cy - (r.top + r.bottom) / 2
    if (Math.hypot(x, y) < (r.width / 412) * IN * 0.6) return false
    this._aim(x, y)
    return true
  }

  over(cx, cy) {
    const r = this.ring.getBoundingClientRect()
    return Math.hypot(cx - (r.left + r.right) / 2, cy - (r.top + r.bottom) / 2) < r.width * 0.56
  }

  _aim(x, y) { this._select(Math.round(Math.atan2(x, -y) / STEP + N) % N) }

  _turn(d) {
    let i = this.sel
    // first through the weapons that share this place
    const w = this.list[i], next = w?.sort[w.sort.indexOf(w) + d]
    if (next) {
      next.sort = w.sort
      this.list[i] = next
      this.cells[i].firstChild.replaceWith(weaponIcon(next.id))
      const small = this.cells[i].querySelector('small')
      if (small && next.clip !== null) small.textContent = next.clip + '/' + next.reserve
      this.sel = -1
      return this._select(i)
    }
    for (let n = 0; n < N; n++) {
      i = (i + d + N) % N
      if (this.list[i].usable) return this._select(i)
    }
  }

  _select(i) {
    if (i === this.sel) return
    const old = this.sel
    this.sel = i
    for (const k of [old, i]) {
      this.arcs[k]?.classList.toggle('nv-on', k === i)
      this.cells[k]?.classList.toggle('nv-on', k === i)
    }
    const w = this.list[i]
    this.name.textContent = !w ? '' : w.sort.length > 1 ? `${w.name} ${w.sort.indexOf(w) + 1}/${w.sort.length}` : w.name
    this.ammo.textContent = !w ? '' : !w.have ? this.ui.text('wheel.none') : !w.usable ? this.ui.text('wheel.car') : w.clip === null ? '' : w.kind === 'thrown' ? '×' + w.clip : w.clip + ' / ' + w.reserve
  }
}
