// Canvas 2D minimap — top-right corner
export class Minimap {
  constructor() {
    this._canvas = document.getElementById('minimap')
    if (!this._canvas) return
    this._ctx    = this._canvas.getContext('2d')
    this._size   = this._canvas.width  // 200px
    this._range  = 400 // world units visible in minimap radius
  }

  update(localPlayer, remotePlayers, missions) {
    if (!this._ctx || !localPlayer) return
    const ctx  = this._ctx
    const size = this._size
    const cx   = size / 2
    const cy   = size / 2

    ctx.clearRect(0, 0, size, size)

    // Background
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.beginPath()
    ctx.arc(cx, cy, cx, 0, Math.PI * 2)
    ctx.fill()

    // Clip circle
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2)
    ctx.clip()

    const scale = (size * 0.5) / this._range
    const ox = localPlayer.pos.x
    const oz = localPlayer.pos.z

    // Mission marker
    const mp = missions?.markerPos
    if (mp) {
      const mx = cx + (mp.x - ox) * scale
      const my = cy + (mp.z - oz) * scale
      ctx.fillStyle = '#ffee00'
      ctx.beginPath()
      ctx.arc(mx, my, 5, 0, Math.PI * 2)
      ctx.fill()
    }

    // Remote players
    for (const rp of Object.values(remotePlayers ?? {})) {
      if (!rp.alive) continue
      const rx = cx + (rp.mesh.position.x - ox) * scale
      const ry = cy + (rp.mesh.position.z - oz) * scale
      ctx.fillStyle = rp.team === 2 ? '#e8192c' : '#1a9fd8'
      ctx.beginPath()
      ctx.arc(rx, ry, 4, 0, Math.PI * 2)
      ctx.fill()
    }

    // Local player (always center, with direction arrow)
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(cx, cy, 5, 0, Math.PI * 2)
    ctx.fill()
    // Direction arrow
    const ry = localPlayer.mesh?.rotation.y ?? 0
    const ax = cx + Math.sin(-ry) * 10
    const ay = cy + Math.cos(-ry) * 10
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(ax, ay)
    ctx.stroke()

    ctx.restore()

    // Border
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2)
    ctx.stroke()
  }
}
