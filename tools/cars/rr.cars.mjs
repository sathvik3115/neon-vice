// Every other car of assets-rr (docs/ASSETS.md, section F). Shut lines come from auto.mjs. Numbers are the models of the pack.
export const FULL = { pack: 'full', shared: [0, 30, 83, 99, 53, 84, 85, 86, 87, 88, 89, 91, 94], roles: { 0: 'tyre', 53: 'tyre', 84: 'tyre', 86: 'tyre', 87: 'tyre', 88: 'tyre', 89: 'tyre', 91: 'tyre', 94: 'tyre', 99: 'glass' } }
export const HYPER = { pack: 'hyper', shared: [1, 2, 3, 4, 8, 10, 12, 22, 24, 25, 26], roles: { 22: 'tyre', 24: 'tyre', 25: 'glass', 26: 'glass' } }
// model 10 is one car and, far away from it, pieces of another
export const WRECK = { pack: 'wrecked', shared: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 16, 25, 30, 31, 32, 33, 34, 35, 38, 39, 40, 41], roles: { 6: 'tyre', 7: 'tyre', 8: 'tyre', 9: 'tyre', 30: 'tyre', 31: 'tyre', 32: 'tyre', 33: 'tyre', 34: 'tyre', 35: 'tyre', 39: 'glass', 40: 'glass', 41: 'glass' } }
const F = 1 // the front lies at the far end of the file
const KIND = {
  compact: { class: 'compact', mass: 1090, topSpeed: 48, accel: 7.0, grip: 0.86, price: 4200, mix: 1.1 },
  sedan: { class: 'sedan', mass: 1680, topSpeed: 49, accel: 6.2, grip: 0.8, price: 7800, mix: 1.4 },
  suv: { class: 'suv', mass: 2150, topSpeed: 49, accel: 6.2, grip: 0.76, price: 16000, mix: 0.8 },
  coupe: { class: 'sport', mass: 1620, topSpeed: 55, accel: 7.9, grip: 0.86, price: 21000, mix: 0.7 },
  sport: { class: 'sport', mass: 1420, topSpeed: 57, accel: 8.9, grip: 0.9, price: 29000, mix: 0.5 },
  muscle: { class: 'muscle', mass: 1640, topSpeed: 55, accel: 8.4, grip: 0.8, price: 18000, mix: 0.6 },
  hyper: { class: 'hyper', mass: 1480, topSpeed: 62, accel: 10.6, grip: 0.96, price: 62000, mix: 0.16 },
  race: { class: 'race', mass: 820, topSpeed: 66, accel: 12.5, grip: 1.08, price: 95000, mix: 0 },
}
const INK = { red: '#c2202a', wine: '#6b1626', white: '#f1efe8', black: '#141518', silver: '#c5cad0', slate: '#4a525c', navy: '#1d2f5c', blue: '#2b59c3', sky: '#8fb8d8', teal: '#1f8f8c', mint: '#a9cfc0', green: '#1f5b43', lime: '#a8d02a', yellow: '#f2c42a', orange: '#e8661c', sand: '#d3c19a', brown: '#6a4630', pink: '#ff6fa8', violet: '#6a3fb0', copper: '#a8592e' }
const A = (id, name, kind, P, [body, detail, ...extra], length, colors, o = {}) => ({ id, name, ...KIND[kind], ...P, body, detail, ...(extra.length ? { extra } : {}), length, colors: colors.split(' ').map(c => INK[c]), ...o, auto: { doors: 2, ...o.auto } })
const T = n => ({ bodyTex: n }), D = n => ({ detailTex: n }), mid = { mid: true }, four = { doors: 4 }, HATCH = { hatch: true }
export const RR = [
  A('montara', 'Montara Coupe', 'coupe', FULL, [74, 68], 4.69, 'silver navy wine black sand'),
  A('gaviota', 'Gaviota Gullwing', 'sport', FULL, [8, 23], 4.62, 'silver red black yellow white', { emblem: [{ at: [0, 0.48], r: [0.105, 0.105], cap: 0.1, tone: 'plastic' }], mix: 0.3, price: 46000 }),
  A('bolita', 'Bolita TS', 'compact', FULL, [65, 19], 4.2, 'red silver teal yellow black', { ...T('full/Detachdoorr40pivotchromelod12'), topSpeed: 52, accel: 7.8, price: 9500, auto: { ...HATCH, seeds: { boot: [[0.5, 1.15], [0, 0.97]] } } }),
  A('mosquito', 'Mosquito R', 'sport', FULL, [76, 21], 3.85, 'yellow orange lime white blue', { rear: [[0.61, 0.715, 0.062]], ...T('full/Detachtrunk60pivotcarpaintlod11'), mass: 880, topSpeed: 53, price: 24000, auto: mid }),
  A('cordillera', 'Cordillera Sport', 'suv', FULL, [49, 16], 5.05, 'black white copper slate wine', { ...T('full/Chassiscarpaintlod124x'), price: 34000, auto: { ...four, no: ['boot'] } }),
  A('alameda', 'Alameda 500', 'coupe', FULL, [64, 36], 4.7, 'silver black white wine sky', { retone: [{ tone: 'plastic', test: (b, c, n, t) => c[2] > 1.9 && Math.abs(c[0]) < 0.52 && c[1] > 0.3 && c[1] < 0.66 }], price: 26000 }),
  A('vortex', 'Vortex Club Sport', 'sport', FULL, [67, 44], 4.85, 'white orange blue black red', { lamps: { plainRear: true }, flip: F, mix: 0.25, price: 38000, auto: { no: ['boot'] } }),
  A('serenata', 'Serenata Coupe', 'sport', FULL, [45, 18], 4.38, 'red wine white black navy', { flip: F, mix: 0.35, price: 42000 }),
  A('cometa', 'Cometa 3.7', 'sport', FULL, [78, 41], 4.27, 'orange silver black blue white', { price: 17000, mix: 0.8, auto: { ...HATCH, seeds: { boot: [[0.5, 1.05], [0, 0.95]] } } }),
  A('tramonto', 'Tramonto V8', 'hyper', FULL, [6, 31], 4.51, 'red yellow black white blue', { rear: [[0.72, 0.83, 0.07], [0.58, 0.83, 0.07]], flip: F, ...D('full/Detachbumperb15pivotcarpaint1'), price: 52000, auto: { ...mid, no: ['boot'] } }),
  A('norrsken', 'Norrsken R', 'hyper', FULL, [40, 20], 4.5, 'white silver black orange violet', { drop: [[-1.6, -0.6, 0.4, 0.75]], rear: [[[0.52, 0.86], [0.94, 0.86], [0.88, 0.76], [0.52, 0.76]]], flip: F, price: 88000, mix: 0.08, auto: mid }),
  // the same car as venado in another cut: left out
  // A('escorpion', 'Escorpion R', 'hyper', FULL, [14, 46], 4.95, 'slate black lime red white', { flip: F, price: 92000, mix: 0.08, auto: { ...mid, scissor: true } }),
  A('bahia', 'Bahia Saloon', 'sedan', FULL, [82, 1], 4.6, 'white silver navy sand wine sky', { rear: [[[0.5, 0.98], [0.66, 0.99], [0.79, 0.9], [0.76, 0.86], [0.5, 0.86]]], price: 6200, mix: 2, auto: { ...four, seeds: { boot: [[0, 1.0], [0, 0.85]] } } }),
  A('kurfurst', 'Kurfurst Six', 'coupe', FULL, [47, 48], 4.9, 'navy silver black wine white', { flip: F, price: 28000 }),
  A('silencio', 'Silencio E', 'sedan', FULL, [3, 4], 4.95, 'white black silver red navy', { topSpeed: 55, accel: 9.2, price: 27000, mix: 0.6, auto: { ...four, seeds: { boot: [[0, 1.0], [0, 0.85]] } } }),
  A('furia', 'Furia Twelve', 'hyper', FULL, [24, 61], 4.5, 'yellow red white black violet', { price: 58000, auto: mid }),
  A('orbita', 'Orbita GTL', 'hyper', FULL, [62, 42], 4.75, 'orange silver black white teal', { rear: [[[0.64, 0.76], [0.95, 0.76], [0.95, 0.68], [0.66, 0.68]]], flip: F, price: 84000, mix: 0.08, auto: { ...mid, no: ['boot'] } }),
  A('baron', 'Baron C6', 'coupe', FULL, [60, 26], 4.73, 'black silver white slate wine', { emblem: [{ at: [0, 0.69], r: [0.075, 0.035], cap: 0.06, tone: 'paint' }], price: 19000, mix: 0.9 }),
  A('tempesta', 'Tempesta Cup', 'sport', FULL, [58, 57], 4.6, 'red yellow white blue black', { fine: 3, flip: F, ...T('full/Detachdoorr40carpaintlod11'), mix: 0.3, price: 40000, auto: { no: ['boot'] } }),
  A('grillo', 'Grillo GTX', 'hyper', FULL, [52, 71], 4.6, 'orange lime white violet blue', { price: 72000, mix: 0.12, auto: mid }),
  A('saeta', 'Saeta F-Eighty', 'race', FULL, [28, 96], 4.95, 'red white blue yellow black', { front: [[[0.28, 0.68], [0.47, 0.69], [0.42, 0.62], [0.3, 0.6]]], emblem: [{ at: [0, 0.37], r: [0.12, 0.12], cap: 0.095, tone: 'plastic' }], ...D('full/Bonecaliperfrpivotrimslod15'), mass: 640, topSpeed: 78, accel: 17, grip: 1.25, price: 240000, auto: { no: ['door_f', 'bonnet', 'boot'] } }),
  A('linden', 'Linden S', 'sedan', FULL, [13, 97], 4.68, 'slate silver black white navy wine', { topSpeed: 53, price: 14000, mix: 1.2, auto: { ...four, seeds: { boot: [[0, 1.0], [0, 0.85]] } } }),
  A('octavo', 'Octavo V10', 'hyper', FULL, [66, 5], 4.46, 'silver red black white blue', { flip: F, price: 47000, mix: 0.25, auto: { lid: true, open: { boot: { open: 60 } } } }),
  // its painted body lies in model 0, among the tyres of all the others
  A('zarzuela', 'Zarzuela V12', 'sport', { ...FULL, shared: FULL.shared.filter(i => i !== 0) }, [0, 12, 95], 4.38, 'green silver black wine white', { near: [277.8, -32.6, 7.6, 3.6], bodyWheels: 'own', flip: F, rear: [[0.73, 0.76, 0.075]], retone: [{ tone: 'plate', test: b => Math.abs(b.c[0]) < 0.06 && Math.abs(b.c[2]) > 1.8 && b.s[0] > 0.35 && b.s[0] < 0.7 && b.s[1] < 0.2 && b.c[1] < 0.6 }], mix: 0.3, price: 54000 }),
  A('berkshire', 'Berkshire GT', 'coupe', FULL, [7, 93], 4.72, 'green silver navy black wine', { flip: F, price: 39000, mix: 0.4 }),
  A('torero', 'Torero V10', 'hyper', FULL, [63, 33], 4.33, 'yellow orange white black lime', { flip: F, price: 56000, auto: mid }),
  A('cascabel', 'Cascabel Ten', 'muscle', FULL, [22, 39], 4.55, 'white red blue yellow green', { fine: 3, rear: [[[0.56, 0.8], [0.9, 0.8], [0.9, 0.66], [0.56, 0.66]]], flip: F, ...T('full/Chassisexhaustpipelod11'), topSpeed: 59, accel: 9.4, price: 36000, mix: 0.3, auto: { seeds: { door_f: [[-0.3, 0.62], [-0.5, 0.5]] } } }),
  A('bolshoi', 'Bolshoi Eight', 'hyper', FULL, [9, 17], 4.55, 'red blue orange violet black', { fine: 3, rear: [[0.66, 0.78, 0.055], [0.54, 0.79, 0.045]], flip: F, ...T('full/Chassiscarpaintlod124'), second: 'white', price: 66000, mix: 0.1, auto: mid }),
  A('raijin', 'Raijin Turbo', 'sport', FULL, [77, 27], 4.6, 'slate white red blue black', { rear: [[0.7, 0.885, 0.095], [0.495, 0.875, 0.075]], flip: F, price: 33000, topSpeed: 59, accel: 9.8, auto: { no: ['boot'] } }),
  A('velada', 'Velada GS', 'coupe', FULL, [59, 11], 4.4, 'wine silver black sand navy', { rear: [[[0.3, 0.78], [0.55, 0.79], [0.74, 0.72], [0.7, 0.66], [0.42, 0.62]]], flip: F, price: 24000, auto: { no: ['boot'] } }),
  A('condor', 'Condor Twelve', 'hyper', FULL, [55, 54], 4.52, 'orange silver white black teal', { rear: [[[0.4, 0.86], [0.76, 0.86], [0.74, 0.75], [0.4, 0.76]]], flip: F, price: 64000, auto: mid }),
  A('pampero', 'Pampero R', 'race', FULL, [56, 92], 4.9, 'black blue red white orange', { fine: 3, rear: [[0.86, 0.56, 0.06]], front: [[0.73, 0.6, 0.075]], flip: F, ...T('full/Detachdoorr40brightcarbonfiberlod11'), mass: 1070, price: 180000, auto: { ...mid, no: ['bonnet', 'boot'] } }),
  A('bavaro', 'Bavaro 440', 'coupe', FULL, [43, 25], 4.78, 'yellow blue white black copper', { fine: 3, flip: F, ...T('full/Detachbumperf25pivotcarpaintlod13'), ...D('full/Chassislightslod11'), price: 22000, mix: 0.9 }),
  A('picador', 'Picador V10', 'hyper', HYPER, [21, 23], 4.46, 'lime orange white black yellow', { fine: 3, ...T('hyper/Detachhood45pivotcarpaint3'), price: 70000, auto: mid }),
  A('asteria', 'Asteria GT', 'hyper', HYPER, [19, 20], 4.5, 'blue silver white copper black', { fine: 3, ...T('hyper/Detachdoorr40pivotcarpaint1'), ...D('hyper/Detachdoorr40pivotdetails1'), price: 60000, auto: { no: ['boot'] } }),
  A('capitan', 'Capitan Four', 'sedan', HYPER, [18, 6], 5.1, 'slate black silver wine white', { frontWheel: 'rl', fine: 3, ...T('hyper/Detachdoorl50pivotcarpaint2'), ...D('hyper/Bonecaliperblrims4'), topSpeed: 58, accel: 8.4, grip: 0.86, price: 48000, mix: 0.25, auto: four }),
  A('venado', 'Venado RS', 'hyper', HYPER, [9, 16], 4.92, 'slate white red lime black', { keep: true, fine: 2, rear: [[[0.63, 0.8], [0.84, 0.78], [0.8, 0.6], [0.66, 0.66]]], ...T('hyper/Chassischromeocclod11'), price: 96000, mix: 0.06, auto: { ...mid, scissor: true, no: ['bonnet'] } }),
  A('solista', 'Solista', 'hyper', HYPER, [15, 14], 4.9, 'orange slate white violet black', { fine: 3, rear: [[[0.42, 0.83], [0.76, 0.82], [0.7, 0.78], [0.46, 0.79]]], front: [[[0.42, 0.68], [0.54, 0.66], [0.5, 0.56], [0.44, 0.56]]], flip: F, ...T('hyper/Detachbumperf25pivotcarpaint2'), ...D('hyper/Detachbumperf25pivotcarbonfiber1'), price: 120000, mix: 0.05, auto: { ...mid, no: ['boot', 'door_f'] } }),
  A('banderilla', 'Banderilla', 'hyper', HYPER, [17, 7], 4.6, 'yellow white black orange green', { fine: 3, flip: F, ...T('hyper/Detachdoorl40pivotcarpaint1'), ...D('hyper/Chassiscarbonfiber1'), price: 68000, auto: mid }),
  A('estocada', 'Estocada', 'hyper', HYPER, [10, 11], 4.6, 'red black white blue yellow', { flip: F, shared: HYPER.shared.filter(i => i !== 10), near: [170, -33], ...D('hyper/Chassispivotrims1'), price: 74000, auto: mid }),
  A('mimo', 'Mimo 1300', 'compact', WRECK, [26, 11, 24], 3.72, 'red yellow mint white navy black', { flip: F, price: 3900, mix: 2, extraTone: 'chrome' }),
  A('mirto', 'Mirto TI', 'compact', WRECK, [22, 12], 4.12, 'red white black silver sky', { fine: 3, rear: [[0.68, 0.975, 0.11]], flip: F, ...T('wrecked/Detachdoorr40chrome1'), ...D('wrecked/Chassisgrill1'), price: 5200, mix: 1.4 }),
  A('saphir', 'Saphir GT', 'hyper', WRECK, [23, 37], 4.45, 'silver white blue copper black', { fine: 3, flip: F, ...T('wrecked/Detachdoorr40pivotmattecarpaintlod11'), ...D('wrecked/Wheelfrrimslod13'), price: 98000, mix: 0.06 }),
  A('lumiere', 'Lumiere Five', 'compact', WRECK, [20, 27], 4.28, 'white sky wine silver black orange', { emblem: [{ at: [0, 0.71], r: [0.1, 0.16], cap: 0.05 }], fine: 2, flip: F, ...T('wrecked/Detachbumperf25carpaint1'), ...D('wrecked/Detachtrunk75pivotdetails1'), price: 4600, mix: 2, auto: { ...four, ...HATCH, seeds: { boot: [[0, 1.0], [0, 0.8]] } } }),
  A('maranta', 'Maranta 45', 'hyper', WRECK, [28, 29], 4.5, 'red yellow white black slate', { fine: 3, sameWheels: true, flip: F, ...T('wrecked/Detachdoorrchromelod11'), price: 63000, auto: { ...mid, no: ['boot'] } }),
  // its front doors run into the wings in the file: shut lines by hand
  A('amsel', 'Amsel Three', 'compact', WRECK, [18, 19], 4.3, 'silver black white navy red', { hip: [0.51, -0.08], rearHip: [0.53, -0.9], parts: { door_f: { kind: 'door', view: 'side', open: 66, poly: [[-0.22, 0.22], [-0.22, 0.9], [-0.24, 1.31], [0.1, 1.29], [0.45, 1.12], [0.78, 0.9], [0.8, 0.6], [0.78, 0.22]] }, door_r: { kind: 'door', view: 'side', open: 66, poly: [[-0.25, 0.22], [-0.25, 0.9], [-0.27, 1.31], [-0.7, 1.31], [-1.05, 1.22], [-1.15, 0.97], [-1.05, 0.75], [-0.86, 0.5], [-0.8, 0.22]] } }, fine: 2, flip: F, ...T('wrecked/Detachbumperf15pivotchromelod11'), price: 6000, mix: 1.6, auto: { ...four, ...HATCH, seeds: { boot: [[0, 1.0], [0, 0.8]] } } }),
  A('gavilan', 'Gavilan V8', 'muscle', WRECK, [15, 17], 4.5, 'red silver yellow black navy', { fine: 2, rear: [[[0.3, 0.9], [0.72, 0.9], [0.66, 0.78], [0.28, 0.78]]], flip: F, ...T('wrecked/Detachbumperback25carpaintlod12'), ...D('wrecked/Detachbumperback25detailslod11'), price: 26000, mix: 0.6, auto: { lid: true, open: { boot: { open: 60 } } } }),
  A('falke', 'Falke Kombi', 'sedan', WRECK, [21, 36], 4.72, 'navy silver white black wine sand', { flip: F, topSpeed: 52, price: 12000, mix: 1.3, auto: { ...four, ...HATCH, seeds: { boot: [[0, 1.0], [0, 0.85]] } } }),
]
delete RR.find(c => c.id === 'cordillera').bodyTex
export const RAW = RR
