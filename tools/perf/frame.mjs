// Time of a whole picture on the graphics card, one spot, paused: frame.mjs [tag] [quality] [hour] [weather]. To compare two folders run it by turns with
// FREE=1 takes the limit on the frame rate off and also gives ms from picture to picture, with everything the browser itself does; W, H: the size, PR: the scale.
// ROOT=; look at "least" and "tenth", other programs on the card can only add to it.
import { open } from './lib.mjs'
const [tag = '', quality = 'medium', hour = '13', weather = 'clear'] = process.argv.slice(2)
const o = await open({ w: +(process.env.W || 1280), h: +(process.env.H || 720), quality, hour: +hour, extra: `&weather=${weather}` + (process.env.X || '') })
await o.ev((pr) => { const R = window.__nv.game.renderer; R._adapt = () => {}; R.pr = +pr || 1; R.resize() }, process.env.PR)
await o.sleep(6000); await o.ev(() => window.__nv.ui.showScreen('pause')); await o.sleep(500)
if (process.env.FREE) console.log(tag, quality, 'whole picture: ' + await o.ev(async () => {
  const g = window.__nv.game, R = g.renderer, f = R.render, L = []
  let last = 0
  await new Promise((done) => { R.render = function (...a) { f.apply(this, a); R._acc = -9; const t = performance.now(); if (last) L.push(t - last); last = t; if (L.length > 900) { R.render = f; done() } } })
  const m = []; for (let i = 0; i + 30 <= L.length; i += 30) m.push(L.slice(i, i + 30).reduce((a, b) => a + b, 0) / 30)
  m.sort((a, b) => a - b); return `least ${m[0].toFixed(2)}  quarter ${m[m.length >> 2].toFixed(2)}  middle ${m[m.length >> 1].toFixed(2)}`
}))
console.log(tag, quality, await o.ev(async () => {
  const g = window.__nv.game, R = g.renderer, gl = R.three.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), L = []
  R.timer.ext = null; const real = R.render; R.render = () => {}
  await new Promise((ok) => setTimeout(ok, 300))
  for (let i = 0; i < 200; i++) {
    const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); R._acc = -9; real.call(R, g.scene, g.camera, 0.016); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush()
    for (let t = 0; t < 40; t++) { await new Promise((ok) => setTimeout(ok, 10)); if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break }
    if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) L.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
  }
  L.sort((a, b) => a - b); const i = R.three.info.render
  return `least ${L[0].toFixed(2)}  tenth ${L[L.length / 10 | 0].toFixed(2)}  quarter ${L[L.length >> 2].toFixed(2)}  middle ${L[L.length >> 1].toFixed(2)}  draws ${i.calls} triangles ${i.triangles} size ${R.three.domElement.width}`
}))
await o.browser.close()
