import * as R from './road.mjs'
import * as B from './bikes.mjs'
import * as W from './boats.mjs'
import * as H from './helis.mjs'
const D = R.roadDefaults
const bike = { ...D, kind: 'bike', class: 'bike', budget: { paint: 2600, trim: 4200, lights: 500, glass: 200 }, lodTris: { lod1: { paint: 700, trim: 1500, lamps: 160, glass: 40, mark: 40 }, lod2: { paint: 130, trim: 420, lamps: 50, glass: 12, mark: 12 } } }
const boat = { ...D, kind: 'boat', class: 'boat', lodTris: { lod1: { paint: 700, trim: 1900 }, lod2: { paint: 200, trim: 330 } } }
const heli = { ...D, kind: 'heli', class: 'heli', lodTris: { lod1: { paint: 1300, trim: 1000 }, lod2: { paint: 280, trim: 200 } } }
export const MODELS = [
  { id: 'packhorse', kind: 'truck', class: 'truck', name: 'Packhorse 500', make: R.boxTruck, ...D, mass: 5200, topSpeed: 33, accel: 2.8, grip: 0.62, colors: ['#e9e4d6', '#3f7fb0', '#d8a13a', '#b8432f', '#4f7a5a'] },
  { id: 'gravelback', kind: 'truck', class: 'truck', name: 'Gravelback T8', make: R.tipper, ...D, mass: 7400, topSpeed: 30, accel: 2.5, grip: 0.62, colors: ['#e8a21c', '#c94f3d', '#5b7f95', '#d9d2c0'] },
  { id: 'bayline', kind: 'bus', class: 'bus', name: 'Bayline Transit', make: R.bus, ...D, lodTris: { lod1: { glass: 300 }, lod2: { glass: 170, trim: 260 } }, mass: 9800, topSpeed: 29, accel: 2.2, grip: 0.6, colors: ['#2aa5a0', '#e9e2cf', '#e06a8c'] },
  { id: 'razor', name: 'Razor 750', make: B.sports, ...bike, mass: 210, topSpeed: 62, accel: 11.5, grip: 0.92, colors: ['#d8232a', '#1f55b5', '#17181b', '#23b5a6', '#f6c445'] },
  { id: 'marrow', name: 'Marrow Chopper', make: B.chopper, ...bike, mass: 290, topSpeed: 47, accel: 7.6, grip: 0.76, colors: ['#5b1a66', '#17181b', '#a8231f', '#1c5a6b'] },
  { id: 'squall', name: 'Squall 27', make: W.speedboat, ...boat, mass: 1900, topSpeed: 30, accel: 5.0, grip: 0.5, colors: ['#e8433f', '#23b5a6', '#f4f1e6', '#ff5fa8', '#1f55b5'] },
  { id: 'skipper', name: 'Old Skipper', make: W.fishingBoat, ...boat, mass: 6800, topSpeed: 13, accel: 1.8, grip: 0.4, colors: ['#2e6e8c', '#3b7a57', '#d9d2c0'] },
  { id: 'dragonfly', name: 'Dragonfly 206', make: H.civilian, ...heli, mass: 1450, topSpeed: 58, accel: 5.5, grip: 0.5, colors: ['#e8433f', '#2b59c3', '#f4f1e6', '#23b5a6'] },
  { id: 'airone', service: 'police', name: 'Metro Air One', make: H.policeHeli, ...heli, mass: 1700, topSpeed: 62, accel: 6.0, grip: 0.5, colors: ['#1b2d5c'] },
  { id: 'ambulance', kind: 'truck', service: 'ambulance', class: 'service', name: 'Metro Ambulance', make: R.ambulance, ...D, mass: 3300, topSpeed: 43, accel: 4.4, grip: 0.7, colors: ['#f4f3ee'] },
  { id: 'firetruck', kind: 'truck', service: 'firetruck', class: 'service', name: 'Metro Fire Engine', make: R.firetruck, ...D, budget: { trim: 9800, lights: 1400, paint: 6500 }, mass: 11500, topSpeed: 36, accel: 3.0, grip: 0.62, colors: ['#c4161c'] },
  { id: 'swat', kind: 'truck', service: 'swat', class: 'service', name: 'Metro SWAT Van', make: R.swat, ...D, mass: 4600, topSpeed: 41, accel: 4.0, grip: 0.72, colors: ['#18202e'] },
]
