// Opens the real game for the tests in this folder: on the Intel card, alone or in a room of two.
//   PORT=3134 (default) of a dev server started with NO_HMR=1; run through tools/slot.sh
import { intel } from '../cars/shot.mjs'
export const URL0 = process.env.NV_URL || `http://localhost:${process.env.PORT || 3134}/`      // NV_URL: the live site
export const OUT = new URL('../preview/out/', import.meta.url).pathname
export async function open({ pos = '676,1000', hour = 13, quality = 'low', mission = 'freeroam', size = [960, 540], solo = true, extra = '' } = {}) {
  const browser = await intel(), logs = []
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } })
  await page.addInitScript((q) => localStorage.setItem('nv.settings', JSON.stringify({ quality: q })), quality)
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) logs.push(`[${m.type()}] ${m.text().slice(0, 500)}`) })
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 5).join('\n')))
  let loads = 0; page.on('framenavigated', f => { if (f === page.mainFrame() && ++loads > 1) logs.push('[page] loaded again: ' + f.url()) }); page.on('crash', () => logs.push('[page] crashed'))
  const bail = async (e) => { console.log('FAILED', e?.message?.slice(0, 900)); console.log(logs.slice(0, 12).join('\n')); await browser.close().catch(() => {}); process.exit(1) }
  process.on('uncaughtException', bail); process.on('unhandledRejection', bail)
  await page.goto(URL0 + (solo ? `?solo=${mission}&pos=${pos}&hour=${hour}&god=1${extra}` : ''), { waitUntil: 'load' })
  const ev = (fn, a) => page.evaluate(fn, a), sleep = (ms) => page.waitForTimeout(ms)
  if (solo) { let ok = false; for (let i = 0; i < 300 && !ok; i++) { await sleep(200); ok = await ev(() => window.__nv?.game?.state === 'playing') } if (!ok) await bail(new Error('never started')) }
  await sleep(500)
  // runs the game without drawing, `secs` of its own time, as fast as the machine can; each(dt) runs after every frame
  await ev(() => { window.fast = (secs, hz = 60) => { const g = __nv.game, R = g.renderer, raf = window.requestAnimationFrame, draw = R.render, t0 = performance.now(); let s = 0; window.requestAnimationFrame = () => 0; R.render = () => {}; try { while (s < secs - 1e-6 && performance.now() - t0 < 20000) { g._last = performance.now() - 1000 / hz; g._frame(); s += 1 / hz; window.each?.(1 / hz) } } finally { window.requestAnimationFrame = raf; R.render = draw; g._last = performance.now() } return +s.toFixed(2) } })
  // a camera of our own for pictures: view(eye, target); view() gives it back
  const view = (eye = null, at = null) => ev(([eye, at]) => { const g = __nv.game, R = g.renderer; if (!window._draw) { window._draw = R.render.bind(R); R.render = (sc, cam, dt) => { if (window._eye) { cam.position.set(..._eye); cam.lookAt(..._at); cam.updateMatrixWorld(true) } window._draw(sc, cam, dt) } } window._eye = eye; window._at = at }, [eye, at])
  return { browser, page, ev, sleep, logs, view, shot: (n) => page.screenshot({ path: OUT + n + '.png' }), done: async (code = 0) => { const broken = await ev(() => [...(window.__nv?.game?.systems?.broken || [])].map(b => b.id || b)).catch(() => []); if (logs.length) console.log('logs:\n' + [...new Set(logs)].slice(0, 8).join('\n')); console.log('broken', JSON.stringify(broken)); await browser.close(); process.exit(code || (broken.length ? 1 : 0)) } }
}
let bad = 0
export const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')); return yes }
export const failed = () => bad
