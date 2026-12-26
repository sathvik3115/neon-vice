// What particles, rain and ground cover cost, on a card that others use as well. Straight after each picture the same
// draws are repeated on their own, many times in one timer, and compared with the whole picture: load slows both alike.
// Nothing hides them in the repeat, so this is the most they can cost. Share: the middle of all pictures; peak: one in ten costs more, that is the explosion itself.   particles.mjs [quality] [scene]
// DETAIL=1: both pools apart, and what is spent before a single pixel is filled.
import { open } from './lib.mjs'
const quality = process.argv[2] || 'medium'
const SCENES = [
  ['street, day', 13, 'clear', `at(676,1000,0)`],
  ['lawn, day', 13, 'clear', `at(692,1000,0)`],
  ['burn-out', 13, 'clear', `at(676,1000,0); fill('smoke', 40, 9)`],
  ['storm', 15, 'storm', `at(676,1000,0)`],
  ['storm and explosion', 15, 'storm', `at(676,1000,0); boom = 1`],
  ['firefight, wet night', 23, 'storm', `at(676,1000,0); boom = 1; fight()`],
].filter(([n]) => !process.argv[3] || n.includes(process.argv[3]))
for (const [name, hour, weather, code] of SCENES) {
  const o = await open({ quality, hour, w: 1920, h: 1080, extra: '&weather=' + weather })
  await o.sleep(5000)
  const r = await o.ev(async ([code, detail]) => {
    const g = window.__nv.game, R = g.renderer, T = R.three, gl = T.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), P = g.particles, V = g.player.pos.constructor
    R._adapt = () => {}; R.pr = 1; R.resize(); R.timer.ext = null
    let boom = 0
    // by the clock of the game: the repeats make pictures slow, and timers of the browser would let go too much for each
    const every = (sec, f) => { const was = g.fx.update; let t = 0; g.fx.update = function (dt) { for (t += dt; t >= sec; t -= sec) f(); return was.call(this, dt) } }
    const at = (x, z, yaw) => { g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 0.3, z, yaw); g.cam.yaw = yaw + Math.PI }
    const fill = (kind, n, d) => { const p = g.player.pos; every(0.07, () => P.emit(kind, new V(p.x, p.y + 0.4, p.z + d), { n: 3, size: 0.6, grow: 2.3, life: 2, alpha: 0.35, box: 1.5, rank: 1 })) }
    // six guns at eleven shots a second each, on walls, cars and the wet road, and two fires; an explosion every three seconds
    const fight = () => {
      const v = (x, y, z) => new V(x, y, z), up = v(0, 1, 0), back = v(0, 0, -1), R = Math.random
      every(0.05, () => { for (let i = 0; i < 6; i++) if (R() < 0.55) { const p = g.player.pos, a = v(p.x + i - 2.5, p.y + 1.4, p.z + 2 + i % 3), b = v(p.x + (R() - 0.5) * 9, p.y + R() * 1.6, p.z + 9 + R() * 14), d = b.clone().sub(a).normalize(); g.fx.muzzle(a, d); g.fx.tracer(a, b); g.fx.impact(b, R() < 0.5 ? up : back, Math.floor(R() * 5)) } })
      every(0.05, () => { const p = g.player.pos; for (const x of [-3, 4]) g.fx.ambience._embers(0.05, p.x + x, p.y, p.z + 11, 1.2, 1) })
    }
    eval(code)
    if (boom) every(3, () => { const p = g.player.pos; g.fx.explosion(new V(p.x + 2, p.y + 0.5, p.z + 13)) })
    await new Promise((ok) => setTimeout(ok, 6000))
    const scene = new g.scene.constructor(); scene.matrixWorldAutoUpdate = false; scene.fog = g.scene.fog
    const wx = g.weather.fx, sets = { particles: [P.cloud.mesh, P.glow.mesh], rain: [wx.drops, wx.splash], cover: [g.groundcover?.grown, g.groundcover?.lying] }
    if (detail) { sets.cloud = [P.cloud.mesh]; sets.glow = [P.glow.mesh]; sets['corners only'] = sets.particles }
    const lights = g.scene.children.filter((c) => c.isLight)
    const real = R.render, rows = {}, whole = []
    const K = 24, qs = []
    const ask = (f, name) => { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); f(); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push([name, q]) }
    let n = 0, cpu = 0, hot = 0
    R.render = function (...a) {
      if (++n % 3) return real.apply(this, a)
      ask(() => real.apply(this, a), 'whole')
      const target = R.post ? R.post.scene : null, clear = T.autoClear
      T.setRenderTarget(target); T.autoClear = false
      T.clearDepth(); scene.children = lights; ask(() => T.render(scene, g.camera), 'empty')
      for (const [name, l] of Object.entries(sets)) {
        const on = l.filter((m) => m?.visible); if (!on.length) continue
        T.clearDepth(); scene.children = [...lights]; for (let k = 0; k < K; k++) scene.children.push(...on)
        const none = name === 'corners only'
        if (none) { target.scissorTest = true; target.scissor.set(0, 0, 1, 1); T.setRenderTarget(target) }
        ask(() => T.render(scene, g.camera), name)
        if (none) { target.scissorTest = false; T.setRenderTarget(target) }
      }
      if (P.hot?.live) { // in its own small picture, that is where it is drawn
        hot = Math.max(hot, P.hot.live); T.setRenderTarget(R.post.bend)
        ask(() => { for (let k = 0; k < K; k++) T.render(P.hotScene, g.camera) }, 'heat')
      }
      T.autoClear = clear; T.setRenderTarget(null)
    }
    let most = 0
    for (let i = 0; i < 90; i++) { await new Promise((ok) => setTimeout(ok, 120)); cpu += g.fx.ms; most = Math.max(most, P.cloud.live + P.glow.live) }
    R.render = real
    await new Promise((ok) => setTimeout(ok, 400))
    const all = {}; let w = 1, none = 0
    const share = {}
    for (const [name, q] of qs) { if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue; const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (name === 'whole') { w = ms; (all[name] ??= []).push(ms) } else if (name === 'empty') none = ms; else { const x = Math.max(0, ms - (name === 'heat' ? 0 : none)) / K; (share[name] ??= []).push(x / w); (all[name] ??= []).push(x) } }
    const at_ = (l, k) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * k)]
    return { cpu: cpu / 90, hot, draws: T.info.render.calls, cover: g.groundcover?.ms, most, rows: Object.fromEntries(Object.entries(all).map(([k, l]) => [k, { quick: +at_(l, 0.1).toFixed(2), mid: +at_(l, 0.5).toFixed(2), share: share[k] ? +(at_(share[k], 0.5) * 100).toFixed(1) : 100, peak: share[k] ? +(at_(share[k], 0.9) * 100).toFixed(1) : 100 }])) }
  }, [code, !!process.env.DETAIL])
  console.log(quality, name.padEnd(20), 'cpu', r.cpu.toFixed(2), 'ms  live', r.most, 'hot', r.hot, ' ', Object.entries(r.rows).map(([k, v]) => `${k} ${v.quick}/${v.mid} ms ${v.share}% (peak ${v.peak}%)`).join('   '))
  if (o.logs.length) console.log(o.logs.slice(0, 3).join('\n'))
  await o.browser.close()
}
