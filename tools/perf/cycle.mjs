// gfx.mjs cycle: every effect off and on, every level there and back, a few times, on a paused game. What the graphics card holds has to come
// back to where it was: three's own count (renderer.info.memory) and every texture and buffer asked of WebGL itself.
import { open } from './lib.mjs'
export async function cycle(times = 4) {
  const o = await open({ quality: 'medium', hour: 21.2, extra: '&weather=rain' })
  await o.sleep(9000)
  await o.ev((WHO) => {
    const g = window.__nv.game, R = g.renderer, gl = R.three.getContext(), n = window.__n = {}
    R._adapt = () => {}
    for (const k of ['Texture', 'Framebuffer', 'Renderbuffer', 'Buffer']) { n[k] = 0; const a = gl['create' + k], b = gl['delete' + k]; gl['create' + k] = function () { n[k]++; return a.call(gl) }; gl['delete' + k] = function (x) { if (x) n[k]--; return b.call(gl, x) } }
    // only what belongs to the picture goes on: cars and people that come by bring shapes of their own
    g._frame = function () {
      requestAnimationFrame(() => g._frame())
      g.world.update(g.player.pos, 0.016); g.sky.update?.(0.0001, g.player.pos, g.camera); g.weather?.update?.(0.016); g.surfaces?.update(0.016); g.fx.update(0.016)
      R.render(g.scene, g.camera, 0.016)
    }
    const mip = gl.generateMipmap; window.__mip = []
    if (WHO) gl.generateMipmap = function (t) { while (gl.getError()); mip.call(gl, t); const e = gl.getError(); if (e) window.__mip.push(new Error(e).stack.split('\n').slice(2, 12).map((l) => l.trim().slice(0, 110)).join(' < ')) }
    // who is alive on the card: three listens for the end of everything it sends there
    const P = Object.getPrototypeOf(Object.getPrototypeOf(g.scene)), live = window.__live = new Map()
    let E = P; while (Object.getPrototypeOf(E) !== Object.prototype) E = Object.getPrototypeOf(E)
    const add = E.addEventListener, send = E.dispatchEvent
    E.addEventListener = function (t, f) { if (t === 'dispose' && !live.has(this)) live.set(this, window.__turn || 0); return add.call(this, t, f) }
    E.dispatchEvent = function (e) { if (e.type === 'dispose') live.delete(this); return send.call(this, e) }
    window.__who = (turn) => { const n = {}; for (const [x, t] of live) { if (t !== turn) continue; const k = x.isTexture ? `texture ${x.name || ''} ${x.image?.width || ''}x${x.image?.height || ''}` : x.isBufferGeometry ? `geometry ${x.name || x.type} ${x.attributes.position?.count}` : x.isMaterial ? `material ${x.type} ${x.name}` : (x.isRenderTarget ? `target ${x.width}x${x.height}` : x.constructor.name); n[k] = (n[k] || 0) + 1 } return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`) }
    window.__progs = () => R.three.info.programs.map((p) => p.name)
  }, !!process.env.WHO)
  const count = () => o.ev(async () => {
    const g = window.__nv.game, R = g.renderer, m = R.three.info.memory, w = (ms) => new Promise((ok) => setTimeout(ok, ms))
    for (let i = 0; i < 40; i++) { await w(500); if (i > 6 && !g.world.stats.loading) break }
    return { three: m.textures, geometries: m.geometries, programs: R.three.info.programs.length, ...window.__n }
  })
  const rows = [await count()]
  console.log('start  ' + JSON.stringify(rows[0]))
  for (let i = 1; i <= times; i++) {
    const had = await o.ev((i) => { window.__turn = i; return window.__progs() }, i)
    await o.ev(async () => {
      const g = window.__nv.game, R = g.renderer, S = g.ui.settings, w = (ms) => new Promise((ok) => setTimeout(ok, ms)), names = [...R.effects.list.keys()]
      const pictures = async (n) => { let k = 0; const f = R.render; R.render = function (...a) { k++; return f.apply(this, a) }; while (k < n) await w(50); R.render = f }
      for (const n of names) { R.effects.force(n, false); await pictures(3); R.effects.force(n, null); await pictures(3) }
      for (const n of names) R.effects.force(n, false)
      await pictures(310); window.__off = { ...window.__n } // long enough for buffers nobody uses to go
      for (const n of names) R.effects.force(n, null)
      for (const q of ['low', 'high', 'medium']) { S.set('quality', q); g.applySettings(); await pictures(12); await w(1200) }
    })
    rows.push(await count())
    if (process.env.WHO) { const now = await o.ev(() => window.__progs()); for (const n of had) { const k = now.indexOf(n); if (k >= 0) now.splice(k, 1) } console.log('   new programs: ' + now.join(' ')) }
    console.log(`turn ${i} ` + JSON.stringify(rows[i]) + '  while everything was off: ' + JSON.stringify(await o.ev(() => window.__off)))
  }
  if (process.env.WHO) console.log((await o.ev(() => window.__mip)).slice(0, 2).join('\n'))
  if (process.env.WHO) console.log('made in the turn before the last and still there, so left behind:\n   ' + (await o.ev((t) => window.__who(t), times - 1)).slice(0, 60).join('\n   '))
  // the first turn may bring things only another level has, and cars and people come and go: growth from turn to turn is what counts
  const a = rows[1], b = rows[rows.length - 1], more = Object.keys(a).filter((k) => b[k] - a[k] > (k === 'Buffer' || k === 'geometries' ? 6 : 0))
  console.log(more.length ? 'GROWS: ' + more.map((k) => `${k} ${a[k]} -> ${b[k]}`).join(', ') : 'ok: back where it was after every turn')
  if (o.logs.length) console.log(o.logs.slice(0, 6).join('\n'))
  await o.browser.close()
}
