// Offline audio checks. Start `npx vite --port 3114`, then: node src/audio/check.mjs [folder for raw float32 stereo]
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const rawDir = process.argv[2], t0 = Date.now()
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const errors = []
if (rawDir) mkdirSync(rawDir, { recursive: true })

async function run(group) {
  const page = await (await browser.newContext()).newPage()
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.stack || e.message))
  if (rawDir) await page.exposeFunction('__save', (name, b64) => writeFileSync(`${rawDir}/${name.replace(/[^\w.]+/g, '-')}.f32`, Buffer.from(b64, 'base64')))
  await page.goto('http://localhost:3114/tools/preview/audio.html', { waitUntil: 'load' })
  await page.waitForFunction(() => window.__audioCheck, null, { timeout: 20000 })
  const res = await page.evaluate(([g, save]) => window.__audioCheck([g], save ? async (name, buf) => {
    const n = buf.length, d = new Float32Array(n * 2), l = buf.getChannelData(0), r = buf.getChannelData(buf.numberOfChannels - 1)
    for (let i = 0; i < n; i++) { d[i * 2] = l[i]; d[i * 2 + 1] = r[i] }
    const u = new Uint8Array(d.buffer); let s = ''
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
    await window.__save(name, btoa(s))
  } : undefined), [group, !!rawDir])
  await page.context().close()
  return { ...res, group, took: (Date.now() - t0) / 1000 }
}

try {
  const groups = ['shots', 'distance', 'radio', 'engines', 'world', 'mix', 'safety']
  const all = await Promise.all(groups.map(run))
  const fails = all.flatMap((r) => r.fails), lines = all.flatMap((r) => r.lines)
  const count = lines.filter((l) => /^(pass|FAIL)/.test(l)).length
  const text = [`Neon Vice audio checks: ${fails.length ? fails.length + ' FAILED (' + fails.join(', ') + ')' : 'all passed'}`, `${count} checks, ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    'Peaks are linear, 1.0 is full scale. Loudness is RMS in dBFS with lows rolled off.', '', ...lines, '', `Page console: ${errors.length ? errors.join('\n') : 'no errors or warnings'}`, ''].join('\n')
  writeFileSync(new URL('../../tools/preview/out/audio-report.txt', import.meta.url), text)
  console.log(text)
  console.log(all.map((r) => `${r.group} ${r.took.toFixed(0)}s`).join(', '))
  process.exitCode = fails.length || errors.length ? 1 : 0
} finally { await browser.close() }
