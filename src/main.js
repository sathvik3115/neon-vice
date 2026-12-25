import { UI } from './ui/UI.js'
import { Input } from './core/Input.js'
import { Game, MISSIONS, MODES } from './game/Game.js'
import { Net } from './game/Net.js'
import { Voice } from './game/Voice.js'
import { CHARACTERS } from './chars/presets.js'
import { CharacterPreview } from './chars/Preview.js'
import * as audioMod from './audio/Audio.js'
import { slow } from './core/assets.js'
import { addStrings, t } from './ui/i18n.js'

addStrings('en', { 'load.slow': 'Slow connection, still loading the city', 'load.failed': 'The city could not be loaded. Check your connection and reload the page.' })
addStrings('nl', { 'load.slow': 'Trage verbinding, de stad wordt nog geladen', 'load.failed': 'De stad kon niet worden geladen. Controleer je verbinding en laad de pagina opnieuw.' })

// Kept in the first download on purpose: some networks stall later requests to the site's own host.
function makePreview(canvas) {
  const impl = new CharacterPreview(canvas)
  const find = (id) => (CHARACTERS.find(c => c.id === id) || CHARACTERS[0]).look
  return {
    setLook(id) { impl.setLook(find(id)) },
    setSize(w, h) { impl.setSize(w, h) },
    start() { impl.start() },
    stop() { impl.stop() },
    dispose() { impl.dispose() },
  }
}

const canvas = document.getElementById('game')
const ui = new UI(document.getElementById('ui'))
const input = new Input(canvas)
input.touch = ui.touch
const game = new Game({ canvas, ui, input })
ui.connect(game) // ui: weapon wheel, touch buttons and statistics read the game
window.__nv = { game, ui, input, get net() { return net } }

let net = null
let lobby = null
let ready = false // the city's base files are in; without them no match can start
const loaded = () => ready || (ui.setStatus(t('load.failed'), 'error'), false)

function fail(e) {
  console.error(e)
  ui.setStatus(String(e?.message || e), 'error')
}

function setLobby(state) {
  lobby = state
  ui.setLobby({ ...state, modes: MODES, missions: MISSIONS })
}

// voice: the group call of the room, closed together with the connection
function openVoice() {
  net.voice = new Voice({ net, audio: () => game.audio, ptt: ui.settings.get('voicePtt'), onChange: (v) => ui.setVoice(v), onNote: (key) => ui.voice.note(key) })
}

function leaveNet() {
  net?.close()
  net = null
  lobby = null
}

async function boot() {
  ui.setMissions?.(MISSIONS)
  ui.setCharacters?.(CHARACTERS.map(c => ({ id: c.id, name: c.name, get tagline() { return c.tagline } })), makePreview)
  ui.setBackdrop?.('scene')
  // a mirror that is still filling or a slow line: say so instead of looking stuck
  slow.on = () => { if (ready) return; const note = document.getElementById('boot-note'); if (note) note.textContent = t('load.slow'); ui.setStatus(t('load.slow'), 'info') }
  try {
    await game.init()
    ready = true
    ui.setStatus('')
  } catch (e) {
    console.error(e)
    ui.setStatus(t('load.failed'), 'error')
    ui.setBackdrop?.('art')
  }
  document.getElementById('boot')?.remove()
  // developer shortcut: /?solo=freeroam&pos=676,1000&hour=22&god=1 starts straight into a match
  const q = new URLSearchParams(location.search)
  if (q.has('solo') && ready) {
    await game.start({ mode: 'coop', missionId: q.get('solo') || 'freeroam', name: q.get('name') || 'Dev', hour: q.has('hour') ? +q.get('hour') : 16.5, character: q.get('char') || ui.character || null }).catch(fail)
    if (q.has('god')) game.debug.god = true
    if (q.has('pos')) { const [x, z] = q.get('pos').split(',').map(Number); game.local.teleport(x, (game.nav.heightAt(x, z) ?? 5) + 1.5, z, 0) }
  }
  try { game.audio = audioMod.createAudio(game.quality?.name)/* nv-audio: memory budget */; game.applySettings() } catch (e) { console.warn('[audio]', e) }
}

ui.on('solo', ({ name, missionId, character }) => {
  if (!loaded()) return
  leaveNet()
  game.start({ mode: 'coop', missionId: missionId || 'freeroam', name: name || ui.playerName(), character: character || ui.character || null }).catch(fail)
})

// economy: the Continue entry
ui.on('continue', ({ name, character }) => {
  if (!loaded()) return
  leaveNet()
  game.systems.get('save').resume({ name: name || ui.playerName(), character: character || ui.character || null }).catch(fail)
})

ui.on('host', async ({ name, character }) => {
  if (!loaded()) return
  leaveNet()
  ui.setStatus('Creating room', 'info')
  try {
    net = new Net({ name: name || ui.playerName(), character: character || ui.character || null, onLobby: setLobby, onStart: startFromNet, onClosed: netClosed })
    openVoice() // voice
    await net.host()
    ui.showScreen('lobby')
  } catch (e) { fail(e); leaveNet() }
})

ui.on('join', async ({ name, code, character }) => {
  if (!loaded()) return
  leaveNet()
  ui.setStatus('Connecting', 'info')
  try {
    net = new Net({ name: name || ui.playerName(), character: character || ui.character || null, onLobby: setLobby, onStart: startFromNet, onClosed: netClosed })
    openVoice() // voice
    await net.join(code)
    ui.showScreen('lobby')
  } catch (e) { fail(e); leaveNet() }
})

ui.on('lobbySetTeam', ({ team }) => net?.setTeam(team))
ui.on('lobbySetCharacter', ({ character }) => net?.setCharacter(character))
ui.on('lobbySetOptions', (o) => net?.setOptions(o))
ui.on('lobbyStart', (o) => net?.startMatch(o))
ui.on('lobbyLeave', () => { leaveNet(); if (game.state !== 'menu') game.toMenu() })
ui.on('quitToMenu', () => {
  // back to the room when there is one, otherwise the main menu
  if (net && net.open && game.state !== 'menu') { game.stopMatch(); input.exitLock(); net.backToLobby(); ui.showScreen('lobby') } else { leaveNet(); game.toMenu() }
})
ui.on('returnToLobby', () => {
  if (net && net.open) { game.stopMatch(); input.exitLock(); net.backToLobby(); ui.showScreen('lobby') } else { leaveNet(); game.toMenu() }
})
ui.on('resume', () => { ui.showScreen('game'); input.requestLock() })
ui.on('respawn', () => game.respawn())
ui.on('chat', ({ text }) => { if (net) net.chat(text); else ui.hud.chat(ui.playerName(), text, game.player?.team || 1) })
ui.on('setting', () => game.applySettings?.())
// voice
ui.on('voiceKey', ({ down }) => net?.voice?.key(down))
ui.on('voiceMic', () => net?.voice?.setMic(!net.voice.want))
ui.on('voiceHear', () => net?.voice?.setHear(!net.voice.hear))
ui.on('voiceMute', ({ id }) => net?.voice?.mute(id))
ui.on('setting', ({ key, value }) => { if (key === 'voicePtt') net?.voice?.setPtt(value) })
ui.on('mapWaypoint', ({ x, z }) => { game.waypoint = { x, z } })

function startFromNet(o) {
  game.start({ mode: o.mode, missionId: o.missionId, net, name: net.name, team: o.team, hour: o.hour, character: o.character || null }).catch(fail)
}

function netClosed(reason) {
  ui.setStatus(reason || 'Disconnected', 'warn')
  net = null
  lobby = null
  game.net = null
  if (game.state !== 'menu') game.toMenu(); else ui.showScreen('menu')
  ui.setStatus(reason || 'Disconnected', 'warn')
}

boot()
