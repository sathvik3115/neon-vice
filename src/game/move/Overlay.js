// Screen tint while the camera is under water. Breath and stamina are drawn by the HUD.
export class Overlay {
  constructor(game) {
    const root = game.ui.root
    const d = this.el = document.createElement('div')
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;display:none;background:radial-gradient(ellipse at 50% 35%,rgba(20,140,160,.42),rgba(4,56,84,.78) 75%,rgba(2,26,48,.92))'
    // behind the HUD, in front of the canvas
    if (root.parentElement?.parentElement === document.body) document.body.insertBefore(d, root.parentElement)
    this._w = 0
  }

  update(water) {
    const w = Math.round(water * 50) / 50
    if (w === this._w) return
    this._w = w
    this.el.style.opacity = w
    this.el.style.display = w ? '' : 'none'
  }

  dispose() { this.el.remove() }
}
