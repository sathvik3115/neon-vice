import { h, clamp, tx } from './dom.js'
import { icon } from './icons.js'

const USE = { none: ['hand', 'touch.interact'], bell: ['bell', 'touch.ring'], buy: ['vendor', 'touch.buy'], talk: ['chat', 'touch.talk'] }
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
    this._sit = {}

    this.knob = h('i')
    this.base = h('div.stick', null, h('u', null, icon('sprint')), this.knob)

    const mk = (cls, ic, key) => h('button.tb.' + cls, { type: 'button', aria: 'touch.' + key, tabindex: -1 }, icon(ic))
    const fire = this._hold(mk('fire', 'fire', 'fire'), (v) => { this.state.fire = v }, true)
    // With empty hands or a blade the same button guards.
    const aim = this.aimBtn = this._tap(mk('aimb', 'aim', 'aim'), () => this._toggle('aim', this.aimBtn))
    aim.append(icon('guard'))
    const crouch = this.crouchBtn = this._tap(mk('crouch', 'crouch', 'crouch'), () => this._toggle('crouch', this.crouchBtn))
    const jump = this._hold(mk('jump', 'jump', 'jump'), (v) => { this.state.jump = v })
    const reload = this.reloadBtn = this._shot(mk('reload', 'reload', 'reload'), 'reload')
    const swap = this._wheelBtn(mk('swap', 'swap', 'nextWeapon'))
    const gas = this._hold(mk('gas', 'gas', 'accelerate'), (v) => { this._gas = v; this._pedals() })
    const brake = this._hold(mk('brake', 'brake', 'brake'), (v) => { this._brake = v; this._pedals() })
    const hand = this.handBtn = this._hold(mk('handbrake', 'handbrake', 'handbrake'), (v) => { this.state.jump = v })
    const horn = this.hornBtn = this._shot(mk('horn', 'horn', 'horn'), 'horn')
    this.enterLabel = h('span', { t: 'touch.enter' })
    this.enterBtn = this._shot(h('button.tb.pill', { type: 'button', tabindex: -1 }, icon('door'), this.enterLabel), 'enterExit')
    // Some things need the button held: a hot-wire, a fuel pump.
    this.useBtn = this._hold(h('button.tb.pill.use', { type: 'button', tabindex: -1 }, this.useIcon = h('i', null, icon('hand')), this.useLabel = h('span', { t: 'touch.interact' })), (v) => { if (v) this._pressed.add('interact'); ui.link.hold('interact', v) })
    const pause = this._shot(mk('tpause', 'pause', 'pause'), 'pause')
    const map = this._shot(h('button.tmap', { type: 'button', aria: 'touch.map', tabindex: -1 }), 'map')
    this.chatBtn = this._tap(mk('tchat', 'chat', 'chat'), () => ui.hud.openChat())

    this.phoneBtn = this._shot(mk('tphone', 'brick', 'phone'), 'phone')

    this.bagBtn = this._tap(mk('tbag', 'bag', 'bag'), () => ui.bag.open())
    // voice: microphone and speaker, only in a room
    this.micBtn = ui.voice.micButton(mk('tmic', 'mic', 'chat'))
    this.earBtn = ui.voice.hearButton(mk('tear', 'ear', 'chat'), true)
    this.micBtn.append(icon('micOff')); this.earBtn.append(icon('earOff'))
    this.micBtn.hidden = this.earBtn.hidden = true
    // somebody to talk to: a kind word or the other sort at once
    this.greetBtn = this._tap(mk('pill.round', 'wave', 'greet'), () => ui.link.say('greet'))
    this.insultBtn = this._tap(mk('pill.round', 'insult', 'insult'), () => ui.link.say('insult'))

    // ---- buttons that come and go with the situation
    const L = ui.link
    const held = (cls, ic, key, name) => this._hold(mk(cls, ic, key), (v) => L.hold(name, v))
    const more = this.more = {
      throwing: held('tthrow', 'throwing', 'throw', 'lights'),
      cover: this._shot(mk('tcover', 'cover', 'cover'), 'radio'),
      kick: this._shot(mk('tkick', 'kick', 'kick'), 'lookBack'),
      holster: this._shot(mk('tholster', 'holster', 'holster'), 'horn'),
      up: this._hold(mk('tup', 'up', 'climb'), (v) => { this.state.jump = v }),
      down: this._hold(mk('tdown', 'down', 'descend'), (v) => { this.state.crouch = v }),
      lookback: held('tback', 'lookback', 'lookBack', 'lookBack'),
      left: this._tap(mk('tleft', 'left', 'left'), () => L.key('Comma')),
      right: this._tap(mk('tright', 'right', 'right'), () => L.key('Period')),
    }
    this.side = {
      view: this._shot(mk('tside', 'view', 'view'), 'camera'),
      job: this._tap(mk('tside.tjob', 'job', 'job'), () => L.game?.jobs?.toggle()),
      siren: this._shot(mk('tside', 'siren', 'siren'), 'lights'),
      radio: this._dial(mk('tside', 'radio', 'radio')),
    }
    this.sideBox = h('div.tsides', null, Object.values(this.side))

    this.scoreBtn = this._tap(h('button.tscore', { type: 'button', aria: 'score.title', tabindex: -1 }), () => ui.scoreboard.show())

    this.el = h('div.touch', { hidden: true }, this.base,
      h('div.tfoot', null, aim, crouch, jump, reload, swap),
      h('div.tcar', null, gas, brake, hand, horn),
      fire, h('div.pills', null, h('div.says', null, this.greetBtn, this.insultBtn), this.useBtn, this.enterBtn), Object.values(more), this.sideBox, map, this.scoreBtn, this.chatBtn, this.phoneBtn, this.bagBtn, this.micBtn, this.earBtn /* voice: */, pause)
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
    this.setSituation({}, true)
    queueMicrotask(() => this.refresh())
  }

  voice(view) { this.micBtn.hidden = this.earBtn.hidden = !view } // voice:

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
    this.phoneBtn.hidden = this.bagBtn.hidden = !n.phone
    tx(this.enterLabel, n.inVehicle ? 'touch.exit' : 'touch.enter')
  }

  // From Link.situation(): what the player could do right now decides which buttons exist.
  setSituation(s, force) {
    const p = this._sit
    if (!force) {
      let same = true
      for (const k in s) if (s[k] !== p[k]) { same = false; break }
      if (same) for (const k in p) if (!(k in s)) { same = false; break }
      if (same) return
    }
    this._sit = s
    // a held aim must not turn into a guard when the weapon changes
    if (s.hand !== p.hand && this.state.aim) this._toggle('aim', this.aimBtn)
    if (s.act !== p.act || force) this._act(s.act)
    const m = this.more
    const melee = s.hand === 'melee'
    const heli = s.vehicle === 'heli'
    this.aimBtn.classList.toggle('nv-guards', melee)
    this.aimBtn.hidden = s.hand === 'full' || s.hand === 'thrown'
    this.reloadBtn.hidden = 'hand' in s && !s.reload
    this.handBtn.hidden = heli
    this.hornBtn.hidden = heli
    this.el.classList.toggle('nv-noshoot', s.shoot === false && !s.cannon)
    m.throwing.hidden = !s.throwing
    m.cover.hidden = !s.cover
    m.cover.classList.toggle('nv-lit', !!s.inCover)
    m.kick.hidden = !melee
    m.holster.hidden = !s.holster
    m.up.hidden = m.down.hidden = !heli || !s.driver
    m.lookback.hidden = !s.vehicle
    m.left.hidden = m.right.hidden = s.signal === null || s.signal === undefined
    m.left.classList.toggle('nv-lit', s.signal === 1 || s.signal === 3)
    m.right.classList.toggle('nv-lit', s.signal === 2 || s.signal === 3)
    this.side.view.hidden = !s.view
    this.side.job.hidden = !s.job
    this.side.job.classList.toggle('nv-lit', s.job === 'stop')
    this.side.siren.hidden = s.siren === null || s.siren === undefined
    this.side.siren.classList.toggle('nv-lit', !!s.siren)
    this.side.radio.hidden = !s.radio
  }

  // The use button says what it does where that is known.
  _act(act) {
    const [ic, key] = USE[act] || USE.none
    this.useIcon.replaceChildren(icon(ic))
    tx(this.useLabel, key)
    this.greetBtn.hidden = this.insultBtn.hidden = act !== 'talk'
  }

  // A tap takes the next station, holding the one before.
  _dial(btn) {
    let timer = 0
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      e.preventDefault()
      clearTimeout(timer)
      timer = setTimeout(() => { timer = 0; this.ui.link.radio(-1); btn.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], 180) }, 380)
    })
    btn.addEventListener('pointerup', () => { if (timer) { clearTimeout(timer); timer = 0; this.ui.link.radio(1); btn.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], 180) } })
    btn.addEventListener('pointercancel', () => { clearTimeout(timer); timer = 0 })
    return btn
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
    const on = this.active && ui.screen === 'game' && !ui.bigMap?.isOpen && !ui.menuPanel.isOpen && !ui.bag.isOpen && !ui.phone.isOpen && !ui.hud.cinema && !ui.hud.dark && !(d?.visible && !d.spectating)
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
    this.ui.link.release()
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

  // A tap takes the next weapon; holding opens the ring, and sliding on to a weapon takes that one.
  _wheelBtn(btn) {
    const W = () => this.ui.wheel
    let id = null
    let timer = 0
    let aimed = false
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      e.preventDefault()
      if (id !== null) return
      id = e.pointerId
      aimed = false
      btn.setPointerCapture(id)
      btn.classList.add('nv-on')
      timer = setTimeout(() => { timer = 0; W().open(true) }, 230)
    })
    btn.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id || !W().isOpen) return
      e.stopPropagation()
      if (W().over(e.clientX, e.clientY)) aimed = W()._point(e.clientX, e.clientY)
    })
    const end = (e) => {
      if (e.pointerId !== id) return
      id = null
      btn.classList.remove('nv-on')
      const short = timer
      clearTimeout(timer)
      timer = 0
      if (short && e.type === 'pointerup') this._pressed.add('nextWeapon')
      else if (aimed) W().close(e.type === 'pointerup')
      // let go without pointing: the ring stays for a tap
    }
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(n, end)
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
