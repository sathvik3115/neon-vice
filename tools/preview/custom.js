// Contact sheets of the customisation: /tools/preview/custom.html?slot=hair&who=marlo,valentina&with=hat:cowboy&view=head|body|back&turn=0.5&lod=0
// list=hat:cowboy+hair:afro,hat:beret+hair:bun   explicit combinations, one figure each; cols=8
import * as THREE from 'three'
import { Humanoid } from '../../src/chars/Humanoid.js'
import { characterLook } from '../../src/chars/presets.js'
import { SLOTS, encode, slot } from '../../src/chars/custom.js'
import { lookFor } from '../../src/systems/economy/outfits.js'

const P = new URLSearchParams(location.search), who = (P.get('who') || 'marlo,valentina').split(','), view = P.get('view') || 'head', turn = +(P.get('turn') ?? 0.45)
const read = (s) => Object.fromEntries((s || '').split('+').filter(Boolean).map((p) => p.split(':')))
const base = read(P.get('with')), s = P.get('slot')
const sets = P.has('list') ? P.get('list').split(',').map(read) : slot(s).options.map((o) => ({ [s]: o.id }))
const W = innerWidth, H = innerHeight
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true
document.body.append(r.domElement)
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf3c3b4)
scene.add(new THREE.HemisphereLight(0xdfeeff, 0xd8a090, 1.9))
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(3, 6, 7); scene.add(sun)
const n = sets.length * who.length, cols = +(P.get('cols') || Math.min(10, sets.length)), rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows
const cam = new THREE.PerspectiveCamera(view === 'head' ? 15 : 22, cw / ch, 0.1, 50)
r.autoClear = false
r.setScissorTest(true)
let k = 0, tris = 0
window.__err = []
for (const id of who) for (const set of sets) {
  const { o, c, h, g, state, ...picks } = { ...base, ...set }
  try {
    const code = encode(id, picks), look = lookFor(characterLook(code), { o, c: +c || 0, h, g })
    const a = new Humanoid(look)
    a.root.rotation.y = view === 'back' ? Math.PI + turn : turn
    if (state) a.setState(JSON.parse(state))
    a.setLod?.(+(P.get('lod') || 0)); scene.add(a.root); a.update(0.01); a.snap()
    a.lod = +(P.get('lod') || 0)
    const x = (k % cols) * cw, y = Math.floor(k / cols) * ch, S = a.scale, tall = view === 'head' ? 1.62 * S : 0.95 * S
    cam.position.set(0, tall + (view === 'head' ? 0.12 : 0.3), view === 'head' ? 2.35 : 5.6); cam.lookAt(0, tall, 0)
    r.setViewport(x, H - y - ch, cw, ch); r.setScissor(x, H - y - ch, cw, ch)
    r.clear(); r.render(scene, cam)
    tris = Math.max(tris, a.mesh.geometry.index?.count / 3 || 0)
    scene.remove(a.root); a.dispose()
    const l = document.createElement('div'); l.className = 'l'; l.style.cssText = `left:${x + cw / 2}px;top:${y + 2}px`; l.textContent = (n > 30 ? '' : id + ' ') + Object.values(set).join(' '); document.body.append(l)
  } catch (e) { window.__err.push(id + JSON.stringify(set) + ' ' + e.stack) }
  k++
}
window.__done = { n, tris }
