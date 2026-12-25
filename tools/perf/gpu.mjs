// What a picture really costs the graphics card, by three ways of asking. gpu.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium', hour: 17 })
await o.sleep(7000)
for (const pr of [1, 0.75, 0.5]) console.log(pr, JSON.stringify(await o.ev(async (pr) => {
  const g = window.__nv.game, R = g.renderer, gl = R.three.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  R.pr = pr; R.resize(); R._adapt = false
  await new Promise(r => setTimeout(r, 1500))
  const real = R.render, out = { finish: [], read: [], query: [], n: 0, ext: !!ext }
  let mode = 0
  const px = new Uint8Array(4), qs = []
  R.render = function (...a) {
    this._n = 0
    out.n++
    const t = performance.now(), m = mode++ % 3
    let q = null
    if (m === 2 && ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q) }
    real.apply(this, a)
    if (m === 0) { gl.finish(); out.finish.push(performance.now() - t) } else if (m === 1) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); out.read.push(performance.now() - t) } else if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q) }
  }
  await new Promise(r => setTimeout(r, 5000))
  R.render = real
  await new Promise(r => setTimeout(r, 300))
  if (ext) for (const q of qs) if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) out.query.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
  const av = l => l.length ? +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) : null
  return { finish: av(out.finish), read: av(out.read), query: av(out.query), fps: out.n / 5, ext: out.ext }
}, pr)))
await o.browser.close()
