import { UI } from './ui/UI.js'
import { Input } from './core/Input.js'
import { Game, MISSIONS, MODES } from './game/Game.js'
import { Net } from './game/Net.js'
import { CHARACTERS } from './chars/presets.js'

// the 3D preview is optional: the menu works without it while it is being built
const previewMods = import.meta.glob('./chars/Preview.js')

function makePreview(canvas) {
  let impl = null, look = null, size = null, running = false, dead = false
  const load = previewMods['./chars/Preview.js']
  load?.().then((m) => {
    if (dead) return
    impl = new m.CharacterPreview(canvas)
    if (size) impl.setSize(size[0], size[1])
    if (look) impl.setLook(look)
    if (running) impl.start()
  }).catch((e) => console.warn('[preview]', e))
  const find = (id) => (CHARACTERS.find(c => c.id === id) || CHARACTERS[0]).look
  return {
    setLook(id) { look = find(id); impl?.setLook(look) },
    setSize(w, h) { size = [w, h]; impl?.setSize(w, h) },
    start() { running = true; impl?.start() },
    stop() { running = false; impl?.stop() },
    dispose() { dead = true; impl?.dispose(); impl = null },
  }
}

const canvas = document.getElementById('game')
const ui = new UI(document.getElementById('ui'))
const input = new Input(canvas)
input.touch = ui.touch
const game = new Game({ canvas, ui, input })
window.__nv = { game, ui, input, get net() { return net } }

let net = null
let lobby = null

function fail(e) {
  console.error(e)
  ui.setStatus(String(e?.message || e), 'error')
}

function setLobby(state) {
  lobby = state
  ui.setLobby({ ...state, modes: MODES, missions: MISSIONS })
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
  try {
    await game.init()
  } catch (e) {
    fail(e)
    ui.setBackdrop?.('art')
  }
  document.getElementById('boot')?.remove()
  // developer shortcut: /?solo=freeroam&pos=676,1000&hour=22&god=1 starts straight into a match
  const q = new URLSearchParams(location.search)
  if (q.has('solo')) {
    await game.start({ mode: 'coop', missionId: q.get('solo') || 'freeroam', name: q.get('name') || 'Dev', hour: q.has('hour') ? +q.get('hour') : 16.5, character: q.get('char') || ui.character || null }).catch(fail)
    if (q.has('god')) game.debug.god = true
    if (q.has('pos')) { const [x, z] = q.get('pos').split(',').map(Number); game.local.teleport(x, (game.nav.heightAt(x, z) ?? 5) + 1.5, z, 0) }
  }
  import('./audio/Audio.js').then((m) => { game.audio = m.createAudio ? m.createAudio() : new m.Audio(); game.applySettings() }).catch(() => {})
}

ui.on('solo', ({ name, missionId, character }) => {
  leaveNet()
  game.start({ mode: 'coop', missionId: missionId || 'freeroam', name: name || ui.playerName(), character: character || ui.character || null }).catch(fail)
})

ui.on('host', async ({ name, character }) => {
  leaveNet()
  ui.setStatus('Creating room', 'info')
  try {
    net = new Net({ name: name || ui.playerName(), character: character || ui.character || null, onLobby: setLobby, onStart: startFromNet, onClosed: netClosed })
    await net.host()
    ui.showScreen('lobby')
  } catch (e) { fail(e); leaveNet() }
})

ui.on('join', async ({ name, code, character }) => {
  leaveNet()
  ui.setStatus('Connecting', 'info')
  try {
    net = new Net({ name: name || ui.playerName(), character: character || ui.character || null, onLobby: setLobby, onStart: startFromNet, onClosed: netClosed })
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
