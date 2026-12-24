export class HUD {
  constructor() {
    this._el = document.getElementById('hud')
    this._hp       = document.getElementById('hud-hp')
    this._hpBar    = document.getElementById('hud-hp-bar')
    this._ammo     = document.getElementById('hud-ammo')
    this._mission  = document.getElementById('hud-mission')
    this._killFeed = document.getElementById('hud-killfeed')
    this._chat     = document.getElementById('hud-chat')
    this._chatLog  = document.getElementById('hud-chat-log')
    this._crosshair = document.getElementById('crosshair')
    this._notif    = document.getElementById('hud-notif')
    this._vehicleHint = document.getElementById('hud-vehicle-hint')
    this._killFeedItems = []
  }

  show() { this._el.style.display = 'block' }
  hide() { this._el.style.display = 'none' }

  update(player, missions, nearVehicle) {
    if (!player) return

    // HP
    const hpPct = Math.max(0, (player.hp / 100) * 100)
    if (this._hp)    this._hp.textContent = player.hp
    if (this._hpBar) {
      this._hpBar.style.width = hpPct + '%'
      this._hpBar.style.background = hpPct > 50 ? '#2ecc71' : hpPct > 25 ? '#f39c12' : '#e74c3c'
    }

    // Ammo
    if (this._ammo) this._ammo.textContent = player.ammo

    // Mission objective
    if (this._mission) {
      const label = missions?.objectiveLabel ?? ''
      this._mission.textContent = label
      this._mission.style.display = label ? 'block' : 'none'
    }

    // Vehicle enter hint
    if (this._vehicleHint) {
      this._vehicleHint.style.display = nearVehicle ? 'block' : 'none'
    }
  }

  pushKill(killer, victim) {
    const div = document.createElement('div')
    div.className = 'killfeed-item'
    div.innerHTML = `<span style="color:#f39c12">${killer}</span> ⚡ <span style="color:#e74c3c">${victim}</span>`
    this._killFeed?.prepend(div)
    this._killFeedItems.push(div)
    if (this._killFeedItems.length > 5) {
      const old = this._killFeedItems.shift()
      old.remove()
    }
    setTimeout(() => { div.style.opacity = '0'; setTimeout(() => div.remove(), 500) }, 4000)
  }

  pushChat(id, text) {
    const div = document.createElement('div')
    div.className = 'chat-line'
    div.innerHTML = `<b>${id.slice(0, 6)}</b>: ${this._escHtml(text)}`
    this._chatLog?.appendChild(div)
    this._chatLog.scrollTop = this._chatLog.scrollHeight
    setTimeout(() => div.remove(), 10000)
  }

  notify(text, color = '#fff') {
    if (!this._notif) return
    this._notif.textContent = text
    this._notif.style.color = color
    this._notif.style.opacity = '1'
    clearTimeout(this._notifTimer)
    this._notifTimer = setTimeout(() => { this._notif.style.opacity = '0' }, 3000)
  }

  _escHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
}
