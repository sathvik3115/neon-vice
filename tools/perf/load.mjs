// What is fetched, and when: up to the menu, up to walking about. load.mjs [quality]
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await p.addInitScript((q) => localStorage.setItem('nv.settings', JSON.stringify({ quality: q })), process.argv[2] || 'medium')
const got = [], t0 = Date.now()
p.on('response', async (r) => { const u = new URL(r.url()); if (/src|node_modules|@vite/.test(u.pathname)) return; try { got.push([Date.now() - t0, u.pathname, (await r.body()).length, r.headers()['content-encoding'] || '']) } catch { /* gone */ } })
const sum = (name) => { const g = {}; for (const [, f, n] of got) { const k = f.split('/').slice(1, 3).join('/').replace(/[^/]*\.(\w+)$/, '*.$1'); (g[k] ||= [0, 0])[0]++; g[k][1] += n } const all = got.reduce((a, x) => a + x[2], 0); console.log(`${name} after ${((Date.now() - t0) / 1000).toFixed(1)} s: ${got.length} files, ${(all / 1e6).toFixed(1)} MB`, Object.entries(g).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, s]]) => `${k} ${n}x ${(s / 1e6).toFixed(2)}`).join(', ')) }
await p.goto('http://localhost:3128/?nocheck=1', { waitUntil: 'domcontentloaded' })
const until = async (s) => { for (let i = 0; i < 300; i++) { if (await p.evaluate((s) => window.__nv?.game?.state === s, s).catch(() => false)) return; await p.waitForTimeout(100) } }
await until('menu'); sum('menu'); await p.waitForTimeout(4000); sum('menu settled')
const t1 = Date.now()
await p.evaluate(() => { window.__nv.game.start({ mode: 'coop', missionId: 'freeroam', name: 'x' }) })
await until('playing'); console.log('start to playing', Date.now() - t1, 'ms'); sum('playing'); await p.waitForTimeout(8000); sum('8 s later')
console.log(got.sort((a, b) => b[2] - a[2]).slice(0, 8).map(x => `${x[1]} ${(x[2] / 1e6).toFixed(2)} MB at ${x[0]} ms`).join('\n'))
await b.close()
