// Which materials get their shader built during play (each costs 30 to 100 ms). tools/perf/run.sh 100 tools/perf/late.mjs [quality] [hour] [x,z] [weather]
import { open } from './lib.mjs'
const [quality = 'medium', hour = 13, at = '676,1000', weather = 'clear'] = process.argv.slice(2), [x, z] = at.split(',').map(Number)
const o = await open({ quality, hour: +hour, extra: '&weather=' + weather })
await o.ev(([x, z]) => {
  const g = window.__nv.game, T = g.renderer.three, L = window.LATE = [], f = T.renderBufferDirect, from = performance.now()
  g.debug.god = true
  T.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
    const n = T.info.programs.length, t = performance.now(); f.call(this, cam, sc, geo, mat, obj, grp)
    if (T.info.programs.length > n) { const up = []; for (let q = obj; q && up.length < 5; q = q.parent) up.push(q.name || q.constructor.name); L.push(`${((t - from) / 1000).toFixed(1)} s ${(performance.now() - t) | 0} ms  ${mat.name || mat.type}${mat.isShaderMaterial ? ' (' + (Object.keys(mat.uniforms).slice(0, 4)) + ')' : ''}  on ${up.join(' < ')}${obj.isSkinnedMesh ? ' skinned' : ''}${obj.isInstancedMesh ? ' instanced' : ''}${mat.transparent ? ' transparent' : ''} key ${(mat.customProgramCacheKey?.() + '').slice(0, 60).replace(/\s+/g, ' ')}`) }
  }
  g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1, z, 0)
  window.__nv.input.down.add('up'); window.__nv.input.down.add('sprint')
}, [x, z])
await o.sleep(45000)
for (const l of await o.ev(() => LATE)) console.log(l)
await o.browser.close()
