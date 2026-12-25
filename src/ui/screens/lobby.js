import { h, btn, clear, tx } from '../dom.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { paintStatus } from './menu.js'
import { CharacterPicker } from './character.js'

const SLOTS = 5

export class LobbyScreen {
  constructor(ui) {
    this.ui = ui
    this.s = null
    this.code = h('b.code')
    this.copyLabel = h('span', { t: 'lobby.copy' })
    this.copyBtn = h('button.btn.copy', { type: 'button', on: { click: () => this._copy() } }, icon('copy'), this.copyLabel)
    this.count = h('span.count')
    this.modes = h('div.modes', { role: 'radiogroup', aria: 'lobby.mode' })
    this.modeDesc = h('p.modedesc')
    this.missions = h('div.missions', { role: 'radiogroup', aria: 'lobby.mission' })
    this.note = h('p.hostnote', { t: 'lobby.hostPicks' })
    this.picker = new CharacterPicker(ui)
    this.teams = [1, 2].map((id) => this._team(id))
    this.status = h('div.status', { role: 'status', 'aria-live': 'polite' })
    this.start = btn('primary.start', 'lobby.start', () => {
      const m = this._missionId()
      ui.touch.requestLandscape()
      ui.emit('lobbyStart', { mode: this.s.mode, missionId: m })
    })
    this.wait = h('div.wait', null, h('i.dots'), h('span', { t: 'lobby.waitingHost' }))

    this.el = h('div.screen.lobby', { hidden: true },
      h('header.lobhead', null,
        h('div.logo.small', { t: 'app.logo' }),
        h('div.codebox', null, h('span', { t: 'lobby.code' }), this.code, this.copyBtn),
        this.count),
      h('div.lobmain', null,
        h('section.lobopts', null,
          h('h3', { t: 'lobby.mode' }), this.modes, this.modeDesc,
          h('h3', { t: 'lobby.mission' }), this.missions, this.note),
        this.picker.el,
        h('section.lobteams', null, this.teams.map((x) => x.el))),
      h('footer.lobfoot', null,
        btn('ghost', 'lobby.leave', () => ui.leaveLobby(), icon('back')),
        ui.voice.bar(), // voice:
        this.status, this.wait, this.start))
  }

  _team(id) {
    const list = h('ul.slots')
    const count = h('span.tcount')
    const join = h('button.btn.tjoin', { type: 'button', on: { click: () => this.ui.emit('lobbySetTeam', { team: id }) } })
    return { id, list, count, join, el: h('div.team.t' + id, null, h('header', null, h('h2', { t: 'team.' + id }), count), list, join) }
  }

  show() { this.el.hidden = false; this.stageOn() }
  hide() { this.el.hidden = true; this.picker.unmount() }
  stageOn() { if (!this.el.hidden && !this.ui._chars.isOpen) this.picker.mount() }
  setStatus(text, kind) { paintStatus(this.status, text, kind) }
  relang() { if (this.s) this._render() }

  set(state) {
    this.s = state
    if (state) this._render()
  }

  // The local choice shows at once; others follow the room state.
  _charTag(p) {
    const c = this.ui.characterInfo(p.id === this.s.localId ? this.ui.character : p.character)
    return c && h('span.pchar', null, t(c.name))
  }

  _fitting() {
    const { missions = [], mode } = this.s
    return missions.filter((m) => !m.modes || m.modes.includes(mode))
  }

  _missionId() {
    const list = this._fitting()
    return (list.find((m) => m.id === this.s.missionId) || list[0])?.id ?? null
  }

  _pick(mode, missionId) {
    this.s = { ...this.s, mode, missionId }
    const id = this._missionId()
    this.s.missionId = id
    this._render()
    this.ui.emit('lobbySetOptions', { mode, missionId: id })
  }

  _render() {
    const s = this.s
    const players = s.players || []
    const host = !!s.isHost
    this.el.classList.toggle('nv-ishost', host)
    this.picker.paint()
    this.el.classList.toggle('nv-haschars', !this.picker.el.hidden)
    this.code.textContent = s.code || '······'
    this.count.textContent = t('lobby.players', { n: players.length, max: SLOTS * 2 })
    this.note.hidden = host
    this.start.hidden = !host
    this.wait.hidden = host

    clear(this.modes)
    for (const m of s.modes || []) {
      this.modes.append(h('button.mode' + (m.id === s.mode ? '.on' : ''), {
        type: 'button', role: 'radio', 'aria-checked': String(m.id === s.mode), disabled: !host,
        on: { click: () => m.id !== s.mode && this._pick(m.id, s.missionId) },
      }, this.ui.label('mode', m)))
    }
    const mode = (s.modes || []).find((m) => m.id === s.mode)
    this.modeDesc.textContent = mode ? this.ui.label('mode', mode, 'desc') : ''

    const top = this.missions.scrollTop
    clear(this.missions)
    const fit = this._fitting()
    const cur = this._missionId()
    for (const m of fit) {
      this.missions.append(h('button.mission' + (m.id === cur ? '.on' : ''), {
        type: 'button', role: 'radio', 'aria-checked': String(m.id === cur), disabled: !host,
        on: { click: () => m.id !== cur && this._pick(s.mode, m.id) },
      }, h('b', null, this.ui.label('mission', m)), h('span', null, this.ui.label('mission', m, 'desc'))))
    }
    if (!fit.length) this.missions.append(h('p.none', { t: 'lobby.noMissions' }))
    this.missions.scrollTop = top

    const me = players.find((p) => p.id === s.localId)
    for (const tm of this.teams) {
      const mine = players.filter((p) => p.team === tm.id)
      clear(tm.list)
      for (let i = 0; i < Math.max(SLOTS, mine.length); i++) {
        const p = mine[i]
        tm.list.append(p
          ? h('li.slot' + (p.id === s.localId ? '.me' : ''), null,
            h('i.av', null, (p.name || '?').slice(0, 1).toUpperCase()),
            h('span.pwho', null, h('span.pname', null, p.name || '?'), this._charTag(p)),
            this.ui.voice.mark(p.id, p.id === s.localId), // voice:
            p.id === s.localId && h('em', { t: 'lobby.you' }),
            p.isHost && h('em.hostb', null, icon('crown'), h('span', { t: 'lobby.host' })))
          : h('li.slot.empty', null, h('i.av'), h('span.pname', { t: 'lobby.open' })))
      }
      tm.count.textContent = mine.length + '/' + SLOTS
      const isMine = me?.team === tm.id
      const full = mine.length >= SLOTS
      tm.el.classList.toggle('nv-mine', isMine)
      tm.join.disabled = isMine || full
      tx(tm.join, isMine ? 'lobby.yourTeam' : full ? 'lobby.full' : 'lobby.switch')
    }
  }

  async _copy() {
    const text = this.s?.code || ''
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      const r = document.createRange()
      r.selectNodeContents(this.code)
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(r)
      try { ok = document.execCommand('copy') } catch { ok = false }
      if (ok) sel.removeAllRanges()
    }
    if (!ok) return
    tx(this.copyLabel, 'lobby.copied')
    this.copyBtn.classList.add('nv-done')
    clearTimeout(this._ct)
    this._ct = setTimeout(() => {
      tx(this.copyLabel, 'lobby.copy')
      this.copyBtn.classList.remove('nv-done')
    }, 1600)
  }
}
