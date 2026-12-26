// Which thing in the scene costs what on the graphics card: every visible child of the scene is left out by turns and the quickest pictures with and
// without it are compared. children.mjs [quality] [hour] [weather]; POS=x,z YAW= W= H= PR=scale; ROOT=<older version> for comparing
import { open } from './lib.mjs'
const [quality = 'low', hour = '21.5', weather = 'rain'] = process.argv.slice(2)
const o = await open({ quality, hour: +hour, w: +(process.env.W || 1920), h: +(process.env.H || 1080), pos: process.env.POS || '690,1010', extra: '&weather=' + weather })
await o.ev(([pr, yaw]) => { const g = window.__nv.game, R = g.renderer; R._adapt = () => {}; R.pr = pr; R.resize(); R.timer.ext = null; g.cam.yaw = yaw }, [+(process.env.PR || 0.7), +(process.env.YAW || 0)])
await o.sleep(9000); await o.ev(() => window.__nv.ui.showScreen('pause')); await o.sleep(500)
const r = await o.ev(async () => {
  const g = window.__nv.game, R = g.renderer, gl = R.three.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), f = R.render, w = [], sum = {}
  const name = (c) => (c.name || c.material?.name || '') + ' ' + c.type + (c.material?.type ? ' ' + c.material.type : '') + ' ' + (c.userData.__by || '')
  const groups = new Map()
  for (const c of g.scene.children) { if (!c.visible) continue; const k = name(c); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c) }
  const keys = ['-', ...groups.keys()]
  let i = 0, turn = 0
  await new Promise((done) => {
    R.render = function (...a) {
      const k = keys[i++ % keys.length], l = (groups.get(k) || []).filter((c) => c.visible); if (i % keys.length === 0) turn++
      for (const c of l) c.visible = false
      const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); R._acc = -9; f.apply(this, a); gl.endQuery(ext.TIME_ELAPSED_EXT); w.push([k, q])
      for (const c of l) c.visible = true
      while (w.length && gl.getQueryParameter(w[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [k, q] = w.shift(); (sum[k] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q) }
      if (turn > 40) { R.render = f; done() }
    }
  })
  const quick = (l) => { l.sort((a, b) => a - b); return (l[1] + l[2] + l[3] + l[4]) / 4 }
  const all = quick(sum['-'])
  return [['the whole picture', all], ...Object.entries(sum).filter(([k]) => k !== '-').map(([k, l]) => [k, all - quick(l)]).sort((a, b) => b[1] - a[1])]
})
for (const [k, v] of r.filter((x) => x[1] > 0.08)) console.log(v.toFixed(2).padStart(7) + ' ms  ' + k)
await o.browser.close()
