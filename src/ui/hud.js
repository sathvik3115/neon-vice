import { h, svg, clear, clamp, fmtTime, tx } from './dom.js'
import { t, getLang } from './i18n.js'
import { icon, weaponIcon } from './icons.js'

const GAUGE = 2 * Math.PI * 52 * 0.7
const TOP_SPEED = 220
const FLASH = [{ opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }]

function bar(kind, ic) {
  const fill = h('i')
  const val = h('b')
  return { fill, val, el: h('div.bar.' + kind, null, icon(ic), h('div.track', null, fill), val) }
}

export class Hud {
  constructor(ui) {
    this.ui = ui
    this.c = Object.create(null)
    this.maxClip = Object.create(null)
    this.banners = []
    this.chatOpen = false

    this.vig = h('div.vig')
    this.dmg = h('div.dmg')
    this.cross = h('div.cross', { hidden: true }, h('i'), h('i'), h('i'), h('i'), h('u'))
    this.hit = svg('<svg class="nv-hit" viewBox="0 0 40 40"><path d="M6 6l9 9M34 6l-9 9M6 34l9-9M34 34l-9-9" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/></svg>')

    this.objTitle = h('h4')
    this.objText = h('p')
    this.objTimer = h('b.otimer')
    this.objFill = h('i')
    this.objBar = h('div.obar', null, this.objFill)
    this.objNote = h('em')
    this.obj = h('div.obj', { hidden: true }, h('div.ohead', null, this.objTitle, this.objTimer), this.objText, this.objBar, this.objNote)
    this.toasts = h('div.toasts', { 'aria-live': 'polite' })

    this.cash = h('div.cash')
    this.cashDelta = h('div.cashd')
    this.clock = h('div.clock')
    this.stars = h('div.stars', { hidden: true })
    this.starEls = [0, 1, 2, 3, 4].map(() => icon('star'))
    this.stars.append(...this.starEls)
    this.feed = h('div.feed')

    this.tA = this._teamBox(1)
    this.tB = this._teamBox(2)
    this.teams = h('div.teams', { hidden: true }, this.tA.el, h('i.vs'), this.tB.el)

    this.hp = bar('hp', 'heart')
    this.armor = bar('ar', 'armor')
    this.zone = h('div.zone')
    this.chatLog = h('div.chatlog')
    this.chatIn = h('input.chatin', {
      type: 'text', maxlength: 120, ph: 'hud.chatPlaceholder', aria: 'hud.chatPlaceholder', autocomplete: 'off', enterkeyhint: 'send',
      on: { keydown: (e) => this._chatKey(e), blur: () => this.closeChat() },
    })
    this.chatBox = h('div.chat', null, this.chatLog, this.chatIn)

    this.zflash = h('div.zflash')
    this.wIcon = h('div.wicon')
    this.wName = h('span.wname')
    this.clip = h('b')
    this.reserve = h('span')
    this.ammo = h('div.ammo', null, this.clip, this.reserve)
    this.weapon = h('div.weapon', { hidden: true }, h('div.wtext', null, this.ammo, this.wName), this.wIcon)

    this.gauge = svg(`<svg class="nv-gauge" viewBox="0 0 120 120"><g fill="none" stroke-width="7" stroke-linecap="round" transform="rotate(144 60 60)"><circle cx="60" cy="60" r="52" stroke="rgba(8,6,28,.72)" stroke-width="12" stroke-dasharray="${GAUGE} 999"/><circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.2)" stroke-dasharray="${GAUGE} 999"/><circle class="nv-gfill" cx="60" cy="60" r="52" stroke="url(#nvGauge)" stroke-dasharray="0 999"/></g><defs><linearGradient id="nvGauge" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff2e93"/><stop offset="1" stop-color="#22e6ff"/></linearGradient></defs></svg>`)
    this.gfill = this.gauge.querySelector('.nv-gfill')
    this.speed = h('b')
    this.vname = h('div.vname')
    this.radio = h('span')
    this.radioRow = h('div.radio', null, icon('radio'), this.radio)
    this.speedo = h('div.speedo', { hidden: true },
      h('div.vinfo', null, this.vname, this.radioRow),
      h('div.dial', null, this.gauge, h('div.dnum', null, this.speed, h('small', { t: 'hud.kmh' }))))

    this.prompt = h('div.prompt', { hidden: true })
    this.bannerBox = h('div.banners')

    this.el = h('div.hud', null,
      this.vig, this.dmg, this.cross, this.hit,
      h('div.tl', null, this.obj, this.toasts),
      this.teams,
      h('div.tr', null, h('div.money', null, this.cash, this.cashDelta), h('div.sub1', null, this.stars, this.clock), this.feed),
      this.chatBox,
      h('div.bl', null, ui.minimap.el, h('div.vitals', null, this.zone, this.armor.el, this.hp.el)),
      h('div.br', null, this.weapon, this.speedo),
      this.zflash, this.prompt, this.bannerBox)

    window.addEventListener('keydown', (e) => {
      if (this.chatOpen || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (ui.screen !== 'game' || ui.bigMap.isOpen || !ui.lobby) return
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'Enter' || e.key === 't' || e.key === 'T') {
        e.preventDefault()
        this.openChat()
      }
    })
  }

  _teamBox(id) {
    const score = h('b')
    const pips = h('div.pips')
    return { score, pips, id, el: h('div.tbox.t' + id, null, h('div.tinfo', null, h('span', { t: 'team.' + id }), pips), score) }
  }

  _ch(k, v) {
    if (this.c[k] === v) return false
    this.c[k] = v
    return true
  }

  update(s) {
    const c = this.c
    const hp = Math.max(0, Math.ceil(s.hp || 0))
    if (this._ch('hp', hp)) {
      this.hp.fill.style.transform = `scaleX(${clamp(hp / 100, 0, 1)})`
      this.hp.val.textContent = hp
      this.hp.el.classList.toggle('nv-low', hp <= 25)
      this.vig.classList.toggle('nv-on', hp > 0 && hp <= 25)
    }
    const ar = Math.max(0, Math.ceil(s.armor || 0))
    if (this._ch('ar', ar)) {
      this.armor.fill.style.transform = `scaleX(${clamp(ar / 100, 0, 1)})`
      this.armor.val.textContent = ar
      this.armor.el.classList.toggle('nv-none', ar === 0)
    }

    const cash = Math.floor(s.cash || 0)
    const old = c.cash
    if (this._ch('cash', cash)) {
      this.cash.textContent = this._money(cash)
      if (old !== undefined) this._cashDelta(cash - old)
    }

    const wanted = clamp(s.wanted | 0, 0, 5)
    const oldW = c.wanted
    if (this._ch('wanted', wanted)) {
      this.stars.hidden = wanted === 0
      this.starEls.forEach((el, i) => {
        el.classList.toggle('nv-on', i < wanted)
        if (i < wanted && i >= (oldW || 0)) el.animate(FLASH, { duration: 450, iterations: 3 })
      })
    }
    if (this._ch('clock', s.clock)) this.clock.textContent = s.clock || ''
    if (this._ch('zone', s.zone)) this.zone.textContent = s.zone || ''

    this._weapon(s.weapon)
    this._vehicle(s)
    if (this._ch('prompt', s.prompt)) this._prompt(s.prompt)
    this._objective(s.objective)
    this._teams(s.teams)

    if (this.crossOn !== false) {
      if (this._ch('crossvis', !!s.weapon && !s.inVehicle)) this.cross.hidden = !c.crossvis
      if (c.crossvis) {
        const gap = Math.round(4 + clamp(s.spread || 0, 0, 1) * 34)
        if (this._ch('gap', gap)) this.cross.style.setProperty('--g', gap + 'px')
        if (this._ch('aiming', !!s.aiming)) this.cross.classList.toggle('nv-aim', c.aiming)
      }
    }
  }

  _money(v) {
    return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString(getLang() === 'nl' ? 'nl-NL' : 'en-GB')
  }

  _cashDelta(d) {
    this.cashDelta.textContent = (d > 0 ? '+' : '') + this._money(d)
    this.cashDelta.classList.toggle('nv-neg', d < 0)
    this.cashDelta.animate([
      { opacity: 0, transform: 'translateY(.4em)' }, { opacity: 1, transform: 'none', offset: 0.12 },
      { opacity: 1, transform: 'none', offset: 0.75 }, { opacity: 0, transform: 'translateY(-.4em)' },
    ], { duration: 2200 })
  }

  _weapon(w) {
    if (this._ch('wid', w ? w.id + '|' + w.name : null)) {
      this.weapon.hidden = !w
      this.ui.root.classList.toggle('nv-armed', !!w)
      if (w) {
        clear(this.wIcon)
        this.wIcon.append(weaponIcon(w.id, w.name))
        this.wName.textContent = w.name || ''
      }
    }
    if (!w) return
    const clip = Number.isFinite(w.clip) ? w.clip : null
    const res = Number.isFinite(w.reserve) ? w.reserve : null
    const max = (this.maxClip[w.id] = Math.max(this.maxClip[w.id] || 0, clip || 0))
    if (this._ch('clip', clip)) this.clip.textContent = clip ?? ''
    if (this._ch('res', res)) this.reserve.textContent = res === null ? '' : res
    if (this._ch('noammo', clip === null)) this.ammo.hidden = clip === null
    if (this._ch('lowammo', clip !== null && clip <= max * 0.25)) this.weapon.classList.toggle('nv-low', this.c.lowammo)
  }

  _vehicle(s) {
    const v = !!s.inVehicle
    if (this._ch('veh', v)) {
      this.speedo.hidden = !v
      this.ui.root.classList.toggle('nv-driving', v)
    }
    const kmh = v ? Math.max(0, Math.round(s.speedKmh || 0)) : 0
    this.ui.minimap.setSpeed(kmh)
    if (!v) return
    if (this._ch('kmh', kmh)) {
      this.speed.textContent = kmh
      this.gfill.setAttribute('stroke-dasharray', `${(GAUGE * clamp(kmh / TOP_SPEED, 0.001, 1)).toFixed(1)} 999`)
    }
    if (this._ch('vname', s.vehicleName)) this.vname.textContent = s.vehicleName || ''
    const radio = s.radio || null
    if (this._ch('radio', radio)) {
      this.radioRow.classList.toggle('nv-off', !radio)
      if (radio) {
        this.radio.removeAttribute('data-nv-t')
        this.radio.textContent = radio
      } else tx(this.radio, 'hud.radioOff')
    }
  }

  // '[E] Open the door' renders E as a key cap; touch layouts hide the cap.
  _prompt(p) {
    this.prompt.hidden = !p
    if (!p) return
    clear(this.prompt)
    for (const part of String(p).split(/(\[[^\]]{1,8}\])/)) {
      if (!part.trim()) continue
      this.prompt.append(/^\[.+\]$/.test(part) ? h('kbd', null, part.slice(1, -1)) : h('span', null, part.trim()))
    }
  }

  _objective(o) {
    if (this._ch('obj', !!o)) {
      this.obj.hidden = !o
      if (o) this.obj.animate([{ opacity: 0, transform: 'translateX(-1.5em)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' })
    }
    if (!o) return
    if (this._ch('otitle', o.title)) this.objTitle.textContent = o.title || ''
    if (this._ch('otext', o.text)) this.objText.textContent = o.text || ''
    const isNum = typeof o.progress === 'number'
    const p = isNum ? Math.round(clamp(o.progress, 0, 1) * 200) / 200 : null
    if (this._ch('oprog', p)) {
      this.objBar.hidden = p === null
      if (p !== null) this.objFill.style.transform = `scaleX(${p})`
    }
    const note = !isNum && o.progress ? String(o.progress) : ''
    if (this._ch('onote', note)) { this.objNote.textContent = note; this.objNote.hidden = !note }
    const tm = o.timer === null || o.timer === undefined ? '' : fmtTime(o.timer)
    if (this._ch('otimer', tm)) {
      this.objTimer.textContent = tm
      this.objTimer.hidden = !tm
      this.objTimer.classList.toggle('nv-hurry', typeof o.timer === 'number' && o.timer <= 10)
    }
  }

  _teams(tm) {
    if (this._ch('tm', !!tm)) this.teams.hidden = !tm
    if (!tm) return
    if (this._ch('tmine', tm.mine)) {
      this.tA.el.classList.toggle('nv-mine', tm.mine === 1)
      this.tB.el.classList.toggle('nv-mine', tm.mine === 2)
    }
    this._team(this.tA, tm.a)
    this._team(this.tB, tm.b)
  }

  _team(box, d) {
    if (!d) return
    if (this._ch('ts' + box.id, d.score)) box.score.textContent = d.score
    const old = this.c['tl' + box.id] || 0
    if (this._ch('tl' + box.id, d.alive)) {
      box.max = Math.max(box.max || 0, d.alive, 1)
      while (box.pips.childElementCount < box.max) box.pips.append(h('i'))
      ;[...box.pips.children].forEach((el, i) => el.classList.toggle('nv-on', i < d.alive))
      box.pips.setAttribute('aria-label', t('hud.alive', { n: d.alive }))
      if (d.alive < old) box.el.animate(FLASH, { duration: 400, iterations: 2 })
    }
  }

  // Call between rounds when team sizes change.
  resetTeams() {
    for (const b of [this.tA, this.tB]) { b.max = 0; clear(b.pips); delete this.c['tl' + b.id] }
  }

  notify(text, kind = 'info') {
    const el = h('div.toast.k-' + kind, null, h('span', null, text))
    this.toasts.append(el)
    while (this.toasts.childElementCount > 4) this.toasts.firstChild.remove()
    setTimeout(() => {
      el.classList.add('nv-out')
      setTimeout(() => el.remove(), 350)
    }, 4200)
  }

  banner(title, subtitle, kind = 'mission') {
    const urgent = kind === 'wasted' || kind === 'busted' || kind === 'win' || kind === 'lose'
    if (urgent) {
      this.banners.length = 0
      clear(this.bannerBox)
      this._bannerLive = false
    }
    this.banners.push({ title, subtitle, kind })
    if (this.banners.length > 3) this.banners.shift()
    if (!this._bannerLive) this._nextBanner()
  }

  _nextBanner() {
    const b = this.banners.shift()
    this._bannerLive = !!b
    if (!b) return
    const title = String(b.title || '')
    const el = h('div.banner.b-' + b.kind + (title.length > 14 ? '.long' : ''), { role: 'status' },
      h('h2', { 'data-text': title }, title), b.subtitle && h('p', null, b.subtitle))
    this.bannerBox.append(el)
    clearTimeout(this._bt)
    this._bt = setTimeout(() => {
      el.remove()
      this._nextBanner()
    }, 4400)
  }

  killfeed({ killer, victim, weapon, killerTeam, victimTeam }) {
    const el = h('div.kill', null,
      killer && h('b' + (killerTeam ? '.t' + killerTeam : ''), null, killer),
      killer ? weaponIcon(weapon) : icon('skull'),
      h('b' + (victimTeam ? '.t' + victimTeam : ''), null, victim))
    this.feed.prepend(el)
    while (this.feed.childElementCount > 5) this.feed.lastChild.remove()
    setTimeout(() => {
      el.classList.add('nv-out')
      setTimeout(() => el.remove(), 400)
    }, 6000)
  }

  hitmarker(isKill) {
    this.hit.classList.toggle('nv-kill', !!isKill)
    this.hit.animate([
      { opacity: 1, transform: `translate(-50%,-50%) scale(${isKill ? 1.7 : 1.25})` },
      { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.35 },
      { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' },
    ], { duration: isKill ? 480 : 260, easing: 'ease-out' })
  }

  damageFrom(angleRad) {
    const el = svg('<svg class="nv-arc" viewBox="0 0 400 400"><path d="M120 46A174 174 0 0 1 280 46L268 72A146 146 0 0 0 132 72Z" fill="currentColor"/></svg>')
    el.style.transform = `translate(-50%,-50%) rotate(${angleRad}rad)`
    el.addEventListener('animationend', () => el.remove())
    this.dmg.append(el)
    if (this.dmg.childElementCount > 6) this.dmg.firstChild.remove()
  }

  chat(name, text, team) {
    const el = h('div.cline', null, h('b' + (team ? '.t' + team : ''), null, name), h('span', null, text))
    this.chatLog.append(el)
    while (this.chatLog.childElementCount > 7) this.chatLog.firstChild.remove()
    setTimeout(() => el.classList.add('nv-old'), 9000)
  }

  openChat() {
    if (this.chatOpen) return
    this.chatOpen = true
    this.chatBox.classList.add('nv-open')
    this.chatIn.value = ''
    this.chatIn.focus()
  }

  closeChat() {
    if (!this.chatOpen) return
    this.chatOpen = false
    this.chatBox.classList.remove('nv-open')
    this.chatIn.blur()
  }

  _chatKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      e.preventDefault()
      this.closeChat()
    } else if (e.key === 'Enter' && !e.isComposing) {
      const text = this.chatIn.value.trim()
      this.closeChat()
      if (text) this.ui.emit('chat', { text })
    }
  }

  zoneChanged(name) {
    clear(this.zflash)
    if (name) this.zflash.append(h('span', null, name))
  }

  setCrosshair(visible) {
    this.crossOn = visible ? true : false
    this.c.crossvis = undefined
    this.cross.hidden = !visible
  }

  relang() {
    if (this.c.cash !== undefined) this.cash.textContent = this._money(this.c.cash)
  }
}

