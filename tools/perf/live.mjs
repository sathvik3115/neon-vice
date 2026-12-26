// Does the processor pay for particles that are in the air? 40 are let go and 40 end in every picture, always; only how
// long they live differs, so that 1,000, 5,000 or 20,000 are in the air. Script: letting go and the whole update. Draw:
// what three does on the processor to send and draw both pools, one picture at a time and into a single pixel, for a card
// with a queue of work makes the processor wait and that is no work of its own. Fails when 20,000 cost over 0.1 ms more than 1,000.
import { open } from './lib.mjs'
const o = await open({ quality: 'high', hour: 13, extra: '&weather=clear' })
await o.sleep(4000)
const rows = await o.ev(async () => {
  const g = window.__nv.game, P = g.particles, T = g.renderer.three, EACH = 40, DT = 1 / 60
  const target = T.getRenderTarget(), dot = new g.renderer.post.scene.constructor(1, 1), scene = new g.scene.constructor(), at = g.player.pos.clone(); at.z += 9
  scene.fog = g.scene.fog
  const draw = g.renderer.render, step = g.fx.update, out = {}
  g.renderer.render = () => {}; g.fx.update = () => {} // the game itself stands still beside this
  const hold = [P.cloud.mesh, P.glow.mesh]; scene.add(...hold)
  const o1 = { n: EACH * 0.6, life: 1, size: 0.3, rank: 2, floor: -1000, speed: 1 }, o2 = { ...o1, n: EACH * 0.4 }
  const frame = () => new Promise((ok) => requestAnimationFrame(ok))
  const one = (life, t, show) => {
    o1.life = o2.life = life
    let a = performance.now()
    P.emit('smoke', at, o1); P.emit('spark', at, o2); P.update(DT)
    let b = performance.now(); t.script += b - a
    if (show) { T.setRenderTarget(dot); a = performance.now(); T.render(scene, g.camera); t.draw += performance.now() - a }
    t.n++
  }
  // `life` of a kind is spread by the emitter: find the one that keeps so many in the air
  const CASES = [['1000', 1000], ['5000', 5000], ['20000', 20000], ['1000 again', 1000]]
  for (let round = 0; round < 8; round++) for (let c = 0; c < 4; c++) {
    const [name, want] = CASES[(c + round) % 4]
    P.start()
    let life = want / EACH * DT
    const r = out[name] ??= { live: 0, script: [], draw: [], sent: 0 }, warm = { script: 0, draw: 0, n: 0 }
    for (let i = 0; i < life * 1.6 / DT + 60; i++) one(life, warm)
    for (let k = 0; k < 3; k++) { const f = want / (P.cloud.live + P.glow.live); life *= f; for (let i = 0; i < life * 1.6 / DT; i++) one(life, warm); await new Promise((ok) => setTimeout(ok, 30)) }
    const t = { script: 0, draw: 0, n: 0 }, was = P.cloud.sent + P.glow.sent
    one(life, warm, true); await frame()
    for (let i = 0; i < 120; i++) { one(life, t, true); await frame() }
    r.live = P.cloud.live + P.glow.live; r.script.push(t.script / t.n); r.draw.push(t.draw / t.n); r.sent = (P.cloud.sent + P.glow.sent - was) / t.n
    await new Promise((ok) => setTimeout(ok, 200))
  }
  dot.dispose(); g.scene.add(...hold); g.renderer.render = draw; g.fx.update = step; T.setRenderTarget(target); P.start()
  return out
})
const mid = (l) => { l.sort((a, b) => a - b); return (l[l.length / 2 - 1] + l[l.length / 2]) / 2 }
const sum = {}
for (const [n, r] of Object.entries(rows)) { sum[n] = mid(r.script) + mid(r.draw); console.log(n.padStart(10), 'live', String(r.live).padStart(6), ' script', mid(r.script).toFixed(3), 'ms  draw', mid(r.draw).toFixed(3), 'ms  together', sum[n].toFixed(3), 'ms  slots sent a picture', r.sent.toFixed(0)) }
const more = sum[20000] - (sum[1000] + sum['1000 again']) / 2
console.log(more <= 0.1 ? 'PASS' : 'FAIL', '20,000 against 1,000:', more.toFixed(3), 'ms; noise between two runs of 1,000:', Math.abs(sum[1000] - sum['1000 again']).toFixed(3), 'ms')
if (o.logs.length) console.log(o.logs.slice(0, 5).join('\n'))
await o.browser.close()
