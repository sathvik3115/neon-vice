// usage: node tools/shot.mjs <url> <out.png> [waitMs] [jsToEval] [WxH]
import { chromium } from 'playwright-core'
const [url, out, wait = '4000', js = '', size = '1280x720'] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number)
const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome',
  headless: true,
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: w, height: h } })
const logs = []
page.on('console', m => { if (m.type() !== 'debug') logs.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', e => logs.push('[pageerror] ' + e.message))
await page.goto(url, { waitUntil: 'load' })
await page.waitForTimeout(+wait)
if (js) { try { const r = await page.evaluate(js); if (r !== undefined) console.log('eval:', typeof r === 'string' ? r : JSON.stringify(r)) } catch (e) { console.log('eval error', e.message) } await page.waitForTimeout(600) }
await page.screenshot({ path: out })
console.log(logs.slice(0, 40).join('\n'))
await browser.close()
