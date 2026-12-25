import { h, clear } from './dom.js'
import { icon } from './icons.js'

const num = (v) => (Number.isFinite(v) ? v : 0)

export function scoreTable(rows, winnerTeam, voice, digits) { // voice: marks next to the names
  const wrap = h('div.score')
  if (!rows.length) {
    wrap.append(h('p.none', { t: 'score.empty' }))
    return wrap
  }
  const teams = [1, 2].map((id) => rows.filter((r) => r.team === id))
  const rest = rows.filter((r) => r.team !== 1 && r.team !== 2)
  const groups = [[1, teams[0]], [2, teams[1]], [0, rest]].filter((g) => g[1].length)
  wrap.classList.toggle('nv-solo', groups.length < 2)
  for (const [id, list] of groups) {
    const kills = list.reduce((a, r) => a + num(r.kills), 0)
    list.sort((a, b) => num(b.kills) - num(a.kills) || num(a.deaths) - num(b.deaths))
    wrap.append(h('section.steam.t' + id + (winnerTeam && winnerTeam === id ? '.won' : ''), null,
      h('header', null, id ? h('h3', { t: 'team.' + id }) : h('h3', { t: 'score.player' }), h('b', null, kills)),
      h('div.srow.shead', null, h('span', { t: 'score.player' }), h('span', { t: 'score.kills' }), h('span', { t: 'score.deaths' }), h('span', { t: 'score.ratio' }), h('span', { t: 'score.ping' })),
      list.map((r) => h('div.srow' + (r.isLocal ? '.me' : '') + (r.alive === false ? '.dead' : ''), null,
        h('span.sname', null, r.alive === false && icon('skull'), h('span', null, r.name || '?'), voice?.view && voice.mark(r.id, r.isLocal, digits)),
        h('span', null, num(r.kills)), h('span', null, num(r.deaths)),
        h('span', null, (num(r.kills) / Math.max(1, num(r.deaths))).toFixed(1)),
        h('span.ping' + (r.ping > 150 ? '.bad' : r.ping > 80 ? '.mid' : ''), null, Number.isFinite(r.ping) ? Math.round(r.ping) : '·')))))
  }
  return wrap
}

export class Scoreboard {
  constructor(ui) {
    this.ui = ui
    this.rows = []
    this.body = h('div.scorebody')
    this.el = h('div.board', { hidden: true, on: { click: () => this.hide() } }, h('div.boardin', null, h('h2', { t: 'score.title' }), this.body))
  }

  set(rows) {
    this.rows = rows || []
    this._dirty = true
    if (!this.el.hidden) this._render()
  }

  show() {
    if (!this.el.hidden) return
    this.el.hidden = false
    this._render()
  }

  hide() { this.el.hidden = true }

  relang() { this._dirty = true; if (!this.el.hidden) this._render() }

  _render() {
    if (!this._dirty && this.body.firstChild) return
    this._dirty = false
    clear(this.body)
    this.body.append(scoreTable([...this.rows], 0, this.ui.voice, true) /* voice: */)
  }
}
