// the benchmark by itself on an empty page, as it runs before the game starts
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage()
await p.route('**/blank.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
await p.goto('http://localhost:3142/blank.html')
for (let i = 0; i < 8; i++) console.log(JSON.stringify(await p.evaluate(async () => { localStorage.clear(); const m = await import('/src/core/benchmark.js'); const t = performance.now(), r = m.benchmark(true); return [r.pick, r.fill, r.cpu, Math.round(performance.now() - t) + ' ms', r.gpu.slice(0, 60)] })))
await b.close()
