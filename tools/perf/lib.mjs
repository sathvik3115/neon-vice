import { chromium } from 'playwright-core'
export const OUT = 'tools/preview/out/'
export const URL0 = process.env.URL0 || 'http://localhost:3142/'

// runs before the page's own code: repeatable random numbers, no hot reload, and a note on who put what in the scene
function prepare(seed) {
  let s = seed >>> 0
  if (seed) Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const W = window.WebSocket
  window.WebSocket = new Proxy(W, { construct(T, a) { if (String(a[1]).includes('vite')) { const e = new EventTarget(); e.send = () => {}; e.close = () => {}; e.readyState = 0; return e } return new T(...a) } })
  let nv
  Object.defineProperty(window, '__nv', { get: () => nv, set(v) {
    nv = v
    let scene
    Object.defineProperty(v.game, 'scene', { configurable: true, get: () => scene, set(sc) {
      scene = sc
      const add = sc.add
      sc.add = function (...o) {
        const who = (new Error().stack || '').split('\n').slice(2).map(l => l.match(/\/src\/([^?:)]+)/)?.[1]).filter(Boolean)
        for (const x of o) x.userData.__by = who[0] === 'game/Actor.js' ? 'people' : who[0] || '?'
        return add.apply(this, o)
      }
    } })
  } })
}

// GPU=nvidia: the laptop's second card instead of the Intel one. The first page of a run says which card it really got.
const CARD = { nvidia: { __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } }
let told = false

export async function open({ pos = '676,1000', hour = 16.5, quality = 'medium', w = 1280, h = 720, seed = 7, extra = '', solo = 'freeroam', touch = false, throttle = 0, settings = {}, dpr = 1, url = null } = {}) {
  const want = process.env.GPU || ''
  if (want && !CARD[want]) { console.log(`GPU=${want} is not known, only: ${Object.keys(CARD)}`); process.exit(2) }
  // 27 December 2026: starting and stopping work on the NVIDIA card made its firmware hang when the card powered down
  // (Xid 119, then 154), Xorg hung on it and the screen went black until a power cycle. Not without the owner's say-so.
  if (want === 'nvidia' && process.env.OWNER_SAID_YES !== '1') { console.log('GPU=nvidia is blocked: it froze this laptop on 27 December 2026. See docs/RENDER-RESULTS.md.'); process.exit(7) }
  const browser = await chromium.launch({ env: { ...process.env, ...CARD[want] }, executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc', ...(process.env.FREE ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] })
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: dpr })
  const page = await ctx.newPage()
  await page.addInitScript((q) => localStorage.setItem('nv.settings', JSON.stringify(q)), { quality, ...settings })
  await page.addInitScript(prepare, seed)
  const logs = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) { const s = `[${m.type()}] ${m.text().slice(0, 400)}`; if (!logs.includes(s)) logs.push(s) } })
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')))
  if (throttle) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: throttle }) }
  await page.goto(`${url || URL0}?solo=${solo}&god=1&pos=${pos}&hour=${hour}${process.env.CHECK ? '' : '&nocheck=1'}${extra}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  let ok = false
  for (let i = 0; i < 160 && !ok; i++) { await page.waitForTimeout(400); ok = await page.evaluate(() => window.__nv?.game?.state === 'playing') }
  if (!ok) { console.log('NEVER STARTED\n' + logs.join('\n')); await browser.close(); process.exit(2) }
  const card = await page.evaluate(() => { const gl = window.__nv.game.renderer.three.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) })
  if (!told) { told = true; console.log('card: ' + card) }
  if (want && !card.toLowerCase().includes(want)) { console.log(`asked for ${want} but the page runs on: ${card}`); await browser.close(); process.exit(6) }
  return { browser, page, ctx, logs, card, sleep: (ms) => page.waitForTimeout(ms), ev: (f, a) => page.evaluate(f, a), shot: (n) => page.screenshot({ path: OUT + n, type: 'jpeg', quality: 82 }) }
}

// Counts draws and triangles per owner by listening to the renderer's own draw call. Use with ev().
export function countOwners(frames = 10) {
  const g = window.__nv.game, r = g.renderer.three, sum = {}
  let n = 0
  const people = new Map(), cars = new Map()
  const owner = (o, sh) => {
    let top = o, inner = null
    while (top.parent && top.parent !== g.scene) { inner = top; top = top.parent }
    if (!top.parent) return 'screen'
    const p = people.get(top); if (p) return `people ${p.stand ? 'vendor' : p.group === 'works' ? 'crew' : p.scene && (p.sceneBrain || p.scene.spot) ? 'troupe' : p.res ? 'resident' : p.kind} L${p.vis.lod}`
    const v = cars.get(top); if (v) return `cars ${v.works ? 'works' : v.kind || 'car'} L${v._lod ?? '?'}`
    let by = top.userData.__by || top.name || top.type
    if (o.name.startsWith('city-')) by = o.name === 'city-shadow' ? 'city shadow' : 'city sheets'
    else if (by === 'world/World.js') by += o.userData.cutout ? ' cutout' : ' solid'
    else by += ' ' + (o.isInstancedMesh ? 'inst' : '') + (o.name ? ':' + o.name.slice(0, 18) : '')
    return by
  }
  const real = r.renderBufferDirect
  r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
    const c0 = r.info.render.calls, t0 = r.info.render.triangles
    real.call(this, cam, scene, geo, mat, obj, group)
    const shadow = mat.isMeshDepthMaterial || mat.isShadowMaterial
    const k = owner(obj)
    const e = sum[k] || (sum[k] = { calls: 0, tris: 0, sc: 0, st: 0 })
    if (shadow) { e.sc += r.info.render.calls - c0; e.st += r.info.render.triangles - t0 } else { e.calls += r.info.render.calls - c0; e.tris += r.info.render.triangles - t0 }
  }
  return new Promise((done) => {
    const rr = g.renderer.render
    g.renderer.render = function (...a) {
      people.clear(); cars.clear()
      for (const a of g.targets()) people.set(a.vis.root, a)
      for (const v of g.vehicles.list) { const o = v.vis; if (o) cars.set(o, v) }
      rr.apply(this, a)
      if (++n < frames) return
      g.renderer.render = rr; r.renderBufferDirect = real
      let c = 0, t = 0
      for (const e of Object.values(sum)) { for (const k in e) e[k] = Math.round(e[k] / n); c += e.calls + e.sc; t += e.tris + e.st }
      done({ calls: c, tris: t, npcs: g.npcs.list.length, cars: g.vehicles.list.length, pr: g.renderer.pr, sum })
    }
  })
}

export const table = (r, min = 1500) => {
  const rows = Object.entries(r.sum).sort((a, b) => b[1].tris + b[1].st - a[1].tris - a[1].st)
  return `total ${r.calls} calls ${r.tris} tris, ${r.npcs} npcs, ${r.cars} cars, pr ${r.pr}\n` + rows.filter(([, e]) => e.tris + e.st >= min || e.calls + e.sc >= 4).map(([k, e]) => `  ${k.padEnd(48)} main ${String(e.calls).padStart(4)} ${String(e.tris).padStart(7)}   shadow ${String(e.sc).padStart(4)} ${String(e.st).padStart(7)}`).join('\n')
}

// Script time per part of the frame. window.__cost.read() gives the numbers and starts again.
export function watchCost() {
  const g = window.__nv.game, C = window.__cost = { parts: {}, frames: [], render: [], depth: 0, worst: [], now: null }
  const wrap = (o, k, name) => { const f = o?.[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a) } finally { const d = performance.now() - t; if (C.now) C.now[name] = (C.now[name] || 0) + d } } }
  wrap(g.interact, 'update', 'interact'); wrap(g.local, 'update', 'local'); wrap(g, '_carsVsActors', 'carsVsActors'); wrap(g.vehicles, 'update', 'vehicles'); wrap(g.npcs, 'update', 'npcs')
  wrap(g.player, 'updateVisual', 'playerVisual'); wrap(g.pickups, 'update', 'pickups'); wrap(g.wanted, 'update', 'wanted'); wrap(g.mission, 'update', 'mission'); wrap(g, '_hud', 'hud'); wrap(g, '_downed', 'downed')
  if (g.audio) wrap(g.audio, 'update', 'audio')
  wrap(g.world, 'update', 'world'); wrap(g.sky, 'update', 'sky'); wrap(g.water, 'update', 'water'); wrap(g.fx, 'update', 'fx'); wrap(g.npcs, 'spawn', '>npcs.spawn'); wrap(g.vehicles, 'spawn', '>vehicles.spawn')
  const P = g.systems.get('peds')
  wrap(P?.grid, '_search', '>walk search'); wrap(P, 'tick', '>ped minds'); wrap(P, '_spawn', '>ped spawn'); wrap(g.nav, 'findPath', '>nav path'); wrap(g.nav, 'path', '>nav path'); wrap(g.npcs, '_fighter', '>fighters'); wrap(g, 'npcShoot', '>npc shots'); wrap(g.vehicles, '_repaint', '>repaint'); wrap(g.vehicles, '_contact', '>car contact'); wrap(g.vehicles, 'populate', '>cars populate'); wrap(g.world, 'raycast', '>world rays'); wrap(g.world, 'ground', '>world ground')
  for (const s of g.systems.list) if (s.update) wrap(s, 'update', 's:' + s.id)
  const fr = g._frame, rn = g.renderer.render
  let rt = 0
  g.renderer.render = function (...a) { const t = performance.now(); rn.apply(this, a); rt = performance.now() - t }
  g._frame = function () {
    C.now = {}; rt = 0
    const t = performance.now(); fr.call(this); const all = performance.now() - t - rt
    C.frames.push(all); C.render.push(rt)
    for (const k in C.now) { const p = C.parts[k] || (C.parts[k] = []); p.push(C.now[k]) }
    if (all > 8) { const top = Object.entries(C.now).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`); C.worst.push([+all.toFixed(1), +g.time.toFixed(1), top.join(', ')]) }
    C.now = null
  }
  C.read = () => {
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0).toFixed(2) }
    const n = C.frames.length, st = (a) => ({ mean: +(a.reduce((x, y) => x + y, 0) / n).toFixed(3), p95: q(a, .95), p99: q(a, .99), max: q(a, 1) })
    const out = { n, script: st(C.frames), over8: C.frames.filter(x => x > 8).length, over12: C.frames.filter(x => x > 12).length, render: st(C.render), parts: Object.entries(C.parts).map(([k, a]) => [k, st(a)]).sort((a, b) => b[1].mean - a[1].mean), worst: C.worst.sort((a, b) => b[0] - a[0]).slice(0, 14) }
    C.frames.length = C.render.length = C.worst.length = 0; C.parts = {}
    return out
  }
}
export const costTable = (r) => `frames ${r.n} script mean ${r.script.mean} p95 ${r.script.p95} p99 ${r.script.p99} max ${r.script.max} | over 8 ms ${r.over8}, over 12 ms ${r.over12} | render cpu mean ${r.render.mean} p99 ${r.render.p99}\n` + r.parts.filter(p => p[1].mean > 0.015 || p[1].max > 1.5).map(([k, s]) => `  ${k.padEnd(18)} mean ${s.mean.toFixed(3)} p95 ${s.p95} p99 ${s.p99} max ${s.max}`).join('\n') + '\n  worst: ' + r.worst.map(w => `${w[0]}ms @${w[1]} (${w[2]})`).join('\n         ')
