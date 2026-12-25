// Runs the real game on 3111 and checks the vehicles in it. Usage: node ingame.mjs out.png [hour]
import { chromium } from 'playwright-core'
const [out, hour = 22] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome', headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.text().slice(0, 300), m.location()?.url || '') })
  p.on('pageerror', e => console.log('[err]', e.message))
  await p.goto(`http://localhost:3111/?solo=freeroam&pos=676,1000&hour=${hour}&god=1`)
  await p.waitForFunction(() => window.__nv?.game?.carsReady && window.__nv.game.state === 'play' || window.__nv?.game?.player && window.__nv.game.carsReady, null, { timeout: 60000 })
  await p.waitForTimeout(12000)
  console.log(JSON.stringify(await p.evaluate(async () => {
    const g = window.__nv.game, L = await import('/src/vehicles/CarModels.js'), all = await L.allVehiclesReady()
    const list = [...(g.vehicles.list || g.vehicles.all || [])], lods = [0, 0, 0]
    let tris = 0
    for (const v of list) { if (!v.vis?.visible) continue; lods[v._lod ?? 0]++; v.vis.traverseVisible(o => { if (o.isMesh) tris += o.geometry.index.count / 3 }) }
    return { state: g.state, defs: all.length, plain: L.listCars().length, vehicles: list.length, visibleByLevel: lods, vehicleTris: tris, scale: L.getCarDef('regent').length }
  })))
  await p.screenshot({ path: out })
  // new kinds and a dented car set down beside the player, driven through the levels by the game's own call
  const shot = async (level, name) => {
    const r = await p.evaluate(async level => {
      const g = window.__nv.game, L = await import('/src/vehicles/CarModels.js'), { setCarLod } = await import('/src/vehicles/CarLOD.js')
      if (!window.__set) {
        const ids = ['ambulance', 'packhorse', 'marrow', 'regent', 'airone'], f = g.camera.getWorldDirection(g.camera.position.clone()); f.y = 0; f.normalize()
        window.__set = ids.map((id, i) => { const v = L.createCarVisual(id, { seed: 4 }), s = (i - 2) * 6.5; v.position.set(g.camera.position.x + f.x * 19 - f.z * s, g.player.pos.y, g.camera.position.z + f.z * 19 + f.x * s); v.rotation.y = Math.atan2(-f.x, -f.z) + 0.6; g.scene.add(v); L.setCarLights(v, { head: true, left: true, beacon: 3 }); return v })
        const c = window.__set[3]; L.setCarDamage(c, { front: 0.9, left: 0.7, lamps: { hr: true }, glass: { windscreen: 1 } }); L.setCarPart(c, 'door_fl', 1)
      }
      for (const v of window.__set) setCarLod(v, level)
      let tris = 0; window.__set[3].traverseVisible(o => { if (o.isMesh) tris += o.geometry.index.count / 3 })
      return tris
    }, level)
    await p.waitForTimeout(700)
    await p.screenshot({ path: out.replace('.png', name + '.png') })
    return r
  }
  console.log('dented car triangles by level, then back to 0:', await shot(0, '-0'), await shot(1, '-1'), await shot(2, '-2'), await shot(0, '-back'))
} finally { await b.close() }
