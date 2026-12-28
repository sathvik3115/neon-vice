// What the models of the packs become in the game: see fleet.mjs. Real services, makers and flags of the pictures are painted out.
import * as K from './kit.mjs'
import { fleet, orange, near, GREYS, L, side } from './fleet.mjs'
const { G, CH, detail, box, rbox, both, tube, cyl, lathe, sideText, glassMat, painted } = K
const lum = c => (c[0] + c[1] + c[2]) / 3, D = { make: fleet, prune: 0.02, farError: 0.05, midError: 0.015, lamps: { plainRear: true } }
const up = t => G.norm(G.areaVec(t))[1]
const screw = (at, r, n = 3, tone = 'silver') => ({ name: 'propeller', pos: at, spins: 1, cap: 500, add: () => [...cyl([at[0], at[1], at[2] - 0.06], [at[0], at[1], at[2] + 0.08], r * 0.24, r * 0.26, 8, detail(tone)), ...Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, P = (u, w, z) => [at[0] + u * Math.cos(a) - w * Math.sin(a), at[1] + u * Math.sin(a) + w * Math.cos(a), at[2] + z], q = [P(r * 0.2, -r * 0.1, 0.03), P(r * 0.75, -r * 0.34, 0.05), P(r, 0, 0), P(r * 0.75, r * 0.34, -0.05), P(r * 0.2, r * 0.1, -0.03)]; return [1, -1].flatMap(s => [...K.quad(q[0], q[1], q[2], q[2], [0, 0, s], detail(tone)), ...K.quad(q[0], q[2], q[3], q[4], [0, 0, s], detail(tone))]) }).flat()] })
const nav = (x, y, z, s = 0.09) => [...box([x, y, z], [s, s, s * 1.4], L(CH.sign, 'red')), ...box([-x, y, z], [s, s, s * 1.4], L(CH.sign, 'green'))]

const boat = { ...D, kind: 'boat', class: 'boat', budget: { paint: 5000, trim: 9000, glass: 500, lights: 500 }, lodTris: { lod1: { paint: 1500, trim: 2600, glass: 150 }, lod2: { paint: 260, trim: 420, glass: 30 } } }
const heli = { ...D, kind: 'heli', class: 'heli', budget: { paint: 9000, trim: 11000, glass: 700, lights: 600 }, lodTris: { lod1: { paint: 2200, trim: 2200, glass: 170 }, lod2: { paint: 420, trim: 320, glass: 60 } } }
const HELI = police => ({
  file: 'dragonfly', objs: [3, 18], at: [0.03, 0, -0.95], speck: 0.03, cut: b => b.mn[1] > 3.3, want: ['hl'],
  look(t, [x, y, z], where) {
    if (t.obj === 3) return glassMat(0)
    if (where === 'rotor_main') return y > 2.86 || Math.hypot(x, z) < 0.35 ? 'iron' : Math.hypot(x, z) > 4.6 ? 'yellow' : 'dark'
    if (where === 'rotor_tail') return Math.hypot(y - 1.7, z + 5.05) > 0.62 ? 'yellow' : 'dark'
    if (y < 0.42 && z > -1.2 || y < 0.62 && Math.abs(x) > 0.46) return 'dark'
    const n = G.norm(G.areaVec(t)), cab = z > -0.75 && z < 1.9 && y > 0.5 && y < 2.05
    if (cab && (Math.abs(x) < 0.5 && Math.abs(n[1]) < 0.95 && y < 1.95 && y > 0.66 || n[0] * x + n[1] * (y - 1.25) < -0.02)) return y < 1.75 && y > 0.8 && z < 0.95 && z > 0 && Math.abs(x) < 0.56 ? 'leather' : 'cabin'
    if (police) return y < 1.02 ? 'white' : 0
    return y < 0.96 || y > 1.04 && y < 1.12 && z > -1.4 ? 'white' : 0
  },
  cuts: (police ? [1.02] : [0.96, 1.04, 1.12]).map(h => [p => p[1] - h, c => c[2] < 2.6 && c[2] > -1.4]),
  nodes: [
    { name: 'rotor_main', pos: [0.03, 2.82, -0.02], cap: 1500, spins: 1, pick: b => b.mx[1] > 2.68 && b.c[1] > 2.6 && b.c[2] > -5.2 && Math.max(b.s[0], b.s[2]) > 0.05 && b.c[2] > -3.4 },
    { name: 'rotor_tail', pos: [0.24, 1.7, -5.05], cap: 500, spins: 1, pick: b => b.c[0] > 0.15 && b.c[2] < -4.4 && b.mx[0] < 0.6 && b.s[0] < 0.35 },
  ],
  add: () => [...cyl([0.03, 0.62, 1.86], [0.03, 0.6, 1.98], 0.1, 0.1, 12, L(CH.hl, 'headlamp')), ...K.blob([0.03, 3.08, -5.35], [0.09, 0.1, 0.12], L(CH.red, 'red'), 8, 5), ...nav(0.92, 1.72, -5.3, 0.06),
    ...(police ? [...K.blob([0, 0.42, 0.4], [0.14, 0.1, 0.14], L(CH.blue, 'blue'), 8, 5), ...tube([[0.5, 0.62, 1.1], [0.52, 0.46, 1.2]], 0.025, 6, detail('dark')), ...cyl([0.52, 0.42, 1.06], [0.52, 0.4, 1.34], 0.12, 0.14, 12, detail('dark')), ...cyl([0.52, 0.4, 1.34], [0.52, 0.399, 1.36], 0.125, 0.12, 12, L(CH.hl, 'headlamp')), ...sideText('POLICE', 0.27, 1.84, -2.6, 0.2, 'white')] : K.blob([0, 0.42, 0.4], [0.12, 0.09, 0.12], L(CH.red, 'red'), 8, 5))],
  def: { rotorRadius: 5, mainRotor: [0.03, 2.82, -0.02], tailRotor: [0.24, 1.7, -5.05], tailRotorRadius: 0.8, skidHeight: 0.5, length: 8.0, bodyWidth: 1.5, seats: [[0.36, 1.02, 0.72], [-0.36, 1.02, 0.72], [0.34, 1.02, -0.2], [-0.34, 1.02, -0.2]], doorSide: [1.6, 0.6], engine: [0, 2.2, -0.5], ...(police ? { spotlight: [0.52, 0.4, 1.36] } : {}) },
})

// machines: the picture tells yellow from the rest, panes are object 54, cabins have their own object
const works = { ...D, midError: 0.035, kind: 'truck', class: 'works', group: 'works', budget: { paint: 7000, trim: 9000, glass: 300, lights: 400 }, lodTris: { lod1: { paint: 1900, trim: 2300, glass: 130 }, lod2: { paint: 380, trim: 360, glass: 40 } } }
const M = (cab, o = {}) => (t, c, where) => {
  const s = o.at?.(t, c, where)
  if (s !== undefined) return s
  if (t.obj === 54) return glassMat(undefined)
  if (t.obj === cab) { const n = near(t.c, ['coal', 'cabin', 'iron', 'grey', 'leather']); return orange(t) ? 'cabin' : n }
  if (o.fine?.includes(t.obj)) return orange(t) ? 0 : near(t.c, ['coal', 'dark', 'iron', 'grey', 'steel'])
  const P = t.piece, big = Math.max(...P.b.s)
  if (P.o > 0.45 || big > 1.9) return 0
  return near(P.c, big < 0.5 ? ['dark', 'iron', 'grey', 'steel'] : ['dark', 'iron', 'grey'])
}
const lamps = (x, y, z, zr, yr = y, s = 0.13, xr = x) => () => [...both(box([x, y, z], [s * 1.4, s, 0.05], L(CH.hl, 'headlamp'))), ...both(box([xr, yr, zr], [s * 1.2, s, 0.05], L(CH.tl, 'taillamp'))), ...both(box([xr - s * 1.5, yr, zr], [s, s, 0.05], L(CH.irl, 'amber'))), ...both(box([x + s * 1.3, y, z - 0.02], [s * 0.8, s, 0.05], L(CH.ifl, 'amber')))]
const flash = (x, y, z) => cyl([x, y, z], [x, y + 0.16, z], 0.08, 0.07, 10, L(CH.red, 'amber'))
const rimM = (t, d) => (d < 0.2 ? 'iron' : orange(t) ? 'yellow' : near(t.c, ['dark', 'iron', 'grey']))
const seat = (x, y, z) => [[x, y, z]]
const YELLOW = ['#f2b51c', '#ef9a1a', '#e8c21c']
const MACHINES = [
  { id: 'burrow', name: 'Burrow E9', ...works, mass: 9000, topSpeed: 10, accel: 1.9, grip: 0.7, colors: ['#f2b51c'], src: { sides: [['BURROW', 1.55, -1.3, 0.2, 'coal']], at: [0, 0, 1.45], orange, look: M(2), rim: rimM,
    wheels: [{ k: 'f', z: 1.22, r: 0.5, x: [0.6, 1.17], rim: 0.6, twin: 1 }, { k: 'r', z: -1.1, r: 0.5, x: [0.6, 1.17], rim: 0.6, twin: 1 }],
    nodes: [{ name: 'boom', pos: [0, 1.85, 1.15], cap: 3000, pick: b => b.mx[2] > 1.62 && b.mn[1] > 1.5 && b.c[2] < 4.35 && Math.abs(b.c[0]) < 0.42 && b.mx[1] > 2.4 && b.c[1] > 2.2 && !(b.mn[2] > 3.9) }, { name: 'bucket', parent: 'stick', pos: [0, 1.5, 4.26], cap: 1400, pick: b => b.c[2] > 3 && b.mx[1] < 1.95 && b.mn[1] > 0.9 }, { name: 'stick', parent: 'boom', pos: [0, 3.62, 4.28], cap: 1600, pick: b => b.mn[2] > 3.9 && b.mx[1] > 1.4 }],
    add: () => [...lamps(0.95, 1.34, 1.24, -2.3, 1.5)(), ...flash(-0.45, 2.78, 0.6)],
    def: { length: 4.6, bodyWidth: 2.3, seats: seat(0.68, 1.72, 0.55), doorSide: [1.6, 0.6], engine: [0, 1.7, -1.4], arms: [['boom', 'x', -0.35, 0.28, 0.3], ['stick', 'x', -0.7, 0.35, 0.5], ['bucket', 'x', -0.9, 0.7, 0.9]] } } },
  { id: 'flatfoot', name: 'Flatfoot R2', ...works, mass: 7600, topSpeed: 6, accel: 1.6, grip: 0.8, colors: ['#f08a1c', '#f2b51c'], src: { sides: [['FLATFOOT', 1.1, 0, 0.14, 'coal']], orange, look: M(48), rim: (t, d) => (d > 0.86 ? 'steel' : d > 0.3 ? 'iron' : 'dark'),
    wheels: [{ k: 'f', z: 1.6, r: 0.655, x: [-0.97, 0.97], one: 0.35, bare: 1, cap: 2200 }, { k: 'r', z: -1.6, r: 0.655, x: [-0.97, 0.97], one: 0.35, bare: 1, cap: 2200 }],
    add: () => [...lamps(0.6, 1.42, 2.27, -2.27)(), ...flash(0, 3.3, -0.1)],
    def: { bodyWidth: 2.1, seats: seat(0, 1.95, -0.15), doorSide: [1.5, 0], engine: [0, 1.6, -1.2] } } },
  { id: 'barrel', name: 'Barrel C12', ...works, mass: 11500, topSpeed: 7, accel: 1.6, grip: 0.8, colors: YELLOW, src: { sides: [['BARREL', 1.5, -2.0, 0.16, 'coal']], orange, look: M(9), rim: (t, d, x, w) => (w.k === 'f' ? (d > 0.86 ? 'steel' : 'iron') : rimM(t, d)),
    wheels: [{ k: 'f', z: 1.82, r: 0.81, x: [-1.2, 1.2], one: 0.35, bare: 1, cap: 2400 }, { k: 'r', z: -1.05, r: 0.76, x: [0.55, 1.17], rim: 0.56, lugs: 20 }],
    add: () => [...lamps(0.62, 2.86, 0.72, -2.72, 1.3, 0.12, 0.5)(), ...flash(0, 3.0, 0.13)],
    def: { bodyWidth: 2.3, seats: seat(0, 1.75, -0.1), doorSide: [1.6, 0.2], engine: [0, 1.6, -1.6] } } },
  { id: 'ramhorn', name: 'Ramhorn D7', ...works, mass: 14000, topSpeed: 6.5, accel: 1.8, grip: 0.85, colors: ['#f2b51c'], src: { sides: [['RAMHORN', 1.75, 0.9, 0.18, 'coal']], at: [0, 0, -0.1], orange, look: M(13, { at: (t, [x, y, z], w) => (w === 'body' && Math.abs(x) > 0.72 && y < 1.7 && z < 1.9 && z > -2.2 && (t.piece.b.s[2] < 0.5 && t.piece.b.s[0] > 0.3 || y < 0.2) ? 'dark' : undefined) }),
    tracks: [['f', 1.25], ['r', -1.45]], track: [1.42, 0.5, 0.12],
    nodes: [{ name: 'blade', pos: [0, 0.55, 0.2], cap: 3600, pick: b => b.mn[2] > 1.0 && b.mx[1] < 1.95 && b.c[1] < 1.4 && b.mx[2] > 2.2 }, { name: 'ripper', pos: [0, 1.15, -1.7], cap: 1800, pick: b => b.mx[2] < -1.35 && b.c[2] < -1.9 }],
    add: () => [...lamps(0.5, 2.05, 1.72, -1.68, 1.9, 0.12, 0.6)(), ...flash(0, 2.95, -0.3)],
    def: { length: 5.6, bodyWidth: 2.7, seats: seat(0, 1.8, -0.55), doorSide: [1.75, -0.4], engine: [0, 1.5, 0.9], tracked: 1, arms: [['blade', 'x', -0.26, 0.02, 0.25], ['ripper', 'x', -0.05, 0.35, 0.3]] } } },
  { id: 'colossus', name: 'Colossus M90', ...works, mass: 42000, topSpeed: 13, accel: 1.4, grip: 0.7, price: 640000, colors: YELLOW, src: { sides: [['COLOSSUS', 3.4, -1.6, 0.4, 'coal']], orange, look: M(18), rim: rimM,
    wheels: [{ k: 'f', z: 2.3, r: 1.19, x: [1.3, 2.2], rim: 0.52, lugs: 22 }, { k: 'r', z: -1.8, r: 1.19, x: [0.75, 2.5], rim: 0.52, lugs: 22, twin: 1 }],
    nodes: [{ name: 'bed', pos: [0, 2.35, -2.9], cap: 3600, pick: b => b.mx[1] > 3.3 && b.mn[2] < -1 && b.s[0] > 3 || b.c[1] > 2.45 && b.c[2] < 0.6 && b.mx[2] < 1.2 }],
    add: () => [...lamps(1.9, 1.75, 4.05, -3.6, 2.1, 0.2)(), ...flash(1.5, 4.3, 2.6)],
    def: { bodyWidth: 5.2, seats: seat(1.5, 3.35, 2.55), doorSide: [3.3, 3.2], engine: [0, 2.2, 3.0], arms: [['bed', 'x', -0.75, 0, 0.18]] } } },
  { id: 'tumbler', name: 'Tumbler M6', ...works, budget: { paint: 8000, trim: 11000, glass: 300, lights: 400 }, mass: 8200, topSpeed: 28, accel: 2.3, grip: 0.6, colors: ['#e8a21c', '#d8452e', '#2f6fa8'], src: { speck: 0.03, orange, look: M(23, { fine: [20, 21], at: (t, [x, y, z], w) => (t.obj === 58 ? L(side(x, CH.hl), 'headlamp') : w === 'drum' ? (orange(t) ? 'white' : 0) : undefined) }), rim: rimM,
    wheels: [{ k: 'f', z: 2.8, r: 0.56, x: [0.57, 1.17], rim: 0.6 }, { k: 'x1', z: 1.12, r: 0.56, x: [0.57, 1.17], rim: 0.6, with: 'f' }, { k: 'x2', z: -1.26, r: 0.56, x: [0.57, 1.17], rim: 0.6, twin: 1 }, { k: 'r', z: -2.48, r: 0.56, x: [0.57, 1.17], rim: 0.6, twin: 1 }],
    nodes: [{ name: 'cradle', pos: [0, 2.3, -1.4], rotX: 0.17 }, { name: 'drum', parent: 'cradle', pos: [0, 2.3, -1.4], cap: 3000, pick: b => b.s[2] > 1.5 && b.s[0] > 1.3 && b.c[1] > 1.8 && b.c[1] < 2.9 && b.c[2] < 0.3 && Math.abs(b.c[0]) < 0.2 }],
    add: () => [...both(box([0.72, 0.95, -4.2], [0.18, 0.13, 0.05], L(CH.tl, 'taillamp'))), ...both(box([0.5, 0.95, -4.2], [0.14, 0.13, 0.05], L(CH.irl, 'amber'))), ...both(box([1.1, 0.72, 4.12], [0.12, 0.1, 0.06], L(CH.ifl, 'amber')))],
    doors: { door_f: { x: 0.95, poly: [[2.68, 1.32], [3.7, 1.32], [3.98, 1.9], [3.86, 2.72], [2.68, 2.72]] } },
    def: { bodyWidth: 2.4, seats: [[0.62, 1.75, 3.2], [-0.62, 1.75, 3.2]], doorSide: [1.6, 3.3], engine: [0, 1.0, 3.4], nodes: { drum: 1 } } } },
  { id: 'grader', name: 'Levelhead G14', ...works, mass: 15000, topSpeed: 11, accel: 1.7, grip: 0.75, colors: YELLOW, src: { sides: [['G14', 1.72, -2.95, 0.2, 'coal']], orange, look: M(26), rim: rimM,
    wheels: [{ k: 'f', z: 2.7, r: 0.65, x: [0.55, 1.13], rim: 0.56, lugs: 20 }, { k: 'r', z: -1.65, r: 0.65, x: [0.55, 1.22], rim: 0.56, lugs: 20 }, { k: 'x1', z: -3.0, r: 0.65, x: [0.55, 1.22], rim: 0.56, lugs: 20 }],
    nodes: [{ name: 'blade', pos: [0, 1.0, 0.5], cap: 1500, pick: b => b.mx[1] < 1.12 && b.c[2] > -0.4 && b.c[2] < 1.8 && b.mn[1] > 0.1 }, { name: 'bucket', pos: [0, 1.0, 3.6], cap: 1400, pick: b => b.mn[2] > 3.55 }],
    add: () => [...lamps(0.72, 1.62, -1.12, -4.42, 1.2, 0.12, 0.5)(), ...flash(0, 2.8, -1.65)],
    def: { bodyWidth: 2.4, seats: seat(0, 1.75, -1.85), doorSide: [1.7, -1.6], engine: [0, 1.7, -3.4], arms: [['blade', 'y', -0.5, 0.5, 0.35], ['bucket', 'x', -0.5, 0.1, 0.4]] } } },
  { id: 'terrier', name: 'Terrier S3', ...works, mass: 3000, topSpeed: 6, accel: 2.4, grip: 0.8, colors: YELLOW, src: { sides: [['S3', 1.35, -1.35, 0.18, 'coal']], orange, look: M(31), rim: rimM,
    wheels: [{ k: 'f', z: 0.27, r: 0.42, x: [0.55, 0.86], rim: 0.6, lugs: 16 }, { k: 'r', z: -0.77, r: 0.42, x: [0.55, 0.86], rim: 0.6, lugs: 16 }],
    nodes: [{ name: 'bucket', parent: 'boom', pos: [0, 0.4, 0.86], cap: 1500, pick: b => b.mx[2] > 1.1 && b.mn[2] > 0.6 }, { name: 'boom', pos: [0, 1.55, -1.45], cap: 1800, pick: b => Math.abs(b.c[0]) > 0.42 && b.mx[1] > 0.8 && b.s[2] > 1.2 && b.mx[2] > 0.5 || b.mn[2] > 0.55 && b.mx[1] < 1.2 }],
    add: () => [...lamps(0.42, 1.98, 0.36, -1.8, 1.2, 0.09)(), ...flash(0, 2.1, -0.62)],
    def: { length: 3.2, bodyWidth: 1.7, seats: seat(0, 1.05, -0.45), doorSide: [1.25, 0.3], engine: [0, 1.1, -1.4], arms: [['boom', 'x', -0.9, 0, 0.5], ['bucket', 'x', -0.7, 0.9, 1]] } } },
  { id: 'mole', name: 'Mole E3', ...works, mass: 3600, topSpeed: 4, accel: 1.6, grip: 0.85, colors: YELLOW, src: { sides: [['E3', 1.0, -0.6, 0.16, 'coal']], at: [0, 0, 1.2], orange, look: M(35, { at: (t, [x, y, z], w) => (w === 'body' && y < 0.6 && Math.abs(x) > 0.5 && z < 1.2 ? (Math.abs(x) > 0.93 && y > 0.12 && y < 0.5 ? 'iron' : 'dark') : undefined) }),
    tracks: [['f', 0.95], ['r', -0.95]], track: [0.95, 0.3, 0.09],
    nodes: [{ name: 'blade', pos: [0, 0.32, 1.0], cap: 900, pick: b => b.mx[1] < 0.5 && b.mn[2] > 0.95 && b.s[2] < 1 }, { name: 'bucket', parent: 'stick', pos: [0, 0.85, 3.2], cap: 1200, pick: b => b.mn[2] > 2.7 && b.mx[1] < 1.0 }, { name: 'stick', parent: 'boom', pos: [0, 2.2, 3.05], cap: 1400, pick: b => b.mn[2] > 2.85 }, { name: 'boom', pos: [0, 0.95, 1.05], cap: 2000, pick: b => b.mn[2] > 0.82 && b.mx[1] > 1.0 && Math.abs(b.c[0]) < 0.25 && b.s[2] > 0.12 }],
    add: () => [...lamps(0.62, 1.05, 0.72, -1.12, 1.0, 0.08, 0.6)(), ...flash(0.45, 2.42, -0.1)],
    def: { length: 3.0, bodyWidth: 1.8, seats: seat(0.42, 1.14, -0.2), doorSide: [1.35, 0.2], engine: [-0.4, 1.0, -0.6], tracked: 1, arms: [['boom', 'x', -0.35, 0.4, 0.4], ['stick', 'x', -0.6, 0.6, 0.6], ['bucket', 'x', -1, 0.6, 1], ['blade', 'x', -0.2, 0.05, 0.3]] } } },
  { id: 'camel', name: 'Camel A25', ...works, mass: 19000, topSpeed: 15, accel: 1.6, grip: 0.7, price: 280000, colors: YELLOW, src: { sides: [['A25', 1.72, 3.05, 0.18, 'coal']], orange, look: M(38), rim: rimM,
    wheels: [{ k: 'f', z: 2.45, r: 0.78, x: [0.68, 1.36], rim: 0.55, lugs: 20 }, { k: 'r', z: -1.83, r: 0.78, x: [0.68, 1.36], rim: 0.55, lugs: 20 }, { k: 'x1', z: -3.52, r: 0.78, x: [0.68, 1.36], rim: 0.55, lugs: 20 }],
    nodes: [{ name: 'bed', pos: [0, 1.55, -3.8], cap: 3000, pick: b => b.c[2] < 0.6 && b.mn[1] > 1.2 && b.mx[1] > 2 && b.mx[2] < 1.1 }],
    add: () => [...lamps(0.75, 1.62, 4.42, -4.5, 1.25, 0.14)(), ...flash(0, 3.42, 2.25)],
    def: { bodyWidth: 2.7, seats: seat(0, 2.05, 2.1), doorSide: [1.8, 2.2], engine: [0, 1.7, 3.8], arms: [['bed', 'x', -0.9, 0, 0.22]] } } },
  { id: 'shovel', name: 'Shovel W7', ...works, mass: 13000, topSpeed: 11, accel: 2.0, grip: 0.78, colors: YELLOW, src: { sides: [['W7', 1.62, -2.35, 0.2, 'coal']], at: [0, 0, 0.5], orange, look: M(42), rim: rimM,
    wheels: [{ k: 'f', z: 1.32, r: 0.71, x: [0.55, 1.18], rim: 0.55, lugs: 20 }, { k: 'r', z: -1.4, r: 0.71, x: [0.55, 1.18], rim: 0.55, lugs: 20 }],
    nodes: [{ name: 'bucket', parent: 'boom', pos: [0, 0.68, 2.95], cap: 1800, pick: b => b.mx[2] > 3.4 && b.s[0] > 1.4 || b.mn[2] > 2.95 }, { name: 'boom', pos: [0, 2.05, 0.75], cap: 2600, pick: b => b.c[2] > 1.25 && b.mx[2] > 1.5 && Math.abs(b.mx[0]) < 0.75 && b.s[2] > 0.1 }],
    add: () => [...lamps(0.98, 2.24, 0.02, -3.1, 1.25, 0.13, 0.5)(), ...flash(0, 3.12, -0.27)],
    def: { length: 6.6, bodyWidth: 2.4, seats: seat(0, 1.75, -0.45), doorSide: [1.7, -0.2], engine: [0, 1.6, -2.2], arms: [['boom', 'x', -0.85, 0.02, 0.35], ['bucket', 'x', -0.6, 0.8, 0.7]] } } },
  { id: 'scraper', name: 'Longneck S20', ...works, mass: 24000, topSpeed: 13, accel: 1.4, grip: 0.7, price: 310000, colors: YELLOW, src: { sides: [['S20', 1.5, 4.9, 0.2, 'coal']], flip: 1, orange, look: M(52), rim: rimM,
    wheels: [{ k: 'f', z: 3.03, r: 0.87, x: [0.8, 1.55], rim: 0.54, lugs: 20 }, { k: 'r', z: -3.87, r: 0.87, x: [0.8, 1.55], rim: 0.54, lugs: 20 }],
    add: () => [...lamps(0.8, 1.35, 5.45, -5.35, 1.0, 0.14)(), ...flash(0.35, 2.95, 4.1)],
    def: { bodyWidth: 3.0, seats: seat(0, 2.05, 4.25), doorSide: [1.9, 4.4], engine: [0, 1.7, 3.2] } } },
]
const LAND = [
  { id: 'backhoe', name: 'Digby 4C', ...works, mass: 7800, topSpeed: 13, accel: 2.2, grip: 0.74, price: 32000, colors: ['#f2b51c', '#e8841c', '#3f7f4a'], src: { sides: [['DIGBY', 1.45, 0.45, 0.16, 'coal']], at: [0, 0, -0.55],
    look(t, [x, y, z], w) { if (t.obj === 3 || w === 'body' && z > -2.1 && z < -0.05 && y > 1.72 && y < 2.62 && Math.abs(x) > 0.45 && lum(t.c) < 16) return glassMat(z > -0.35 ? 0 : z < -1.95 ? 1 : undefined); if (t.obj === 21) return 'iron'; return orange(t) ? 0 : near(t.c, ['coal', 'dark', 'iron', 'grey', 'steel']) },
    rim: (t, d) => (orange(t) ? 'yellow' : 'dark'),
    wheels: [{ k: 'f', z: 0.75, r: 0.34, x: [0.4, 0.8], rim: 0.58 }, { k: 'r', z: -0.7, r: 0.45, x: [0.4, 0.8], rim: 0.58, lugs: 18 }],
    nodes: [{ name: 'bucket', parent: 'boom', pos: [0, 1.2, 2.08], cap: 1400, pick: (b, l) => l[0].obj === 21 && b.c[2] > 1.5 }, { name: 'boom', pos: [0, 1.6, 0.4], cap: 2200, pick: b => b.mx[2] > 1.25 && b.mn[1] > 0.95 && Math.abs(b.c[0]) < 0.7 && b.c[2] > 0.45 && (Math.abs(b.c[0]) > 0.45 || b.mn[2] > 1.25) }, { name: 'rbucket', parent: 'rstick', pos: [0, 1.25, -3.8], cap: 1200, pick: (b, l) => l[0].obj === 21 }, { name: 'rstick', parent: 'rboom', pos: [0, 2.95, -3.55], cap: 1600, pick: b => b.mx[2] < -3.35 }, { name: 'rboom', pos: [0, 0.72, -2.7], cap: 2000, pick: b => b.mx[2] < -2.1 && Math.abs(b.c[0]) < 0.3 && b.mx[1] > 1.1 }],
    add: () => [...lamps(0.46, 2.6, -0.05, -1.99, 2.6, 0.09)(), ...flash(0.35, 2.72, -1.3)],
    def: { length: 5.2, bodyWidth: 1.9, seats: seat(0, 1.42, -1.25), doorSide: [1.4, -0.9], engine: [0, 1.3, 0.5], arms: [['boom', 'x', -0.8, 0.12, 0.4], ['bucket', 'x', -0.6, 0.8, 0.8], ['rboom', 'x', -0.5, 0.35, 0.35], ['rstick', 'x', -0.7, 0.4, 0.5], ['rbucket', 'x', -0.8, 0.6, 0.8]] } } },
  { id: 'tractor', name: 'Fallow 65', ...works, mass: 3200, topSpeed: 11, accel: 2.0, grip: 0.76, price: 9800, colors: ['#c4321f', '#2f6f3f', '#2b59a3', '#e8a21c'], src: { sides: [['FALLOW', 1.28, 0.6, 0.1, 'white']], objs: [28, 30], speck: 0.035, at: [0, 0, -2.3], cut: b => b.mx[2] < -1.9,
    look(t, [x, y, z]) { const l = lum(t.c), n = up(t); if (t.c[0] - t.c[2] > 70 && z < -1.2) return L(side(x, CH.tl), 'taillamp'); if (l > 125) return Math.abs(x) > 0.45 && y > 1.1 || z > -0.5 && y > 0.6 ? 0 : 'silver'; return near(t.c, ['coal', 'dark', 'iron', 'grey']) },
    rim: (t, d) => (d > 0.2 ? 'cream' : 'iron'),
    wheels: [{ k: 'f', z: 1.1, r: 0.39, x: [0.66, 0.94], rim: 0.58 }, { k: 'r', z: -1.04, r: 0.68, x: [0.55, 1.05], rim: 0.56, lugs: 22 }],
    add: () => [...both(cyl([0.2, 1.25, 1.24], [0.2, 1.25, 1.29], 0.08, 0.08, 12, L(CH.hl, 'headlamp'))), ...both(box([0.98, 1.42, -1.5], [0.08, 0.08, 0.05], L(CH.irl, 'amber'))), ...both(box([0.96, 1.55, -0.62], [0.08, 0.08, 0.05], L(CH.ifl, 'amber')))],
    def: { bodyWidth: 1.9, seats: seat(0, 1.18, -1.05), doorSide: [1.4, -0.4], engine: [0, 1.0, 0.4], exhaust: [0.2, 1.7, 0.6] } } },
  { id: 'hayrick', name: 'Hayrick Trailer', ...works, mass: 1400, topSpeed: 1, accel: 0.1, grip: 0.6, price: 1200, colors: ['#e9e4d6', '#2f6f3f', '#c4321f'], src: { file: 'tractor', objs: [29], at: [0, 0, 2.1],
    look: (t, c) => (lum(t.c) > 120 ? 0 : near(t.c, ['coal', 'dark', 'iron'])), rim: () => 'cream',
    wheels: [{ k: 'r', z: -0.5, r: 0.39, x: [0.6, 0.94], rim: 0.6 }], tracks: [['f', 1.6]], track: [0.05, 0.3, 0.004],
    add: () => [...both(box([0.85, 0.85, -1.74], [0.14, 0.09, 0.04], L(CH.tl, 'taillamp'))), ...cyl([0, 0, 1.95], [0, 0.6, 1.95], 0.03, 0.03, 6, detail('iron'))],
    def: { bodyWidth: 2.0, seats: seat(0, 1.4, 0), doorSide: [1.5, 0], engine: [0, 0.8, 1.2], bed: [[-0.9, 1.05, -1.6], [0.9, 1.5, 1.8]] } } },
  { id: 'tuktuk', name: 'Ricksha Piccolo', ...D, kind: 'car', class: 'compact', mix: 0.3, budget: { paint: 6000, trim: 11000, glass: 200, lights: 500 }, lodTris: { lod1: { paint: 1700, trim: 2300, glass: 60 }, lod2: { paint: 300, trim: 330, glass: 30 } }, mass: 420, topSpeed: 17, accel: 3.4, grip: 0.66, price: 2600, colors: ['#f2b51c', '#23a06a', '#e8433f', '#2b7fc3'], src: { at: [0, 0, -0.1], speck: 0.03, cuts: [[p => p[1] - 0.87, c => c[2] < -0.5], [p => p[2] + 1.2, c => c[1] < 0.9], [p => p[2] + 0.55, c => c[1] < 0.9 && Math.abs(c[0]) > 0.5]],
    look(t, [x, y, z]) {
      if (t.obj === 3) return glassMat(0)
      const [r, g, b] = t.c, l = lum(t.c), n = G.norm(G.areaVec(t)), inn = n[0] * x < -0.05
      if (t.obj === 2 && z < 0.5) return near(t.c, ['leather', 'burgundy', 'brown', 'dark'])
      if (t.obj === 0 && (y > 1.5 || y > 0.87 && z < -0.55)) return 'cream'
      if ((z < -1.2 || z < -0.55 && Math.abs(x) > 0.5) && y > 0.3 && y < 0.87) return 'dark'
      if (l > 140 && y > 1.45) return 'cream'
      if (orange(t) || t.obj === 2) return 0
      if (z > 0.55 && y > 0.3 && y < 0.95 && !inn || z < -0.45 && y > 0.3 && y < 0.8 && Math.abs(x) > 0.5 || y > 0.35 && z < -1.25 && y < 0.85) return 'dark'
      return near(t.c, ['coal', 'dark', 'iron', 'grey', 'silver'])
    },
    rim: (t, d) => (d > 0.5 ? 'silver' : 'grey'),
    wheels: [{ k: 'f', z: 1.04, r: 0.21, x: [-0.12, 0.12], one: 0.12, w: 0.06, rim: 0.62 }, { k: 'r', z: -1.04, r: 0.21, x: [0.5, 0.75], w: 0.06, rim: 0.62 }],
    add: () => [...both(cyl([0.36, 0.76, 0.93], [0.36, 0.76, 0.97], 0.06, 0.06, 12, L(CH.hl, 'headlamp'))), ...both(box([0.52, 0.76, 0.9], [0.06, 0.06, 0.05], L(CH.ifl, 'amber'))), ...both(box([0.5, 0.6, -1.405], [0.1, 0.07, 0.06], L(CH.tl, 'taillamp'))), ...both(box([0.36, 0.6, -1.4], [0.08, 0.07, 0.03], L(CH.irl, 'amber'))), ...rbox([0, 1.855, -0.15], [0.42, 0.11, 0.1], 0.03, L(CH.sign, 'sign'))],
    def: { bodyWidth: 1.3, track: 1.2, seats: [[0, 0.74, 0.18], [0.3, 0.68, -0.68], [-0.3, 0.68, -0.68]], doorSide: [1.05, 0.2], engine: [0, 0.4, -1.1] } } },
  { id: 'flatbed', name: 'Longhaul Carrier', ...works, budget: { paint: 6000, trim: 13000, glass: 300, lights: 500 }, mass: 17500, topSpeed: 27, accel: 1.6, grip: 0.58, price: 96000, colors: ['#f1efe8', '#c4321f', '#2b59a3', '#1d5c4a'], src: { sides: [['LONGHAUL', 0.72, 4.6, 0.16, 'coal']], speck: 0.04,
    look(t, [x, y, z], w) { if (t.obj === 3) return glassMat(z > 6.8 ? 0 : undefined); if (w === 'trailer') return t.c[0] - t.c[2] > 70 ? (t.c[1] > 90 ? 'yellow' : 'red') : near(t.c, ['coal', 'dark', 'iron', 'grey']); if (t.obj === 33) return near(t.c, ['coal', 'cabin', 'iron', 'grey']); return lum(t.c) > 105 && z > 1.8 ? 0 : near(t.c, ['coal', 'dark', 'iron', 'grey']) },
    rim: (t, d) => (d > 0.25 ? 'silver' : 'iron'),
    wheels: [{ k: 'f', z: 6.37, r: 0.49, x: [0.35, 1.36], w: 0.16, rim: 0.6 }, { k: 'r', z: 3.08, r: 0.47, x: [0.5, 1.25], rim: 0.6, twin: 1 }, ...[-1.97, -3.17, -4.28].map((z, i) => ({ k: 'x' + (i + 1), z, r: 0.5, x: [0.75, 1.55], rim: 0.55, on: 'trailer' }))],
    nodes: [{ name: 'trailer', pos: [0, 1.2, 3.15], cap: 9000, pick: (b, l) => l[0].obj === 35 || b.mx[2] < 1.6 }],
    add: () => [...lamps(0.92, 0.82, 7.56, 2.12, 0.72, 0.16, 0.8)()],
    doors: { door_f: { x: 0.9, poly: [[5.95, 1.1], [6.95, 1.1], [7.12, 1.9], [6.95, 2.85], [5.95, 2.85]] } },
    def: { bodyWidth: 2.5, seats: [[0.65, 1.85, 6.3], [-0.65, 1.85, 6.3]], doorSide: [1.7, 6.6], engine: [0, 1.1, 6.6], hitch: [0, 1.2, 3.15, 6.3] } } },
]

const blade = (c, L, w, a, tone, tip) => { const P = (u, v, z) => [c[0] + u * Math.cos(a) - v * Math.sin(a), c[1] + u * Math.sin(a) + v * Math.cos(a), c[2] + z]; return [1, -1].flatMap(s => [...K.quad(P(0.05, -w * 0.4, 0.03), P(L * 0.86, -w * 0.5, 0.015), P(L * 0.86, w * 0.5, -0.015), P(0.05, w * 0.4, -0.03), [0, 0, s], detail(tone)), ...K.quad(P(L * 0.86, -w * 0.5, 0.015), P(L, -w * 0.3, 0.01), P(L, w * 0.3, -0.01), P(L * 0.86, w * 0.5, -0.015), [0, 0, s], detail(tip))]) }
const still = { ...D, midError: 0.04, kind: 'still', class: 'still', mass: 40000, topSpeed: 0, accel: 0, grip: 1 }
const AIR = [
  { id: 'kestrelair', name: 'Sandpiper 172', ...D, kind: 'plane', class: 'plane', budget: { paint: 8000, trim: 7000, glass: 500, lights: 300 }, lodTris: { lod1: { paint: 2200, trim: 1800, glass: 170 }, lod2: { paint: 440, trim: 260, glass: 50 } }, mass: 1050, topSpeed: 62, accel: 4.6, grip: 0.7, price: 118000, colors: ['#c4321f', '#2b59c3', '#e8a21c', '#17959b'],
    src: { file: 'plane', at: [0, 0, -1.4], speck: 0.03, cut: b => b.mn[1] < 2.6 && Math.abs(b.c[0]) > 4.4 && b.c[1] < 1.6,
      look(t, [x, y, z], w) {
        if (t.obj === 3) return glassMat(z > 0.7 ? 0 : z < -1 && Math.abs(G.norm(G.areaVec(t))[2]) > 0.4 ? 1 : undefined)
        if (w === 'propeller') return Math.hypot(x, y - 1.25) > 0.7 ? 'yellow' : Math.hypot(x, y - 1.25) < 0.17 ? 0 : 'iron'
        if (t.obj === 4) return y < 0.62 ? 'dark' : Math.abs(x) < 0.55 && y > 0.7 && y < 2 && z < 1.2 ? (y < 1.4 && z < 0.4 ? 'tan' : 'cabin') : 'silver'
        if (Math.abs(x) < 0.62 && y < 2.35) { const h = 1.02 + Math.max(0, -z - 0.6) * 0.13; return y < h || y > h + 0.12 && y < h + 0.17 ? 'white' : y > h + 0.17 && z < 1.2 && y > 1.45 + Math.max(0, -z - 0.6) * 0.13 ? 'white' : 0 }
        return Math.abs(x) > 4.7 || Math.abs(x) < 4.5 && Math.abs(x) > 4.3 ? 0 : 'white'
      },
      cuts: [...[1.02, 1.14, 1.19, 1.45].map(h => [p => p[1] - h - Math.max(0, -p[2] - 0.6) * 0.13, c => Math.abs(c[0]) < 0.62 && c[1] < 2.35]), ...[4.3, 4.5, 4.7].map(h => [p => Math.abs(p[0]) - h])],
      rim: (t, d) => (d > 0.3 ? 'silver' : 'iron'),
      wheels: [{ k: 'f', z: 1.62, r: 0.2, x: [-0.12, 0.12], one: 0.1, w: 0.065, rim: 0.55 }, { k: 'r', z: -0.08, r: 0.29, x: [1.0, 1.45], w: 0.085, rim: 0.55 }],
      nodes: [{ name: 'propeller', pos: [0, 1.25, 2.47], spins: 1, cap: 900, pick: b => b.mn[2] > 2.2 && (b.s[0] > 0.3 || b.s[1] > 0.3) && b.s[2] < 0.6 }],
      add: () => [...cyl([0, 0.86, 2.3], [0, 0.85, 2.36], 0.08, 0.07, 10, L(CH.hl, 'headlamp')), ...nav(5.52, 2.14, 0.42, 0.07), ...K.blob([0, 3.12, -4.85], [0.08, 0.1, 0.1], L(CH.red, 'red'), 8, 5)],
      sides: [['NV-172', 1.62, -2.7, 0.2, 'coal']],
      def: { bodyWidth: 1.3, length: 8.2, height: 2.4, propeller: [0, 1.25, 2.47], propRadius: 0.88, wing: [5.6, 2.12, 0.1, 1.5], seats: [[0.27, 1.12, 0.12], [-0.27, 1.12, 0.12], [0.27, 1.12, -0.7], [-0.27, 1.12, -0.7]], doorSide: [1.5, -0.1], engine: [0, 1.2, 1.7] } } },
  { id: 'surveyor', name: 'Metro Rescue Tern', ...still, budget: { paint: 4000, trim: 9000, glass: 100, lights: 400 }, lodTris: { lod1: { paint: 1200, trim: 2400 }, lod2: { paint: 300, trim: 460 } }, colors: ['#e8621c'],
    src: { at: [0, 1.0, 0], speck: 0.05, most: 0.04, cuts: [[p => p[2] + 4.7], [p => p[1] - 3.05, c => Math.abs(c[0]) < 1.7 && c[2] > -4.7], [p => p[1] - 2.75, c => Math.abs(c[0]) < 1.7 && c[2] > -4.7]],
      look(t, [x, y, z]) { const [r, g, b] = t.c; if (z > 8.8 && b - r > 15 && y > 3 && lum(t.c) < 130) return 'glass'; if (lum(t.c) < 50) return y < 2 ? 'white' : 'dark'; if (z < -4.7 && Math.abs(x) < 1.8) return 0; return Math.abs(x) < 1.7 && y > 2.75 && y < 3.05 ? 0 : 'white' },
      beam: 1.7, sides: [['METRO RESCUE', 4.05, -1.9, 0.5, 'coal'], ...Array.from({ length: 9 }, (_, i) => [0.34, 3.45, 8.2 - i * 1.3, 0.42, 'glass'])],
      add: () => [...both([...cyl([5.55, 3.75, 5.5], [5.55, 3.75, 6.05], 0.28, 0.08, 12, detail('silver')), ...Array.from({ length: 6 }, (_, i) => blade([5.55, 3.75, 5.72], 1.95, 0.26, i * Math.PI / 3 + 0.2, 'iron', 'yellow')).flat(), ...cyl([5.55, 0.5, 0.9], [5.55, 3.2, 0.7], 0.09, 0.11, 8, detail('silver')), ...[-0.24, 0.24].flatMap(d => lathe([[-0.12, 0], [-0.12, 0.24, 'silver'], [-0.15, 0.46], [-0.1, 0.5], [0.1, 0.5], [0.15, 0.46], [0.12, 0.24, 'silver'], [0.12, 0]], 18, detail('rubber'), { c: [5.55 + d, 0.5, 0.9] }))]), ...cyl([0, 0.4, 8.3], [0, 1.9, 8.1], 0.08, 0.1, 8, detail('silver')), ...[-0.18, 0.18].flatMap(d => lathe([[-0.09, 0], [-0.1, 0.36], [0, 0.4], [0.1, 0.36], [0.09, 0]], 16, detail('rubber'), { c: [d, 0.4, 8.3] })), ...nav(14.2, 5.4, 2.6, 0.16), ...K.blob([0, 9.85, -11.6], [0.2, 0.24, 0.3], L(CH.red, 'red'), 8, 5)],
      def: { bodyWidth: 3.2, seats: [[0.5, 3, 9]], doorSide: [2.2, 8], engine: [0, 3.5, 4], blocks: [[3, 4.2, 22, 0, 2.7, 0], [28, 0.6, 2.6, 0, 5.1, 2.2], [1.1, 3, 6.5, 5.55, 3.4, 2], [1.1, 3, 6.5, -5.55, 3.4, 2]] } } },
  { id: 'talonjet', name: 'Talon Gate Guard', ...still, budget: { paint: 5000, trim: 9000, glass: 200, lights: 200 }, lodTris: { lod1: { paint: 1500, trim: 2200 }, lod2: { paint: 300, trim: 420 } }, colors: ['#6f7a82'],
    src: { file: 'jet', speck: 0.05, look(t, [x, y, z]) { if (t.obj === 14) return 'glass'; return y < 0.95 ? 'steel' : z > 6 ? 'iron' : z < -6.1 && y < 1.6 && Math.abs(x) < 1.2 ? 'iron' : 0 },
      def: { bodyWidth: 3, seats: [[0, 1.7, 3]], doorSide: [2, 2], engine: [0, 1, -4] } } },
  { id: 'armadillo', name: 'Armadillo Tank', ...still, budget: { paint: 2000, trim: 17000, glass: 100, lights: 200 }, lodTris: { lod1: { paint: 700, trim: 4300 }, lod2: { paint: 100, trim: 640 } }, colors: ['#4c5238'],
    src: { file: 'tank', speck: 0.05, speckle: 0.5, cut: b => b.s[1] > 1.5 && b.s[0] < 0.08, look(t, [x, y, z]) { if (y < 0.98 && Math.abs(x) > 0.98 && Math.abs(x) < 1.66 && lum(t.c) < 42) return 'coal'; if (y < 0.9 && Math.abs(x) > 1.2 && Math.abs(t.c[0] - t.c[2]) < 14) return 'iron'; return near(t.c, ['olive', 'tan', 'forest', 'brown', 'dark']) },
      def: { bodyWidth: 3.3, seats: [[0, 2, 0]], doorSide: [2.2, 0], engine: [0, 1, -3], blocks: [[3.4, 1.5, 7.2, 0, 0.78, -0.9], [3.1, 1.0, 5, 0, 2.0, -1.1], [0.3, 0.3, 3.4, 0, 1.85, 3]] } } },
  { id: 'yacht', name: 'Marlinda', ...still, prune: false, budget: { paint: 7000, trim: 34000, glass: 100, lights: 600 }, lodTris: { lod1: { paint: 1900, trim: 5200, lamps: 150 }, lod2: { paint: 420, trim: 900, lamps: 60 } }, colors: ['#f4f1e6'],
    src: { speck: 0.09, most: 0.03, cut: (b, l) => l[0].obj === 22 && (b.mx[1] < 3.4 || b.c[1] < 8.4 && b.mn[1] > 3.7 && b.mx[1] < 8.55 && Math.abs(b.c[0]) < 1.9 && b.c[2] < 12.4 && b.c[2] > -16.9) || l[0].obj === 25 && b.mx[1] < 3.7 || l[0].obj === 41 || l[0].obj === 22 && b.mx[1] > 8.8 && b.s[2] > 1.6 && b.s[1] > 1 || l[0].obj === 33 && b.mx[1] < 4.0,
      fill: () => [...box([0, 4.95, -2.2], [3.5, 2.2, 28.6], {}), ...box([0, 7.3, 2.6], [3.5, 2.3, 18.8], {})],
      look(t, [x, y, z]) {
        const n = up(t)
        if (t.obj === 99) return 'glass'
        if (t.obj === 20) return y < 2.0 ? 'hull' : y < 2.12 ? 'gold' : y > 3.7 && n > 0.8 ? 'wood' : 0
        if (t.obj === 19) return 'brass'
        if (t.obj === 21) return z > -2 && z < 3 && y > 8.8 ? (y > 10.1 ? 'coal' : 'gold') : y > 8.8 || y > 6.2 && z < -8 ? 'white' : 'cream'
        if (t.obj === 29 || t.obj === 34) return n > 0.7 ? 'wood' : 'white'
        if (t.obj === 22) return y > 6.3 && Math.abs(x) < 0.4 && y > 5 ? 'wood' : n > 0.8 ? 'wood' : 'tan'
        if (t.obj === 25) return 'white'
        if (t.obj === 32 || t.obj === 35) return n > 0.5 && y > 7.35 ? 'tan' : y < 6.95 ? 'orange' : 'white'
        if (t.obj === 23) return n > 0.4 ? 'sky' : 'wood'
        return t.obj === 33 ? 'wood' : 'brown'
      },
      cuts: [[p => p[1] - 2.0, (c, t) => t.obj === 20], [p => p[1] - 2.12, (c, t) => t.obj === 20], [p => p[1] - 10.1, (c, t) => t.obj === 21]],
      add: () => [...nav(3.0, 7.4, 11.6, 0.2), ...K.blob([0, 16.55, 12.9], [0.24, 0.3, 0.24], L(CH.sign, 'sign'), 8, 5), ...K.blob([0, 16.55, -15.2], [0.24, 0.3, 0.24], L(CH.sign, 'sign'), 8, 5),
        ...Array.from({ length: 11 }, (_, i) => both(box([1.86, 5.85, -15 + i * 2.6], [0.1, 0.12, 0.2], L(CH.sign, 'sign')))).flat(), ...Array.from({ length: 7 }, (_, i) => both(box([1.98, 8.25, -5.6 + i * 2.8], [0.1, 0.12, 0.2], L(CH.sign, 'sign')))).flat(),
        ...box([-1.93, 7.4, 6.3], [0.08, 2.4, 8.6], detail('cream')), ...[3, 4.4, 5.8, 7.2, 8.6, 9.8].flatMap(z => box([-1.985, 7.6, z], [0.02, 0.8, 0.6], detail('glass'))),
        ...[[[0, 16.3, 12.9], [0, 7.4, 26.6]], [[0, 16.3, 12.9], [0, 16.3, -15.2]], [[0, 16.3, -15.2], [0, 5.6, -25.6]], ...[1, -1].flatMap(s => [[[0, 14.5, 12.9], [s * 2.9, 6.2, 11.4]], [[0, 14.5, 12.9], [s * 2.9, 5.6, 14.6]], [[0, 14.5, -15.2], [s * 2.9, 6.2, -13.4]], [[0, 14.5, -15.2], [s * 2.9, 6.2, -17]]])].flatMap(([a, b]) => K.tube([a, a.map((v, i) => (v + b[i]) / 2 - (i === 1 ? 0.25 : 0)), b], 0.022, 3, detail('iron'))),
        ...GANG()],
      sides: [['MARLINDA', 4.75, 22.2, 0.5, 'navy']],
      solid: { objs: [20, 21, 29, 33, 34], tris: 3400, not: c => c[1] < 1.2, add: () => [...GANG(), ...box([0, 3.7, 14.5], [4.6, 0.1, 9], {}), ...box([0, 3.7, -2.4], [6.7, 0.1, 27], {}), ...box([0, 3.7, -18.5], [4.4, 0.1, 14], {}), ...box([0, 4.95, -2.2], [3.4, 2.3, 28.4], {}), ...box([0, 7.3, 2.6], [3.4, 2.3, 18.6], {})] },
      def: { bodyWidth: 7, waterline: 2.0, deck: 3.75, seats: [[0, 5, 0]], doorSide: [4, 0], engine: [0, 2, 0] } } },
]
// steps down the side of the yacht to a small float, where swimmers and boats arrive
const GANG = () => { const l = [...box([-4.25, 2.12, -10.6], [1.5, 0.24, 2.6], detail('wood')), ...box([-3.62, 5.42, -2.2], [1.0, 0.08, 1.5], detail('wood'))]; for (let i = 0; i < 17; i++) l.push(...box([-3.86, 2.36 + i * 0.185, -9.2 + i * 0.4], [0.8, 0.05, 0.42], detail('wood'))); for (const x of [-4.24, -3.48]) l.push(...K.tube([[x, 2.2, -9.4], [x, 5.36, -2.6]], 0.05, 5, detail('white')), ...K.tube([[x - (x < -4 ? 0 : 0.02), 3.1, -9.4], [x - (x < -4 ? 0 : 0.02), 6.3, -2.6]], 0.025, 4, detail('brass'))); return l }

export const FLEET = [
  { id: 'firetruck', kind: 'truck', service: 'firetruck', class: 'service', name: 'Metro Fire Engine', ...D, budget: { paint: 7000, trim: 15000, glass: 400, lights: 900 }, lodTris: { lod1: { paint: 2000, trim: 3200, glass: 170, lamps: 260 }, lod2: { paint: 420, trim: 420, lamps: 90, glass: 60 } }, mass: 11500, topSpeed: 36, accel: 3.0, grip: 0.62, colors: ['#c4161c'],
    src: {
      wheels: [{ k: 'f', z: 3.13, r: 0.5, x: [0.7, 1.13], rim: 0.6 }, { k: 'r', z: -1.47, r: 0.5, x: [0.55, 1.13], rim: 0.6, twin: 1 }, { k: 'x1', z: -2.7, r: 0.5, x: [0.55, 1.13], rim: 0.6, twin: 1 }],
      look(t, [x, y, z]) {
        if (t.obj === 3) return y > 2.24 ? L(x > 0.3 ? CH.red : x < -0.3 ? CH.blue : CH.red, x < -0.3 ? 'blue' : 'red') : glassMat(z > 4.2 && Math.abs(x) < 1.02 ? 0 : undefined)
        const [r, g, b] = t.c, n = G.norm(G.areaVec(t)), red = r - g > 60 && r - b > 50
        if (Math.abs(n[0]) > 0.7 && Math.abs(x) > 0.98 && z > -4.2) {
          if (z > 1.25) return y > 1.4 ? (red || lum(t.c) > 40 ? 'silver' : 'coal') : y > 1.03 && y < 1.09 || y > 1.17 && y < 1.23 ? 'yellow' : lum(t.c) < 34 && !red && y > 0.6 ? 'coal' : 0
          return z < -0.9 && z > -3.56 && y < 1.16 ? 'silver' : y < 1.78 && (red || z < 0.55 && y < 1.75) ? 0 : near(t.c, ['coal', 'dark', 'grey', 'silver'])
        }
        if (n[2] > 0.6 && z > 4.3) return y < 0.62 || y < 1.4 && Math.abs(x) > 0.52 ? 0 : y < 1.42 ? 'dark' : 'silver'
        if (z < -4.15) return y < 2 && z < -4.6 ? 'silver' : near(t.c, ['dark', 'grey', 'silver'])
        if (red) return y > 2.2 ? 'red' : 0
        if (r - b > 60) return y > 1.85 ? 'brass' : 'silver'
        return near(t.c, ['coal', 'dark', 'iron', 'grey', 'steel', 'silver', 'white'])
      },
      cuts: [...[1.03, 1.09, 1.17, 1.23, 1.4].map(h => [p => p[1] - h, c => c[2] > 1.2 && Math.abs(c[0]) > 0.9]), [p => p[1] - 1.16, c => c[2] < -0.8], [p => p[2] + 0.9, c => c[1] < 1.3], [p => p[2] + 3.56, c => c[1] < 1.3], [p => Math.abs(p[0]) - 0.52, c => c[2] > 4.3], [p => p[1] - 1.42, c => c[2] > 4.3], [p => p[1] - 0.62, c => c[2] > 4.3]],
      nodes: [{ name: 'boom', pos: [0, 2.3, -3.2], cap: 5200, pick: b => b.mn[1] > 2.17 && Math.abs(b.c[0]) < 0.62 && b.c[2] < 4.2 && b.mx[1] > 2.45 }],
      doors: { door_f: { x: 0.85, poly: [[3.62, 0.62], [4.38, 0.62], [4.44, 2.12], [3.62, 2.12]] }, door_r: { x: 0.85, poly: [[1.72, 0.62], [2.5, 0.62], [2.5, 2.26], [1.72, 2.26]] } },
      add: () => [...both(box([0.86, 0.92, 4.62], [0.26, 0.2, 0.06], L(CH.hl, 'headlamp'))), ...both(box([1.07, 0.92, 4.6], [0.1, 0.2, 0.08], L(CH.ifl, 'amber'))), ...both(box([0.86, 0.95, -4.8], [0.14, 0.26, 0.05], L(CH.tl, 'taillamp'))), ...both(box([0.86, 0.72, -4.8], [0.14, 0.14, 0.05], L(CH.irl, 'amber'))), ...both(box([0.86, 0.56, -4.8], [0.14, 0.12, 0.05], L(CH.rvl, 'reverse'))), ...sideText('METRO FIRE', 1.19, 1.42, -2.6, 0.3, 'gold')],
      def: { bodyWidth: 2.34, seats: [[0.62, 1.32, 3.85], [-0.62, 1.32, 3.85], [0.66, 1.32, 1.95], [-0.66, 1.32, 1.95]], doorSide: [1.65, 3.9], engine: [0, 1.1, 3.4], ladder: [[0, 2.8, -3], [0, 2.8, 3.8]], arms: [['boom', 'x', -0.8, 0, 0.2, 1]] },
    } },
  { id: 'dragonfly', name: 'Dragonfly 206', ...heli, mass: 1450, topSpeed: 58, accel: 5.5, grip: 0.5, colors: ['#e8433f', '#2b59c3', '#f4c21c', '#23b5a6'], src: HELI(false) },
  { id: 'airone', service: 'police', name: 'Metro Air One', ...heli, mass: 1700, topSpeed: 62, accel: 6.0, grip: 0.5, colors: ['#1b2d5c'], src: HELI(true) },
  { id: 'squall', name: 'Squall 27', ...boat, mass: 1900, topSpeed: 30, accel: 5.0, grip: 0.5, colors: ['#e8433f', '#23b5a6', '#f4f1e6', '#ff5fa8', '#1f55b5'],
    src: {
      objs: [3, 4, 5, 6, 7],
      look(t, [x, y, z]) {
        if (t.obj === 3) return glassMat(0)
        if (t.obj === 6) return 'white'
        if (t.obj === 5) return y < 0.74 ? 'navy' : 0
        if (t.obj === 7) return 'chrome'
        if (z < -4) return 'dark'
        if (y < 0.66 && up(t) > 0.8) return 'wood'
        return y > 0.7 && z < -0.05 && Math.abs(x) < 0.68 ? 'cream' : z > -0.1 ? 'cabin' : 'white'
      },
      cuts: [[p => p[1] - 0.74, (c, t) => t.obj === 5], [p => p[1] - 0.66, (c, t) => t.obj === 4]],
      nodes: [screw([0, 0.24, -4.35], 0.19, 4, 'chrome')],
      add: () => [...both(box([0.3, 1.18, 3.72], [0.12, 0.06, 0.05], L(CH.hl, 'headlamp'))), ...nav(0.34, 1.32, 3.35, 0.07), ...both(box([0.6, 0.86, -4.12], [0.14, 0.06, 0.03], L(CH.tl, 'taillamp'))), ...cyl([0, 1.0, -3.9], [0, 1.8, -3.96], 0.014, 0.014, 5, detail('chrome')), ...K.blob([0, 1.84, -3.96], [0.08, 0.09, 0.08], L(CH.sign, 'sign'), 8, 5), ...rbox([0, 0.3, -4.2], [0.16, 0.5, 0.26], 0.03, detail('dark')), ...cyl([0, 0.24, -4.34], [0, 0.24, -4.05], 0.05, 0.06, 8, detail('dark'))],
      def: { propeller: [0, 0.24, -4.35], waterline: 0.72, draught: 0.5, deck: 0.6, seats: [[0, 1.0, -0.42], [-0.38, 0.98, -1.85], [0.38, 0.98, -1.85]], doorSide: [1.7, -0.6], engine: [0, 1.0, -3.1] },
    } },
  { id: 'rescue', name: 'Tidewater R10', ...boat, service: undefined, mass: 4200, topSpeed: 24, accel: 4.2, grip: 0.5, price: 88000, colors: ['#e8621c', '#c4161c', '#f2f0e8'],
    src: {
      look(t, [x, y, z]) {
        const l = lum(t.c), v = Math.abs(up(t))
        if (z < -4.05) return y > 0.62 && z < -4.4 ? 'dark' : l < 60 ? 'plastic' : 'grey'
        const pane = [[-1.92, -1.2], [-1.03, -0.3], [-0.18, 0.2], [0.36, 0.82]].some(([a, b]) => z > a && z < b), cab = z > -2.2 && z < 2.3 && Math.abs(x) < 0.95 && y > 0.99
        if (cab && y > 1.74 && y < 2.14 && v < 0.75 && (Math.abs(x) > 0.7 && z < 0.84 ? pane : z > 0.84)) return glassMat(z > 0.84 ? 0 : undefined)
        if (cab) return y > 2.44 ? near(t.c, ['coal', 'grey', 'white']) : y > 2.2 ? 'white' : 0
        if (Math.abs(x) > 0.84 || z > 4.55) return y > 0.66 ? 0 : 'grey'
        return y < 0.95 && v < 0.8 ? 'grey' : y > 0.6 && v > 0.8 ? 'dark' : near(t.c, ['coal', 'dark', 'grey', 'white'])
      },
      cuts: [...[0.99, 1.74, 2.14, 2.2].map(h => [p => p[1] - h, c => Math.abs(c[0]) < 1.02 && c[2] > -2.2 && c[2] < 2.3]), ...[-1.92, -1.2, -1.03, -0.3, -0.18, 0.2, 0.36, 0.82].map(h => [p => p[2] - h, c => c[1] > 1.7 && c[1] < 2.18 && Math.abs(c[0]) > 0.6]), [p => p[1] - 0.66, c => Math.abs(c[0]) > 0.8]],
      nodes: [screw([0, 0.2, -5.02], 0.17)],
      add: () => [...both(box([0.55, 2.3, 1.36], [0.2, 0.08, 0.05], L(CH.hl, 'headlamp'))), ...nav(0.86, 2.34, 0.7, 0.08), ...box([0, 2.52, -0.95], [0.9, 0.1, 0.16], L(CH.red, 'amber')), ...both(box([0.7, 0.98, -4.12], [0.14, 0.08, 0.04], L(CH.tl, 'taillamp'))), ...both(K.seat(0.38, 1.18, 0.1, 0.5, 'leather')), ...both(K.seat(0.38, 1.18, -1.05, 0.5, 'leather')), ...rbox([0, 1.55, 0.82], [1.4, 0.3, 0.3], 0.04, detail('cabin')), ...K.helm(0.38, 1.6, 0.58, 0.17, 0.75), ...sideText('SEA RESCUE', 0.83, 1.44, -1.2, 0.2, 'navy')],
      def: { propeller: [0, 0.2, -5.02], waterline: 0.62, draught: 0.5, deck: 0.98, height: 2.5, bodyWidth: 2.7, seats: [[0.38, 1.28, 0.12], [-0.38, 1.28, 0.12], [0.38, 1.28, -1.03], [-0.38, 1.28, -1.03]], doorSide: [1.9, -0.2], engine: [0, 1.1, -4.5] },
    } },
  { id: 'inflatable', name: 'Driftwood 740', ...boat, mass: 1500, topSpeed: 27, accel: 5.2, grip: 0.52, price: 39000, colors: ['#5a6168', '#e8621c', '#2b59c3', '#1c1d20'],
    src: {
      look(t, [x, y, z]) {
        const l = lum(t.c), v = up(t)
        if (z < -3.15 && Math.abs(x) < 0.75 && y < 1.62) return y > 0.95 ? 'white' : 'steel'
        if (y > 1.7) return z < -2.9 && y > 2.6 ? 'white' : 'steel'
        if (Math.abs(x) > 0.82 || z > 2.9) return y > 0.72 ? (l < 45 ? 'coal' : 0) : 'white'
        if (y < 0.72 && v < 0.5) return 'white'
        return l < 45 ? 'plastic' : v > 0.8 && y < 1.1 ? 'grey' : 'iron'
      },
      nodes: [screw([0.32, 0.42, -3.72], 0.16)],
      add: () => [...both(box([0.34, 1.5, 3.45], [0.12, 0.06, 0.06], L(CH.hl, 'headlamp'))), ...nav(0.62, 2.22, -2.3, 0.07), ...both(box([0.9, 1.0, -3.46], [0.12, 0.07, 0.04], L(CH.tl, 'taillamp')))],
      def: { propeller: [0.32, 0.42, -3.72], waterline: 0.62, draught: 0.45, deck: 0.95, height: 2.6, bodyWidth: 2.9, seats: [[0.32, 1.42, -1.32], [-0.32, 1.42, -1.32], [0.32, 1.42, 0.18], [-0.32, 1.42, 0.18]], doorSide: [1.95, -0.9], engine: [0, 1.2, -3.4] },
    } },
  { id: 'cutter', name: 'Coast Guard Meridian', ...boat, service: undefined, mass: 98000, topSpeed: 13, accel: 0.9, grip: 0.35, price: 890000, colors: ['#f4f3ee'], budget: { paint: 7000, trim: 9000, glass: 200, lights: 700 }, lodTris: { lod1: { paint: 2200, trim: 3000 }, lod2: { paint: 420, trim: 420 } },
    src: {
      speck: 0.05, most: 0.05, sides: [['COAST GUARD', 2.9, -3.2, 0.62, 'navy']],
      look(t, [x, y, z]) {
        const [r, g, b] = t.c
        const n = G.norm(G.areaVec(t)), k = z - (y - 1.25) * 0.66
        if (b > 150 && b - r > 35 && y > 2.9 && y > 5) return 'glass'
        if (y < 1.25) return 'hull'
        if (Math.abs(x) > 1.6 && y < 5.05 && Math.abs(n[1]) < 0.75 && z > -14.9 || z > 7 && Math.abs(n[1]) < 0.75) return k > 3.2 && k < 5.4 ? 'red' : k > 5.7 && k < 6.1 ? 'navy' : 0
        return n[1] > 0.75 && y < 5 ? 'stone' : y > 2.9 && b - r > 50 ? 0 : near(t.c, ['grey', 'silver', 'white'])
      },
      cuts: [[p => p[1] - 1.25], ...[3.2, 5.4, 5.7, 6.1].map(h => [p => p[2] - (p[1] - 1.25) * 0.66 - h, c => c[1] > 1.2 && Math.abs(c[0]) > 1])],
      nodes: [screw([0, 0.55, -13.4], 0.5, 4, 'brass')],
      add: () => [...nav(1.9, 5.5, 1.2, 0.22), ...both(box([1.2, 5.95, 1.55], [0.4, 0.22, 0.1], L(CH.hl, 'headlamp'))), ...K.blob([0, 9.86, -6.4], [0.3, 0.3, 0.3], L(CH.sign, 'sign'), 8, 5), ...K.blob([0.6, 6.2, 0.3], [0.3, 0.34, 0.3], L(CH.blue, 'blue'), 8, 5), ...both(box([1.9, 2.0, -14.98], [0.3, 0.2, 0.08], L(CH.tl, 'taillamp')))],
      def: { propeller: [0, 0.55, -13.4], waterline: 1.35, draught: 1.35, deck: 2.9, bodyWidth: 6, height: 6, seats: [[0.7, 4.6, -0.2], [-0.7, 4.6, -0.2]], doorSide: [3.6, -11], engine: [0, 3, -9.5] },
    } },
  { id: 'patrol', name: 'Harbour Patrol Sentinel', ...boat, service: undefined, mass: 120000, topSpeed: 12, accel: 0.8, grip: 0.35, price: 940000, colors: ['#8f9aa0', '#5f6b72'], budget: { paint: 7000, trim: 9000, glass: 200, lights: 700 }, lodTris: { lod1: { paint: 2200, trim: 3000 }, lod2: { paint: 420, trim: 420 } },
    src: {
      speck: 0.05, most: 0.05, sides: [['HARBOUR PATROL', 3.1, 3.2, 0.6, 'white']],
      look(t, [x, y, z]) {
        const [r, g, b] = t.c
        if (r - b > 70 && r - g > 70) return 'orange'
        if (b - r > 40 && y > 3) return 'glass'
        if (y < 1.3) return 'hull'
        if (up(t) > 0.8 && y < 6) return 'iron'
        return lum(t.c) > 150 ? 'white' : lum(t.c) < 38 && y > 2.6 ? 'coal' : 0
      },
      cuts: [[p => p[1] - 1.3]],
      nodes: [screw([0, 0.5, -15.6], 0.55, 4, 'brass')],
      add: () => [...nav(2.4, 6.4, -1.6, 0.22), ...both(box([1.4, 6.6, -0.75], [0.4, 0.22, 0.1], L(CH.hl, 'headlamp'))), ...K.blob([-1.5, 7.0, -2.6], [0.3, 0.34, 0.3], L(CH.blue, 'blue'), 8, 5), ...both(box([2.2, 2.2, -18.02], [0.3, 0.2, 0.08], L(CH.tl, 'taillamp')))],
      def: { propeller: [0, 0.5, -15.6], waterline: 1.45, draught: 1.45, deck: 2.9, bodyWidth: 6.2, width: 6.4, height: 7, seats: [[0.7, 5.4, -1.8], [-0.7, 5.4, -1.8]], doorSide: [3.8, -13], engine: [0, 3, -10] },
    } },
  // ---- building machines: levers move by `arms` (src/game/vehicles/machine.js): [node, axis, least, most, speed]
  ...MACHINES,
  ...LAND,
  ...AIR,
]
