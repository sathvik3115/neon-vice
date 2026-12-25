import { h, svg, clear, clamp, fmtTime, tx, money } from './dom.js'
import { t, getLang } from './i18n.js'
import { icon, weaponIcon, weaponKind } from './icons.js'

const GAUGE = 2 * Math.PI * 52 * 0.7
const TOP_SPEED = 220
const VOICES = ['#7ff0ff', '#ff9fd0', '#ffd96b', '#9dffbd', '#ffb387', '#cdb8ff']
const FLASH = [{ opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }]

function bar(kind, ic) {
  const fill = h('i')
  const val = h('b')
  return { fill, val, el: h('div.bar.' + kind, null, icon(ic), h('div.track', null, fill), val) }
}

// '[E] Open the door' and 'E  Open the door' both show E as a key cap; touch layouts hide the cap.
function keyLine(el, text) {
  clear(el)
  const m = /^([^\s[]\S{0,8}(?: \S{1,9})?)\s{2,}(\S.*)$/.exec(text)
  const parts = m ? ['[' + m[1] + ']', m[2]] : text.split(/(\[[^\]]{1,12}\])/)
  for (const part of parts) {
    if (part.trim()) el.append(/^\[.+\]$/.test(part) ? h('kbd', null, part.slice(1, -1)) : h('span', null, part.trim()))
  }
}

const lampOf = (ic) => h('i.lampi', { hidden: true }, icon(ic))

export class Hud {
  constructor(ui) {
    this.ui = ui
    this.c = Object.create(null)
    this.maxClip = Object.create(null)
    this.banners = []
    this.chatOpen = false
    this.zoneName = null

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
    this.objList = h('ul.checks', { hidden: true })
    this.checks = []
    this.obj = h('div.obj', { hidden: true }, h('div.ohead', null, this.objTitle, this.objTimer), this.objText, this.objList, this.objBar, this.objNote)
    this.toasts = h('div.toasts', { 'aria-live': 'polite' })

    this.cash = h('div.cash')
    this.cashDelta = h('div.cashd')
    this.clock = h('div.clock')
    this.stars = h('div.stars', { hidden: true })
    this.weather = h('div.wx', { role: 'img', hidden: true })
    this.starEls = [0, 1, 2, 3, 4, 5].map(() => icon('star'))
    this.stars.append(...this.starEls)
    this.feed = h('div.feed')
    this.warnBox = h('div.warns', { 'aria-live': 'polite' })

    this.tA = this._teamBox(1)
    this.tB = this._teamBox(2)
    this.teams = h('div.teams', { hidden: true }, this.tA.el, h('i.vs'), this.tB.el)

    this.hp = bar('hp', 'heart')
    this.armor = bar('ar', 'armor')
    this.air = bar('air', 'bubbles')
    this.air.el.hidden = true
    this.stamFill = h('i')
    this.stam = h('div.stam', null, this.stamFill)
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
    this.gear = h('div.gear', { hidden: true })
    this.vHealth = bar('vh', 'engine')
    this.vFuel = bar('vf', 'fuel')
    this.vTemp = bar('vt', 'warn') // engine heat, shown only once it runs hot
    this.lights = lampOf('lamp')
    this.siren = lampOf('siren')
    this.vstat = h('div.vstat', { hidden: true }, this.siren, this.lights, this.vHealth.el, this.vFuel.el, this.vTemp.el)
    this.speedo = h('div.speedo', { hidden: true },
      h('div.vinfo', null, this.vname, this.radioRow, this.vstat),
      h('div.dial', null, this.gauge, h('div.dnum', null, this.speed, h('small', { t: 'hud.kmh' })), this.gear))

    this.prompt = h('div.prompt', { hidden: true })
    this.hint = h('div.hint', { hidden: true })
    this.sub = h('div.subt', { hidden: true, 'aria-live': 'polite' })
    this.subNext = null
    this.robFill = h('i')
    this.rob = h('div.robbar', { hidden: true }, icon('cash'), h('div', null, h('b', { t: 'rob.hold' }), h('div.obar', null, this.robFill)))
    this.low = h('div.lc', null, this.sub, this.rob, this.prompt, this.hint)
    this.black = h('div.black')
    this.cinema = false
    this.dark = false
    this.bannerBox = h('div.banners')

    this.el = h('div.hud', null,
      this.vig, this.dmg, this.cross, this.hit,
      this.tl = h('div.tl', null, this.obj, this.toasts),
      this.teams,
      h('div.tr', null, h('div.money', null, this.cash, this.cashDelta), h('div.sub1', null, this.stars, this.weather, this.clock), this.warnBox, this.feed),
      this.chatBox,
      h('div.bl', null, ui.minimap.el, h('div.vitals', null, this.zone, this.air.el, this.armor.el, this.hp.el, this.stam)),
      h('div.br', null, this.weapon, this.speedo),
      this.zflash, this.bannerBox,
      h('div.bars', null, h('i'), h('i')), this.black, this.low)

    window.addEventListener('keydown', (e) => {
      if (this.chatOpen || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (ui.screen !== 'game' || ui.bigMap.isOpen || ui.nav.active || !ui.lobby) return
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
      this.ui.menuPanel.follow(cash)
    }

    const wanted = clamp(s.wanted | 0, 0, 6)
    const oldW = c.wanted
    if (this._ch('wanted', wanted)) {
      this.stars.hidden = wanted === 0
      this.starEls.forEach((el, i) => {
        el.classList.toggle('nv-on', i < wanted)
        if (i < wanted && i >= (oldW || 0)) el.animate(FLASH, { duration: 450, iterations: 3 })
      })
    }
    if (this._ch('clock', s.clock)) { this.clock.textContent = s.clock || ''; this.ui.phone.setClock(s.clock) }
    this._weather(s)
    this._body(s)
    const zone = this.zoneName ?? s.zone
    if (this._ch('zone', zone)) this.zone.textContent = zone || ''

    this._weapon(s.weapon)
    this._vehicle(s)
    if (this._ch('prompt', s.prompt)) this._line(this.prompt, s.prompt)
    if (this._ch('hint', s.hint)) this._line(this.hint, s.hint)
    const gps = Number.isFinite(s.gps) ? (s.gps < 1000 ? Math.round(s.gps / 10) * 10 : Math.round(s.gps / 100) * 100) : null
    if (this._ch('gps', gps)) this._gps(gps)
    this._objective(s.objective)
    this._robbery()
    this.ui.link.tick()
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

  _weather(s) {
    const hour = parseInt(s.clock, 10)
    const night = s.weather === 'clear' && (hour >= 20 || hour < 6)
    const wx = s.weather ? (night ? 'night' : s.weather) : null
    if (!this._ch('wx', wx)) return
    this.weather.hidden = !wx
    clear(this.weather)
    if (!wx) return
    this.weather.append(icon('wx-' + wx))
    this.weather.setAttribute('aria-label', t('hud.weather.' + s.weather))
  }

  _body(s) {
    const st = Number.isFinite(s.stamina) ? Math.round(clamp(s.stamina, 0, 1) * 100) : 100
    if (this._ch('stam', st)) {
      this.stam.classList.toggle('nv-on', st < 100)
      this.stam.classList.toggle('nv-low', st <= 20)
      this.stamFill.style.transform = `scaleX(${st / 100})`
    }
    const air = Number.isFinite(s.breath) ? Math.round(clamp(s.breath, 0, 1) * 100) : null
    if (this._ch('air', air)) {
      this.air.el.hidden = air === null
      this.ui.root.classList.toggle('nv-under', air !== null)
      if (air !== null) this._fill(this.air, air, 30)
    }
  }

  _fill(b, pct, low) {
    b.fill.style.transform = `scaleX(${pct / 100})`
    b.val.textContent = pct
    b.el.classList.toggle('nv-low', pct <= low)
  }

  _gps(m) {
    const el = this.ui.minimap
    el.gpsEl.hidden = m === null
    if (m !== null) el.gps.textContent = m < 1000 ? m + ' m' : (m / 1000).toLocaleString(getLang() === 'nl' ? 'nl-NL' : 'en-GB', { minimumFractionDigits: 1 }) + ' km'
  }

  _money(v) { return money(v) }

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
    const res = Number.isFinite(w.reserve) && !/^(grenade|molotov)$/.test(w.id) ? w.reserve : null
    const max = (this.maxClip[w.id] = Math.max(this.maxClip[w.id] || 0, clip || 0))
    const kind = weaponKind(w.id, w.name)
    const thrown = kind === 'grenade' || kind === 'molotov'
    if (this._ch('thrown', thrown)) { this.weapon.classList.toggle('nv-thrown', thrown); this.c.clip = NaN }
    if (this._ch('clip', clip)) this.clip.textContent = clip === null ? '' : thrown ? '×' + clip : clip
    if (this._ch('res', res)) this.reserve.textContent = res === null ? '' : res
    if (this._ch('noammo', clip === null)) this.ammo.hidden = clip === null
    if (this._ch('lowammo', clip !== null && (thrown ? clip < 2 : clip <= max * 0.25))) this.weapon.classList.toggle('nv-low', this.c.lowammo)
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
    this._dash(s.vehicle)
  }

  _dash(d) {
    if (this._ch('dash', !!d)) this.vstat.hidden = !d
    const gear = d && d.gear !== undefined && d.gear !== null ? d.gear : null
    if (this._ch('gear', gear)) {
      this.gear.hidden = gear === null
      this.gear.textContent = gear === 0 ? 'N' : gear === -1 ? 'R' : gear ?? ''
    }
    if (!d) return
    const hp = Number.isFinite(d.health) ? Math.round(clamp(d.health, 0, 1) * 100) : null
    if (this._ch('vhp', hp)) { this.vHealth.el.hidden = hp === null; if (hp !== null) this._fill(this.vHealth, hp, 25) }
    const fuel = Number.isFinite(d.fuel) ? Math.round(clamp(d.fuel, 0, 1) * 100) : null
    if (this._ch('vfuel', fuel)) { this.vFuel.el.hidden = fuel === null; if (fuel !== null) this._fill(this.vFuel, fuel, 15) }
    const temp = d.temp > 0.6 ? Math.round(clamp(d.temp, 0, 1) * 100) : null
    if (this._ch('vtemp', temp)) { this.vTemp.el.hidden = temp === null; if (temp !== null) { this._fill(this.vTemp, temp, -1); this.vTemp.el.classList.toggle('nv-low', temp >= 80) } }
    if (this._ch('lights', d.lights)) { this.lights.hidden = d.lights == null; this.lights.classList.toggle('nv-on', !!d.lights) }
    if (this._ch('siren', d.siren)) { this.siren.hidden = d.siren == null; this.siren.classList.toggle('nv-on', !!d.siren) }
  }

  _line(el, text) {
    el.hidden = !text
    if (text) keyLine(el, String(text))
  }

  // Compares in place so an unchanged list costs nothing.
  _checks(list) {
    const n = list ? list.length : 0
    const old = this.checks
    let same = old.length === n
    for (let i = 0; same && i < n; i++) same = old[i].text === list[i].text && old[i].done === !!list[i].done
    if (same) return
    clear(this.objList)
    this.objList.hidden = !n
    this.ui.root.classList.toggle('nv-listed', n > 0)
    for (let i = 0; i < n; i++) {
      const done = !!list[i].done
      const el = h('li' + (done ? '.done' : ''), null, h('i', null, done && icon('check')), h('span', null, list[i].text))
      if (done && old[i] && old[i].text === list[i].text && !old[i].done) el.animate(FLASH, { duration: 450, iterations: 2 })
      this.objList.append(el)
    }
    this.checks = list ? list.map((c) => ({ text: c.text, done: !!c.done })) : []
  }

  // One line on screen and one waiting; a newer line replaces the waiting one.
  subtitle(speaker, text, seconds) {
    if (!text || !this.ui.settings.get('subtitles')) return
    const line = { speaker, text: String(text), s: seconds > 0 ? seconds : clamp(String(text).length * 0.06, 2, 8) }
    if (this._subT) this.subNext = line
    else this._say(line)
  }

  _say(l) {
    clear(this.sub)
    this._subT = 0
    this.sub.hidden = !l
    this.ui.root.classList.toggle('nv-talking', !!l)
    if (!l) return
    if (l.speaker) {
      let n = 0
      for (const c of String(l.speaker)) n = (n * 31 + c.charCodeAt(0)) >>> 0
      this.sub.append(h('b', { style: 'color:' + VOICES[n % VOICES.length] }, l.speaker))
    }
    this.sub.append(h('span', null, l.text))
    this._subT = setTimeout(() => {
      const next = this.subNext
      this.subNext = null
      this._say(next)
    }, l.s * 1000)
  }

  // True while somebody's words are on the screen (the audio system turns the music down for it).
  get talking() { return !this.sub.hidden }

  clearSubtitle() {
    clearTimeout(this._subT)
    this.subNext = null
    this._say(null)
  }

  // Resolves when the fade is done, or at once when a newer fade replaces it.
  fade(toBlack, seconds = 0.5) {
    this._fadeDone?.()
    const from = getComputedStyle(this.black).opacity
    const to = toBlack ? 1 : 0
    this.dark = !!toBlack
    this.ui.root.classList.toggle('nv-dark', this.dark)
    this.ui.touch.refresh()
    this.black.getAnimations().forEach((a) => a.cancel())
    this.black.style.opacity = to
    const ms = Math.max(0, seconds) * 1000
    if (!ms || +from === to) return Promise.resolve()
    const anim = this.black.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-in-out' })
    return new Promise((res) => {
      const id = setTimeout(() => { anim.cancel(); this._fadeDone?.() }, ms)
      this._fadeDone = () => {
        clearTimeout(id)
        this._fadeDone = null
        res()
      }
    })
  }

  letterbox(on) {
    this.cinema = !!on
    this.ui.root.classList.toggle('nv-cinema', this.cinema)
    if (this.cinema) this.closeChat()
    this.ui.touch.refresh()
  }

  // Leaving the match must never leave the player behind a black screen.
  resetCinema() {
    this.fade(false, 0)
    this.letterbox(false)
    this.clearSubtitle()
  }

  // On touch the toasts join the lower-centre stack so nothing lands under a thumb.
  setTouch(on) {
    if (this._ch('touch', !!on)) (on ? this.low : this.tl)[on ? 'prepend' : 'append'](this.toasts)
  }

  _objective(o) {
    if (this._ch('obj', !!o)) {
      this.obj.hidden = !o
      if (!o) this._checks(null)
      if (o) this.obj.animate([{ opacity: 0, transform: 'translateX(-1.5em)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' })
    }
    if (!o) return
    if (this._ch('otitle', o.title)) this.objTitle.textContent = o.title || ''
    if (this._ch('otext', o.text)) this.objText.textContent = o.text || ''
    this._checks(o.checklist)
    const isNum = typeof o.progress === 'number'
    const p = isNum ? Math.round(clamp(o.progress, 0, 1) * 200) / 200 : null
    if (this._ch('oprog', p)) {
      this.objBar.hidden = p === null
      if (p !== null) this.objFill.style.transform = `scaleX(${p})`
    }
    const note = !isNum && o.progress ? String(o.progress) : ''
    if (this._ch('onote', note)) { this.objNote.textContent = note; this.objNote.hidden = !note }
    const tm = o.timer === null || o.timer === undefined ? '' : fmtTime(o.timer)
    if (this._ch('otimer', tm + (o.timerUp ? '+' : ''))) {
      this.objTimer.textContent = tm
      this.objTimer.hidden = !tm
      this.objTimer.classList.toggle('nv-hurry', !o.timerUp && typeof o.timer === 'number' && o.timer <= 10)
    }
  }

  // Holding up a shop: what to do on the way in, a bar while the clerk empties the till, and what it gave.
  _robbery() {
    const g = this.ui.link.game
    const r = g?.economy?.holdUp?.() || null
    const k = r ? Math.round(r.k * 50) / 50 : 0
    if (this._ch('robk', k)) {
      this.rob.hidden = !k
      this.robFill.style.transform = `scaleX(${k})`
    }
    if (this._ch('robin', r?.id || '')) {
      const w = r && g.local?.inv?.def
      if (r && !r.done && !this.robTold && w && !w.melee && !w.thrown) { this.robTold = true; this.notify(t('rob.how'), 'info') }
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

  notify(text, kind = 'info') { this._toast(h('div.toast.k-' + kind, null, h('span', null, text)), 4200) }

  // A weather warning under the clock: { icon, title, text, kind: 'warn' | 'ok', seconds }
  warn({ icon: ic = 'warn', title, text, kind = 'warn', seconds = 9 }) {
    const el = h('div.warn.w-' + kind, { role: 'status' }, icon(ic), h('div', null, h('b', null, title), text && h('span', null, text)))
    this.warnBox.append(el)
    while (this.warnBox.childElementCount > 2) this.warnBox.firstChild.remove()
    setTimeout(() => { el.classList.add('nv-out'); setTimeout(() => el.remove(), 350) }, seconds * 1000)
  }

  sms(from, text) {
    this._toast(h('div.toast.sms', null, icon('brick'), h('div', null, h('b', null, from), h('span', null, text))), 7000)
  }

  clearSms() { for (const el of this.toasts.querySelectorAll('.nv-sms')) el.remove() }

  _toast(el, ms) {
    this.toasts.append(el)
    while (this.toasts.childElementCount > 4) this.toasts.firstChild.remove()
    setTimeout(() => {
      el.classList.add('nv-out')
      setTimeout(() => el.remove(), 350)
    }, ms)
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

  // Name of a place inside an area (a shop, a flat); null gives the word back to the game.
  setZone(name) {
    const v = name || null
    if (v === this.zoneName) return
    this.zoneName = v
    if (v) this._zflash(v)
  }

  zoneChanged(name) { if (!this.zoneName) this._zflash(name) }

  _zflash(name) {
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
    if (this.c.gps !== undefined) this._gps(this.c.gps)
    this.c.wx = undefined
  }
}

