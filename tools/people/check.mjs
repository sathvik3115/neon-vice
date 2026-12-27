// Checks everybody in every movement: node tools/people/check.mjs [ids|all|ten|other|retro] [--only=regexp] [--url=http://localhost:3112/] [--out=file.json]
// Needs a running dev server. Prints the faults per person and a table per fault. What is measured and the limits: stage/check.js
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, who = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all'
const TEN = ['04', '06', '07', '08', '09', '11', '13', '14', '15', '17'], OTHER = ['01', '02', '03', '05', '10', '12', '16', '18', '19', '20'], RETRO = fs.readdirSync(new URL('../../public/people', import.meta.url)).filter((f) => /^r\d+\.nvp/.test(f)).map((f) => f.slice(0, 4)).sort()
const ids = who === 'all' ? [...TEN, ...OTHER, ...RETRO] : { ten: TEN, other: OTHER, retro: RETRO }[who] || who.split(',')
const env = { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json', __GLX_VENDOR_LIBRARY_NAME: 'mesa' }; delete env.DISPLAY; delete env.WAYLAND_DISPLAY
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, env, args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const all = {}
try {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } }), logs = new Set(); p.on('pageerror', (e) => logs.add('error ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) logs.add(m.text().slice(0, 200)) })
  await p.goto(arg('url', 'http://localhost:3112/') + 'tools/people/stage/?who=13'); await p.waitForFunction(() => window.stage?.ready(), null, { timeout: 40000 })
  await p.evaluate(async () => { window.K = await import('/tools/people/stage/check.js'); stage.r.setAnimationLoop(null); (await import('/src/chars/WeaponModels.js')).openWeapons(); await new Promise((r) => setTimeout(r, 5500)) })
  for (const id of ids) {
    const t = Date.now(), r = await p.evaluate(async ([id, only]) => { try { const h = await K.person(stage.scene, id), S = K.skinOf(h.skin), re = only && new RegExp(only), a = K.run(h, S, K.movements(), re, stage), c = only ? [] : K.clips(h, S); stage.scene.remove(h.root); h.dispose(); return { still: S.still, moves: [...a, ...c] } } catch (e) { return { error: e.stack } } }, [id, arg('only')])
    all[id] = r; if (r.error) { console.log(id, r.error.slice(0, 500)); continue }
    const bad = r.moves.filter((m) => m.faults.length), k = {}; for (const m of bad) for (const f of m.faults) (k[f.what] ||= []).push([f.by, m.n])
    const still = r.still.map((s, i) => { const o = []; if (s.points < 6) o.push('has no skin'); else { if (s.near < -0.05 || s.near > 0.05) o.push(`starts ${(s.near * 100).toFixed(0)} cm from the wrist`); if (s.far > 0.25 || s.far < 0.13) o.push(`is ${(s.far * 100).toFixed(0)} cm long`); if (Math.abs(s.up) > 25) o.push(`stands ${s.up.toFixed(0)} up`); if (Math.abs(s.aside) > 28) o.push(`stands ${s.aside.toFixed(0)} aside`) } return o.length ? `${i ? 'right' : 'left'} hand ${o.join(', ')}` : '' }).filter(Boolean)
    console.log(`${id}  ${r.moves.length} movements, ${bad.length} with faults (${((Date.now() - t) / 1000).toFixed(0)} s)${still.length ? '  AT REST: ' + still.join('; ') : ''}`)
    if (ids.length < 12) for (const [w, L] of Object.entries(k).sort((x, y) => y[1].length - x[1].length)) { L.sort((x, y) => y[0] - x[0]); console.log(`     ${w}: ${L.length}x, worst ${L.slice(0, 4).map(([v, n]) => `${n} ${v < 1.5 ? v.toFixed(2) : v.toFixed(0)}`).join(', ')}`) }
  }
  const T = {}; for (const [id, r] of Object.entries(all)) for (const m of r.moves || []) for (const f of m.faults) { const q = (T[f.what] ||= { n: 0, who: new Set(), mv: {}, by: 0 }); q.n++; q.who.add(id); q.mv[m.n] = (q.mv[m.n] || 0) + 1; if (f.by > q.by) { q.by = f.by; q.at = `${id} ${m.n}` } }
  console.log('\nFAULT, times, people, worst, most often in'); for (const [w, q] of Object.entries(T).sort((x, y) => y[1].n - x[1].n)) console.log(`${w.padEnd(34)} ${String(q.n).padStart(5)} ${String(q.who.size).padStart(4)}   ${q.by < 1.5 ? q.by.toFixed(2) : q.by.toFixed(0)} (${q.at})   ${Object.entries(q.mv).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([n, c]) => `${n} ${c}`).join(', ')}`)
  if (logs.size) console.log([...logs].slice(0, 5).join('\n'))
} finally { await b.close() }
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(all))
