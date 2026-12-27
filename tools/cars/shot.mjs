import { chromium } from 'playwright-core'
export const DEV = process.env.CARS_DEV ? '?bare=1&base=/tools/cars/.cache/out/&lib=/tools/cars/.cache/next/CarModels.js' : '?bare=1'
export const PAGE = 'http://localhost:3111/tools/preview/cars.html' + DEV
// straight to the Intel card, past the desktop's X server: a hung NVIDIA driver blocks that one and every browser that asks it
export function intel(more = []) {
  const env = { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' }
  for (const k of ['DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY']) delete env[k]
  return chromium.launch({ env, executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl-egl', '--use-gl=angle', '--ozone-platform=headless', '--enable-gpu', '--ignore-gpu-blocklist', ...more] })
}
export async function withPage(url, fn, vp = { width: 1800, height: 1250 }) {
  const b = await intel()
  let problems = 0
  try {
    const p = await b.newPage({ viewport: vp })
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) { problems++; console.log('[page]', m.text().slice(0, 900), m.location()?.url || '') } })
    p.on('pageerror', e => { problems++; console.log('[err]', e.message) })
    await p.goto(url)
    for (let i = 0; !(await p.evaluate('window.ready === true')); i++) { if (problems) throw new Error('page failed to start'); if (i > 200) throw new Error('page not ready'); await p.waitForTimeout(250) }
    const r = await fn(p)
    if (problems) console.log(`${problems} console problem(s)`)
    return r
  } finally { await b.close() }
}
