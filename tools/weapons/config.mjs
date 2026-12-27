// n: number in the pack; at: grip in centimetres on the sheets of cut.py ([along the barrel or towards the tip, up or towards the edge]);
// k: scale; paint: piece number, or a function of piece and place (cm), to a material; the rest is `base`; cut: planes
// where a border of two materials runs through triangles; bore, hold, mag: height of the barrel, the other hand and the magazine
export const MATERIALS = { // colour, roughness
  blue: [0x343943, 0.34], slide: [0x444a54, 0.32], nickel: [0xb9c0ca, 0.22], poly: [0x17181c, 0.62], rubber: [0x101114, 0.85], wood: [0x7d4320, 0.5], dark: [0x4a2614, 0.5], pale: [0xc58d4c, 0.48],
  tape: [0xe9e6da, 0.85], blade: [0xc3cad4, 0.2], iron: [0x34373d, 0.5], brass: [0xb58a45, 0.3], red: [0xa3211c, 0.42], tan: [0x8d7a58, 0.6], lens: [0x1c4a63, 0.08], cord: [0x1b1d26, 0.8], smoke: [0x4a4f57, 0.3], olive: [0x3c4630, 0.6],
}
export const WEAPONS = {
  // the five holds of the character: file core.glb
  pistol: { n: 23, at: [4.0, 7.6], bore: 12.8, mag: [2.4, 1.5], k: 1.08, tris: 900, base: 'slide', paint: { 3: 'wood', 4: 'wood', 2: 'blue', 5: 'blue', 8: 'blue', 9: 'blue', 1: 'blue' } },
  smg: { n: 24, at: [12.3, 21.3], bore: 31.5, hold: [27.5, 26.6], mag: [12.6, 3], k: 1, tris: 1100, base: 'blue', paint: { 1: 'poly', 6: 'poly' } },
  shotgun: { n: 16, at: [30.6, 12.4], bore: 21.2, hold: [59, 15.4], mag: [42, 15], cut: [['z', 37], ['y', 15.6]], tris: 1300, base: 'blue', paint: (p, z, y) => ([4, 7, 8, 10, 14, 13, 21, 20].includes(p) || (p === 0 && z < 37 && y < 15.6) ? 'poly' : 0) },
  rifle: { n: 21, at: [21, 15.8], bore: 27, hold: [47, 21.9], mag: [32.5, 7], cut: [['z', 18], ['z', 26.5], ['y', 19.5]], tris: 1300, base: 'blue', paint: (p, z, y) => ([11, 6].includes(p) || (p === 12) || (p === 0 && z < 26.5 && y < 19.5) || (z < 18 && p === 0) ? 'poly' : p === 18 ? 'smoke' : 0) },
  bat: { n: 5, at: [11.5, 3.3], cut: [['z', 2.5], ['z', 25]], k: 1.12, tris: 420, base: 'pale', paint: (p, z) => (z > 2.5 && z < 25 ? 'tape' : 0) },
  knife: { n: 13, at: [5.6, 3.6], tris: 520, base: 'poly', paint: { 1: 'blade', 2: 'blue' } },
  // the others: file more.glb
  revolver: { n: 19, at: [3.4, 9.2], bore: 16, mag: [8, 9], k: 1.05, tris: 1000, base: 'slide', paint: { 2: 'wood', 8: 'brass', 3: 'blue', 5: 'blue' } },
  heavy: { n: 6, at: [5.4, 8.8], bore: 16.7, mag: [3.4, 1.5], k: 1.04, tris: 950, base: 'nickel', paint: { 3: 'rubber', 4: 'rubber', 2: 'blue', 10: 'blue', 19: 'blue', 7: 'blue' } },
  sawnoff: { n: 18, at: [4.7, 9.6], bore: 15.4, mag: [12, 13], cut: [['z', 5.6], ['y', 9.9]], tris: 950, base: 'blue', paint: (p, z, y) => (p === 2 ? 'wood' : p === 1 ? (z > 5.6 && y < 9.9 ? 'blue' : 'wood') : p === 5 || p === 4 ? 'slide' : 0) },
  sniper: { n: 20, at: [27, 11.4], bore: 20.4, hold: [51.5, 13.3], mag: [38, 12], cut: [['z', 31], ['z', 38], ['y', 13.4]], tris: 1500, base: 'blue', paint: (p, z, y) => (p === 0 ? (z > 31 && z < 38 && y < 13.4 ? 'blue' : 'dark') : p === 8 ? 'rubber' : y > 22.3 ? 'poly' : 0) },
  machete: { n: 15, at: [9.4, 5.8], tris: 340, base: 'blade', paint: { 0: 'dark', 2: 'brass', 3: 'brass' } },
  sword: { n: 12, at: [22, 5.2], tris: 520, base: 'blade', paint: { 1: 'cord', 0: 'iron', 3: 'brass' } },
  axe: { n: 7, at: [14, 12], cut: [['y', 21.5]], tris: 480, base: 'wood', paint: (p, z, y) => (p === 1 ? (y > 21.5 ? 'blade' : 'red') : 0) },
  hammer: { n: 10, at: [8, 7.7], tris: 200, base: 'pale', paint: { 0: 'iron' } },
  spade: { n: 29, at: [25, 11.3], turn: 1, tris: 560, base: 'wood', paint: { 0: 'poly', 1: 'iron', 2: 'iron', 4: 'iron' } },
  baton: { n: 27, at: [16, 9.3], turn: 2, tris: 400, base: 'poly', paint: {} }, // held by the handle at its side, the long end forward
  pan: { n: 25, at: [8, 1.4], cut: [['z', 16.5]], tris: 620, base: 'iron', paint: (p, z) => (z < 16.5 ? 'poly' : 0) },
  // other shapes of the pistol and the rifle, for police and for the odd gangster
  service: { n: 8, at: [4.4, 8.7], bore: 16.1, mag: [3, 1], k: 1.08, tris: 800, base: 'blue', paint: { 0: 'poly', 12: 'poly', 17: 'poly', 2: 'poly', 9: 'poly' } },
  patrol: { n: 28, at: [31.8, 14.2], bore: 25, hold: [55, 19.4], mag: [44, 7], cut: [['z', 37], ['y', 17.5]], tris: 1200, base: 'blue', paint: (p, z, y) => ([2, 4].includes(p) || (p === 0 && z < 37 && y < 17.5) ? 'poly' : p === 11 ? 'smoke' : 0) },
  militia: { n: 3, at: [26.6, 19.8], bore: 29.5, hold: [51.5, 23.6], mag: [42, 10], tris: 1200, base: 'blue', paint: { 7: 'wood', 3: 'wood', 24: 'wood', 8: 'dark', 1: 'iron' } },
  marksman: { n: 17, at: [30.4, 13], bore: 23, hold: [56.5, 14.1], mag: [44, 6], cut: [['z', 26]], tris: 1300, base: 'blue', paint: (p, z, y) => (p === 9 || p === 4 || z < 26 || p === 6 ? 'poly' : 0) },
  carbine: { n: 1, at: [22.6, 13.2], bore: 20.5, hold: [47, 15.4], mag: [36, 5], tris: 1200, base: 'poly', paint: { 10: 'blue', 4: 'smoke', 6: 'blue', 14: 'blue' } },
}
export const CORE = ['pistol', 'smg', 'shotgun', 'rifle', 'bat', 'knife', 'pan'] // the pan lies in the street from the start
// what the pictures of the interface show: the holds in the look of the real models too
export const ICONS = ['knife', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'revolver', 'heavy', 'sawnoff', 'sniper', 'machete', 'sword', 'axe', 'hammer', 'spade', 'baton', 'pan']
