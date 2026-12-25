// Six tin boxes. Each holds a photograph of the place where the next one lies; the first photograph is in the phone once
// Benny has taken you on. No mark on the map: look, and recognise it. Boxes belong to this player alone.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { h } from '../../ui/dom.js'
import { createPropModel } from '../../chars/Props.js'
import { MASK } from '../../world/Nav.js'

// x, z of the box. The photographs are made with tools/story.mjs photos
export const BOXES = [[676, 1093], [668, 1461], [62, 258.9], [356, -1250], [-440, -735], [-795, 632]]
const PAY = [300, 500, 800, 1200, 1800, 2500], LOFT = 'safehouse-5', SEE = 60
const src = (i) => `${import.meta.env.BASE_URL}story/photo-${i + 1}.webp`

export class Hunt {
  constructor(story) { this.story = story; this.game = story.game; this.n = 0 }
  reset() { this.n = 0 }
  save() { return this.n }
  load(n) { this.n = Number.isInteger(n) && n >= 0 && n <= BOXES.length ? n : 0; this._drop() }
  get open() { return !!this.story.done.anchor }
  start() { this.t = 0 }
  stop() { this._drop(); this.close() }
  blips() {}

  // the nearest open, dry piece of ground, the same one every time
  spot(i) {
    const n = this.game.nav, [x, z] = BOXES[i], ok = (a, b) => n.isOpen(a, b, MASK.walk) && n.heightAt(a, b) > 1
    for (let r = 0; r <= 30; r += 1.5) for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = x + Math.sin(k * Math.PI / 6) * r, b = z + Math.cos(k * Math.PI / 6) * r
      if (ok(a, b) && (!r || ok(a + 0.8, b) && ok(a - 0.8, b) && ok(a, b + 0.8) && ok(a, b - 0.8))) return { x: a, z: b, y: this.story.kit.floor(a, b, n.heightAt(a, b)) }
    }
    return null
  }
  _drop() { this.model?.removeFromParent(); this.model = null; this.item?.remove(); this.item = null }

  update(dt) {
    if ((this.t -= dt) > 0) return
    this.t = 0.7
    const g = this.game, b = this.open && BOXES[this.n], p = g.player.pos
    const near = b && p.y < 500 && Math.hypot(p.x - b[0], p.z - b[1]) < SEE && g.world.ready(b[0], b[1], 8)
    if (!near) { if (this.model) this._drop(); return }
    if (this.model) return
    const s = this.spot(this.n)
    if (!s) return
    this.model = createPropModel('box'); this.model.scale.setScalar(0.8); this.model.position.set(s.x, s.y + 0.11, s.z); this.model.rotation.y = 0.6
    g.scene.add(this.model)
    this.item = g.interact.add({ pos: new THREE.Vector3(s.x, s.y, s.z), radius: 1.7, hold: 0.8, label: () => t('story.h.dig'), onUse: () => this.take() })
  }

  take() {
    const g = this.game, i = this.n
    if (i >= BOXES.length) return
    this.n++; this._drop()
    if (g.economy?.earn) g.economy.earn(PAY[i], 'story', t('story.d.photo', { n: i + 1 })); else g.addCash(PAY[i])
    /* nv-audio */ g.audio?.play('tinBox')
    g.ui.hud.notify(t('story.h.found', { n: `${this.n} / ${BOXES.length}` }), 'ok')
    if (this.n === BOXES.length) { g.ui.hud.notify(t('story.h.all'), 'ok'); this.story.grant(LOFT) } else { g.ui.hud.notify(t('story.h.first'), 'info'); this.show(this.n) }
    this.story.saveSoon()
  }

  show(i) {
    const g = this.game
    this.close()
    g.modal.open('photo', { onClose: () => this.close() })
    const img = h('img', { src: src(i), alt: t('story.d.photo', { n: i + 1 }) }), b = h('button', { type: 'button' }, t('story.h.close'))
    img.style.cssText = 'display:block;width:min(72vw,calc(66vh*1.5));aspect-ratio:3/2;object-fit:cover;background:#3b3550'
    b.style.cssText = 'margin:.8em auto 0;display:block;font:600 1rem/1 inherit;color:#2a2438;background:none;border:0;padding:.5em 1em;cursor:pointer'
    const card = this.card = h('div', null, h('div', null, img, b))
    card.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;z-index:30;background:#0008;pointer-events:auto'
    card.firstChild.style.cssText = 'background:#f7f1e4;padding:1.1em 1.1em .5em;transform:rotate(-1.6deg);box-shadow:0 1em 3em #0009'
    b.addEventListener('click', () => this.close()); card.addEventListener('click', (e) => { if (e.target === card) this.close() })
    g.ui.root.append(card); b.focus()
  }
  close() { if (!this.card) return; this.card.remove(); this.card = null; if (this.game.modal.id === 'photo') this.game.modal.close() }
}
