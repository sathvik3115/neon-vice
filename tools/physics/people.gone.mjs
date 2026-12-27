// Residents removed while their shaders are still being built: PORT=3163 tools/slot.sh node tools/physics/people.gone.mjs
// Every shader reports ready 0.3 s late; nothing may be thrown from a timer, and what was made must be given back.
import { open, ok, failed } from './play.mjs'
const o = await open({ quality: 'low', pos: '676,1000' }), thrown = []; o.page.on('pageerror', (e) => thrown.push(e.message)); await o.sleep(3000)
const r = await o.ev(async () => {
  const g = __nv.game, R = g.renderer.renderer || g.renderer.gl || Object.values(g.renderer).find((x) => x?.compileAsync), was = R.compileAsync; let open = 0, done = 0
  R.compileAsync = function (...a) { const t = performance.now(), p = was.apply(this, a); for (const q of this.info.programs) { q._late = t; q.isReady ??= null; q.isReady = () => performance.now() - q._late > 300 } open++; p.then(() => done++, () => done++); return p }
  const me = g.player.pos, wait = (ms) => new Promise((k) => setTimeout(k, ms)), before = R.info.programs.length, textures = R.info.memory.geometries; let made = 0
  for (let k = 0; k < 14; k++) { const l = []; for (let i = 0; i < 6; i++) { l.push(g.npcs.spawn('ped', me.x + 2 + i, me.y, me.z + 3 + (k % 3))); made++ } await wait(60 + 35 * k); for (const n of l) g.npcs.remove(n) }
  // clothes changed in the middle of it
  const v = g.player.vis, S = v.skin; if (S?._dress) for (let k = 0; k < 6; k++) { S.wear = { ...S.wear }; const s = S.sets[S.tier]; if (s) { S._dress(s); await wait(90); S._undress?.(s) } } if (S?._dress && S.sets[S.tier]) await S._dress(S.sets[S.tier])
  await wait(2500); R.compileAsync = was; return { made, open, done, programs: [before, R.info.programs.length] }
})
ok('nothing thrown when residents go while shaders are built', !thrown.length, `${thrown.length} errors, ${thrown[0] || ''} ` + JSON.stringify(r)); ok('every wait for shaders comes to an end', r.open > 20 && r.open === r.done, `${r.done} of ${r.open}`)
await o.done(failed())
