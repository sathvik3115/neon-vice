// People of the street in the shops and offices: who goes where at what hour, staff before opening and after closing.
//   node tools/physics/visits.test.mjs table                    the tables alone, without a browser
//   PORT=3134 node tools/physics/visits.test.mjs game [spot...]   in the game (dev server with NO_HMR=1, tools/slot.sh)
import { readFileSync } from 'node:fs'
const D = JSON.parse(readFileSync(new URL('../../public/world/doors.json', import.meta.url)))
const OLD = 'bank bar cafe clothes diner garage gunshop gym hospital hotel nightclub office policeStation safehouse supermarket fireStation'.split(' ')
const types = [...new Set(D.places.map(p => p.type))], fresh = types.filter(t => !OLD.includes(t)), QUIET = ['policeStation', 'fireStation', 'safehouse', 'radiostudio']
let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log((yes ? 'ok   ' : 'FAIL ') + name + (note !== '' ? '  ' + note : '')) }

if (process.argv[2] === 'table') {
  const { HOURS, STAFF, openAt, plansFor, originsFor } = await import('../../src/systems/routines/places.js'), { roll } = await import('../../src/systems/residents/roll.js'), { ARCHETYPES } = await import('../../src/systems/peds/archetypes.js')
  for (const p of D.places) if (p.hours) HOURS[p.type] = p.hours
  HOURS.mall = HOURS.mallSmall = [9, 22]
  const kinds = Object.keys(ARCHETYPES), when = {}
  for (let h = 0; h < 24; h += 0.5) for (const k of kinds) for (const [l] of plansFor(k, h)) for (const t of l) if (openAt(t, h)) (when[t] ??= new Set()).add(h)
  const none = types.filter(t => !when[t] && !QUIET.includes(t))
  ok('every kind of shop and office has visitors while it is open', !none.length, none.join(' ') || `${Object.keys(when).length} kinds, ${fresh.filter(t => when[t]).length} of them new`)
  const known = new Set([...types, 'home']), l = new Set(); for (let h = 0; h < 24; h += 0.5) for (const k of kinds) for (const T of [plansFor, originsFor]) for (const [q] of T(k, h)) q.forEach(t => l.add(t))
  ok('no plan leads to a kind that does not exist', [...l].every(t => known.has(t)), [...l].filter(t => !known.has(t)).join(' '))
  const lone = types.filter(t => HOURS[t] && !STAFF[t]); ok('every place with hours has somebody to open up', !lone.length, lone.join(' '))
  ok('staff are kinds of people that exist', Object.values(STAFF).every(([k, n]) => ARCHETYPES[k] && n > 0 && n < 6))
  const doors = D.places.filter(p => p.type !== 'safehouse').map(p => ({ x: p.at[0], z: p.at[2], type: p.type, place: p })); for (const [x, , z] of D.homes) doors.push({ x, z, type: 'home', place: null })
  const R = roll(doors, (x, z) => (x > 300 ? 'strip' : z < -500 ? 'downtown' : 'havana')), jobs = new Set(), visits = new Set(); let shut = 0
  for (const r of R) { if (r.job >= 0) jobs.add(doors[r.job].type); for (const [h, d] of r.plan) if (d >= 0 && d !== r.job && d !== r.home) { visits.add(doors[d].type); if (!openAt(doors[d].type, h)) shut++ } }
  ok('named residents work in new kinds', [...jobs].filter(t => fresh.includes(t)).length >= 8, [...jobs].filter(t => fresh.includes(t)).join(' ')); ok('and go to them in their free time', [...visits].filter(t => fresh.includes(t)).length >= 8, [...visits].filter(t => fresh.includes(t)).join(' '))
  ok('no resident plans a visit to a closed shop', !shut, shut)
  process.exit(bad ? 1 : 0)
}

const { open } = await import('./play.mjs')
// a spot between new shops, and stretches of the day [start, seconds]; an hour lasts a minute
const SPOTS = {
  havana: ['bakery-2', [[5.4, 70], [7.6, 60], [12.2, 60], [18.4, 60], [21.8, 90]]], downtown: ['hardware-1', [[6.5, 70], [8.5, 60], [12.2, 60], [17.6, 80]]],
  ocean: ['carshowroom-1', [[7.5, 60], [9.5, 60], [15, 60], [18.6, 60]]], coral: ['florist-1', [[6.4, 70], [11.6, 60], [18.5, 60]]],
  flamingo: ['butcher-1', [[7.4, 70], [12.5, 60], [16.6, 70]]], haiti: ['clinic-1', [[7.4, 70], [11, 60], [16.7, 80]]], point: ['records-2', [[9.4, 60], [14, 60], [21.7, 60]]],
}
const ask = process.argv.slice(3), use = ask.length ? ask : Object.keys(SPOTS), first = D.places.find(p => p.id === SPOTS[use[0]][0])
const o = await open({ quality: 'low', pos: `${first.at[0]},${first.at[2]}`, hour: SPOTS[use[0]][1][0][0] }); await o.sleep(3000)
await o.ev(() => {
  const g = __nv.game, R = g.routines; window.LOG = []
  const staff = (a, d) => a.opens === d || !!(a.res && R.doors[a.res.job] === d), put = (way, a, d, ex = {}) => LOG.push({ way, type: d.type, id: d.place?.id, h: +g.sky.hour.toFixed(2), kind: a.lookKind, open: !d.place || R.isOpen(d.place), staff: staff(a, d), res: !!a.res, ...ex })
  const inside = R._inside.bind(R), emerge = R.emerge.bind(R), begin = g.npcs.crowd.begin
  R._inside = (a, d) => { const far = a.seen0 ? Math.hypot(a.seen0[0] - a.pos.x, a.seen0[1] - a.pos.z) : 0; if (g.npcs.byId.has(a.id) && a.alive) put('in', a, d, { far: Math.round(far) }); inside(a, d) }
  R.emerge = (d, k, lock, ...r) => { const a = emerge(d, k, lock, ...r); if (a) { put('out', a, d, { lock: lock && !R.isOpen(d.place) }); a.seen0 = [a.pos.x, a.pos.z] } return a }
  window.each = () => { for (const a of g.npcs.crowd?.walkers || []) a.seen0 ??= [a.pos.x, a.pos.z] }
})
const all = []
for (const name of use) {
  const [id, spans] = SPOTS[name], p = D.places.find(q => q.id === id)
  await o.ev(([x, y, z, yaw]) => { const g = __nv.game; g.local.teleport(x + Math.sin(yaw) * 9, (g.nav.heightAt(x + Math.sin(yaw) * 9, z + Math.cos(yaw) * 9) ?? y) + 0.6, z + Math.cos(yaw) * 9, yaw) }, p.at); await o.sleep(5000)
  for (const [h, secs] of spans) {
    await o.ev((h) => { const g = __nv.game; g.sky.hour = h; g.wanted.clear(g.player); fast(3); LOG.length = 0 }, h); await o.sleep(200)
    for (let s = 0; s < secs; s += 10) { await o.ev(() => fast(10, 30)); await o.sleep(60) }
    const l = await o.ev(() => LOG.splice(0)); all.push(...l.map(e => ({ ...e, spot: name })))
    const say = (w) => Object.entries(l.filter(e => e.way === w).reduce((m, e) => (m[e.type + (e.staff || e.lock ? '*' : '')] = (m[e.type + (e.staff || e.lock ? '*' : '')] || 0) + 1, m), {})).map(([t, n]) => t + (n > 1 ? ' ' + n : '')).join(', ') || '-'
    console.log(`${name} ${h.toFixed(1)} to ${((h + secs / 60) % 24).toFixed(1)}  in: ${say('in')}  |  out: ${say('out')}`)
  }
}
const cut = await o.ev(() => __nv.game.routines.doors.filter(d => d.cut).map(d => d.place?.id || d.type)); console.log('doors nobody can walk to:', cut.join(' ') || 'none')
const N = (w) => new Set(all.filter(e => e.way === w && fresh.includes(e.type)).map(e => e.type)), i = N('in'), u = N('out')
ok('people walk into new kinds of places', i.size >= Math.min(6, use.length * 3), [...i].join(' ')); ok('and come out of them', u.size >= Math.min(6, use.length * 3), [...u].join(' '))
const walked = all.filter(e => e.way === 'in' && e.far >= 4).length, n = all.filter(e => e.way === 'in').length; ok('those who go in came walking', walked >= n * 0.7, `${walked} of ${n}`)
const wrong = all.filter(e => e.way === 'in' && !e.open && !e.staff); ok('nobody but staff goes into a closed place', !wrong.length, wrong.map(e => `${e.type} ${e.h}`).join(', '))
const opens = (e) => { const h = D.places.find(p => p.id === e.id)?.hours; return h && e.h < h[0] && e.h > h[0] - 0.8 }, early = all.filter(e => e.way === 'in' && !e.open && e.staff && opens(e)); ok('staff arrive before opening', new Set(early.map(e => e.type)).size >= Math.min(2, use.length), early.map(e => `${e.type} ${e.h}`).join(', '))
const shuts = (e) => { const h = D.places.find(p => p.id === e.id)?.hours, l = h ? (e.h - h[1] + 24) % 24 : 9; return l < 0.8 }, last = all.filter(e => e.way === 'out' && e.lock && shuts(e)); ok('and the last one locks up after closing', last.length > 0, last.map(e => `${e.type} ${e.h}`).join(', '))
await o.done(bad ? 1 : 0)
