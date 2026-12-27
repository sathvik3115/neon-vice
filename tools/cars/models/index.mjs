import * as R from './road.mjs'
import * as B from './bikes.mjs'
import * as W from './boats.mjs'
import * as H from './helis.mjs'
import * as S from './site.mjs'
import { service } from './service.mjs'
import { packBike, LOOKS } from './bikepack.mjs'
import { BIKES, RIDE } from './bikeset.mjs'
import { FLEET } from './fleetset.mjs'
import { fifties } from './fifties.mjs'
import { lampMat, box, cyl, detail, CH } from './kit.mjs'
const upper = { 35: (c, l) => (c[2] > 0 ? lampMat(l ? CH.hl : CH.hr, 'headlamp') : c[1] > 0.97 ? lampMat(l ? CH.tl : CH.tr, 'taillamp') : lampMat(l ? CH.rvl : CH.rvr, 'reverse')) } // round glasses above the lamp
const D = R.roadDefaults
const bike = { ...D, kind: 'bike', class: 'bike', budget: { paint: 2600, trim: 4200, lights: 500, glass: 200 }, lodTris: { lod1: { paint: 700, trim: 1500, lamps: 160, glass: 40, mark: 40 }, lod2: { paint: 130, trim: 420, lamps: 50, glass: 12, mark: 12 } } }
const ride = RIDE // the six bikes that came first; the others: bikeset.mjs
const boat = { ...D, kind: 'boat', class: 'boat', lodTris: { lod1: { paint: 700, trim: 1900 }, lod2: { paint: 200, trim: 330 } } }
const heli = { ...D, kind: 'heli', class: 'heli', lodTris: { lod1: { paint: 1300, trim: 1000 }, lod2: { paint: 280, trim: 200 } } }
// building machines and city maintenance: small budgets, loaded last (group: 'works')
const works = { ...D, kind: 'truck', class: 'works', group: 'works', budget: { paint: 1600, trim: 5200, lights: 500, glass: 160 }, lodTris: { lod1: { paint: 700, trim: 1200 }, lod2: { paint: 200, trim: 260 } } }
const near = { ...D, make: service, farError: 0.05, midError: 0.012, budget: { paint: 7000, trim: 8000, lights: 1500, glass: 300 }, tyre: 1000, lodTris: { lod1: { paint: 2300, trim: 1700, lamps: 300, mark: 1000, glass: 200 }, lod2: { paint: 420, trim: 200, lamps: 90, mark: 420, glass: 80 } } }
// the 1950s: class 'classic', loaded after the ordinary cars
const old = { kind: 'car', class: 'classic', make: fifties, lamps: D.lamps, budget: { paint: 7500, trim: 7000, glass: 700, lights: 800 }, midError: 0.015, lodTris: { lod1: { paint: 2300, trim: 1700, mark: 600, lamps: 220 } } }
const hip = (y, z, x = 0.38, back) => [[x, y, z], [-x, y, z], ...(back ? [[x, y + 0.02, back], [-x, y + 0.02, back]] : [])]
const CLASSICS = [
  { id: 'siesta', name: 'Siesta Regal', ...old, mass: 1900, topSpeed: 40, accel: 4.2, grip: 0.68, colors: ['#8fc7bd', '#e8a7b4', '#f1e9d2', '#b3322e', '#7fa8c9'], src: { paint: [44], top: 0.8, seat: 'cream', blink: 0.6, seats: hip(0.62, 0.02, 0.38, -0.85) } },
  { id: 'mirage', name: 'Mirage Skyline', ...old, mass: 1950, topSpeed: 43, accel: 4.6, grip: 0.68, colors: ['#e07a8a', '#6fb7b0', '#f0c65a', '#2b2d33', '#c9d8e2'], src: { paint: [51], second: { 63: 'cream', 73: 'cream' }, top: 0.8, seat: 'cream', blink: 0.72, noLids: ['door_fl', 'door_fr'], seats: hip(0.62, 0.0, 0.38, -0.85) } },
  { id: 'corsair', name: 'Corsair Fifty-Four', ...old, mass: 1280, topSpeed: 49, accel: 6.4, grip: 0.74, colors: ['#f3efe2', '#b3222a', '#2a4f8a', '#1c1d20', '#8fc7bd'], src: { paint: [29], top: 0.8, seat: 'red', blink: 0, seats: hip(0.52, -0.45, 0.36) } },
  { id: 'pinewood', name: 'Pinewood Estate', ...old, mass: 1700, topSpeed: 36, accel: 3.6, grip: 0.66, colors: ['#5b1f22', '#24473a', '#d9cfae', '#2a3f63'], src: { cut: (c, o) => o === 50 && c[2] < -2.2, add: () => cyl([0, 0.93, -2.44], [0, 0.945, -2.465], 0.31, 0.31, 12, detail('chrome')), paint: [6], second: { 24: 'wood', 48: 'tan' }, top: 0.8, seat: 'brown', tone: { 14: 'plate', 50: 'chrome' }, whitewall: false, seats: hip(0.72, 0.1, 0.38, -0.75) } },
  { id: 'homestead', name: 'Homestead Wagon', ...old, mass: 1950, topSpeed: 38, accel: 3.8, grip: 0.66, colors: ['#8fb9cf', '#c9d6b0', '#e2b3a0', '#f1e9d2', '#5f7f78'], src: { lens: [35, 100, 101, 46], lamp: upper, badge: [[3, -0.2, 0.2, 0.93, 1.0, -2.8, -2.7], [3, 0.98, 1.1, 0.55, 0.62, -2.6, -2.2], [3, -1.1, -0.98, 0.55, 0.62, -2.6, -2.2]], paint: [46], second: { 63: 'cream' }, top: 0.8, seat: 'seat', blink: 0, tone: { 15: 'chrome' }, seats: hip(0.68, 0.2, 0.4, -0.75) } },
  { id: 'dowager', name: 'Dowager Eight', ...old, mass: 1850, topSpeed: 38, accel: 3.7, grip: 0.66, colors: ['#26282d', '#4d6b5c', '#7a2a2e', '#c8bfa4', '#3d5674'], src: { paint: [6], top: 0.8, seat: 'seat', blink: 0.68, seats: hip(0.68, 0.0, 0.38, -0.8) } },
  { id: 'cadenza', name: 'Cadenza Crown', ...old, mass: 2000, topSpeed: 41, accel: 4.2, grip: 0.67, colors: ['#6fb7b0', '#d9868e', '#e9dfc4', '#4a5f8a', '#b9c7a0'], src: { paint: [75], second: { 63: 'cream' }, top: 0.8, seat: 'cream', blink: 0.65, tone: { 73: 'cream', 74: 'chrome' }, seats: hip(0.65, 0.1, 0.4, -0.75) } },
  { id: 'oldcab', name: 'Old Harbour Cab', ...old, mass: 1900, topSpeed: 36, accel: 3.7, grip: 0.67, colors: ['#e8b21c'], src: { lens: [30, 100, 101], paint: [26], top: 0.8, seat: 'leather', blink: 0.9, tone: { 5: 'iron', 34: 'plastic', 14: 'plate' }, add: () => box([0, 1.905, 0.085], [0.64, 0.12, 0.17], lampMat(CH.sign, 'sign')), whitewall: false, seats: hip(0.78, 0.25, 0.42, -0.75) } },
  { id: 'postjeep', name: 'Post Runabout', ...old, mass: 1150, topSpeed: 27, accel: 3.4, grip: 0.64, colors: ['#2f5a93'], src: { paint: [59, 61], second: { 20: 'white', 29: 'coral' }, top: 0.8, seat: 'leather', tone: { 30: 'iron', 14: 'plastic', 19: 'dark' }, whitewall: false, engine: [0, 0.9, 1.3], noLids: ['boot'], seats: hip(1.02, -0.1, 0.4) } },
  { id: 'provider', name: 'Provider Panel', ...old, mass: 1750, topSpeed: 34, accel: 3.4, grip: 0.64, colors: ['#7f9f8c', '#b3322e', '#e9dfc4', '#3d5674'], src: { paint: [51], top: 0.8, seat: 'brown', tone: { 15: 'plastic', 58: 'iron', 55: 'chrome', 10: 'wood' }, whitewall: false, noLids: ['boot'], seats: hip(0.88, 0.3, 0.42) } },
  { id: 'marlowe', name: 'Marlowe Eight', ...old, fresh: 1, mix: 0.9, mass: 1900, topSpeed: 38, accel: 3.8, grip: 0.66, colors: ['#26282d', '#7a2a2e', '#8fb9cf', '#4d6b5c', '#e9dfc4'], src: { badge: [[3, -0.1, 0.1, 0.82, 0.98, 2.4, 2.55], [6, -0.1, 0.1, 0.82, 0.98, 2.4, 2.55]], paint: [0], top: 0.8, seat: 'seat', blink: 0.68, tone: { 7: 'dark' }, seats: hip(0.68, 0.0, 0.38, -0.8) } },
  { id: 'packstone', name: 'Packstone Regent', ...old, fresh: 1, budget: { ...old.budget, trim: 11500 }, midError: 0.03, mix: 0.9, mass: 1980, topSpeed: 42, accel: 4.4, grip: 0.67, colors: ['#3d5674', '#7a2a2e', '#26282d', '#6fb7b0'], src: { drop: [71], badge: [[64, -0.12, 0.12, 0.58, 0.8, 2.52, 2.7], [15, -0.12, 0.12, 0.58, 0.8, 2.52, 2.7], [64, -0.12, 0.12, 0.7, 0.95, -2.7, -2.5], [15, -0.12, 0.12, 0.7, 0.95, -2.7, -2.5]], paint: [65], second: { 63: 'cream' }, top: 0.8, seat: 'cream', blink: 0.65, seats: hip(0.62, 0.0, 0.38, -0.85) } },
  { id: 'hornbeam', name: 'Hornbeam Six', ...old, fresh: 1, mix: 0.9, mass: 1720, topSpeed: 44, accel: 4.7, grip: 0.7, colors: ['#4d6b5c', '#26282d', '#7a2a2e', '#c8bfa4'], src: { badge: [[22, -0.16, 0.16, 0.68, 0.8, -2.75, -2.6], [22, 0.3, 0.58, 0.85, 1.05, -2.7, -2.45]], paint: [23], top: 0.8, seat: 'seat', blink: 0.65, tone: { 22: 'chrome', 23: 'chrome' }, seats: hip(0.6, 0.0, 0.38, -0.85) } },
  { id: 'oldpolice', name: 'Harbour Patrol Eight', ...old, fresh: 1, budget: { ...old.budget, trim: 10500 }, mix: 0.25, mass: 1600, topSpeed: 43, accel: 4.8, grip: 0.7, colors: ['#141518'], src: { paint: [0], drop: [38], second: { 20: 'white' }, top: 0.8, seat: 'leather', blink: 0, tone: { 5: 'chrome' }, whitewall: false, seats: hip(0.66, 0.05, 0.38, -0.8) } },
  { id: 'fairhaven', name: 'Fairhaven Special', ...old, fresh: 1, mix: 0.9, mass: 1880, topSpeed: 41, accel: 4.2, grip: 0.67, colors: ['#d9868e', '#8fc7bd', '#c9d8e2', '#b3322e', '#2a3f63'], src: { lens: [35, 100, 101], lamp: upper, badge: [[2, 0.98, 1.1, 0.55, 0.64, -2.6, -2.2], [2, -1.1, -0.98, 0.55, 0.64, -2.6, -2.2], [2, -0.16, 0.16, 0.94, 1.02, 2.7, 2.9], [2, -0.16, 0.16, 0.92, 1.0, -2.85, -2.7]], paint: [51], second: { 20: 'cream' }, top: 0.8, seat: 'cream', blink: 0.65, tone: { 2: 'chrome' }, seats: hip(0.65, 0.05, 0.38, -0.85) } },
  { id: 'wanderer', name: 'Wanderer Caravan', ...old, mass: 1400, topSpeed: 1, accel: 0.1, grip: 0.6, colors: ['#cfd4d8', '#e9dfc4', '#a9c9c4'], src: { paint: [22], trailer: 1, top: 9, seat: 'seat', tone: { 24: 'cream', 81: 'tan', 82: 'red', 5: 'silver' }, whitewall: false, engine: [0, 0.8, 2.2], seats: hip(1.0, 0) } },
]
export const MODELS = [
  ...CLASSICS,
  { id: 'packhorse', kind: 'truck', class: 'truck', name: 'Packhorse 500', ...near, mass: 5200, topSpeed: 33, accel: 2.8, grip: 0.62, colors: ['#f1efe8', '#e9e4d6', '#3f7fb0', '#d8a13a', '#b8432f', '#4f7a5a'],
    src: { file: 'boxtruck', tint: 'paint', mix: 1, paint: { paint: ['#f1efe8', 'white'], paint2: ['#17959b', 'teal'], paint3: ['#ff6a9a', 'pink'] }, rename: { door_roll: 'boot' }, engine: [0, 1.05, 2.8], bed: [[-1.05, 1.1, -3.5], [1.05, 3.1, 1.1]], plain: ['#f1efe8', '#e9e4d6'] } },
  { id: 'gravelback', kind: 'truck', class: 'truck', name: 'Gravelback T8', make: R.tipper, ...D, mass: 7400, topSpeed: 30, accel: 2.5, grip: 0.62, colors: ['#e8a21c', '#c94f3d', '#5b7f95', '#d9d2c0'] },
  { id: 'bayline', kind: 'bus', class: 'bus', name: 'Bayline Transit', ...near, mass: 9800, topSpeed: 29, accel: 2.2, grip: 0.6, colors: ['#eee9dc', '#f4f1e6', '#e9e2cf'],
    src: { file: 'bus', bus: 1, sideDoors: 1, tint: 'paint', mix: 1, paint: { paint: ['#eee9dc', 'cream'], paint2: ['#17959b', 'teal'], paint3: ['#ff6a9a', 'pink'] }, pairs: { door_fr: 'door_fr2', door_rr: 'door_rr2' }, seats: [[-0.74, 1.2, 2.3], [0.74, 1.2, 1.35], [-0.74, 1.2, -3.1]], engine: [0, 1.0, -5.2] } },
  { id: 'razor', name: 'Razor 750', make: packBike, src: LOOKS.razor, ...ride, mass: 210, topSpeed: 62, accel: 11.5, grip: 0.92, colors: ['#d8232a', '#1f55b5', '#17181b', '#23b5a6', '#f6c445'] },
  { id: 'marrow', name: 'Marrow Chopper', make: packBike, src: LOOKS.marrow, ...ride, mass: 290, topSpeed: 47, accel: 7.6, grip: 0.76, colors: ['#5b1a66', '#17181b', '#a8231f', '#1c5a6b'] },
  { id: 'scooter', name: 'Zanzara 90', make: packBike, src: LOOKS.scooter, ...ride, mass: 105, topSpeed: 27, accel: 5.2, grip: 0.82, colors: ['#e06a8c', '#7fc9c0', '#f4efdf', '#d8232a', '#f0c24a', '#8fb9cf'] },
  { id: 'classic', name: 'Bellwether 500', make: packBike, src: LOOKS.classic, ...ride, mass: 185, topSpeed: 43, accel: 7.4, grip: 0.8, colors: ['#17181b', '#6b1f22', '#24473a', '#2a3f63', '#c9b48a'] },
  { id: 'naked', name: 'Hornero 600', make: packBike, src: LOOKS.naked, ...ride, lodTris: { ...ride.lodTris, lod2: { ...ride.lodTris.lod2, trim: 700 } }, mass: 165, topSpeed: 55, accel: 10.4, grip: 0.9, colors: ['#e8621c', '#d8232a', '#2b59c3', '#e8e4d8', '#3fae5a'] },
  { id: 'quad', name: 'Dune Goat 250', make: packBike, src: LOOKS.quad, ...ride, mass: 190, topSpeed: 27, accel: 7.0, grip: 0.78, colors: ['#2b59c3', '#d8232a', '#f2b51c', '#3fae5a'] },
  ...BIKES,
  ...FLEET,
  { id: 'skipper', name: 'Old Skipper', make: W.fishingBoat, ...boat, mass: 6800, topSpeed: 13, accel: 1.8, grip: 0.4, colors: ['#2e6e8c', '#3b7a57', '#d9d2c0'] },
  { id: 'ambulance', kind: 'truck', service: 'ambulance', class: 'service', name: 'Metro Ambulance', ...near, mass: 3300, topSpeed: 43, accel: 4.4, grip: 0.7, colors: ['#ffffff'],
    src: { file: 'ambulance', paint: { paint: ['#f4f3ed', 'white'], paint2: ['#c4161c', 'red'], paint3: ['#17366b', 'navy'] }, seats: [[-0.78, 1.32, -0.8], [-0.78, 1.32, -1.6]], engine: [0, 1.0, 2.95] } },
  { id: 'swat', kind: 'truck', service: 'swat', class: 'service', name: 'Metro SWAT Van', ...near, mass: 4600, topSpeed: 41, accel: 4.0, grip: 0.72, colors: ['#ffffff'],
    src: { file: 'policevan', still: ['hatch'], paint: { paint: ['#15223f', 'midnight'], paint2: ['#eef0ee', 'white'], paint3: ['#d6ab4a', 'gold'] }, seats: [[0.7, 1.2, -0.9], [-0.7, 1.2, -0.9], [0.7, 1.2, -1.9], [-0.7, 1.2, -1.9]], engine: [0, 1.15, 2.2] } },
  { id: 'stilts', name: 'Stilts L5', make: S.lift, ...works, mass: 5600, topSpeed: 31, accel: 2.7, grip: 0.62, colors: ['#e8a21c', '#f4f1e6'] },
  { id: 'whisk', name: 'Whisk 400', make: S.sweeper, ...works, mass: 3400, topSpeed: 16, accel: 2.4, grip: 0.66, colors: ['#f08a1c', '#e9e4d6'] },
  { id: 'grumble', name: 'Grumble R8', ...near, kind: 'truck', class: 'works', group: 'works', mass: 8600, topSpeed: 27, accel: 2.3, grip: 0.62, colors: ['#ffffff'],
    src: { file: 'garbage', still: ['packer', 'tailgate'], paint: { paint: ['#14513f', 'forest'], paint2: ['#f1f0ea', 'white'], paint3: ['#f2c61c', 'yellow'] }, engine: [0, 1.1, 3.9] } },
  { id: 'towtruck', name: 'Coral Hook 60', ...near, kind: 'truck', class: 'works', group: 'works', mass: 4300, topSpeed: 38, accel: 3.6, grip: 0.7, colors: ['#ffffff'],
    src: { file: 'towtruck', still: ['tow_boom_ext', 'tow_hook'], paint: { paint: ['#f2f1ec', 'white'], paint2: ['#d9541e', 'orange'], paint3: ['#15306b', 'navy'] }, engine: [0, 0.95, 2.4] } },
  { id: 'semi', name: 'Palmline 900', ...near, farError: 0.02, midError: 0.008, kind: 'truck', class: 'works', group: 'works', budget: { paint: 7000, trim: 9500, lights: 1600, glass: 200 }, mass: 16500, topSpeed: 32, accel: 1.8, grip: 0.6, colors: ['#0f5160', '#7a1f26', '#1d2f5c', '#20242a'],
    src: { file: 'semi', tint: 'paint', paint: { paint: ['#0f5160', 'white'], paint2: ['#f3ead6', 'cream'], paint3: ['#e8623a', 'coral'] }, rename: { door_tl: 'door_rl', door_tr: 'door_rr' }, rear: ['wheel_t1l', 'wheel_t1r'], engine: [0, 1.4, 2.9] } },
  { id: 'heron', name: 'Heron 40', make: S.crane, ...works, mass: 15500, topSpeed: 23, accel: 1.9, grip: 0.6, colors: ['#e8c21c', '#d8452e'] },
]

// what stood here before: drawn when the file of its successor does not arrive
export const EARLIER = [
  { id: 'old-tumbler', as: 'tumbler', name: 'Tumbler M6', make: S.mixer, ...works, mass: 8200, topSpeed: 28, accel: 2.3, grip: 0.6, colors: ['#d8452e', '#2f6fa8', '#e8a21c'] },
  { id: 'old-burrow', as: 'burrow', name: 'Burrow E9', make: S.digger, ...works, mass: 9000, topSpeed: 10, accel: 1.9, grip: 0.7, colors: ['#f2b51c'] },
  { id: 'old-ramhorn', as: 'ramhorn', name: 'Ramhorn D7', make: S.dozer, ...works, mass: 14000, topSpeed: 6.5, accel: 1.8, grip: 0.85, colors: ['#f2b51c'] },
  { id: 'old-flatfoot', as: 'flatfoot', name: 'Flatfoot R2', make: S.roller, ...works, mass: 7600, topSpeed: 6, accel: 1.6, grip: 0.8, colors: ['#f08a1c', '#f2b51c'] },
  { id: 'old-squall', as: 'squall', name: 'Squall 27', make: W.speedboat, ...boat, mass: 1900, topSpeed: 30, accel: 5.0, grip: 0.5, colors: ['#e8433f', '#23b5a6', '#f4f1e6', '#ff5fa8', '#1f55b5'] },
  { id: 'old-dragonfly', as: 'dragonfly', name: 'Dragonfly 206', make: H.civilian, ...heli, mass: 1450, topSpeed: 58, accel: 5.5, grip: 0.5, colors: ['#e8433f', '#2b59c3', '#f4f1e6', '#23b5a6'] },
  { id: 'old-airone', as: 'airone', service: 'police', name: 'Metro Air One', make: H.policeHeli, ...heli, mass: 1700, topSpeed: 62, accel: 6.0, grip: 0.5, colors: ['#1b2d5c'] },
  { id: 'old-firetruck', as: 'firetruck', kind: 'truck', service: 'firetruck', class: 'service', name: 'Metro Fire Engine', make: R.firetruck, ...D, budget: { trim: 9800, lights: 1400, paint: 6500 }, mass: 11500, topSpeed: 36, accel: 3.0, grip: 0.62, colors: ['#c4161c'] },
  { id: 'old-packhorse', as: 'packhorse', kind: 'truck', class: 'truck', name: 'Packhorse 500', make: R.boxTruck, ...D, mass: 5200, topSpeed: 33, accel: 2.8, grip: 0.62, colors: ['#e9e4d6', '#3f7fb0', '#d8a13a', '#b8432f', '#4f7a5a'] },
  { id: 'old-bayline', as: 'bayline', kind: 'bus', class: 'bus', name: 'Bayline Transit', make: R.bus, ...D, lodTris: { lod1: { glass: 300 }, lod2: { glass: 170, trim: 260 } }, mass: 9800, topSpeed: 29, accel: 2.2, grip: 0.6, colors: ['#2aa5a0', '#e9e2cf', '#e06a8c'] },
  { id: 'old-razor', as: 'razor', name: 'Razor 750', make: B.sports, ...bike, mass: 210, topSpeed: 62, accel: 11.5, grip: 0.92, colors: ['#d8232a', '#1f55b5', '#17181b', '#23b5a6', '#f6c445'] },
  { id: 'old-marrow', as: 'marrow', name: 'Marrow Chopper', make: B.chopper, ...bike, mass: 290, topSpeed: 47, accel: 7.6, grip: 0.76, colors: ['#5b1a66', '#17181b', '#a8231f', '#1c5a6b'] },
  { id: 'old-ambulance', as: 'ambulance', kind: 'truck', service: 'ambulance', class: 'service', name: 'Metro Ambulance', make: R.ambulance, ...D, mass: 3300, topSpeed: 43, accel: 4.4, grip: 0.7, colors: ['#f4f3ee'] },
  { id: 'old-swat', as: 'swat', kind: 'truck', service: 'swat', class: 'service', name: 'Metro SWAT Van', make: R.swat, ...D, mass: 4600, topSpeed: 41, accel: 4.0, grip: 0.72, colors: ['#18202e'] },
  { id: 'old-grumble', as: 'grumble', name: 'Grumble R8', make: S.refuse, ...works, mass: 8600, topSpeed: 27, accel: 2.3, grip: 0.62, colors: ['#e9e4d6', '#3f8f6a'] },
]
