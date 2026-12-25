import { Engine } from './Engine.js'
import { Lobby }  from './Lobby.js'
import { MISSIONS } from './MissionManager.js'

const canvas = document.getElementById('game-canvas')
const lobby  = new Lobby()
let engine   = null

// --- Populate mission selector ---
const sel = document.getElementById('mission-select')
if (sel) {
  sel.innerHTML = ''
  for (const m of MISSIONS) {
    const opt = document.createElement('option')
    opt.value = m.id
    opt.textContent = m.name
    sel.appendChild(opt)
  }
}

lobby.init()
lobby.show()

// --- Host ---
lobby.onHost(async (name) => {
  lobby.setStatus('Creating room…', 'info')
  engine = new Engine(canvas)
  try {
    const code = await engine.net.host(name)
    lobby.setRoomCode(code)
    lobby.setStatus(`Room ready. Share code: ${code}`, 'ok')
    lobby.updatePlayers(engine.net.players)

    // Update player list as others join
    engine.net.on('join', (id, team) => {
      lobby.updatePlayers(engine.net.players)
    })
  } catch (e) {
    lobby.setStatus('Failed to create room: ' + e.message, 'error')
  }
})

// --- Join ---
lobby.onJoin(async (code, name) => {
  lobby.setStatus('Connecting…', 'info')
  engine = new Engine(canvas)
  try {
    const { id, players } = await engine.net.join(code, name)
    lobby.setStatus('Connected! Waiting for host to start…', 'ok')
    lobby.updatePlayers(players)

    // Wait for host to start
    engine.net.on('mission', state => {
      if (state.type === 'start') _startGame(state.missionId)
    })
  } catch (e) {
    lobby.setStatus('Could not connect: ' + e.message, 'error')
  }
})

// --- Start (host only) ---
lobby.onStart(async (missionId) => {
  lobby.setStatus('Loading world…', 'info')
  _startGame(missionId)
  // Tell clients to start
  engine.net.sendMissionUpdate({ type: 'start', missionId })
})

// --- Single player quick-start ---
document.getElementById('btn-solo')?.addEventListener('click', async () => {
  lobby.setStatus('Loading world…', 'info')
  engine = new Engine(canvas)
  await engine.net.host('Solo')
  _startGame('intro')
})

async function _startGame(missionId) {
  lobby.hide()
  document.getElementById('loading-screen').style.display = 'flex'

  await engine.loadWorld((ev) => {
    const bar = document.getElementById('loading-bar-inner')
    const txt = document.getElementById('loading-text')
    if (ev.type === 'bytes') {
      if (bar && ev.pct !== null) bar.style.width = ev.pct + '%'
      const size = ev.totMb ? `${ev.mb} / ${ev.totMb} MB` : `${ev.mb} MB`
      if (txt) txt.textContent = `Downloading ${ev.label}… ${size}`
    } else {
      const pct = Math.round((ev.loaded / ev.total) * 100)
      if (bar) bar.style.width = pct + '%'
      if (txt) txt.textContent = `Loading map… ${ev.loaded} / ${ev.total} chunks`
    }
  })

  document.getElementById('loading-screen').style.display = 'none'
  engine.startGame(missionId)
}
