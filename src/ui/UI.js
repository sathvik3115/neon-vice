import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/rajdhani/latin-700.css'
import '@fontsource/yellowtail/latin-400.css'
import '@fontsource/monoton/latin-400.css'
import './ui.css'
import { h, retranslate } from './dom.js'
import { Settings } from './settings.js'
import { makeBackdrop } from './backdrop.js'
import { MenuScreen } from './screens/menu.js'
import { LobbyScreen } from './screens/lobby.js'
import { LoadingScreen } from './screens/loading.js'
import { PauseScreen } from './screens/pause.js'
import { ResultsScreen } from './screens/results.js'
import { Hud } from './hud.js'
import { Minimap, BigMap } from './maps.js'
import { Scoreboard } from './scoreboard.js'
import { DeathOverlay } from './death.js'
import { TouchControls } from './touch.js'

const SCREENS = ['menu', 'lobby', 'loading', 'game', 'pause', 'results']

export class UI {
  constructor(container) {
    this._cbs = new Map()
    this.settings = new Settings((key, value) => this._settingChanged(key, value))
    this.screen = null
    this.lobby = null
    this.missions = []

    this.root = h('div.root', { lang: this.settings.get('lang') })
    this._art = h('div.backdrop', null, makeBackdrop())
    this.root.append(this._art)
    container.append(this.root)

    this.minimap = new Minimap(this)
    this.hud = new Hud(this)
    this.touch = new TouchControls(this)
    this.scoreboard = new Scoreboard(this)
    this._death = new DeathOverlay(this)
    this._screens = {
      menu: new MenuScreen(this),
      lobby: new LobbyScreen(this),
      loading: new LoadingScreen(this),
      pause: new PauseScreen(this),
      results: new ResultsScreen(this),
    }
    this.bigMap = new BigMap(this)
    this.root.append(this.hud.el, this.touch.el, this._death.el, this.scoreboard.el)
    for (const k in this._screens) this.root.append(this._screens[k].el)
    this.root.append(this.bigMap.el, this.touch.rotateEl)

    // Typing in a field must not drive the game.
    const guard = (e) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text' && e.key !== 'Escape') e.stopPropagation()
    }
    this.root.addEventListener('keydown', guard)
    this.root.addEventListener('keyup', guard)
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    this.showScreen('menu')
  }

  on(event, cb) {
    if (!this._cbs.has(event)) this._cbs.set(event, new Set())
    this._cbs.get(event).add(cb)
    return () => this._cbs.get(event).delete(cb)
  }

  emit(event, data) {
    const set = this._cbs.get(event)
    if (set) for (const cb of [...set]) cb(data)
  }

  showScreen(name) {
    if (!SCREENS.includes(name)) throw new Error('Unknown screen: ' + name)
    if (this.screen === name) return
    const prev = this.screen
    this.screen = name
    if (this.root.contains(document.activeElement)) document.activeElement.blur()
    if (prev && this._screens[prev]) this._screens[prev].hide()
    for (const s of SCREENS) this.root.classList.toggle('nv-s-' + s, s === name)
    if (name !== 'pause' || prev !== 'game') this.bigMap.close()
    this.hud.closeChat()
    this.scoreboard.hide()
    if (name !== 'game' && name !== 'pause') this.hideDeath()
    if (name === 'menu' || name === 'lobby') this.setStatus('')
    if (this._screens[name]) this._screens[name].show()
    this.touch.refresh()
  }

  setLoading(fraction, text) { this._screens.loading.set(fraction, text) }

  setStatus(text, kind = 'info') {
    this._screens.menu.setStatus(text, kind)
    this._screens.lobby.setStatus(text, kind)
  }

  setLobby(state) {
    this.lobby = state
    this._screens.lobby.set(state)
    this._screens.results.refreshButtons()
    this.touch.refresh()
  }

  // Optional: missions offered by the solo button. Same shape as in setLobby.
  setMissions(missions) {
    this.missions = missions || []
    this._screens.menu.setMissions(this.missions)
  }

  // Optional: 'art' (default) draws the sunset; 'scene' lets the 3D canvas show behind the menus.
  setBackdrop(kind) { this.root.classList.toggle('nv-live', kind === 'scene') }

  showDeath(o) {
    this._death.show(o)
    this.touch.refresh()
  }

  hideDeath() {
    this._death.hide()
    this.touch.refresh()
  }

  showResults(o) {
    this._screens.results.set(o)
    this.showScreen('results')
  }

  // Closes the top-most layer (chat, map, sub-panel). Returns true when it used the key press.
  handleBack() {
    if (this.hud.chatOpen) { this.hud.closeChat(); return true }
    if (this.bigMap.isOpen) { this.bigMap.close(); return true }
    const s = this._screens[this.screen]
    return !!(s && s.back && s.back())
  }

  playerName() {
    return this.settings.get('name').trim() || this._screens.menu.guest
  }

  leaveLobby() {
    this.lobby = null
    this.emit('lobbyLeave')
    if (this.screen === 'lobby') this.showScreen('menu')
  }

  _settingChanged(key, value) {
    if (key === 'lang') {
      this.root.lang = value
      retranslate(this.root)
      for (const k in this._screens) this._screens[k].relang?.()
      this.hud.relang()
      this.scoreboard.relang()
      this._death.relang()
      this.minimap.relang()
      this.bigMap.relang()
    }
    this.emit('setting', { key, value })
  }
}
