// Does core/Behind.js ever leave out something that can be seen? Moves about, draws frames twice (with and without) and counts the pixels that differ. missing.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium' }), PI = Math.PI
await o.sleep(8000)
await o.ev(async () => {
  const g = window.__nv.game, R = g.renderer, r = R.three, B = g.world.batches, W = 480, H = 270, C = R.behind.target.constructor
  const rt = new C(W, H, { depthBuffer: true }), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4)
  const M = window.__miss = { rows: [], worst: null, on: false, list: null }
  M.start = () => { M.rows = []; M.on = true }
  const draw = (p, on) => { R.behind.on = on; B.frame = -1; const n = R.behind.n; if (!on) R.behind.n = 0; r.setRenderTarget(rt); r.render(g.scene, g.camera); r.readRenderTargetPixels(rt, 0, 0, W, H, p); R.behind.on = true; R.behind.n = n; B.frame = -1 }
  const real = R.render
  let k = 0
  R.render = function (...q) {
    real.apply(this, q)
    if (!M.on || ++k % 2) return
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    const t0 = r.info.render.triangles; draw(a, true); const t1 = r.info.render.triangles; draw(b, false); const t2 = r.info.render.triangles
    r.shadowMap.autoUpdate = auto; r.setRenderTarget(null)
    let n = 0, big = 0
    for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 6) n++; if (d > 60) big++ }
    M.rows.push([n, big, t1 - t0, t2 - t1, R.behind.n ? 1 : 0])
  }
  M.read = () => { M.on = false; const s = M.rows, m = (i) => Math.round(s.reduce((x, y) => x + y[i], 0) / s.length), c = [...s].map(x => x[0]).sort((x, y) => x - y); return `frames ${s.length}, with a difference ${s.filter(x => x[0]).length}, over 20 px ${s.filter(x => x[0] > 20).length}, over 200 px ${s.filter(x => x[0] > 200).length}, median ${c[c.length >> 1]}, most ${c.at(-1)} (strong ${Math.max(...s.map(x => x[1]))}) of ${W * H}; triangles ${m(2)} instead of ${m(3)}; map in use ${Math.round(100 * m(4) || 100 * s.filter(x => x[4]).length / s.length)}%` }
})
const at = (x, z, yaw) => o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }, [x, z, yaw])
const run = async (name, ms, during) => { await o.ev(() => window.__miss.start()); await during?.(); await o.sleep(ms); console.log(name.padEnd(22), await o.ev(() => { clearInterval(window.__t); return window.__miss.read() })) }
const turn = (rate) => o.ev((rate) => { const g = window.__nv.game; let t = performance.now(); window.__t = setInterval(() => { const n = performance.now(); g.cam.yaw += rate * (n - t) / 1000; t = n }, 4) }, rate)
await at(676, 1000, PI); await o.sleep(3000)
await run('standing', 2500)
await run('slow turn', 5000, () => turn(0.6))
await run('fast turn', 4000, () => turn(3.5))
await at(676, 1000, PI); await o.sleep(1500)
await o.page.keyboard.down('KeyW'); await o.page.keyboard.down('ShiftLeft')
await run('running', 6000)
await run('running and turning', 6000, () => turn(0.5))
await o.page.keyboard.up('KeyW'); await o.page.keyboard.up('ShiftLeft')
await at(560, 760, PI); await o.sleep(7000)
// the camera itself on a rail between houses and round corners, at the speed of a fast car
const fly = (speed, side) => o.ev(([speed, side]) => { const g = window.__nv.game, p = g.player.pos.clone(), t0 = performance.now(), u = g.cam.update.bind(g.cam); g.cam.update = (...a) => { u(...a); const s = (performance.now() - t0) / 1000 * speed, c = g.camera; c.position.set(p.x + side * Math.sin(s / 9) * 14, p.y + 2.2, p.z - s % 150); c.rotation.set(0, side * Math.cos(s / 9) * 0.7, 0, 'YXZ'); c.updateMatrixWorld() }; window.__back = () => { g.cam.update = u } }, [speed, side])
await run('camera at 12 m/s', 6000, () => fly(12, 1))
await o.ev(() => window.__back())
await run('camera at 40 m/s', 6000, () => fly(40, -1))
await o.ev(() => window.__back())
await o.shot('missing-end.jpg')
console.log(o.logs.slice(0, 5).join('\n'))
await o.browser.close()
