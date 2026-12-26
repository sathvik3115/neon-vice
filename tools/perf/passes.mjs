// What each pass over the picture costs by itself, for when other programs keep the card busy: every single pass gets a timer of its own, so short
// that many of them fall between the others' work; the quickest tenth counts. Add up what belongs together. passes.mjs [quality] [hour] [weather]
import { open } from './lib.mjs'
const [quality = 'medium', hour = '13', weather = 'clear'] = process.argv.slice(2)
const o = await open({ quality, hour: +hour, w: 1920, h: 1080, extra: '&weather=' + weather })
await o.ev(() => { const R = window.__nv.game.renderer; R._adapt = () => {}; R.pr = 1; R.resize(); R.timer.ext = null })
await o.sleep(7000)
const r = await o.ev(async (n) => {
  const g = window.__nv.game, R = g.renderer, T = R.three, gl = T.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait = [], sum = {}
  const P = Object.getPrototypeOf(R.post.final.mesh), quads = new Set()
  R.post._travel = function () { this.move.set(0, 0, -0.35, this.hold); return this.want === 'motion' }
  let on = false
  const real = T.render
  T.render = function (scene, cam) {
    const m = scene.isMesh && scene.material
    if (!m || !on) return real.call(T, scene, cam)
    const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); real.call(T, scene, cam); gl.endQuery(ext.TIME_ELAPSED_EXT)
    const t = T.getRenderTarget(); wait.push([m.name + (m.name.startsWith('glow') && t ? ' ' + t.width : ''), q])
  }
  const f = R.render
  let k = 0
  const read = () => { while (wait.length && gl.getQueryParameter(wait[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [name, q] = wait.shift(); (sum[name] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q) } }
  await new Promise((done) => {
    R.render = function (...a) {
      k++; read(); on = wait.length < 200; R.post.want = k % 3 === 0 ? 'motion' : ''
      if (k % 3 === 1) { R.focus = () => {}; R.post.lens.want = { distance: 4, range: 1.5, strength: 1 }; R.post.lens.at.z = 0.9 } else { R.post.lens.want = null; R.post.lens.at.z = 0 }
      f.apply(this, a); on = false
      if (k > n) { R.render = f; done() }
    }
  })
  await new Promise((ok) => setTimeout(ok, 500)); read()
  return Object.fromEntries(Object.entries(sum).map(([n, l]) => { l.sort((a, b) => a - b); return [n, [l[Math.floor(l.length * 0.1)], l[l.length >> 1], l.length]] }))
}, +(process.env.PICTURES || 500))
let all = 0
for (const [n, [a, b, c]] of Object.entries(r)) { console.log(`${n.padEnd(24)} ${a.toFixed(3)} ms   (middle ${b.toFixed(3)}, ${c} times)`); all += a }
console.log(o.logs.slice(0, 5).join('\n')); await o.browser.close()
