const full = { pack: 'full', shared: [0, 30, 83, 99, 53, 84, 85, 86, 87, 88, 89, 91, 94], roles: { 0: 'tyre', 99: 'glass' } }
const hyper = { pack: 'hyper', shared: [8, 12, 22, 24, 25], roles: { 24: 'tyre', 25: 'glass' } }
const F = n => 'full/' + n, H = n => 'hyper/' + n

const at = (x0, x1, y0, y1, z0, z1, smax = 9, wide = 0) => b => b.s[0] >= wide && Math.abs(b.c[0]) >= x0 && Math.abs(b.c[0]) <= x1 && b.c[1] >= y0 && b.c[1] <= y1 && b.c[2] >= z0 && b.c[2] <= z1 && Math.min(...b.s) <= smax

const tail = poly => [1, -1].map(s => ({ view: 'front', poly: poly.map(([x, y]) => [x * s, y]), z: [-2.3, -1.5], test: n => n[2] < 0.35 && n[1] < 0.8, from: ['paint', 'trim'], set: { group: 'lights_rear', tone: 'taillamp' } }))

// a slit left in the boot by the badge of the regent
const SLIT = [[1.018, 0.042], [0.885, 0.014]].map(([y, h]) => ({ at: [0, y, -1], r: [0.02, h], flush: true, set: { group: 'paint' } }))
const plain = (view, poly, z) => ({ view, poly, z, from: ['trim'], set: { group: 'paint', tone: undefined } })

export const CARS = [
  { id: 'pico', neat: true, seatX: 0.36, covers: false, retone: [{ tone: 'plastic', test: at(0.2, 0.4, 0.8, 0.95, 1.5, 1.95) }], drop: [[0.8, 1.0, 0.72, 0.79]], hip: [0.52, -0.1], rearHip: [0.55, -0.85], name: 'Pico Sprint', class: 'compact', ...full, body: 34, detail: 35, bodyTex: F('Detachbumperf15carpaintlod11'), length: 4.20, regions: [plain('top', [[-0.19, 1.2], [0.19, 1.2], [0.19, 1.95], [-0.19, 1.95]]), ...tail([[0.56, 0.74], [0.95, 0.74], [0.95, 1.0], [0.62, 1.0]])], forcePaint: (c, n) => Math.abs(n[0]) > 0.6 && Math.abs(c[2]) < 0.95 && c[1] > 0.3 && c[1] < 0.75,
    mass: 1080, topSpeed: 47, accel: 7.0, grip: 0.86, colors: ['#e8433f', '#f4f1e6', '#23b5a6', '#f6c445', '#3a6fd8'] },
  { id: 'regent', neat: true, least: 1, seatX: 0.36, emblem: SLIT, hip: [0.52, -0.1], rearHip: [0.54, -1.0], name: 'Regent Deluxe', class: 'sedan', ...full, body: 51, detail: 50, openGrille: true, detailTex: F('Detachdoorl40pivotcarinteriorlod11'), length: 5.13,
    mass: 1780, topSpeed: 45, accel: 5.4, grip: 0.76, colors: ['#8fb8d8', '#f2ead8', '#6b2436', '#2f3b4c', '#c9b48a'] },
  { id: 'palmetto', neat: true, least: 0.78, hip: [0.68, -0.05], rearHip: [0.7, -0.9], seatX: 0.39, name: 'Palmetto Trail', class: 'suv', ...full, body: 72, detail: 73, length: 4.86,
    retone: [{ tone: 'chrome', test: at(0, 0.5, 0.68, 0.92, 2.2, 2.5, 0.05, 0.3) }, { tone: 'chrome', test: at(0.4, 0.55, 0.3, 0.42, -2.6, -2.2) }, { tone: 'plastic', test: at(0.5, 0.7, 0.4, 0.55, 2.2, 2.5) }],
    mass: 2050, topSpeed: 42, accel: 5.0, grip: 0.74, colors: ['#2e6e62', '#d9d2c0', '#9c4a2c', '#24344f', '#c7cdd4'] },
  { id: 'hauler', hip: [0.8, -0.12], seatX: 0.4, name: 'Hauler HD', class: 'van', pack: 'traffic', body: 12, shared: [], roles: {}, length: 5.2, wheelsFrom: 'palmetto', pickup: true,
    mass: 2150, topSpeed: 39, accel: 4.4, grip: 0.68, colors: ['#c94f3d', '#e9e2cf', '#3f7fb0', '#d8a13a', '#4b5a4a'] },
  { id: 'stallion', neat: true, seatX: 0.36, regions: [plain('front', [[-0.36, 1.05], [0.36, 1.05], [0.36, 1.16], [-0.36, 1.16]], [-2.6, -2.1])], drop: [[0.76, 0.96, 0.58, 0.78], [0.7, 1.08, 0.38, 0.47]], hip: [0.5, -0.2], flip: true, name: 'Stallion Fury', class: 'muscle', ...full, body: 70, detail: 81, bodyTex: F('Detachhood45pivotblackplasticpieceslod11'), length: 4.78,
    mass: 1640, topSpeed: 53, accel: 8.0, grip: 0.76, colors: ['#d8232a', '#141518', '#f2f0ea', '#1f55b5', '#f08a24'] },
  { id: 'riptide', neat: true, least: 1, seatX: 0.36, hip: [0.5, -0.15], name: 'Riptide V8', class: 'muscle', ...full, body: 10, detail: 32, bodyTex: F('Chassiscarpaintlod131'), length: 4.84,
    mass: 1720, topSpeed: 52, accel: 7.8, grip: 0.78, colors: ['#f5b51e', '#2b59c3', '#e9e9ec', '#1b1c20', '#c2263a'] },
  { id: 'kestrel', neat: true, seatX: 0.36, plate: [0.477, -2.115], hip: [0.42, -0.3], flip: true, name: 'Kestrel Turbo', class: 'sport', ...full, body: 75, detail: 98, extra: [29], detailTex: F('Wheelrrrimslod12'), length: 4.35,
    mass: 1340, topSpeed: 56, accel: 8.8, grip: 0.9, colors: ['#f0f0ee', '#e2342e', '#39c2c9', '#22252b', '#f29ab8'] },
  { id: 'belmonte', neat: true, seatX: 0.36, hip: [0.42, -0.4], flip: true, name: 'Belmonte GT', class: 'sport', ...full, body: 37, detail: 15, length: 4.40,
    retone: [{ tone: 'chrome', test: at(0, 0.1, 0.35, 0.56, 2.0, 2.3, 0.012) }, { tone: 'chrome', test: at(0.55, 0.7, 0.28, 0.4, -2.2, -1.9, 0.11) }],
    mass: 1560, topSpeed: 55, accel: 8.3, grip: 0.87, colors: ['#1f5b43', '#c8ccd2', '#7a1f2b', '#f2c84b', '#2d3f6b'] },
  { id: 'navaja', neat: true, hip: [0.3, -0.05], seatX: 0.38, name: 'Navaja V12', class: 'hyper', ...full, body: 79, detail: 90, length: 4.20,
    mass: 1470, topSpeed: 60, accel: 10.2, grip: 0.95, colors: ['#f4f4f2', '#e0252b', '#ffd21f', '#17181b', '#ff5fa8'] },
  { id: 'phantasma', neat: true, hip: [0.34, -0.1], seatX: 0.38, flip: true, name: 'Phantasma LX', class: 'hyper', ...hyper, body: 13, detail: 5, bodyTex: H('Detachbumperf25pivotblackplastic1'), detailTex: H('Bonecaliperbldetaill1'), length: 4.78,
    mass: 1575, topSpeed: 62, accel: 11, grip: 0.98, colors: ['#ff6a13', '#8a3ffc', '#d4f02a', '#f3f3f3', '#101114'] },
  { id: 'police', neat: true, least: 1, seatX: 0.36, hip: [0.53, 0], rearHip: [0.55, -0.9], name: 'Metro Interceptor', class: 'sedan', ...full, body: 69, detail: 2, length: 4.95, variant: 'police', livery: { roofZ: -0.25, doors: [-1.1, 0.95], belt: 0.98, rearBelt: 1.14 },
    mass: 1760, topSpeed: 52, accel: 7.4, grip: 0.86, colors: ['#f4f5f7'] },
  { id: 'taxi', neat: true, least: 1, seatX: 0.36, emblem: SLIT, budget: { paint: 7000 }, hip: [0.52, -0.1], rearHip: [0.54, -1.0], name: 'Sunset Cab', class: 'sedan', ...full, body: 51, detail: 50, openGrille: true, detailTex: F('Detachdoorl40pivotcarinteriorlod11'), length: 5.13, variant: 'taxi', livery: { roofZ: -0.3, doors: [-1.2, 1.2], stripe: 0.62 },
    mass: 1800, topSpeed: 44, accel: 5.2, grip: 0.76, colors: ['#f7b718'] },
  { id: 'limo', neat: true, least: 1, seatX: 0.36, emblem: SLIT, stretch: { z: [-0.32, -0.28], by: 1.5 }, budget: { trim: 5000, paint: 7400 }, hip: [0.52, 0.65], rearHip: [0.54, -1.75], name: 'Regent Grand Limousine', class: 'service', service: 'limo', ...full, body: 51, detail: 50, openGrille: true, detailTex: F('Detachdoorl40pivotcarinteriorlod11'), length: 5.13, variant: 'limo',
    mass: 2450, topSpeed: 43, accel: 4.2, grip: 0.7, colors: ['#101114', '#f4f1e6', '#e8a0bf'] },
]
