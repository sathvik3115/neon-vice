// Sound in the real game: PORT=3141 tools/slot.sh node tools/physics/sound-game.mjs [quality]
// Drives, slides, crashes and drops things, and writes down every sound that is asked for, with what the engine then does.
import { open, ok, failed, OUT } from './play.mjs'
import { writeFileSync } from 'node:fs'
const { page, ev, sleep, logs, done } = await open({ quality: process.argv[2] || 'low' })
await page.mouse.click(400, 200); await sleep(1200)
await ev(() => {
  const g = __nv.game, a = g.audio, real = a.play, C = (g.physics || {}).contacts
  window.L = []; window.K = {}
  a.play = (n, o) => { L.push({ n, t: g.time, v: o?.volume, loop: !!o?.loop }); return real(n, o) }
  C?.on((e) => { K[e.kind] = (K[e.kind] || 0) + 1 })
  window.names = (f = /./) => { const m = {}; for (const l of L) if (f.test(l.n)) m[l.n] = (m[l.n] || 0) + 1; return m }
  window.fresh = () => { L.length = 0; for (const k in K) delete K[k] }
  window.sit = (id, x, z, yaw) => { const y = (g.nav.heightAt(x, z) ?? 5) + 0.2, p = g.player; if (p.vehicle) p.vehicle.removeOccupant(p); const v = g.vehicles.spawn(id, x, y, z, yaw); p.pos.set(x, y, z); v.enter(p, 0); v.active = true; return v }
  window.away = () => { const p = g.player; if (p.vehicle) p.vehicle.removeOccupant(p); for (const v of [...g.vehicles.list]) if (!v.driver || v.driver === p) g.vehicles.remove(v) }
  // a stretch of tar with nothing on it for `far` metres
  window.road = (far) => { for (let r = 0; r < 120; r += 6) for (let i = 0; i < 24; i++) { const q = i / 24 * 6.283, x = 676 + Math.sin(q) * r, z = 1000 + Math.cos(q) * r; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; let good = true; for (let d = -6; d < far && good; d += 4) { const s = g.nav.surfAt(x + Math.sin(a) * d, z + Math.cos(a) * d); good = s === 1 || s === 7 } if (good) return { x, z, a } } } return null }
})
const TOUCH = '/^(?!step|bark|radio|dispatch|gull|horn|car\\/(spring|clunk))[a-z]+\\/|crash|thud|wood$|metal|glass/'
const see = (re = TOUCH) => ev((re) => [names(eval(re)), { ...K }], re)
const J = JSON.stringify
const state = () => ev(() => { const s = __nv.game.audio.system; return { ctx: s.ctx?.state, ...s.stats(), kept: undefined } })
console.log('engine', J(await state()))

// a drive: gas, full steer at speed, brakes
const drive = await ev(async () => {
  const g = __nv.game; away(); const at = road(95) || road(60), v = sit('regent', at.x, at.z, at.a); fresh(); const s = g.audio.system, out = [], down = __nv.input.down, wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const note = (k) => { const w = s.world; out.push([k, +v.speed.toFixed(1), v.gear, Math.round(v.rpm), +(w.engine.rate?.[0].v || 0).toFixed(2), +w.road.gScreech.v.toFixed(3), +w.road.gTread.v.toFixed(3), 'surf ' + v.surf]) }
  await wait(700); note('idle'); down.add('up'); await wait(1500); note('gas'); await wait(2500); note('gas'); down.add('jump'); down.add('left'); await wait(500); note('handbrake'); await wait(400); note('handbrake'); down.delete('up'); down.delete('left'); down.delete('jump'); down.add('down'); await wait(900); note('brake'); down.clear(); await wait(600); note('coast')
  return { cls: s.world.engine.cls, out, names: names(/^car|ignition|pop|skid/) }
})
console.log('drive', J(drive.names)); for (const r of drive.out) console.log('   ', r.join('\t'))
const revs = drive.out.map((r) => r[4]); ok('the engine follows the revs of the physics', Math.max(...revs) > Math.min(...revs) * 1.8, `playback ${Math.min(...revs)} to ${Math.max(...revs)}, ${drive.cls}`)
ok('tyres are heard in the handbrake turn', drive.out.some((r) => r[0] === 'handbrake' && r[5] > 0.01), J(drive.out.filter((r) => r[0] === 'handbrake').map((r) => r[5])))

// into a wall and another car; the steps of a crash are measured in sound.mjs, here it only has to arrive
const wall = async (speed, id) => ev(async ([speed, id]) => {
  const g = __nv.game, W = g.world, V = g.camera.position.constructor, wait = (ms) => new Promise((r) => setTimeout(r, ms)); let best = null; away()
  for (let r = 0; r < 60 && !best; r += 5) for (let i = 0; i < 48 && !best; i++) { const q = r * 1.7, x = 676 + Math.sin(q) * r, z = 1000 + Math.cos(q) * r, a = i / 48 * 6.283, y = (g.nav.heightAt(x, z) ?? -99) + 1; if (y < -50) continue; const h = W.raycast(new V(x, y, z), new V(Math.sin(a), 0, Math.cos(a)), 40, {}); if (!h || h.distance < 12 || Math.abs(h.normal?.y ?? 1) > 0.05 || -(h.normal.x * Math.sin(a) + h.normal.z * Math.cos(a)) < 0.95) continue; let even = true; for (let d = 0; d < h.distance; d += 1.5) even &&= Math.abs((g.nav.heightAt(x + Math.sin(a) * d, z + Math.cos(a) * d) ?? 99) + 1 - y) < 0.25; if (even) best = { a, d: h.distance, x, z } }
  if (!best) return null
  const k = Math.max(0, best.d - 5 - speed * 0.2), v = sit(id, best.x + Math.sin(best.a) * k, best.z + Math.cos(best.a) * k, best.a); await wait(250); fresh(); v.vel.set(Math.sin(best.a) * speed, 0, Math.cos(best.a) * speed); __nv.input.down.add('up')
  await wait(1500); __nv.input.down.clear(); return { hp: Math.round(v.hp), names: names(/\/|crash$|glass|metal|thud/), kinds: { ...K } }
}, [speed, id])
let heard = 0, old = 0
for (const [s, id] of [[8, 'regent'], [20, 'regent'], [14, 'gravelback'], [12, 'razor']]) { const r = await wall(s, id), n = Object.keys(r?.names || {}); if (n.some((q) => /^car\/(tap|bump|hit|crash|wreck|frame|under|roof)/.test(q))) heard++; if (n.includes('crash')) old++; console.log(`wall ${id} ${s} m/s`, J(r)) }
ok('crashes are heard, the old crash is gone', heard >= 3 && !old, `${heard} of 4`)

// things: one of every stuff dropped from three metres
const things = await ev(async () => {
  const g = __nv.game; away(); const p = g.player, P = g.systems.get('props'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); const y = (g.nav.heightAt(690, 1000) ?? 4) + 0.2; g.local.teleport(690, y, 1000, 0); await wait(800); const out = {}
  for (const k of ['crate', 'barrel', 'box', 'cone', 'bottle', 'can', 'sack', 'ball', 'sign', 'hydrant']) { fresh(); const q = P.spawn(k, 693 + Math.random(), y + 3.2, 1002, { vel: { x: 1, y: -1, z: 0 } }); await wait(1500); out[k] = { mat: q?.body?.mat || q?.K?.mat, names: names(/\/|thud|wood$|metal|glass|crash/), kinds: { ...K } } }
  return out
})
for (const k in things) console.log('drop', k.padEnd(8), J(things[k]))
const firsts = Object.values(things).map((t) => Object.keys(t.names)[0]); ok('ten things, many sounds', new Set(firsts.filter(Boolean)).size >= 5 && firsts.filter(Boolean).length >= 8, J(firsts))

// cost
const cost = await ev(async () => { const g = __nv.game, s = g.systems.get('soundscape'), I = s.impacts, a = g.audio.system; let q = 0, u = 0, n = 0; const f = I.update.bind(I), h = a.update.bind(a); I.update = (d) => { const t = performance.now(); f(d); q += performance.now() - t; n++ }; a.update = (d, x) => { const t = performance.now(); h(d, x); u += performance.now() - t }; await new Promise((r) => setTimeout(r, 4000)); I.update = f; a.update = h; return { impacts: +(q / n).toFixed(4), audio: +(u / n).toFixed(3), frames: n, stats: I.stats } })
console.log('cost per frame, ms', J(cost)); ok('cheap enough', cost.impacts < 0.1 && cost.audio < 0.6)
const end = await state(); console.log('engine', J(end), J(await ev(() => { const m = {}; for (const l of __nv.game.audio.system.loops.values()) m[l.id] = (m[l.id] || 0) + 1; return m }))); ok('memory within the limits', end.MB < ({ low: 25, medium: 40 }[process.argv[2] || 'low'] || 42) + 4, `${end.MB} MB in the bank, ${end.fixedMB} fixed`)
const errs = await ev(() => [...(__nv.game.systems.get('soundscape').errors || [])]); ok('no errors of its own', !errs.length && !logs.some((l) => /audio|contacts|soundscape/i.test(l)), J(errs))
if (logs.length) console.log('console:\n' + [...new Set(logs)].slice(0, 12).join('\n'))
writeFileSync(OUT + 'physics-sound-game.json', J({ drive, things }, null, 1))
await done(failed() ? 1 : 0)
