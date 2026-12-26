// The governor: is given made-up times per picture, first slow, then quick, and says what it does. govern.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium', hour: 13 })
await o.sleep(4000)
console.log((await o.ev(() => {
  const g = window.__nv.game, R = g.renderer, out = [], real = R.render
  const state = () => `size ${R.pr.toFixed(2)}  resting: ${[...R.effects.list.values()].filter((e) => e.tired).map((e) => e.name).join(' ') || '-'}`
  R.render = () => {}
  R.effects.add('test-dear', { level: 0, cost: 2 }); R.effects.add('test-cheap', { level: 0, cost: 0.3 })
  // how long a picture takes: more pixels and more effects cost more
  const run = (seconds, base) => {
    let last = ''
    for (let t = 0; t < seconds;) {
      const ms = (base * (0.4 + 0.6 * R.pr * R.pr) + (R.effects.has('test-dear') ? 2 : 0) + (R.effects.has('test-cheap') ? 0.3 : 0)) / 1000, fps = 1 / Math.max(1 / 60, ms)
      t++; R.fps = fps; R.gpuMs = ms * 1000; R.cpuMs = 5; R._adapt()
      const s = state(); if (s !== last) { out.push(`${t.toFixed(1).padStart(6)} s  ${(ms * 1000).toFixed(1)} ms  ${s}`); last = s }
    }
  }
  out.push('-- slow'); run(60, 30); out.push('-- quick'); run(150, 6)
  for (const m of ['full', 'light', 'off', 'auto']) { R.effects.setMode(m); out.push(`mode ${m}: ` + [...R.effects.list.keys()].filter((n) => R.effects.has(n)).join(' ')) }
  R.render = real
  return out
})).join('\n'))
await o.ev(() => { const u = window.__nv.ui; u.showScreen('pause'); [...document.querySelectorAll('button')].filter((b) => /^settings$/i.test(b.textContent.trim()) && b.offsetParent).pop()?.click() })
await o.sleep(1200); await o.shot('fx-settings.jpg')
console.log(o.logs.slice(0, 6).join('\n')); await o.browser.close()
