// What every registered effect costs. In one run each effect is switched on and off by turns, a few dozen pictures each
// time. Other programs on the same card can only make a picture slower, so the quick ones count: for each of the four steps in
// which the shadow maps are drawn the quickest quarter, and the mean of those.
//   gfx.mjs scenes [levels] [scenes]     the whole game in the six scenes of docs/RENDER.md, beside an older version: scenes.mjs
//   gfx.mjs cycle                         nothing is left behind when effects and levels change: cycle.mjs
//   gfx.mjs settings [level]              every picture setting changes the picture: settings.mjs
//   gfx.mjs [qualities] [conditions] [views] [effects]     each a comma list or "all"; conditions: day, dusk, night, rain, storm, fog
//   gfx.mjs medium day all fog,rays
// The game is paused meanwhile, so that every picture is the same; LIVE=1 lets it run.
// UNSURE: the two halves of the run do not agree, something else was using the card; run it again later or with more ROUNDS.
// ROUNDS=10 PICTURES=12 (per turn), W and H for the size (1920 x 1080), X=&fx=-bloom for the address. "everything": all of them at once.
import { open } from './lib.mjs'
const list = (a, d) => (!a || a === 'all' ? d : a.split(','))
const CONDITIONS = { day: [13, 'clear'], dusk: [18.8, 'clear'], night: [22, 'clear'], rain: [15, 'rain'], storm: [16, 'storm'], fog: [9, 'fog'], wetnight: [22, 'rain'] }
const VIEWS = { north: [676, 1000, Math.PI], south: [676, 1000, 0], west: [690, 1010, -Math.PI / 2], washington: [560, 760, Math.PI], havana: [-230, 70, 0.6] }
const [q, c, v, e] = process.argv.slice(2)
if (q === 'scenes') { await (await import('./scenes.mjs')).scenes(c, v); process.exit(0) }
if (q === 'cycle') { await (await import('./cycle.mjs')).cycle(+c || 4); process.exit(0) }
if (q === 'settings') { process.argv[2] = c || 'medium'; await import('./settings.mjs'); process.exit(0) }
const rounds = +(process.env.ROUNDS || 10), pictures = +(process.env.PICTURES || 12)

async function measure({ only, rounds, pictures }) {
  const g = window.__nv.game, R = g.renderer, T = R.three, gl = T.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const names = [...R.effects.list.keys()].filter((n) => (!only || only.includes(n)) && R.effects.has(n))
  if (!only || only.includes('everything')) names.unshift('everything')
  const each = (name, on) => { for (const n of name === 'everything' ? R.effects.list.keys() : [name]) R.effects.force(n, on ? null : false) }
  const own = R.timer.ext; R.timer.ext = null
  // these two only work at speed and in staged moments: asked for by name they are measured as if
  if (only?.includes('motion')) R.post._travel = function () { this.move.set(0, 0, -0.35 * this.motion, this.hold); return this.effects.has('motion') }
  if (only?.includes('focus')) { R.focus = () => {}; R.post.lens.want = { distance: 4, range: 1.5, strength: 1 } }
  const real = R.render, keep = R.pr
  let turn = null
  R.render = function (...a) {
    this._acc = -9
    const q = ext && gl.createQuery()
    if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    real.apply(this, a)
    if (q) gl.endQuery(ext.TIME_ELAPSED_EXT)
    if (turn && ++turn.n > 5) { turn.step.push(R.shadows.pictures % 4); turn.t ??= performance.now(); turn.q.push(q); turn.calls += T.info.render.calls; turn.tris += T.info.render.triangles; turn.end = performance.now() } else if (q) gl.deleteQuery(q)
  }
  const wait = (ok) => new Promise((done) => { const f = () => (ok() ? done() : setTimeout(f, 8)); f() })
  const quick = (l) => { const s = l.sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) * 0.12)] : NaN }
  // shots: [step, ms]
  const cost = (shots) => { let sum = 0, n = 0; for (let p = 0; p < 4; p++) { const x = quick(shots.filter((s) => s[0] === p).map((s) => s[1])); if (x === x) { sum += x; n++ } } return n ? sum / n : NaN }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
  const out = []
  for (const name of names) {
    const turns = []
    for (let r = 0; r < rounds * 2; r++) {
      const on = !((r + (r >> 1)) & 1)      // on off off on: a slow drift falls away too
      each(name, on)
      const mine = turn = { n: 0, q: [], step: [], calls: 0, tris: 0, on }
      turns.push(mine)
      await wait(() => mine.n >= pictures + 5)
      turn = null
    }
    each(name, true)
    await new Promise((ok) => setTimeout(ok, 150))
    for (const t of turns) {
      t.shots = t.q.map((q, i) => { const x = q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) ? gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 : NaN; if (q) gl.deleteQuery(q); return [t.step[i], x] }).filter((s) => s[1] === s[1])
      t.k = t.q.length; t.fps = (t.k - 1) * 1000 / (t.end - t.t)
    }
    const S = (on, half) => { const l = turns.filter((t, i) => t.on === on && (half === undefined || (i < turns.length / 2) === half)); return { ms: cost(l.flatMap((t) => t.shots)), fps: mean(l.map((t) => t.fps)), calls: mean(l.map((t) => t.calls / t.k)), tris: mean(l.map((t) => t.tris / t.k)) } }
    const a = S(true), b = S(false), one = S(true, true).ms - S(false, true).ms, two = S(true, false).ms - S(false, false).ms
    out.push({ name, ms: a.ms - b.ms, spread: Math.abs(one - two), at: a.ms, fps: [b.fps, a.fps], calls: a.calls - b.calls, tris: a.tris - b.tris, all: [a.calls, a.tris] })
  }
  R.render = real; R.timer.ext = own; R._acc = 0
  return { rows: out, pr: keep, size: [T.domElement.width, T.domElement.height], broken: [...g.systems.broken].map((s) => s.id) }
}

for (const quality of list(q, ['low', 'medium', 'high'])) {
  const sum = {}
  for (const cond of list(c, ['day', 'night', 'storm'])) {
    const [hour, weather] = CONDITIONS[cond]
    const o = await open({ quality, hour, w: +(process.env.W || 1920), h: +(process.env.H || 1080), extra: `&weather=${weather}` + (process.env.X || '') })
    await o.ev(() => { const R = window.__nv.game.renderer; R._adapt = () => {}; R.pr = 1; R.resize()
      // code from before this file existed: only its glow can be switched
      R.effects ??= { list: new Map(R.bloom ? [['bloom', {}]] : []), has: () => true, force: (n, on) => { R.bloom.enabled = on !== false } }; R.shadows ??= { get pictures() { return R._shadowN } } })
    await o.sleep(6000)
    for (const view of list(v, Object.keys(VIEWS))) {
      await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.debug.god = true; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw + Math.PI); g.cam.yaw = yaw; g.cam.pitch = 0.08 }, VIEWS[view])
      await o.sleep(3500)
      if (!process.env.LIVE) { await o.ev(() => window.__nv.ui.showScreen('pause')); await o.sleep(600) }
      const m = await o.ev(measure, { only: e && e !== 'all' ? e.split(',') : null, rounds, pictures })
      console.log(`${quality} ${cond} ${view}  ${m.size.join(' x ')}${m.broken.length ? '  BROKEN ' + m.broken : ''}`)
      for (const r of m.rows) {
        console.log(`   ${r.name.padEnd(14)} ${(r.ms >= 0 ? '+' : '') + r.ms.toFixed(2)} ms (halves differ ${r.spread.toFixed(2)})${r.spread > Math.max(0.3, Math.abs(r.ms) * 0.6) ? ' UNSURE' : ''} of ${r.at.toFixed(1)}   fps ${r.fps[0].toFixed(0)} -> ${r.fps[1].toFixed(0)}   draws ${r.calls >= 0 ? '+' : ''}${r.calls.toFixed(0)}   triangles ${r.tris >= 0 ? '+' : ''}${r.tris.toFixed(0)}` + (r.name === 'everything' ? `   in all ${r.all[0].toFixed(0)} / ${r.all[1].toFixed(0)}` : ''))
        ;(sum[r.name] ??= []).push(r.ms)
      }
      if (!process.env.LIVE) await o.ev(() => window.__nv.ui.showScreen('game'))
      if (process.env.SHOT) await o.shot(`gfx-${process.env.SHOT}-${quality}-${cond}-${view}.jpg`)
    }
    if (o.logs.length) console.log('   console: ' + o.logs.slice(0, 5).join('\n   '))
    await o.browser.close()
  }
  console.log(`== ${quality}: mean and highest over all of these`)
  for (const [n, l] of Object.entries(sum)) console.log(`   ${n.padEnd(14)} ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(2)}  ${Math.max(...l).toFixed(2)} ms`)
}
