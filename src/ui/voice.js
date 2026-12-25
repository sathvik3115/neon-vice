import { h, clear, tx } from './dom.js'
import { addStrings, t } from './i18n.js'
import { icon } from './icons.js'

addStrings('en', {
  'voice.micOff': 'Mic off', 'voice.micOn': 'Mic on', 'voice.micWait': 'Opening mic', 'voice.hold': 'Hold to talk',
  'voice.hearOn': 'Voices on', 'voice.hearOff': 'Voices off',
  'voice.micKey': 'Microphone on or off', 'voice.hearKey': 'Hear the other players or not', 'voice.muteKey': 'Mute one player',
  'voice.mute': 'Mute this player', 'voice.unmute': 'Hear this player again', 'voice.noLink': 'No voice link',
  'voice.denied': 'Your browser does not allow the microphone. Allow it for this site to talk; you can still listen.',
  'voice.none': 'No microphone found. You can still listen.',
  'voice.busy': 'Another program is using your microphone. You can still listen.',
  'voice.insecure': 'The microphone only works over a secure connection (https). You can still listen.',
  'voice.lost': 'Your microphone was disconnected.',
  'voice.failed': 'The microphone could not be opened. You can still listen.',
  'settings.voice': 'Voices of other players', 'settings.voicePtt': 'Hold the key to talk',
  'controls.touch.scoreMute': 'Tap the team scores, then the speaker next to a name',
})
addStrings('nl', {
  'voice.micOff': 'Microfoon uit', 'voice.micOn': 'Microfoon aan', 'voice.micWait': 'Microfoon openen', 'voice.hold': 'Houd vast en praat',
  'voice.hearOn': 'Stemmen aan', 'voice.hearOff': 'Stemmen uit',
  'voice.micKey': 'Microfoon aan of uit', 'voice.hearKey': 'De andere spelers wel of niet horen', 'voice.muteKey': 'Eén speler dempen',
  'voice.mute': 'Demp deze speler', 'voice.unmute': 'Hoor deze speler weer', 'voice.noLink': 'Geen spraakverbinding',
  'voice.denied': 'Je browser staat de microfoon niet toe. Sta die toe voor deze site om te praten; luisteren kan wel.',
  'voice.none': 'Geen microfoon gevonden. Luisteren kan wel.',
  'voice.busy': 'Een ander programma gebruikt je microfoon. Luisteren kan wel.',
  'voice.insecure': 'De microfoon werkt alleen over een beveiligde verbinding (https). Luisteren kan wel.',
  'voice.lost': 'Je microfoon is losgekoppeld.',
  'voice.failed': 'De microfoon kon niet worden geopend. Luisteren kan wel.',
  'settings.voice': 'Stemmen van medespelers', 'settings.voicePtt': 'Houd de toets vast om te praten',
  'controls.touch.scoreMute': 'Tik op de teamscores en dan op de luidspreker naast een naam',
})

const MIC_TEXT = { off: 'voice.micOff', wait: 'voice.micWait', on: 'voice.micOn' }
const typing = (e) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range'

// Everything the player sees of the group call. Fed by game/Voice.js through ui.setVoice(view), null outside a room.
export class VoiceUI {
  constructor(ui) {
    this.ui = ui
    this.view = null
    this.marks = new Set()
    this.mics = []
    this.hears = []
    this.notes = []
    this.bars = []
    this.names = h('div.vcnames', { 'aria-live': 'off' })
    this.el = h('div.vc', { hidden: true }, this.names,
      h('div.vckeys', null, h('span.vcchip', null, this._two('mic'), h('kbd', null, 'Y')), h('span.vcchip', null, this._two('ear'), h('kbd', null, 'U'))))
    this.chips = this.el.querySelectorAll('.nv-vcchip')
    const down = (e) => this._key(e, true), up = (e) => this._key(e, false), out = () => ui.emit('voiceKey', { down: false, blur: true })
    this._listen = (on) => { const f = on ? 'addEventListener' : 'removeEventListener'; window[f]('keydown', down, true); window[f]('keyup', up, true); window[f]('blur', out) }
  }

  // both states of an icon, one of them shown
  _two(kind) { return h('i.vcic', null, icon(kind), icon(kind + 'Off')) }

  _key(e, down) {
    // Ctrl is also the key to crouch, so it only means a browser shortcut outside the game
    if (down && (e.repeat || typing(e) || (e.ctrlKey || e.metaKey) && this.ui.screen !== 'game')) return
    if (down && e.ctrlKey && (e.code === 'KeyY' || e.code === 'KeyU')) e.preventDefault()
    if (e.code === 'KeyY') this.ui.emit('voiceKey', { down })
    else if (down && e.code === 'KeyU') this.ui.emit('voiceHear')
    else if (down && /^Digit[1-9]$/.test(e.code) && !this.ui.scoreboard.el.hidden) {
      const p = this.view?.players[+e.code.slice(5) - 1]
      if (!p || p.other) return
      e.stopPropagation() // the digit would take a weapon as well
      this.ui.emit('voiceMute', { id: p.id })
    }
  }

  // a button that works as the key does: press to switch, or hold to talk
  micButton(btn) {
    let id = null
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault()
      if (id !== null) return
      id = e.pointerId
      try { btn.setPointerCapture(id) } catch { /* pointer gone */ }
      this.ui.emit('voiceKey', { down: true })
    })
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.ui.emit('voiceKey', { down: false }) }
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(n, end)
    btn.addEventListener('click', (e) => { if (e.detail === 0) this.ui.emit('voiceMic') }) // from the keyboard
    this.mics.push(btn)
    return btn
  }

  hearButton(btn, touch) {
    btn.addEventListener(touch ? 'pointerdown' : 'click', (e) => { e.stopPropagation(); if (touch) e.preventDefault(); this.ui.emit('voiceHear') })
    this.hears.push(btn)
    return btn
  }

  // the two switches for the lobby and the results screen
  bar() {
    const note = h('p.vcnote', { role: 'status', hidden: true })
    const mic = this.micButton(h('button.btn.vcb', { type: 'button' }, this._two('mic'), h('span', { t: 'voice.micOff' }), h('kbd', null, 'Y')))
    const hear = this.hearButton(h('button.btn.vcb', { type: 'button' }, this._two('ear'), h('span', { t: 'voice.hearOn' }), h('kbd', null, 'U')))
    const el = h('div.vcbar', { hidden: true }, mic, hear, note)
    this.notes.push(note)
    this.bars.push(el)
    return el
  }

  // microphone, connection and mute switch of one player, for a list; empty outside a room. num: show the digit that mutes
  mark(id, me, num) {
    const el = h('span.vcm', { hidden: true }, this._two('mic'), h('em.vclost', { t: 'voice.noLink' }),
      !me && h('button.vcmute', { type: 'button', on: { pointerdown: (e) => e.stopPropagation(), click: (e) => { e.stopPropagation(); this.ui.emit('voiceMute', { id }) } } }, this._two('ear'), num && h('kbd')))
    const m = { el, id, mute: el.querySelector('button'), kbd: el.querySelector('kbd'), at: performance.now() }
    this.marks.add(m)
    this._mark(m)
    return el
  }

  _mark(m) {
    const v = this.view, i = v ? v.players.findIndex((p) => p.id === m.id) : -1, me = !!v && m.id === v.me
    const p = me ? { mic: v.mic === 'on', speaking: v.talking, link: 'ok' } : v?.players[i]
    m.el.hidden = !p || !!p.other
    if (!p) return
    m.el.classList.toggle('nv-vcon', p.mic)
    m.el.classList.toggle('nv-speaks', p.speaking)
    m.el.classList.toggle('nv-nolink', p.link === 'fail')
    if (!m.mute) return
    m.mute.classList.toggle('nv-vcon', !p.muted)
    const key = p.muted ? 'voice.unmute' : 'voice.mute'
    for (const a of ['aria', 'title']) m.mute.setAttribute('data-nv-' + a, key)
    m.mute.setAttribute('aria-label', t(key)); m.mute.title = t(key)
    if (m.kbd) m.kbd.textContent = i < 9 ? i + 1 : ''
  }

  set(view) {
    const was = this.view
    this.view = view
    if (!was !== !view) this._listen(!!view)
    this.el.hidden = !view
    for (const b of this.bars) b.hidden = !view
    if (!view) for (const n of this.notes) n.hidden = true
    this.ui.touch.voice(view)
    // lists are rebuilt now and then: forget the rows that are gone
    for (const m of this.marks) if (m.el.isConnected || performance.now() - m.at < 1000) this._mark(m); else this.marks.delete(m)
    if (!view) { clear(this.names); return }
    const on = view.mic === 'on'
    for (const b of [this.chips[0], ...this.mics]) { b.classList.toggle('nv-vcon', on); b.classList.toggle('nv-wait', view.mic === 'wait'); b.classList.toggle('nv-speaks', view.talking) }
    for (const b of [this.chips[1], ...this.hears]) b.classList.toggle('nv-vcon', view.hear)
    const micKey = view.ptt && view.mic === 'off' ? 'voice.hold' : MIC_TEXT[view.mic]
    for (const b of this.mics) this._say(b, micKey, on)
    for (const b of this.hears) this._say(b, view.hear ? 'voice.hearOn' : 'voice.hearOff', view.hear)
    const who = view.players.filter((p) => p.speaking).map((p) => p.name)
    const sig = who.join('\n')
    if (sig !== this._who || !was) {
      this._who = sig
      clear(this.names)
      for (const n of who) this.names.append(h('span', null, icon('ear'), h('b', null, n)))
    }
  }

  _say(b, key, on) {
    const s = b.querySelector('span')
    if (s) { if (s.getAttribute('data-nv-t') !== key) tx(s, key) } else { b.setAttribute('data-nv-aria', key); b.setAttribute('aria-label', t(key)) }
    b.setAttribute('aria-pressed', on)
  }

  // why the microphone did not open
  note(key) {
    if (this.ui.screen === 'game') { this.ui.hud.notify(t(key), 'warn'); return }
    for (const n of this.notes) { tx(n, key); n.hidden = false }
    clearTimeout(this._nt)
    this._nt = setTimeout(() => { for (const n of this.notes) n.hidden = true }, 9000)
  }
}
