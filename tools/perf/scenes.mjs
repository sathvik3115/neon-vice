// gfx.mjs scenes [levels] [scenes]: how the whole game runs in the scenes of docs/RENDER.md ("Targets"), live, with the governor on.
//   fps      pictures a second, mean          1%       mean length in ms of the slowest hundredth of all pictures
//   cpu      ms of script a picture, drawing calls included; cpu 1% the slowest hundredth
//   gpu      ms of graphics card a picture (every eighth is timed)          size   resolution scale at the end
// OLD=http://localhost:3143/ runs the same on a second address, by turns, and puts it beside. run.sh with OLDROOT=<folder> serves both:
//   OLDROOT=$TMPDIR/before tools/perf/run.sh 3000 tools/perf/gfx.mjs scenes
// W, H (1920 x 1080), SECONDS_EACH=20, TURNS=1 (times each side runs), WHY=1 what the longest pictures did, SHOT=1 pictures scene-*.jpg, MD=<file> a table for docs/RENDER-RESULTS.md
import { writeFileSync } from 'node:fs'
import { open } from './lib.mjs'
const SCENES = {
  city: ['Dense city (Downtown)', 13, 'clear', { at: [-200, -978, 1.6] }],
  road: ['Open road (causeway)', 11, 'clear', { way: [[-100, 255], [500, 215]], stand: 0.2 }],
  airport: ['Open road (airport)', 11, 'clear', { at: [-1000, 900, 2.6] }],
  drive: ['Fast driving (120 km/h)', 14, 'clear', { way: [[-425, 330], [-100, 255], [500, 215], [590, 400], [650, 1000]], speed: 33 }],
  rain: ['Heavy rain at night', 23, 'storm', { at: [578, 705.2, 1.25] }],
  fight: ['Firefight and explosions, rain', 22, 'rain', { at: [676, 1000, 0], fight: true }],
  ocean: ['Wet Ocean Drive at night', 21.5, 'rain', { at: [676.8, 940, -0.2] }],
  shore: ['The shore', 17.5, 'clear', { sea: true, at: [780, 1000, Math.PI / 2] }],
}

async function put(o) {
  const g = window.__nv.game, wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
  g.debug.god = true
  const go = (x, z, yaw) => { g.local.teleport(x, (g.nav.heightAt(x, z) ?? 5) + 1, z, yaw); g.cam.yaw = yaw + Math.PI; g.cam.pitch = 0.08 }
  let line = null
  if (o.way) {
    line = []
    let from = null
    for (let i = 0; i < o.way.length; i++) {
      const [x, z] = o.way[i]
      if (!from) { const n = o.way[1], l = g.roads.nearestLane(x, z, Math.atan2(n[0] - x, n[1] - z), null, 60, true), p = g.roads.pointAt(l.lane, l.s, {}); from = { x: p.x, z: p.z, yaw: p.yaw }; continue }
      const r = g.roads.route(from, { x, z }); if (!r) continue
      line.push(...g.roads.routePoints(r, 4)); const e = line[line.length - 1]; from = { x: e.x, z: e.z }
    }
    line = line.filter((p, i) => !i || Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z) > 0.8)
    const i = Math.floor(line.length * (o.stand || 0)), a = line[i], b = line[i + 3]
    go(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z))
  } else go(...o.at)
  for (let i = 0; i < 60; i++) { await wait(250); if (i > 12 && !g.world.stats.loading) break }
  if (o.speed) {
    const p = g.player.pos, v = g.vehicles.spawn('stallion', p.x, p.y + 0.3, p.z, g.cam.yaw - Math.PI)
    v.fuel = 1; v.hotwire = v.locked = false; await wait(300); v.enter(g.player, 0)
    let k = 0, sign = 1
    const f = g._frame
    // steered from outside along the lane, always at the same speed, there and back; what stands on that lane is taken away
    g._frame = function () {
      if (g.player.vehicle === v) {
        v.hp = v.maxHp || 1000; v.fuel = 1
        while (line[k + sign] && Math.hypot(line[k].x - v.pos.x, line[k].z - v.pos.z) < 9) k += sign
        if (!line[k + sign]) { sign = -sign; v.pos.x = line[k].x; v.pos.z = line[k].z }
        const dx = line[k].x - v.pos.x, dz = line[k].z - v.pos.z, d = Math.hypot(dx, dz) || 1
        v.yaw = Math.atan2(dx, dz); v.yawRate = 0; v.vel.x = dx / d * o.speed; v.vel.z = dz / d * o.speed
        for (const c of g.vehicles.list) if (c !== v && c.pos.distanceToSquared(v.pos) < 400) { const x = c.pos.x - v.pos.x, z = c.pos.z - v.pos.z, on = (x * dx + z * dz) / d, off = Math.abs(x * dz - z * dx) / d; if (on > 0 && off < 2.6) { c.pos.y -= 40 } }
      }
      return f.call(this)
    }
  }
  if (o.fight) {
    const V = g.player.pos.constructor, R = Math.random, up = new V(0, 1, 0), back = new V(0, 0, -1), v = (x, y, z) => new V(x, y, z)
    let n = 0
    setInterval(() => {
      const p = g.player.pos
      for (let i = 0; i < 6; i++) if (R() < 0.55) { const a = v(p.x + i - 2.5, p.y + 1.4, p.z + 2 + i % 3), b = v(p.x + (R() - 0.5) * 9, p.y + R() * 1.6, p.z + 9 + R() * 14); g.fx.muzzle(a, b.clone().sub(a).normalize()); g.fx.tracer(a, b); g.fx.impact(b, R() < 0.5 ? up : back, Math.floor(R() * 5)) }
      if (++n % 30 === 0) g.fx.explosion(v(p.x + 2 + R() * 3, p.y + 0.5, p.z + 13 + R() * 4))
    }, 50)
  }
}

// WHY=1: what took the time in every picture of over 150 ms of script; WHY=40: of over 40 ms
function why() {
  const g = window.__nv.game, R = g.renderer, T = {}, f = g._frame, gl = R.three.getContext(), out = window.LONG = []
  const time = (o, k, name) => { const m = o?.[k]; if (typeof m !== 'function') return; o[k] = function (...a) { const t = performance.now(); try { return m.apply(this, a) } finally { T[name] = (T[name] || 0) + performance.now() - t } } }
  for (const k of ['local', 'vehicles', 'npcs', 'pickups', 'wanted', 'mission', 'figures', 'audio', 'world', 'sky', 'water', 'fx', 'surfaces', 'stage', 'interact']) time(g[k], 'update', k)
  for (const s of g.systems.list) time(s, 'update', 'system ' + s.id)
  time(R, 'render', 'render')
  for (const k of ['linkProgram', 'getProgramParameter', 'getProgramInfoLog', 'getShaderParameter', 'getUniformLocation', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap', 'bufferData', 'bufferSubData', 'readPixels', 'getQueryParameter', 'getError', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'blitFramebuffer', 'clear', 'clientWaitSync', 'getParameter', 'checkFramebufferStatus', 'getBufferSubData', 'fenceSync', 'finish']) time(gl, k, 'gl.' + k)
  g._frame = function () {
    for (const k in T) T[k] = 0
    const t = performance.now(), n = R.three.info.programs.length
    f.call(this)
    const d = performance.now() - t
    if (d > (window.LONG_MS || 150)) out.push(`${(t / 1000).toFixed(1)} s: ${d | 0} ms, new programs ${R.three.info.programs.length - n}; ` + Object.entries(T).filter((x) => x[1] > 3).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v | 0}`).join(', '))
  }
}

function watch(ms) {
  const g = window.__nv.game, R = g.renderer, T = R.three, f = g._frame, L = [], C = [], from = performance.now()
  let last = 0, calls = 0, tris = 0, gpu = 0, k = 0
  return new Promise((done) => {
    g._frame = function (...a) {
      const t = performance.now(); f.apply(this, a); const e = performance.now()
      if (last) { L.push(t - last); C.push(e - t); calls += T.info.render.calls; tris += T.info.render.triangles; if (R.gpuMs) { gpu += R.gpuMs; k++ } }
      last = t
      if (t - from < ms) return
      g._frame = f
      const mean = (l) => l.reduce((x, y) => x + y, 0) / l.length, slow = (l) => mean([...l].sort((x, y) => y - x).slice(0, Math.max(1, Math.round(l.length / 100))))
      done({ n: L.length, fps: 1000 / mean(L), one: slow(L), cpu: mean(C), cpuOne: slow(C), gpu: k ? gpu / k : NaN, calls: calls / L.length, tris: tris / L.length, pr: R.pr, tired: R.effects?.list && [...R.effects.list.values()].filter((e) => e.tired).map((e) => e.name), broken: [...g.systems.broken].map((s) => s.id), kmh: (g.player.vehicle?.vel.length() || 0) * 3.6 })
    }
  })
}

const pick = (a, d) => (!a || a === 'all' ? d : a.split(','))
export async function scenes(levels, names) {
  const sides = [['now', null], ...(process.env.OLD ? [['before', process.env.OLD]] : [])], rows = [], turns = +(process.env.TURNS || 1)
  for (const quality of pick(levels, ['low', 'medium', 'high'])) for (const name of pick(names, Object.keys(SCENES))) {
    const [title, hour, weather, o] = SCENES[name], got = { now: [], before: [] }
    for (let t = 0; t < turns; t++) for (const [side, url] of t & 1 ? [...sides].reverse() : sides) {
      const p = await open({ url, quality, hour, w: +(process.env.W || 1920), h: +(process.env.H || 1080), extra: '&weather=' + weather + (side === 'now' && process.env.X ? process.env.X : '') })
      try {
        if (process.env.WHY) { await p.ev((n) => { window.LONG_MS = n }, +process.env.WHY > 1 ? +process.env.WHY : 150); await p.ev(why) }
        await p.ev(put, o); await p.sleep(10000) // the governor finds its place
        const r = await p.ev(watch, +(process.env.SECONDS_EACH || 20) * 1000)
        got[side].push(r)
        if (process.env.WHY) for (const l of await p.ev(() => window.LONG)) console.log('   long: ' + l)
        console.log(`${quality.padEnd(7)}${name.padEnd(8)}${side.padEnd(7)} fps ${r.fps.toFixed(1).padStart(5)}  1% ${r.one.toFixed(1).padStart(5)} ms  cpu ${r.cpu.toFixed(2)} (1% ${r.cpuOne.toFixed(1)})  gpu ${r.gpu.toFixed(1)}  draws ${r.calls.toFixed(0)}  triangles ${(r.tris / 1000).toFixed(0)}k  size ${r.pr.toFixed(2)}${r.kmh > 20 ? `  ${r.kmh.toFixed(0)} km/h` : ''}${r.tired?.length ? '  off: ' + r.tired : ''}${r.broken.length ? '  BROKEN ' + r.broken : ''}`)
        if (process.env.SHOT) await p.shot(`scene-${name}-${quality}-${side}.jpg`)
        if (p.logs.length) console.log('   console: ' + p.logs.slice(0, 4).join('\n   '))
      } finally { await p.browser.close() }
    }
    const best = (l) => l.length ? l.reduce((a, b) => (b.fps > a.fps ? b : a)) : null
    rows.push({ quality, title, now: best(got.now), before: best(got.before) })
  }
  if (process.env.MD) {
    const f = (r, k, d = 1) => (r ? r[k].toFixed(d) : '-'), two = (r, k, d) => (r.before ? `${f(r.before, k, d)} / ${f(r.now, k, d)}` : f(r.now, k, d))
    writeFileSync(process.env.MD, ['| Level | Scene | fps | slowest 1 %, ms | processor, ms | graphics card, ms | draws | scale |', '| --- | --- | --- | --- | --- | --- | --- | --- |', ...rows.map((r) => `| ${r.quality} | ${r.title} | ${two(r, 'fps')} | ${two(r, 'one')} | ${two(r, 'cpu', 2)} | ${two(r, 'gpu')} | ${two(r, 'calls', 0)} | ${two(r, 'pr', 2)} |`)].join('\n') + '\n')
  }
}
