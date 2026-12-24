// Pre-game lobby screen
export class Lobby {
  constructor() {
    this._el     = document.getElementById('lobby')
    this._form   = document.getElementById('lobby-form')
    this._code   = document.getElementById('lobby-code')
    this._status = document.getElementById('lobby-status')
    this._playerList = document.getElementById('player-list')
    this._hostBtn  = document.getElementById('btn-host')
    this._joinBtn  = document.getElementById('btn-join')
    this._startBtn = document.getElementById('btn-start')
    this._missionSel = document.getElementById('mission-select')
    this._onHost   = null
    this._onJoin   = null
    this._onStart  = null
  }

  show() { this._el.style.display = 'flex' }
  hide() { this._el.style.display = 'none' }

  onHost(cb)  { this._onHost  = cb }
  onJoin(cb)  { this._onJoin  = cb }
  onStart(cb) { this._onStart = cb }

  init() {
    this._hostBtn?.addEventListener('click', () => {
      const name = document.getElementById('input-name')?.value.trim() || 'Player'
      this._onHost?.(name)
    })

    this._joinBtn?.addEventListener('click', () => {
      const name = document.getElementById('input-name')?.value.trim() || 'Player'
      const code = document.getElementById('input-code')?.value.trim()
      if (code) this._onJoin?.(code, name)
      else this.setStatus('Enter a room code to join.', 'warn')
    })

    this._startBtn?.addEventListener('click', () => {
      const missionId = this._missionSel?.value ?? 'intro'
      this._onStart?.(missionId)
    })
  }

  setRoomCode(code) {
    if (this._code) {
      this._code.textContent = code
      this._code.style.display = 'block'
    }
    // Show start controls only for host
    if (this._startBtn) this._startBtn.style.display = 'inline-block'
    if (this._missionSel) this._missionSel.style.display = 'inline-block'
  }

  setStatus(msg, type = 'info') {
    if (!this._status) return
    this._status.textContent = msg
    this._status.className   = `lobby-status ${type}`
  }

  updatePlayers(players) {
    if (!this._playerList) return
    this._playerList.innerHTML = ''
    for (const [id, p] of Object.entries(players)) {
      const li = document.createElement('li')
      li.textContent = `${(p.name ?? id).slice(0, 12)} — Team ${p.team === 1 ? 'A' : 'B'}`
      this._playerList.appendChild(li)
    }
  }
}
