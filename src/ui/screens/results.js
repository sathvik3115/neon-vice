import { h, btn, clear } from '../dom.js'
import { say, t } from '../i18n.js'
import { icon } from '../icons.js'
import { scoreTable } from '../scoreboard.js'

export class ResultsScreen {
  constructor(ui) {
    this.ui = ui
    this.o = null
    this.title = h('h1.rtitle')
    this.sub = h('p.rsub')
    this.win = h('p.rwin')
    this.stats = h('div.rstats')
    this.table = h('div.rtable')
    this.lobbyBtn = btn('primary', 'results.lobby', () => {
      ui.emit('returnToLobby')
      ui.showScreen('lobby')
    })
    this.menuBtn = btn('ghost', 'results.menu', () => ui.emit('quitToMenu'), icon('back'))
    this.el = h('div.screen.results', { hidden: true },
      h('header.rhead', null, this.title, this.sub, this.win),
      this.stats, this.table,
      h('footer.rfoot', null, this.menuBtn, ui.voice.bar() /* voice: */, this.lobbyBtn))
  }

  refreshButtons() {
    const room = !!this.ui.lobby
    this.lobbyBtn.hidden = !room
    this.menuBtn.classList.toggle('nv-primary', !room)
    this.menuBtn.classList.toggle('nv-ghost', room)
  }

  show() { this.refreshButtons(); this.el.hidden = false }
  hide() { this.el.hidden = true }
  relang() { if (this.o) this.set(this.o) }

  set(o) {
    this.o = o
    const w = o.winnerTeam
    this.title.textContent = say(o.titleKey, o.title) || t('results.title')
    this.sub.textContent = say(o.subtitleKey, o.subtitle)
    this.sub.hidden = !this.sub.textContent
    this.win.hidden = !(w === 1 || w === 2) || !!o.titleKey   // the title names the winners already
    this.win.className = 'nv-rwin nv-t' + w
    if (w) this.win.textContent = t('results.winner', { team: t('team.' + w) })
    clear(this.stats)
    this.stats.hidden = !o.stats?.length
    for (const s of o.stats || []) this.stats.append(h('div.rstat', null, h('b', null, s.value), h('span', null, say(s.key, s.label))))
    clear(this.table)
    this.table.hidden = !o.rows?.length
    if (o.rows?.length) this.table.append(scoreTable([...o.rows], w, this.ui.voice) /* voice: */)
  }
}
