// do the preview pages still open without errors
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const f of fs.readdirSync('tools/preview').filter(f => f.endsWith('.html'))) {
  const p = await b.newPage({ viewport: { width: 800, height: 500 } }), l = []
  p.on('pageerror', e => l.push(e.message.slice(0, 160))); p.on('console', m => { if (m.type() === 'error') l.push(m.text().slice(0, 160)) })
  await p.goto('http://localhost:3128/tools/preview/' + f, { waitUntil: 'domcontentloaded' }).catch(e => l.push(e.message.slice(0, 100)))
  await p.waitForTimeout(6000); if (f === 'interiors.html') console.log(await p.evaluate(() => performance.getEntriesByType('resource').filter(r => r.responseStatus >= 400).map(r => r.name)));
  console.log(f, l.length ? l.slice(0, 3) : 'ok'); await p.close()
}
await b.close()
