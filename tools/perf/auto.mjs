// what 'auto' chooses here, and how steady the test is
import { open } from './lib.mjs'
const o = await open({ quality: 'auto', touch: process.argv[2] === 'touch', throttle: +process.argv[3] || 0 })
console.log('picked', await o.ev(() => window.__nv.game.quality.name), JSON.stringify(await o.ev(async () => { const m = await import('/src/core/benchmark.js'), l = []; for (let i = 0; i < 5; i++) { const t = performance.now(), b = m.benchmark(true); l.push([b.pick, b.fill, b.cpu, Math.round(performance.now() - t)]) } return l })))
console.log(o.logs.slice(0, 5).join('\n'))
await o.browser.close()
