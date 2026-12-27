// Finds street-level doors in the cached map geometry and writes public/world/doors.json.
// usage: node tools/map/doors.mjs [--scan file]   (needs tools/map/.cache; --scan only dumps every candidate)
import fs from 'node:fs'
import sharp from 'sharp'
const C = new URL('./.cache/', import.meta.url).pathname
const OUT = new URL('../../public/world/', import.meta.url).pathname
const prims = JSON.parse(fs.readFileSync(C + 'prims.json'))
const tex = new Map(JSON.parse(fs.readFileSync(C + 'texinfo.json')).map(t => [t.sha, t]))
const manifest = JSON.parse(fs.readFileSync(OUT + 'manifest.json'))
const fd = fs.openSync(C + 'geom.bin', 'r')
const rd = (off, n, T) => { const b = Buffer.alloc(n * T.BYTES_PER_ELEMENT); fs.readSync(fd, b, 0, b.length, off); return new T(b.buffer, b.byteOffset, n) }

// same frame as build.mjs and lamps.mjs
const land = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }
let seaY = 0, seaW = 0
for (const p of prims) {
  const t = tex.get(p.tex)
  if (!t || (p.min[2] + p.max[2]) / 2 > 2100) continue
  if (/WATERCLEAR/i.test(t.names.join('|'))) { const w = (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]); seaY += ((p.min[1] + p.max[1]) / 2) * w; seaW += w; continue }
  if (t.lowA > 0.97) continue
  for (let k = 0; k < 3; k++) { land.min[k] = Math.min(land.min[k], p.min[k]); land.max[k] = Math.max(land.max[k], p.max[k]) }
}
seaY /= seaW
const OFF = [-Math.round((land.min[0] + land.max[0]) / 20) * 10, -seaY, -Math.round((land.min[2] + land.max[2]) / 20) * 10]
for (let k = 0; k < 3; k++) if (Math.abs(land.min[k] + OFF[k] - manifest.bounds.min[k]) > 0.11) throw new Error('world frame does not match manifest.json')

const N = manifest.nav
const { data: px } = await sharp(OUT + N.file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const cell = (x, z) => { const i = Math.floor((x - N.x0) / N.res), j = Math.floor((z - N.z0) / N.res); return i < 0 || j < 0 || i >= N.w || j >= N.h ? -1 : j * N.w + i }
const surf = (x, z) => { const c = cell(x, z); if (c < 0) return 255; const v = px[c * 4]; return v === 255 ? 255 : v & 63 }
const wall = (x, z) => { const c = cell(x, z); return c < 0 || (px[c * 4] !== 255 && (px[c * 4] & 64)) }
const height = (x, z) => { const c = cell(x, z); return ((px[c * 4 + 1] << 8) | px[c * 4 + 2]) / N.yScale - N.yBias }
const ZONES = [...fs.readFileSync(new URL('../../src/world/Nav.js', import.meta.url), 'utf8').matchAll(/\['([^']+)', (-?\d+), (-?\d+), (-?\d+), (-?\d+)\]/g)].map(m => [m[1], ...m.slice(2).map(Number)])
const zoneAt = (x, z) => ZONES.find(q => x >= q[1] && z >= q[2] && x < q[3] && z < q[4])?.[0] || ''

const DOOR = /DOOR|ENTRANCE|SHUTTER|GRGDOOR|DT_SCUM_GARAGE/i, NOT = /DOORPLATE|FREEZER|LIFTDOOR|TILED ENTR|CHURCHWALL|CARPARK|HNGR/i
const HINT = /AMMU|GUN|SHOP|MALL|HOTEL|MOTEL|BANK|POL|HOSP|CLUB|DISCO|BAR|CAFE|DINER|PIZZA|BURGER|FOOD|RESTA|LAUND|CLOTH|WASH|GYM|OFFICE|GARAGE|FIRE|MARKET|STORE|SURG|STRIP|MALIBU|POLE|SPRAY|PAY|CAR|TAXI|DECO|HOUSE|RESID|APART|SCUM|HAV|BOW_|DT_/i
const boxes = prims.filter(p => (p.min[2] + p.max[2]) / 2 < 2100).map(p => ({ p, n: tex.get(p.tex)?.names[0] || '' })).filter(o => HINT.test(o.n))
const found = []
for (const p of prims) {
  const t = tex.get(p.tex), name = t?.names[0] || ''
  if (!DOOR.test(name) || NOT.test(name) || (p.min[2] + p.max[2]) / 2 > 2100) continue
  const pos = rd(p.pos, p.vcount * 3, Float32Array), uv = rd(p.uv, p.vcount * 2, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
  for (let i = 0; i + 5 < ind.length; i += 3) {
    // two triangles that share an edge and a plane
    const vs = [...new Set(ind.subarray(i, i + 6))]
    if (vs.length > 6) continue
    const P = vs.map(v => [pos[v * 3] + OFF[0], pos[v * 3 + 1] + OFF[1], pos[v * 3 + 2] + OFF[2]])
    const a = P[0], b = P.find(q => Math.hypot(q[0] - a[0], q[2] - a[2]) > 0.3)
    if (!b) continue
    let y0 = 1e9, y1 = -1e9, u0 = 1e9, u1 = -1e9, flat = true
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l
    for (const q of P) {
      const s = (q[0] - a[0]) * dx + (q[2] - a[2]) * dz
      if (Math.abs((q[0] - a[0]) * dz - (q[2] - a[2]) * dx) > 0.05) flat = false
      y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); u0 = Math.min(u0, s); u1 = Math.max(u1, s)
    }
    const w = u1 - u0, h = y1 - y0
    if (!flat || w < 0.8 || h < 1.9 || h > 9 || w > 24) continue
    const e1 = [0, 1, 2].map(k => pos[ind[i + 1] * 3 + k] - pos[ind[i] * 3 + k]), e2 = [0, 1, 2].map(k => pos[ind[i + 2] * 3 + k] - pos[ind[i] * 3 + k])
    let nx = e1[1] * e2[2] - e1[2] * e2[1], nz = e1[0] * e2[1] - e1[1] * e2[0]
    const nl = Math.hypot(nx, nz)
    if (nl < 1e-6) continue
    nx /= nl; nz /= nl
    const x = a[0] + dx * (u0 + u1) / 2, z = a[2] + dz * (u0 + u1) / 2
    const us = vs.map(v => uv[v * 2]), reps = Math.max(...us) - Math.min(...us)
    // the street side: open ground at the same height
    for (const s of [1, -1]) {
      let ok = 0, gy = null
      for (const d of [1.8, 3.2, 5]) { const X = x + nx * s * d, Z = z + nz * s * d; const g = height(X, Z); if (surf(X, Z) !== 255 && surf(X, Z) !== 6 && Math.abs(g - y0) < 0.7) { ok++; gy ??= g } }
      if (ok < 2) continue
      if (!found.some(f => Math.hypot(f.x - x, f.z - z) < 1.6)) found.push({ x: +x.toFixed(2), y: +(gy ?? y0).toFixed(2), y0: +y0.toFixed(2), z: +z.toFixed(2), yaw: +Math.atan2(nx * s, nz * s).toFixed(3), w: +w.toFixed(2), h: +h.toFixed(2), reps: +reps.toFixed(2), tex: name.toUpperCase(), sha: p.tex, zone: zoneAt(x, z), side: s })
      break
    }
  }
}
for (const f of found) {
  const X = f.x - OFF[0], Z = f.z - OFF[2]
  f.near = [...new Set(boxes.filter(({ p }) => Math.max(p.min[0] - X, X - p.max[0], 0) + Math.max(p.min[2] - Z, Z - p.max[2], 0) < 1 && (p.max[0] - p.min[0]) < 70 && (p.max[2] - p.min[2]) < 70).map(o => o.n.toUpperCase()))].slice(0, 14)
}
console.log('doors found', found.length)
if (process.argv[2] === '--scan') { fs.writeFileSync(process.argv[3], JSON.stringify(found)); process.exit() }

// ---- what is behind each door --------------------------------------------------------------------------------
// [type, how many, door texture, textures close by, districts to prefer]
const RULES = [
  ['policeStation', 4, /HAVPOL|POLICEDOOR/, /POLICE0|LHPOLICE|POLICEHA/, null],
  ['hospital', 4, /HOSPDOOR/, /HOSPTOP|HOSP0\d|DTN_HOSPITAL|HOSPITAL_BOTTOM/, null],
  ['gunshop', 3, null, /AMMU(?!NITION)|DT_AMMU_SIGN/, null],
  ['supermarket', 4, null, /SUPERMARKET|SHOP_FRZR|SHOP_VEG/, null],
  ['garage', 5, /ROLLERDOOR_128|DOORS2256HI|INDUSTDOOR|LOADINGDOOR|GRGDOOR|BOW_LOADINGBAY|GARAGEDOOR/, /SPRAYSIGN|GARAGE_SIGNS|CARSHOP|GASSIGN/, null],
  ['hotel', 6, /ACHOTEL|POSH_HOTEL|OCEANVIEW|NB_HOTEL4ENT|HARRYDOOR/, /HOTELSIGN|ALT_HOTSIGN|NB_HOTEL|HOTELBASE/, ['Ocean Beach', 'Neon Point', 'Downtown']],
  ['nightclub', 3, /BAR_ENTRANCE|STRIPDOOR|CORNERDOOR|BDOOR/, /CLUBWIN|CL_NEON|STRIPLIGHT|VROCK|ASTAGE/, null],
  ['bar', 4, /BAR_ENTRANCE|RESTPINK|CLOSEDDOOR/, /BOW_BAR|TIKIBAR|FPBAR|ROCKCITY|BIKERSHOP/, null],
  ['diner', 4, /RESTAUNT/, /DINER|PIZZA|RESTAURANTOP|OVENSMALL/, null],
  ['cafe', 4, null, /CAFE|COF_SIGN|SHOPCUBAN|CIGARSHOP/, null],
  ['clothes', 5, /SHOPDOOR1|POSHENTRANCE/, /CLOTHES|SUITSHOP|SJMSHOP|SHOPNEWKB|RAFSIGN/, null],
  ['bank', 3, /POSHENTRANCE|DT_MODERN/, /BANK1|DT_BANK/, ['Downtown', 'Neon Point', 'Flamingo Beach']],
  ['office', 4, /SCYSCRAP|DT_MODERN|DECODOOR2/, /GLASSOFFICE|OFFICE01|KRLAW|DT_OFFICE/, ['Downtown']],
  ['gym', 3, /MARINADOOR|DT_GREEN|DECODOOR2256|SHOPDOOR/, /GYM|FITNESS/, ['Flamingo Beach', 'Neon Point', 'Little Havana']],
  ['safehouse', 6, /RESIDENTIALDOOR|RESIMEX|ACHOTELDOOR1|DT_GREENDOOR|DECODOOR3|PORCHDOOR|DECODOOR2/, /APT_SIGN|SAVEHOUSE|HOTELQUARTER/, null],
]
const HOME = /RESIDENTIALDOOR|PORCHDOOR|DECODOOR1|DECODOOR5|PINKHOUSE|^DOOR1$|STARDOOR|HARRYDOORBOTM|PLAINDOOR|RESIMEX|BIGWOOD|DECODOOR2|MARINADOOR/
const NEVER = /ROAD_|HARRYDOORTOP|SCUM_GARAGE3|FRATE|HOSPDOORTOP|GRAFFITI|ABATTOIR|STAGE|GLASSENTR/
const SHUT = /ROLLER|SHUTTER|LOADING|GARAGE|GRGDOOR|DOORS2256HI|INDUSTDOOR/

// a double door or a row of panes is one door
const doors = []
for (const f of found.filter(f => !NEVER.test(f.tex)).sort((a, b) => b.w * b.h - a.w * a.h)) {
  const m = doors.find(d => Math.hypot(d.x - f.x, d.z - f.z) < 5 && Math.abs(d.y - f.y) < 1.5)
  if (!m) doors.push(f)
}
// looked right on the map but turned out to be shut in, blocked or far from any road when walked in the game
const BAD = [[532.76, 671.86], [711.02, 525.74], [664.21, 622.02], [786.95, 514.49], [598.87, 1027.24], [-558.92, 115.11], [-1317.84, -39.83], [1277.59, -1007.22], [-496.83, 800.26], [-38.01, -1482.9]]
const bad = (d) => !d.zone || BAD.some(b => Math.hypot(b[0] - d.x, b[1] - d.z) < 3)
const NAMES = {
  policeStation: ['NVPD Precinct'], hospital: ['General Hospital'], gunshop: ['Ammo Depot'],
  supermarket: ['Sunny Mart'], garage: ['Wrench & Spray'],
  hotel: ['Hotel Paradiso', 'The Flamingo', 'Coral Court Hotel', 'Hotel Marlin', 'Bayshore Grand', 'Hotel Riviera'],
  nightclub: ['Club Neon', 'The Velvet Room', 'Pulse'], bar: ['The Rusty Anchor', 'Tiki Lounge', 'Cactus Bar', 'Lucky Seven'],
  diner: ['Moonlight Diner', 'Rosie\'s Diner', 'Highway Diner', 'Star Diner'], cafe: ['Café Cubano', 'Little Café', 'Café Havana', 'The Daily Grind'],
  clothes: ['Threads', 'Pastel & Co', 'Riviera Menswear', 'Vogue Avenue', 'Linen House'], bank: ['Vice Savings Bank', 'First Coastal Bank', 'Bank of the Bay'],
  office: ['Biscayne Tower', 'Kendal & Rowe', 'Sunrise Holdings', 'Harbour House'], gym: ['Iron Palm Gym', 'Body Works', 'Pump House'],
  safehouse: ['Beach Apartment', 'Corner Flat', 'Harbour Apartment', 'Palm Court Flat', 'Downtown Loft', 'Garden Flat'],
}
const used = new Set(), list = []
const score = (d, [type, , door, near, zones]) => {
  let s = 0
  if (door?.test(d.tex)) s += 3
  const n = near ? d.near.filter(t => near.test(t)).length : 0
  s += Math.min(4, n * 2)
  if (s && zones?.includes(d.zone)) s += 1.5
  if (SHUT.test(d.tex) !== (type === 'garage')) s -= 6
  if (/ALLEY|IND_DOOR|DISUSED|BARN|METALDOOR/.test(d.tex)) s -= 1.5
  if (type === 'garage' && (d.w < 2.8 || d.h < 2.4)) s -= 6
  if (d.w > 1.2 && d.h > 2.2) s += 0.5
  return s
}
for (const r of RULES) {
  const [type, count] = r, cand = doors.filter(d => !bad(d)).map(d => ({ d, s: score(d, r) })).filter(c => c.s >= 1.5)
  const got = []
  while (got.length < count) {
    let best = null, bs = 0
    for (const c of cand) {
      if (used.has(c.d) || [...used].some(u => Math.hypot(u.x - c.d.x, u.z - c.d.z) < 14)) continue
      const near = Math.min(700, ...got.map(g => Math.hypot(g.x - c.d.x, g.z - c.d.z)))
      if (near < 150) continue
      const s = c.s + near / 350 + (got.some(g => g.zone === c.d.zone) ? 0 : 0.6)
      if (s > bs) { bs = s; best = c.d }
    }
    if (!best) break
    got.push(best); used.add(best)
    const nm = NAMES[type]
    list.push({ id: `${type}-${got.length}`, type, name: nm[(got.length - 1) % nm.length], d: best })
  }
}
// shops whose front has no separate door picture: the door is where the sign or the shop window faces the pavement
const FRONTS = {
  gunshop: /AMMU_FLAG|AMMUNATION|AMMUNITION|DT_AMMU_SIGN|AMMU_GUNBOARD/, supermarket: /SUPERMARKET[ABC]/, hospital: /DTN_HOSPITAL|HOSPITAL_BOTTOM|HOSPTOP|HOSP03/,
  diner: /DINER_128|PIZZATOP|WELLSTACKED|RESTAURANTOP|BOW_PIZZA/, cafe: /LITTLECAFE|SHOPCUBAN|COF_SIGN|NEWSCAFE|CIGARSHOP/, bar: /TIKIBARPANEL|BOW_BAR|BIKERSHOP|ROCKCITY|SJMSHOP5/,
  nightclub: /CL_NEON|CLUBWIN|VROCKSIGN|SHOP4/,
}
const fronts = {}
for (const type in FRONTS) {
  const l = fronts[type] = []
  for (const p of prims) {
    const name = (tex.get(p.tex)?.names[0] || '').toUpperCase()
    if (!FRONTS[type].test(name) || (p.min[2] + p.max[2]) / 2 > 2100) continue
    const pos = rd(p.pos, p.vcount * 3, Float32Array), ind = rd(p.idx, p.icount, Uint32Array)
    for (let i = 0; i < ind.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(q => pos[ind[i + k] * 3 + q] + OFF[q]))
      const e1 = b.map((v, k) => v - a[k]), e2 = c.map((v, k) => v - a[k])
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
      const area = Math.hypot(...n) / 2
      if (area < 0.5 || Math.abs(n[1]) / area > 0.4) continue
      const nl = Math.hypot(n[0], n[2]); n = [n[0] / nl, 0, n[2] / nl]
      const x = (Math.min(a[0], b[0], c[0]) + Math.max(a[0], b[0], c[0])) / 2, z = (Math.min(a[2], b[2], c[2]) + Math.max(a[2], b[2], c[2])) / 2, y = Math.min(a[1], b[1], c[1])
      for (const s of [1, -1]) for (let k = 0.6; k < 4; k += 0.6) {
        const X = x + n[0] * s * k, Z = z + n[2] * s * k, open = [0.6, 1.8, 3.2].every(d => { const X2 = X + n[0] * s * d, Z2 = Z + n[2] * s * d; return surf(X2, Z2) !== 255 && surf(X2, Z2) !== 6 && !wall(X2, Z2) && Math.abs(height(X2, Z2) - height(X, Z)) < 0.4 })
        const g = height(X, Z)
        if (!open || y - g > 7 || y - g < -1.5) continue
        l.push({ x: +(x + n[0] * s * (k - 0.6)).toFixed(2), y: +g.toFixed(2), z: +(z + n[2] * s * (k - 0.6)).toFixed(2), yaw: +Math.atan2(n[0] * s, n[2] * s).toFixed(3), w: 2, h: 2.6, tex: '(front) ' + name, zone: zoneAt(x, z), near: [], area })
        break
      }
    }
  }
}
for (const r of RULES) {
  const [type, count] = r, got = list.filter(p => p.type === type).map(p => p.d)
  for (const c of (fronts[type] || []).filter(c => !bad(c)).sort((a, b) => b.area - a.area)) {
    if (got.length >= count) break
    if ([...used].some(u => Math.hypot(u.x - c.x, u.z - c.z) < 14) || got.some(g => Math.hypot(g.x - c.x, g.z - c.z) < 150)) continue
    got.push(c); used.add(c)
    list.push({ id: `${type}-${got.length}`, type, name: NAMES[type][(got.length - 1) % NAMES[type].length], d: c })
  }
  if (got.length < count) console.log('still only', got.length, 'of', count, type)
}
// ordinary homes: nobody lets you in, but you can knock
const homes = []
for (const d of doors) {
  if (used.has(d) || bad(d) || !HOME.test(d.tex) || SHUT.test(d.tex) || d.w > 9 || homes.length >= 160) continue
  if ([...used, ...homes].some(u => Math.hypot(u.x - d.x, u.z - d.z) < 9)) continue
  homes.push(d)
}
// ---- more of the old kinds, and the new ones (tools/interiors/kinds/*.json), each on a front that fits -----------------
const MORE = {
  cafe: { count: 3, fronts: 'food', names: ['Sunrise Coffee', 'El Portal Café', 'Bean Counter'] },
  diner: { count: 3, fronts: 'food', names: ['Blue Plate Diner', 'Sunset Grill', 'Corner Booth'] },
  bar: { count: 2, fronts: 'food', names: ['The Salty Dog', 'Harbour Tap'] },
  clothes: { count: 2, fronts: 'shop', names: ['Surfside Threads', 'Deco Outfitters'] },
  supermarket: { count: 2, fronts: 'shop', names: ['Coral Market', 'Save-Way'] },
  office: { count: 3, fronts: 'office', names: ['Atlantic Centre', 'Meridian House', 'Sable & Partners'] },
  hotel: { count: 2, fronts: 'any', names: ['Sea Breeze Hotel', 'The Admiral'] },
  gym: { count: 2, fronts: 'shop', names: ['Beach Barbell', 'Fit Coast'] },
  nightclub: { count: 1, fronts: 'any', names: ['Electric Palm'] },
  garage: { count: 1, fronts: 'garage', names: ['Wrench & Spray'] },
}
const KDIR = new URL('../interiors/kinds/', import.meta.url)
const NEW = {}
for (const f of fs.existsSync(KDIR) ? fs.readdirSync(KDIR).filter(f => f.endsWith('.json')).sort() : []) Object.assign(NEW, JSON.parse(fs.readFileSync(new URL(f, KDIR))))
const near = (d, re) => d.near.some(t => re.test(t))
const fit = (d, fronts) => {
  let s = 1
  const t = d.tex
  if (fronts === 'shop' || fronts === 'food') { if (/SHOP|POSHENTRANCE|DECODOOR|HOT_DOORS|MODERN|MARINA|CLOSEDDOOR|BDOOR|GREENDOOR|GLASS|FRONT/.test(t)) s += 2; if (near(d, /SHOP|SIGN|STORE|MALL|MARKET|AWN/)) s += 2; if (fronts === 'food' && near(d, /FOOD|PIZZA|BURGER|CAFE|DINER|RESTA|BAR|ICE/)) s += 3 }
  if (fronts === 'office') { if (/SCYSCRAP|MODERN|POSH|DECODOOR|OFFICE/.test(t)) s += 2; if (d.zone === 'Downtown') s += 1 }
  if (fronts === 'house' && HOME.test(t)) s += 3
  if (fronts === 'garage') s += SHUT.test(t) && d.w >= 2.8 ? 4 : -8
  else if (SHUT.test(t)) s -= 6
  if (/ALLEY|IND_DOOR/.test(t)) s -= 1.5
  if (/DISUSED|BARN|METALDOOR|GRAFFITI|FRATE|FIRESTATION|FIRE_|POLICE|HOSPDOOR|AIRPORT/.test(t)) s -= 6
  if (d.w > 1.2 && d.h > 2.2 && d.h < 4.5) s += 0.5
  if (d.w > 7) s -= 1
  return s
}
const pool = [...doors, ...Object.values(fronts).flat()].filter(d => !bad(d))
const order = [...Object.entries(MORE), ...Object.entries(NEW).filter(([, k]) => k.count)]
// one of every kind first, then second and third ones, so that no kind goes without
for (let round = 0; round < 3; round++) for (const [type, k] of order) {
  if (round >= k.count) continue
  const have = list.filter(p => p.type === type).map(p => p.d)
  let best = null, bs = -1e9
  for (const d of pool) {
    if (used.has(d) || [...used].some(u => Math.hypot(u.x - d.x, u.z - d.z) < 13 && Math.abs(u.y - d.y) < 6)) continue
    // doors people can knock at stay homes; only a flat may take one
    if (k.fronts !== 'house' && homes.some(h => Math.hypot(h.x - d.x, h.z - d.z) < 8)) continue
    const same = Math.min(600, ...have.map(g => Math.hypot(g.x - d.x, g.z - d.z)))
    if (same < 120) continue
    const zoneLoad = list.filter(p => p.d.zone === d.zone).length
    const s = fit(d, k.fronts) + same / 200 + (have.some(g => g.zone === d.zone) ? 0 : 0.8) - zoneLoad * 0.12
    if (s > bs) { bs = s; best = d }
  }
  if (!best || bs < 0.5) { console.log('no door for', type, round + 1); continue }
  used.add(best)
  const n = have.length + 1, names = k.names || [type]
  list.push({ id: `${type}-${n}`, type, name: names[(MORE[type] ? round : n - 1) % names.length], d: best, blip: k.blip, hours: k.hours || undefined })
}

// homes: how many stalls the garage has (as src/systems/economy/property.js, by price) and where to drive in
const STALLS = { 'safehouse-1': 1, 'safehouse-2': 0, 'safehouse-3': 2, 'safehouse-4': 1, 'safehouse-5': 2, 'safehouse-6': 0 }
for (const p of list.filter(p => p.type === 'safehouse')) p.v = STALLS[p.id] ?? 0

list.sort((a, b) => a.id < b.id ? -1 : 1)
const row = (d) => [d.x, d.y, d.z, d.yaw]
// places without a usable door in the city model: they get their own front (src/systems/interiors/fronts.js). Always last:
// a room hangs at a height that follows from its place in this list. bay: middle of the big door, park: engines on the apron
const EXTRA = [
  { id: 'fireStation-1', type: 'fireStation', name: 'Downtown Fire House', at: [-290.02, 4.32, -1164.88, 1.571], w: 1.6, zone: 'Downtown', bay: [-290.02, 4.32, -1160.08, 1.571], way: [[-281, -1160], [-280.5, -1184], [-276, -1194], [-268, -1200], [-265.5, -1206]] },
  { id: 'fireStation-2', type: 'fireStation', name: 'Bayside Fire House', at: [-1101.8, 8.11, 230.16, 3.142], w: 1.6, zone: 'Bayside International', bay: [-1097, 8.11, 230.16, 3.142], park: [-1088, 8.11, 220, 3.142], way: [[-1097, 219], [-1070, 219], [-1052, 235], [-1034, 251], [-1027, 268], [-1026, 290], [-1005, 314], [-997, 329], [-998, 345], [-1016, 357], [-1094, 358], [-1112, 362], [-1123, 352]] },
  { id: 'fireStation-3', type: 'fireStation', name: 'Ocean Beach Fire House', at: [450.83, 3.7, 1164.81, -2.024], w: 1.6, zone: 'Ocean Beach', bay: [452.93, 3.7, 1160.49, -2.024], way: [[444.6, 1156.4]] },
  { id: 'mall-1', type: 'mall', name: 'Neon Point Galleria', at: [889.02, 10.58, -1351, 1.571], w: 4.6, zone: 'Neon Point' },
  { id: 'mallSmall-1', type: 'mallSmall', name: 'Palmetto Arcade', at: [421, 3.7, 733.66, 0], w: 4, zone: 'Ocean Beach' },
]
for (let i = homes.length - 1; i >= 0; i--) if (list.some(p => Math.hypot(p.d.x - homes[i].x, p.d.z - homes[i].z) < 8)) homes.splice(i, 1)
const out = { v: 1, places: list.map(({ id, type, name, d, v, blip, hours }) => ({ id, type, name, at: row(d), w: d.w, zone: d.zone, v, blip, hours })).concat(EXTRA), homes: homes.map(row) }
fs.writeFileSync(OUT + 'doors.json', JSON.stringify(out))
for (const p of list) console.log(p.id.padEnd(18), p.d.zone.padEnd(18), p.d.tex.padEnd(24), p.d.x, p.d.z, 'w', p.d.w, 'h', p.d.h)
console.log('places', list.length, 'homes', homes.length)
