// Barks and the one floating line of text over the nearest speaker.
import * as THREE from 'three'
import { VOICE_KIND, lineFor, lineText } from './lines.js'

const _v = new THREE.Vector3()

// seconds a line stays up
export const readTime = (text) => 1.5 + Math.min(3.2, text.length * 0.045)

export class Speech {
  constructor(game) { this.game = game; this.el = null; this.who = null; this.until = 0; this.last = new Map() }

  // host and guests alike: sound at the speaker, words if they are the nearest
  show(a, key, voice, loud, vars = null) {
    const g = this.game, kind = key.split('.')[1], now = g.time
    const d = a.pos.distanceTo(g.player.pos)
    if (d > 32) return
    g.audio?.play('bark', { pos: a.pos, kind: VOICE_KIND[kind] || 'chat', voice, volume: loud ? 1 : 0.7 })
    const talk = key.startsWith('talk.')
    if (d > (loud ? 16 : talk ? 16.5 : 9) || g.ui.settings?.get?.('subtitles') === false) return
    if (this.who && now < this.until - 0.9 && !loud && a !== this.who) return
    if (!this.el) {
      this.el = document.createElement('div')
      this.el.className = 'nv-bark'
      this.el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;max-width:230px;padding:3px 9px 4px;border-radius:9px;background:rgba(18,12,34,.72);color:#fff;font:600 13px/1.25 system-ui,sans-serif;text-align:center;will-change:transform;transition:opacity .2s;opacity:0;z-index:3'
      ;(document.getElementById('ui') || g.ui.root || document.body).appendChild(this.el)
    }
    this.who = a
    const text = lineText(key, vars)
    this.until = now + readTime(text)
    this.el.textContent = text
  }

  update() {
    if (!this.who) return
    const g = this.game, a = this.who
    if (g.time > this.until || !a.alive || g.ui.screen !== 'game') { this.el.style.opacity = 0; if (g.time > this.until + 0.3 || !a.alive) this.who = null; return }
    _v.set(a.pos.x, a.pos.y + (a.sit === 'lie' ? 0.8 : a.sit ? 1.65 : 2.28), a.pos.z).project(g.camera)
    if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05) { this.el.style.opacity = 0; return }
    this.el.style.opacity = 1
    this.el.style.transform = `translate(${((_v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - _v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`
  }

  stop() { this.el?.remove(); this.el = null; this.who = null }
}
export { lineFor }
