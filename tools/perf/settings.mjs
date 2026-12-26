// Does every picture setting do something? Changes each one as the settings screen does and compares the picture pixel by pixel
// (mean difference of 255; the first line is the noise between two pictures of the same thing). Then the levels while playing, and a
// graphics context that is lost and given back. settings.mjs [quality it starts on]; pictures: tools/preview/out/set-*.jpg
import { open } from './lib.mjs'
const start = process.argv[2] || 'medium'
const o = await open({ quality: start, hour: 21.2 })
await o.sleep(6000)
await o.ev(() => {
  const g = window.__nv.game, R = g.renderer, S = g.ui.settings, gl = R.three.getContext()
  R._adapt = () => {}; g.debug.god = true
  window.grab = async () => {
    await new Promise((ok) => setTimeout(ok, 300))
    const real = R.render; let out
    R.render = function (s, c) { R.render = real; real.call(R, s, c, 0.001); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; out = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out) }
    while (!out) await new Promise((ok) => setTimeout(ok, 10))
    return out
  }
  window.differ = (a, b) => { if (a.length !== b.length) return 'other size'; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return +(s / a.length * 4 / 3).toFixed(3) }
  // the same moment over and over
  window.still = (on) => { if (on) { this_f = g._frame; g._frame = function () { requestAnimationFrame(() => g._frame()); g.sky.renderer.nv.render(g.scene, g.camera, 0.016) } } else g._frame = this_f }
  let this_f
  window.put = (k, v) => { S.set(k, v); g.applySettings() }
})
const state = () => o.ev(() => { const g = window.__nv.game, R = g.renderer, i = R.three.info; return `${g.quality.name}: fps ${R.fps.toFixed(0)}, draws ${i.render.calls}, triangles ${i.render.triangles}, textures ${i.memory.textures}, shadow maps ${R.shadows.used || 0}, layers ${R.post ? R.post.shown.map((l) => l.name).join(' ') : 'none'}, broken [${[...g.systems.broken].map((s) => s.id)}]` })
console.log(await o.ev(async () => {
  still(true)
  const out = [], base = await grab(), S = window.__nv.game.ui.settings
  out.push('same picture twice'.padEnd(26) + differ(base, await grab()))
  for (const [k, v] of [['gfxEffects', 'full'], ['gfxEffects', 'light'], ['gfxEffects', 'off'], ['gfxBloom', 0], ['gfxBloom', 2], ['gfxFilm', 0], ['gfxFilm', 1.5]]) {
    const was = S.get(k); put(k, v); for (let i = 0; i < 4; i++) await new Promise((ok) => setTimeout(ok, 400)); out.push(`${k} ${v}`.padEnd(26) + differ(base, await grab())); put(k, was); await new Promise((ok) => setTimeout(ok, 1200))
  }
  const R = window.__nv.game.renderer, P = R.post
  if (P) {
    const real = P._travel; P._travel = function () { const k = this.motion; if (!k || !this.effects.has('motion')) return false; this.move.set(0, 0, -0.5 * k, this.hold); return true }
    const a = await grab(); put('gfxMotion', 0); const b = await grab(); put('gfxMotion', 1); const c = await grab(); put('gfxMotion', 0.6)
    out.push('gfxMotion 0 (at speed)'.padEnd(26) + differ(a, b), 'gfxMotion 1 (at speed)'.padEnd(26) + differ(a, c)); P._travel = real
    for (const n of [...R.effects.list.keys()]) { if (!R.effects.has(n)) continue; R.effects.force(n, false); await new Promise((ok) => setTimeout(ok, 500)); out.push(`effect ${n} off`.padEnd(26) + differ(base, await grab())); R.effects.force(n, null); await new Promise((ok) => setTimeout(ok, 400)) }
  }
  still(false)
  return out.join('\n')
}))
for (const q of ['low', 'medium', 'high', 'medium', 'low', start]) {
  const ms = await o.ev(async (q) => { const t = performance.now(); put('quality', q); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); return Math.round(performance.now() - t) }, q)
  await o.sleep(3500); console.log(`-> ${await state()}, switching took ${ms} ms`); await o.shot(`set-${q}.jpg`)
  if (o.logs.length) console.log('   ' + o.logs.splice(0).slice(0, 4).join('\n   '))
}
await o.ev(async () => { const e = window.__nv.game.renderer.three.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); await new Promise((ok) => setTimeout(ok, 1000)); e.restoreContext() })
await o.sleep(6000); console.log(`context lost and back: ${await state()}`); await o.shot('set-restored.jpg')
console.log(o.logs.slice(0, 6).join('\n')); await o.browser.close()
