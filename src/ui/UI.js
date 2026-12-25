import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/rajdhani/latin-700.css'
import '@fontsource/yellowtail/latin-400.css'
import '@fontsource/monoton/latin-400.css'
import './ui.css'
import { h, retranslate } from './dom.js'
import { t, getLang, hasKey } from './i18n.js'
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
import { Nav } from './nav.js'
import { MenuPanel } from './menupanel.js'
import { Phone } from './phone.js'
import { Stage } from './stage.js'
import { Link } from './link.js'
import { Places } from './places.js'
import { News } from './news.js'
import { Inventory } from './inventory.js'
import { WeaponWheel } from './wheel.js'
import { VoiceUI } from './voice.js' // voice:
import { CharacterScreen } from './screens/character.js'
import { CharacterPreview } from '../chars/Preview.js' // chars: draws customised characters too
import { baseId } from '../chars/custom.js'

const SCREENS = ['menu', 'lobby', 'loading', 'game', 'pause', 'results']

export class UI {
  constructor(container) {
    this._cbs = new Map()
    this.settings = new Settings((key, value) => this._settingChanged(key, value))
    this.screen = null
    this.lobby = null
    this.missions = []
    this.characters = []

    this.root = h('div.root', { lang: this.settings.get('lang') })
    this._art = h('div.backdrop', null, makeBackdrop())
    this.root.append(this._art)
    container.append(this.root)

    this.link = new Link(this)
    this.nav = new Nav(this)
    this.stage = new Stage()
    this.menuPanel = new MenuPanel(this)
    this.phone = new Phone(this)
    this._chars = new CharacterScreen(this)
    this.voice = new VoiceUI(this) // voice: before the screens that show it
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
    this.wheel = new WeaponWheel(this)
    this.places = new Places(this)
    this.news = new News(this)
    this.bag = new Inventory(this)
    this.root.append(this.hud.el, this.touch.el, this.wheel.el, this._death.el, this.scoreboard.el)
    for (const k in this._screens) this.root.append(this._screens[k].el)
    this.root.append(this._chars.el, this.phone.el, this.menuPanel.el, this.bag.el, this.bigMap.el, this.touch.rotateEl)

    // Typing in a field must not drive the game.
    const guard = (e) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text' && e.key !== 'Escape') e.stopPropagation()
    }
    this.root.addEventListener('keydown', guard)
    this.root.addEventListener('keyup', guard)
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    this.showScreen('menu')
  }

  // Once, after the game exists: gives the interface its weapons, situation and statistics.
  connect(game) {
    this.link.connect(game)
    this.places.connect(game)
    this.minimap.map.connect(game)
    this.news.connect(game)
    this.bag.connect(game)
  }

  text(key, vars) { return t(key, vars) }

  number(v, digits = 0) { return (+v || 0).toLocaleString(getLang() === 'nl' ? 'nl-NL' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits }) }

  // Name or description of a mission or mode: a string key, a getter, or plain text with an optional `<kind>.<id>.<field>` key.
  label(kind, m, field = 'name') {
    if (!m) return ''
    if (m.key) return t(field === 'name' ? m.key : m.key + 'Desc')
    const own = m[field] || ''
    if (hasKey(own)) return t(own)
    const k = `${kind}.${m.id}.${field}`
    return hasKey(k) ? t(k) : own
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
    this._chars.close()
    this.wheel.close(false)
    this.menuPanel.close()
    this.phone.close()
    this.bag.close()
    if (name === 'menu' || name === 'lobby' || name === 'loading') { this.places.clear(); this.minimap.map.clear() }
    if (name !== 'game' && name !== 'pause') { this.hud.resetCinema(); this.hud.setZone(null) }
    if (name === 'game') this.stage.release()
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

  // voice: what the group call looks like now, null outside a room
  setVoice(view) { this.voice.set(view) }

  setLobby(state) {
    const joined = state && !this.lobby
    this.lobby = state
    this._screens.lobby.set(state)
    if (joined) queueMicrotask(() => this._announceCharacter())
    this._screens.results.refreshButtons()
    this.touch.refresh()
  }

  // Optional: missions offered by the solo button. Same shape as in setLobby.
  setMissions(missions) {
    this.missions = missions || []
    this._screens.menu.setMissions(this.missions)
  }

  // list: [{ id, name, tagline }]; name and tagline may be text or keys from addStrings.
  // makePreview(canvas) returns { setLook, setSize, start, stop, dispose }.
  setCharacters(list, makePreview) {
    this.characters = list || []
    this.stage.make = makePreview ? (canvas) => new CharacterPreview(canvas) : null // chars
    if (this.characters.length && !this.characterInfo(this.settings.get('character'))) this.settings.set('character', this.characters[0].id)
    if (this.screen === 'lobby') { this._screens.lobby.relang(); this._screens.lobby.stageOn() }
  }

  // chars: the id alone, and the id with the player's own changes behind it (chars/custom.js)
  get characterId() { return this.settings.get('character') || null }
  get character() { const id = this.characterId; return id ? this.settings.get('looks')[id] || id : null }
  // remembers how a character looks from now on; the game calls it after a visit to the barber
  keepLook(code) {
    const id = baseId(code), looks = { ...this.settings.get('looks') }
    if (!this.characterInfo(id) || (looks[id] || id) === code) return
    if (code === id) delete looks[id]; else looks[id] = code
    this.settings.set('looks', looks)
  }

  characterInfo(id) { id = baseId(id); return this.characters.find((c) => c.id === id) || null }

  // Shows or hides the Continue entry on the main menu.
  setContinue(o) { this._screens.menu.setContinue(o || { available: false }) }

  // The room hears about a remembered choice once, unless it already knows.
  _announceCharacter() {
    const me = this.lobby?.players?.find((p) => p.id === this.lobby.localId)
    if (this.lobby && this.character && me?.character !== this.character) this.emit('lobbySetCharacter', { character: this.character })
  }

  overlayChanged() {
    this.root.classList.toggle('nv-panelled', this.menuPanel.isOpen || this.bag.isOpen)
    this.root.classList.toggle('nv-phoned', this.phone.isOpen)
    this.touch.refresh()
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
    if (this.menuPanel.isOpen) { this.menuPanel.close(); return true }
    if (this.bag.isOpen) { this.bag.close(); return true }
    if (this.phone.isOpen) { this.phone._back(); return true }
    if (this._chars.close()) return true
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
      this._chars.relang()
      this.menuPanel.relang()
      this.phone.relang()
      this.bag.relang()
    }
    if (key === 'character' || key === 'looks') { // chars
      this.stage.look(this.character)
      this._chars.changed()
      this._screens.lobby.relang()
      if (this.lobby && this.screen === 'lobby') this.emit('lobbySetCharacter', { character: this.character })
    }
    if (key.startsWith('map') && this.minimap) { this.minimap.look(); this.minimap.map.touch() }
    if (key === 'subtitles' && !value) this.hud.clearSubtitle()
    this.emit('setting', { key, value })
  }
}
