// How much of the drawn city never reaches a pixel: leaves each cell out in turn and compares the picture. hidden.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium' }), PI = Math.PI
await o.sleep(8000)
for (const [name, x, z, yaw] of [['north', 676, 1000, PI], ['south', 676, 1000, 0], ['west', 690, 1010, -PI / 2], ['west2', 676, 1000, -PI / 2], ['washington', 560, 760, PI], ['havana', -230, 70, 0.6]]) {
  await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }, [x, z, yaw])
  await o.sleep(/wash|hav/.test(name) ? 9000 : 3500)
  console.log(name, JSON.stringify(await o.ev(async () => {
    const g = window.__nv.game, B = g.world.batches, r = g.renderer.three, gl = r.getContext(), W = 480, H = 270
    const THREE = await import('/node_modules/.vite/deps/three.js?' + ([...performance.getEntriesByType('resource')].find(e => /deps\/three\.js/.test(e.name))?.name.split('?')[1] || '')).catch(() => null)
    const T = new g.camera.matrixWorld.constructor() && g.renderer.post?.scene, C = T.constructor
    const rt = new (Object.getPrototypeOf(C.prototype).constructor === Object ? C : C)(W, H, { depthBuffer: true })
    const shot = () => { B.frame = -1; r.setRenderTarget(rt); r.render(g.scene, g.camera); const p = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, p); return p }
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    const look = B._look; let skip = null
    B._look = function (...a) { const n = this.frame; look.apply(this, a); if (skip) skip[0].seen[skip[1]] = 0 }
    const base = shot(), again = shot(); let noise = 0
    for (let i = 0; i < base.length; i++) if (base[i] !== again[i]) noise++
    const list = []
    for (const t of B.tiles) if (t.any) for (let i = 0; i < t.boxes.length; i++) if (t.seen[i]) list.push([t, i])
    const H0 = g.renderer.behind, why = {}, ask = (c) => H0.hides(c.min.x, c.min.y, c.min.z, c.max.x, c.max.y, c.max.z), slip = H0?.slip
    let hidden = 0, all = 0, few = 0, n = 0
    for (const s of list) {
      let tris = 0
      for (const [id, p] of s[0].parts) if (!(B.sheets[id].mesh.userData.cutout && s[0].seen[s[1]] === 2)) tris += p.runs[2 * s[1] + 1] / 3
      skip = s; const q = shot(); skip = null
      let d = 0
      for (let i = 0; i < q.length; i += 4) if (q[i] !== base[i] || q[i + 1] !== base[i + 1] || q[i + 2] !== base[i + 2]) d++
      all += tris; if (!d) { hidden += tris; n++; if (H0) { const c = s[0].boxes[s[1]], P = g.camera.position; let k = 'other'; H0.slip = 0; if (ask(c)) k = 'slip'; else if (c.min.x < P.x && c.max.x > P.x && c.min.z < P.z && c.max.z > P.z) k = 'around'; else { k = Math.hypot(c.min.x + c.max.x - 2 * P.x, c.min.z + c.max.z - 2 * P.z) / 2 < 60 ? 'near' : 'far' } H0.slip = slip; why[k] = (why[k] || 0) + tris } } else if (d < 12) few += tris
    }
    B._look = look; r.shadowMap.autoUpdate = auto; r.setRenderTarget(null); rt.dispose()
    return { why, slip, noise, cells: list.length, hiddenCells: n, all, hidden, few }
  })))
}
console.log(o.logs.slice(0, 5).join('\n'))
await o.browser.close()
