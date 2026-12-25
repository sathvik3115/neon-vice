// Preview harness: /tools/preview/ui.html?screen=menu|lobby|loading|game|pause|results|death|bigmap|scoreboard
// Extras: touch=1, lang=en|nl, sub=settings|controls|solo|quit|join, guest=1, car=1, solo=1, kind=<banner kind>,
// spectate=1, live=1, still=1 (freeze motion), quiet=1 (no transient HUD events), nomap=1.
import { UI } from '../../src/ui/UI.js'
import { missingKeys } from '../../src/ui/i18n.js'

const q = new URLSearchParams(location.search)
const on = (k) => q.get(k) === '1'
const screenName = q.get('screen') || 'menu'

const stage = document.getElementById('stage')
paintScene(stage.querySelector('canvas'))

const ui = new UI(stage)
window.ui = ui
window.events = []
for (const e of ['solo', 'host', 'join', 'lobbyStart', 'lobbySetTeam', 'lobbySetOptions', 'lobbyLeave', 'resume', 'quitToMenu', 'respawn', 'chat', 'setting', 'mapWaypoint', 'returnToLobby', 'mapToggle']) {
  ui.on(e, (d) => { window.events.push([e, d]); console.log('[event]', e, JSON.stringify(d ?? null)) })
}
if (q.get('lang')) ui.settings.set('lang', q.get('lang'))
if (on('touch')) ui.touch.setActive(true)
if (on('live')) ui.setBackdrop('scene')

const miss = missingKeys()
if (miss.en.length || miss.nl.length) console.error('Missing translations', JSON.stringify(miss))

const modes = [
  { id: 'coop', name: 'Co-op', desc: 'Everyone against the city. Finish the job together.' },
  { id: 'rivals', name: 'Rivals', desc: 'Two crews race for the same score. Expect gunfire.' },
  { id: 'last', name: 'Last team standing', desc: 'No respawns. The last crew alive takes the round.' },
]
const missions = [
  { id: 'heist', name: 'Ocean Drive heist', desc: 'Empty the vault and reach the marina before the police do.', modes: ['coop', 'rivals', 'solo'] },
  { id: 'cargo', name: 'Midnight cargo', desc: 'Steal the truck from the docks and keep it in one piece.', modes: ['coop', 'rivals', 'solo'] },
  { id: 'courier', name: 'The courier', desc: 'Three drops, one fast car, eight minutes.', modes: ['coop', 'solo'] },
  { id: 'turf', name: 'Leaf Links turf war', desc: 'Hold the golf course until the clock runs out.', modes: ['rivals', 'last'] },
  { id: 'rooftop', name: 'Rooftop showdown', desc: 'Close range, high up, nowhere to run.', modes: ['last'] },
]
const names = ['Rico', 'Carmen', 'Dex', 'Lola Vandermeersch', 'Sonny', 'Vega', 'Marlo', 'Nico']
const lobby = {
  code: 'VX4K9P', isHost: !on('guest'), localId: on('guest') ? 'p2' : 'p1', mode: 'rivals', missionId: 'heist', modes, missions,
  players: names.slice(0, 7).map((name, i) => ({ id: 'p' + (i + 1), name, team: (i % 2) + 1, isHost: i === 0 })),
}
ui.setMissions(missions)
ui.on('lobbySetOptions', (o) => { Object.assign(lobby, o); ui.setLobby({ ...lobby }) })
ui.on('lobbySetTeam', ({ team }) => {
  lobby.players = lobby.players.map((p) => (p.id === lobby.localId ? { ...p, team } : p))
  ui.setLobby({ ...lobby })
})
ui.on('resume', () => ui.showScreen('game'))
ui.on('quitToMenu', () => ui.showScreen('menu'))
ui.on('respawn', () => ui.hideDeath())
ui.on('chat', ({ text }) => ui.hud.chat('Rico', text, 1))

const rows = names.map((name, i) => ({
  id: 'p' + (i + 1), name, team: (i % 2) + 1, kills: [14, 11, 9, 9, 6, 4, 2, 1][i], deaths: [5, 7, 4, 9, 6, 8, 7, 10][i],
  alive: i !== 3 && i !== 6, ping: [22, 41, 38, 96, 54, 61, 180, 47][i], isLocal: i === 0,
}))

const bounds = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }
if (!on('nomap')) ui.minimap.setMap(fakeMap(), bounds)
let waypoint = { x: 330, z: -260, kind: 'waypoint', label: 'Waypoint' }
ui.on('mapWaypoint', ({ x, z }) => { waypoint = { ...waypoint, x, z } })

const car = on('car')
const solo = on('solo')
const state = {
  hp: 82, armor: 45, cash: 12450, wanted: 3,
  weapon: { id: 'uzi', name: 'Uzi 9mm', clip: 24, reserve: 180 },
  inVehicle: car, speedKmh: 0, vehicleName: car ? 'Cheetah Spider' : '', radio: car ? 'Flash FM' : null,
  prompt: car ? null : '[F] Get in the Cheetah Spider',
  objective: { title: 'Ocean Drive heist', text: 'Take the bag to the marina and lose the police.', progress: 0.4, timer: 222 },
  zone: 'Ocean Beach', clock: '18:42', aiming: false, spread: 0.2,
  teams: solo ? null : { a: { alive: 4, score: 3 }, b: { alive: 2, score: 2 }, mine: 1 },
}
ui.touch.setContext({ onFoot: !car, inVehicle: car, canEnter: !car, canInteract: !car && on('interact') })

function blips() {
  return [
    { x: 300, z: 210, kind: 'mate', label: 'Dex' },
    { x: 180, z: 150, kind: 'mate', label: 'Sonny' },
    { x: 262, z: 118, kind: 'enemy' },
    { x: 200, z: 235, kind: 'police' },
    { x: 620, z: 560, kind: 'objective', label: 'Marina' },
    { x: 270, z: 172, kind: 'vehicle' },
    { x: 215, z: 205, kind: 'pickup' },
    { x: 290, z: 95, kind: 'shop', label: 'Ammunation' },
    { x: -420, z: 330, kind: 'shop', label: 'Hardware' },
    waypoint,
  ]
}

let t0 = performance.now()
let frames = 0
let cost = 0
function frame(now) {
  const t = on('still') ? 3 : (now - t0) / 1000
  state.speedKmh = car ? 96 + Math.sin(t / 2) * 60 : 0
  state.spread = 0.25 + Math.sin(t * 3) * 0.15
  state.objective.timer = Math.max(0, 222 - t)
  const a = performance.now()
  ui.hud.update(state)
  ui.minimap.update({ x: 240 + Math.sin(t / 6) * 20, z: 160, heading: 0.7 + Math.sin(t / 4) * 0.5, blips: blips() })
  cost += performance.now() - a
  frames++
  window.frameCost = cost / frames
  requestAnimationFrame(frame)
}
window.state = state

const inRoom = !solo
switch (screenName) {
  case 'menu':
    ui.showScreen('menu')
    if (q.get('status')) ui.setStatus('Could not reach that room. Check the code and try again.', q.get('status'))
    break
  case 'lobby':
    ui.setLobby(lobby)
    ui.showScreen('lobby')
    ui.setStatus('Vega joined the room', 'ok')
    break
  case 'loading':
    ui.showScreen('loading')
    ui.setLoading(0.62, 'Building Ocean Beach')
    break
  case 'results':
    if (inRoom) ui.setLobby(lobby)
    ui.showResults({
      title: solo ? 'Mission passed' : 'Victory', subtitle: 'Ocean Drive heist', winnerTeam: solo ? null : 1, rows: solo ? [] : rows,
      stats: [{ label: 'Time', value: '7:42' }, { label: 'Cash taken', value: '$48,200' }, { label: 'Accuracy', value: '41%' }, { label: 'Best driver', value: 'Carmen' }],
    })
    break
  default: {
    if (inRoom) ui.setLobby(lobby)
    ui.showScreen('game')
    requestAnimationFrame(frame)
    if (screenName === 'pause') ui.showScreen('pause')
    else if (screenName === 'death') ui.showDeath(on('spectate') ? { killer: 'Vega', respawnIn: null } : { killer: 'Vega', respawnIn: q.has('in') ? +q.get('in') : 5 })
    else if (screenName === 'bigmap') setTimeout(() => ui.bigMap.toggle(), 80)
    else if (screenName === 'scoreboard') { ui.scoreboard.set(rows); ui.scoreboard.show() }
    if (screenName === 'game' && !on('quiet')) {
      ui.hud.notify('Mission checkpoint saved', 'ok')
      ui.hud.notify('Police are searching Ocean Beach', 'warn')
      if (!solo) {
        ui.hud.killfeed({ killer: 'Rico', victim: 'Marlo', weapon: 'uzi', killerTeam: 1, victimTeam: 2 })
        ui.hud.killfeed({ killer: 'Carmen', victim: 'Sonny', weapon: 'sniper rifle', killerTeam: 2, victimTeam: 1 })
        ui.hud.chat('Dex', 'Meet at the marina, I have a boat', 1)
        ui.hud.chat('Sonny', 'Two of them behind the hotel', 1)
      }
      ui.hud.zoneChanged('Ocean Beach')
      ui.hud.damageFrom(2.2)
      ui.hud.hitmarker(true)
      setTimeout(() => { state.cash += 500 }, 200)
      if (q.get('kind')) ui.hud.banner(q.get('title') || 'Mission passed', q.get('text') || 'Respect and $5,000', q.get('kind'))
    }
  }
}
const sub = q.get('sub')
if (sub) {
  const s = ui._screens[screenName]
  if (sub === 'join') s.items.join.click()
  else s.items[sub].click()
}
window.ready = true

function paintScene(c) {
  const draw = () => {
    c.width = innerWidth
    c.height = innerHeight
    const x = c.getContext('2d')
    const W = c.width
    const H = c.height
    const sky = x.createLinearGradient(0, 0, 0, H * 0.55)
    sky.addColorStop(0, '#4fb4ee')
    sky.addColorStop(1, '#fbe6c4')
    x.fillStyle = sky
    x.fillRect(0, 0, W, H)
    const cols = ['#ffd9e4', '#fff6e0', '#c9f1ea', '#ffe3b5', '#f7f7f7', '#d6e6ff']
    let px = 0
    for (let i = 0; px < W; i++) {
      const w = W * (0.07 + ((i * 37) % 11) / 140)
      const h = H * (0.18 + ((i * 53) % 13) / 48)
      x.fillStyle = cols[i % cols.length]
      x.fillRect(px, H * 0.56 - h, w, h)
      x.fillStyle = 'rgba(70,110,150,.35)'
      for (let wy = H * 0.56 - h + 14; wy < H * 0.54; wy += 26) for (let wx = px + 10; wx < px + w - 14; wx += 24) x.fillRect(wx, wy, 12, 13)
      px += w
    }
    const road = x.createLinearGradient(0, H * 0.56, 0, H)
    road.addColorStop(0, '#d9cdb4')
    road.addColorStop(0.2, '#a7a4a5')
    road.addColorStop(1, '#8d8b90')
    x.fillStyle = road
    x.fillRect(0, H * 0.56, W, H * 0.44)
    x.fillStyle = '#fff'
    for (let i = 0; i < 8; i++) x.fillRect(W / 2 - (2 + i * 3), H * (0.6 + i * 0.055), 4 + i * 6, H * 0.03)
  }
  draw()
  addEventListener('resize', draw)
}

function fakeMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d')
  x.fillStyle = '#2b7fb0'
  x.fillRect(0, 0, 1024, 1024)
  x.fillStyle = '#e8d6a4'
  x.beginPath()
  x.roundRect(120, 70, 800, 880, 120)
  x.fill()
  x.fillStyle = '#7fae72'
  x.beginPath()
  x.roundRect(150, 100, 710, 820, 100)
  x.fill()
  x.fillStyle = '#9a94a8'
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let gx = 170; gx < 830; gx += 66) for (let gz = 120; gz < 890; gz += 58) {
    if (r() > 0.86) continue
    x.fillStyle = ['#b9b2c4', '#a59db4', '#c8bfb4', '#d2c6c9'][(r() * 4) | 0]
    x.fillRect(gx + 8, gz + 8, 22 + r() * 26, 18 + r() * 24)
  }
  x.strokeStyle = '#4a4658'
  x.lineWidth = 11
  for (let g = 170; g <= 850; g += 132) { x.beginPath(); x.moveTo(g, 110); x.lineTo(g, 910); x.stroke() }
  for (let g = 120; g <= 910; g += 116) { x.beginPath(); x.moveTo(160, g); x.lineTo(850, g); x.stroke() }
  return c.toDataURL()
}
