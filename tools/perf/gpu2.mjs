// What each part of the picture costs the graphics card. gpu2.mjs [quality] [hour]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium', hour: +(process.argv[3] || 17) })
await o.sleep(7000)
console.log(await o.ev(async () => {
  const g = window.__nv.game, R = g.renderer, T = R.three, gl = T.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  window.__nv.ui.showScreen('pause') // a still picture
  await new Promise(r => setTimeout(r, 1200))
  R.timer.ext = null
  const real = R.render, S0 = () => g.scene.children
  let qs = []
  R.render = function (...a) { this._acc = -9; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); real.apply(this, a); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q) }
  const out = []
  const run = async (name, on, off) => {
    on?.(); await new Promise(r => setTimeout(r, 500)); qs = []; await new Promise(r => setTimeout(r, 1800))
    const l = qs.filter(q => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)).map(q => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b)
    out.push(`${name.padEnd(28)} ${l[l.length >> 1]?.toFixed(1)} ms (least ${l[0]?.toFixed(1)}), ${l.length} pictures`); off?.()
  }
  await run('all')
  if (R.post) {
    await run('no bloom', () => { R.bloom.enabled = false }, () => { R.bloom.enabled = true })
    for (const n of [0, 2]) await run('samples ' + n, () => { const t = R.post.scene; t.dispose(); t.samples = n }, () => { const t = R.post.scene; t.dispose(); t.samples = 4 })
  }
  await run('no shadows', () => { g.sky.sun.castShadow = false }, () => { g.sky.sun.castShadow = true })
  { const L = S0().filter(o => (o.isPointLight || o.isSpotLight)); await run('lamps out of the scene', () => { L.forEach(o => { o.visible = false }) }, () => L.forEach(o => { o.visible = true })) }
  const hide = (n, list) => run('without ' + n, () => list.forEach(o => { o.__v = o.visible; o.visible = false }), () => list.forEach(o => { o.visible = o.__v }))
  const S = g.scene.children, B = g.world.batches
  await hide('city', S.filter(o => /^city/.test(o.name)))
  await hide('sky and water', S.filter(o => /Sky|Water|sky|water/.test(o.userData.__by || '')))
  await hide('cars', g.vehicles.list.map(v => v.vis))
  await hide('everything', S.filter(o => !o.isLight))
  await run('all again')
  return out.join('\n') + '\nlights ' + S.filter(o => o.isLight && o.visible).map(l => l.type + (l.intensity ? '' : '(off)')).join(' ')
}))
console.log(JSON.stringify(await o.ev(() => JSON.parse(localStorage.getItem('nv.bench')))))
await o.shot('perf-gpu2.jpg')
console.log(o.logs.slice(0, 6).join('\n'))
await o.browser.close()
