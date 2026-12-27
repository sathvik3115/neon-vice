// A sheet of one person in chosen movements: node tools/people/pictures.mjs 09 out.jpg "stand|walk|rifle carried" [--views=front,side,hands,back,legs,right,left] [--cols=2] [--tier=full] [--url=...]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, [, , id, out, names] = process.argv
const env = { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json', __GLX_VENDOR_LIBRARY_NAME: 'mesa' }; delete env.DISPLAY; delete env.WAYLAND_DISPLAY
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, env, args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 400, height: 300 } }); p.on('pageerror', (e) => console.log('error', e.message)); if (process.env.HOOK) await (await import(process.env.HOOK)).default(p)
  await p.goto(arg('url', 'http://localhost:3112/') + 'tools/people/stage/?who=13'); await p.waitForFunction(() => window.stage?.ready(), null, { timeout: 40000 })
  const d = await p.evaluate(async ([id, names, o]) => { const K = await import('/tools/people/stage/check.js'); stage.r.setAnimationLoop(null); stage.r.domElement.getContext; (await import('/src/chars/WeaponModels.js')).openWeapons(); await new Promise((r) => setTimeout(r, 5500)); return K.pictures(stage, id, names, o) }, [id, names.split('|'), { cols: +arg('cols', 2), tier: arg('tier', 'full'), u: +arg('u', 0.45), w: +arg('w', 230), h: +arg('h', 300), ...(arg('views') && { views: arg('views').split(',') }) }])
  fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'))
} finally { await b.close() }
