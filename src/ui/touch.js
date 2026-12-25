import { h, clamp, tx } from './dom.js'
import { icon } from './icons.js'

const isTouch = () => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches

export class TouchControls {
  constructor(ui) {
    this.ui = ui
    this.state = { moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, fire: false, aim: false, jump: false, sprint: false, crouch: false }
    this._pressed = new Set()
    this._ctx = { onFoot: true, inVehicle: false, canEnter: false, canInteract: false, phone: false }
    this._look = new Map()
    this._stick = null
    this._gas = false
    this._brake = false

    this.knob = h('i')
    this.base = h('div.stick', null, h('u', null, icon('sprint')), this.knob)

    const mk = (cls, ic, key) => h('button.tb.' + cls, { type: 'button', aria: 'touch.' + key, tabindex: -1 }, icon(ic))
    const fire = this._hold(mk('fire', 'fire', 'fire'), (v) => { this.state.fire = v }, true)
    const aim = this.aimBtn = this._tap(mk('aimb', 'aim', 'aim'), () => this._toggle('aim', this.aimBtn))
    const crouch = this.crouchBtn = this._tap(mk('crouch', 'crouch', 'crouch'), () => this._toggle('crouch', this.crouchBtn))
    const jump = this._hold(mk('jump', 'jump', 'jump'), (v) => { this.state.jump = v })
    const reload = this._shot(mk('reload', 'reload', 'reload'), 'reload')
    const swap = this._shot(mk('swap', 'swap', 'nextWeapon'), 'nextWeapon')
    const gas = this._hold(mk('gas', 'gas', 'accelerate'), (v) => { this._gas = v; this._pedals() })
    const brake = this._hold(mk('brake', 'brake', 'brake'), (v) => { this._brake = v; this._pedals() })
    const hand = this._hold(mk('handbrake', 'handbrake', 'handbrake'), (v) => { this.state.jump = v })
    const horn = this._shot(mk('horn', 'horn', 'horn'), 'horn')
    this.enterLabel = h('span', { t: 'touch.enter' })
    this.enterBtn = this._shot(h('button.tb.pill', { type: 'button', tabindex: -1 }, icon('door'), this.enterLabel), 'enterExit')
    this.useBtn = this._shot(h('button.tb.pill.use', { type: 'button', tabindex: -1 }, icon('hand'), h('span', { t: 'touch.interact' })), 'interact')
    const pause = this._shot(mk('tpause', 'pause', 'pause'), 'pause')
    const map = this._shot(h('button.tmap', { type: 'button', aria: 'touch.map', tabindex: -1 }), 'map')
    this.chatBtn = this._tap(mk('tchat', 'chat', 'chat'), () => ui.hud.openChat())

    this.phoneBtn = this._shot(mk('tphone', 'brick', 'phone'), 'phone')

    this.scoreBtn = this._tap(h('button.tscore', { type: 'button', aria: 'score.title', tabindex: -1 }), () => ui.scoreboard.show())

    this.el = h('div.touch', { hidden: true }, this.base,
      h('div.tfoot', null, aim, crouch, jump, reload, swap),
      h('div.tcar', null, gas, brake, hand, horn),
      fire, h('div.pills', null, this.useBtn, this.enterBtn), map, this.scoreBtn, this.chatBtn, this.phoneBtn, pause)
    this.rotateEl = h('div.rotate', { hidden: true }, h('div', null, icon('phone')), h('h2', { t: 'touch.rotate' }), h('p', { t: 'touch.rotateHint' }))

    this.el.addEventListener('pointerdown', (e) => this._down(e))
    this.el.addEventListener('pointermove', (e) => this._move(e))
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) this.el.addEventListener(n, (e) => this._up(e))

    this.active = isTouch()
    window.addEventListener('touchstart', () => this.setActive(true), { passive: true })
    window.addEventListener('keydown', (e) => {
      if (this.active && !isTouch() && /^(Key[WASD]|Arrow)/.test(e.code) && !(e.target instanceof HTMLInputElement)) this.setActive(false)
    })
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.refresh())
    window.addEventListener('blur', () => this._reset())
    this.setContext(this._ctx, true)
    queueMicrotask(() => this.refresh())
  }

  setActive(v) {
    if (this.active === v) return
    this.active = v
    this.refresh()
  }

  setContext(c, force) {
    const p = this._ctx
    const n = { onFoot: !!c.onFoot, inVehicle: !!c.inVehicle, canEnter: !!c.canEnter, canInteract: !!c.canInteract, phone: !!c.phone }
    if (!force && n.onFoot === p.onFoot && n.inVehicle === p.inVehicle && n.canEnter === p.canEnter && n.canInteract === p.canInteract && n.phone === p.phone) return
    if (n.inVehicle !== p.inVehicle) this._reset()
    this._ctx = n
    this.el.classList.toggle('nv-invehicle', n.inVehicle)
    this.enterBtn.hidden = !(n.canEnter || n.inVehicle)
    this.useBtn.hidden = !n.canInteract
    this.phoneBtn.hidden = !n.phone
    tx(this.enterLabel, n.inVehicle ? 'touch.exit' : 'touch.enter')
  }

  consume() {
    const s = this.state
    const out = { lookDX: s.lookDX, lookDY: s.lookDY, pressed: this._pressed }
    s.lookDX = 0
    s.lookDY = 0
    if (this._pressed.size) this._pressed = new Set()
    return out
  }

  refresh() {
    const ui = this.ui
    ui.root.classList.toggle('nv-touchmode', this.active)
    ui.hud.setTouch(this.active)
    const portrait = matchMedia('(orientation: portrait)').matches
    this.rotateEl.hidden = !(this.active && portrait)
    const d = ui._death
    const on = this.active && ui.screen === 'game' && !ui.bigMap?.isOpen && !ui.menuPanel.isOpen && !ui.phone.isOpen && !ui.hud.cinema && !ui.hud.dark && !(d?.visible && !d.spectating)
    this.el.classList.toggle('nv-spectate', !!d?.spectating)
    this.chatBtn.hidden = this.scoreBtn.hidden = !ui.lobby
    if (this.el.hidden === !on) return
    this.el.hidden = !on
    if (!on) this._reset()
  }

  // Needs a user gesture; browsers without support simply keep the rotate hint.
  async requestLandscape() {
    if (!this.active) return
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      await screen.orientation.lock('landscape')
    } catch { /* unsupported or refused */ }
  }

  _reset() {
    const s = this.state
    s.moveX = s.moveY = s.lookDX = s.lookDY = 0
    s.fire = s.aim = s.jump = s.sprint = s.crouch = false
    this._gas = this._brake = false
    this._stick = null
    this._look.clear()
    this._pressed.clear()
    this.base.classList.remove('nv-on', 'nv-run')
    this.base.style.left = this.base.style.top = ''
    this.knob.style.transform = ''
    for (const b of this.el.querySelectorAll('.nv-tb.nv-on')) b.classList.remove('nv-on')
  }

  _toggle(k, btn) {
    this.state[k] = !this.state[k]
    btn.classList.toggle('nv-on', this.state[k])
  }

  _pedals() {
    this.state.moveY = (this._gas ? 1 : 0) - (this._brake ? 1 : 0)
  }

  _hold(btn, fn, drag) {
    const ids = new Set()
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      ids.add(e.pointerId)
      if (drag) this._look.set(e.pointerId, { x: e.clientX, y: e.clientY })
      btn.classList.add('nv-on')
      fn(true)
    })
    const end = (e) => {
      if (!ids.delete(e.pointerId) || ids.size) return
      btn.classList.remove('nv-on')
      fn(false)
    }
    btn.addEventListener('pointerup', end)
    btn.addEventListener('pointercancel', end)
    btn.addEventListener('lostpointercapture', end)
    return btn
  }

  _tap(btn, fn) {
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      e.preventDefault()
      fn()
    })
    return btn
  }

  _shot(btn, name) {
    return this._tap(btn, () => {
      this._pressed.add(name)
      btn.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], 180)
    })
  }

  _down(e) {
    e.preventDefault()
    this.el.setPointerCapture(e.pointerId)
    const box = this.el.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    if (x < box.width * 0.42 && !this._stick && !this.el.classList.contains('nv-spectate')) {
      const r = this.base.offsetWidth / 2
      const cx = clamp(x, r + 6, box.width)
      const cy = clamp(y, r + 6, box.height - r - 6)
      this._stick = { id: e.pointerId, x: cx, y: cy, r }
      this.base.style.left = cx + 'px'
      this.base.style.top = cy + 'px'
      this.base.classList.add('nv-on')
      this._stickMove(x, y)
    } else this._look.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  _move(e) {
    if (this._stick?.id === e.pointerId) {
      const box = this.el.getBoundingClientRect()
      this._stickMove(e.clientX - box.left, e.clientY - box.top)
      return
    }
    const l = this._look.get(e.pointerId)
    if (!l) return
    this.state.lookDX += e.clientX - l.x
    this.state.lookDY += e.clientY - l.y
    l.x = e.clientX
    l.y = e.clientY
  }

  _stickMove(x, y) {
    const st = this._stick
    const s = this.state
    const car = this._ctx.inVehicle
    let dx = (x - st.x) / st.r
    let dy = car ? 0 : (y - st.y) / st.r
    const d = Math.hypot(dx, dy)
    const run = !car && d > 1.35 && dy < 0
    if (d > 1) { dx /= d; dy /= d }
    const m = Math.min(1, d)
    const eased = m < 0.12 ? 0 : (m - 0.12) / 0.88 / m
    s.moveX = dx * eased
    if (!car) s.moveY = -dy * eased
    if (s.sprint !== run) {
      s.sprint = run
      this.base.classList.toggle('nv-run', run)
    }
    this.knob.style.transform = `translate(${(dx * st.r).toFixed(1)}px,${(dy * st.r).toFixed(1)}px)`
  }

  _up(e) {
    this._look.delete(e.pointerId)
    if (this._stick?.id !== e.pointerId) return
    this._stick = null
    const s = this.state
    s.moveX = 0
    if (!this._ctx.inVehicle) s.moveY = 0
    s.sprint = false
    this.base.classList.remove('nv-on', 'nv-run')
    this.base.style.left = this.base.style.top = ''
    this.knob.style.transform = ''
  }
}
