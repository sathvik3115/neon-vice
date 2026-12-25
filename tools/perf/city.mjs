// City triangles by distance from the camera, per view. city.mjs [quality]
import { open } from './lib.mjs'
const o = await open({ quality: process.argv[2] || 'medium' })
await o.sleep(9000)
for (const [name, x, z, yaw] of [['north', 676, 1000, Math.PI], ['west', 690, 1010, -Math.PI / 2], ['washington', 560, 760, Math.PI]]) {
  await o.ev(([x, z, yaw]) => { const g = window.__nv.game; g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1.2, z, yaw); g.cam.yaw = yaw - Math.PI; g.cam.pitch = 0.08 }, [x, z, yaw])
  await o.sleep(name === 'washington' ? 9000 : 4000)
  console.log(name, JSON.stringify(await o.ev(() => {
    const g = window.__nv.game, B = g.world.batches, c = g.camera.position, by = {}, cut = {}, cells = [], gone = {}
    for (const t of B.tiles) if (t.any) for (let i = 0; i < t.boxes.length; i++) if (t.seen[i]) {
      const b = t.boxes[i], d = Math.hypot(Math.max(b.min.x - c.x, 0, c.x - b.max.x), Math.max(b.min.z - c.z, 0, c.z - b.max.z)), k = Math.min(9, d / 50 | 0) * 50
      let n = 0
      for (const [id, p] of t.parts) { const q = p.runs[2 * i + 1] / 3; n += q; if (B.sheets[id].mesh.userData.cutout) cut[k] = (cut[k] || 0) + q }
      by[k] = (by[k] || 0) + n; cells.push(n)
      const F = g.scene.fog.far, up = b.max.y - c.y
      for (const [q, f] of [[1, 1], [2, .92], [3, .85], [4, .75]]) if (d > F * f) { gone[q] = (gone[q] || 0) + n; for (const h of [0.02, 0.04, 0.06]) if (up < d * h) gone[q + '/' + h] = (gone[q + '/' + h] || 0) + n }
    }
    return { gone, tiles: B.tiles.length, by, cut, cells: cells.length, fog: g.scene.fog && [g.scene.fog.near, g.scene.fog.far, g.scene.fog.density] }
  })))
}
await o.browser.close()
