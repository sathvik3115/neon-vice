// The one table of what things are made of. density kg/m3; friction and bounce of a thing against a rough, hard floor;
// strength: the sudden change of speed in m/s that breaks a compact piece (a kind of thing may name its own, in newton
// seconds); breaks: splinter shatter bend chunk crack crush tear none; sound: family for audio/impacts.js; soft: 0 rings,
// 1 swallows the sound; dust: colour of what flies off, null for sparks; tyre: [grip dry, grip wet, rolling resistance].
const T = {
  wood:     { density: 620,  friction: 0.55, bounce: 0.14, strength: 8.5,  breaks: 'splinter', sound: 'wood',     soft: 0.25, dust: 0xb08a58, tyre: [0.8, 0.5, 0.016] },
  metal:    { density: 7800, friction: 0.45, bounce: 0.14, strength: 30,   breaks: 'bend',     sound: 'metal',    soft: 0.05, dust: null,     tyre: [0.7, 0.38, 0.013] },
  sheet:    { density: 900,  friction: 0.42, bounce: 0.18, strength: 9,    breaks: 'bend',     sound: 'sheet',    soft: 0.05, dust: null,     tyre: [0.65, 0.35, 0.014] },
  glass:    { density: 2500, friction: 0.35, bounce: 0.1,  strength: 2.4,  breaks: 'shatter',  sound: 'glass',    soft: 0,    dust: 0xd8f0f4, tyre: [0.6, 0.3, 0.013] },
  concrete: { density: 2400, friction: 0.7,  bounce: 0.08, strength: 14,   breaks: 'chunk',    sound: 'concrete', soft: 0.15, dust: 0xb9b4aa, tyre: [1, 0.85, 0.013] },
  stone:    { density: 2600, friction: 0.62, bounce: 0.1,  strength: 18,   breaks: 'chunk',    sound: 'stone',    soft: 0.1,  dust: 0xaaa79f, tyre: [0.94, 0.78, 0.016] },
  plastic:  { density: 950,  friction: 0.38, bounce: 0.3,  strength: 10,   breaks: 'crack',    sound: 'plastic',  soft: 0.3,  dust: 0xdadada, tyre: [0.6, 0.32, 0.016] },
  rubber:   { density: 1150, friction: 0.85, bounce: 0.45, strength: Infinity, breaks: 'none', sound: 'rubber',   soft: 0.7,  dust: 0x55565a, tyre: [0.95, 0.6, 0.02] },
  dirt:     { density: 1500, friction: 0.65, bounce: 0.02, strength: Infinity, breaks: 'none', sound: 'dirt',     soft: 0.8,  dust: 0x8a6d4c, tyre: [0.86, 0.74, 0.024] },
  sand:     { density: 1600, friction: 0.6,  bounce: 0,    strength: Infinity, breaks: 'none', sound: 'sand',     soft: 0.95, dust: 0xd9c08c, tyre: [0.73, 0.76, 0.045] },
  asphalt:  { density: 2300, friction: 0.72, bounce: 0.1,  strength: Infinity, breaks: 'none', sound: 'asphalt',  soft: 0.15, dust: 0x8d8b86, tyre: [1, 0.84, 0.012] },
  grass:    { density: 1300, friction: 0.55, bounce: 0.02, strength: Infinity, breaks: 'none', sound: 'grass',    soft: 0.85, dust: 0x6f7d46, tyre: [0.8, 0.68, 0.028] },
  water:    { density: 1000, friction: 0.05, bounce: 0,    strength: Infinity, breaks: 'none', sound: 'water',    soft: 0.6,  dust: 0xdff2f6, tyre: [0.35, 0.35, 0.25] },
  plants:   { density: 300,  friction: 0.5,  bounce: 0.02, strength: 6,    breaks: 'tear',     sound: 'plants',   soft: 0.8,  dust: 0x5e8f43, tyre: [0.78, 0.66, 0.04] },
  cloth:    { density: 250,  friction: 0.75, bounce: 0,    strength: 12,   breaks: 'tear',     sound: 'cloth',    soft: 0.95, dust: 0x9a9a90, tyre: [0.7, 0.5, 0.03] },
  card:     { density: 120,  friction: 0.5,  bounce: 0.05, strength: 6.5,  breaks: 'crush',    sound: 'card',     soft: 0.7,  dust: 0xc9a878, tyre: [0.7, 0.4, 0.03] },
  flesh:    { density: 1000, friction: 0.7,  bounce: 0.02, strength: Infinity, breaks: 'none', sound: 'flesh',    soft: 0.9,  dust: null,     tyre: [0.6, 0.5, 0.05] },
}
export const MATERIALS = T
export const MATERIAL_NAMES = Object.keys(T)
MATERIAL_NAMES.forEach((k, i) => { T[k].id = k; T[k].n = i; Object.freeze(T[k]) })
Object.freeze(T)

// SURF of world/World.js: other road pave grass sand dirt water tarmac
const GROUND = ['concrete', 'asphalt', 'concrete', 'grass', 'sand', 'dirt', 'water', 'asphalt']
export const ofSurface = (surf) => GROUND[surf] || 'concrete'

// one number for two materials that rub or knock against each other
export const frictionOf = (a, b) => Math.sqrt((T[a] || T.concrete).friction * (T[b] || T.concrete).friction)
export const bounceOf = (a, b) => Math.sqrt((T[a] || T.concrete).bounce * (T[b] || T.concrete).bounce)
// grip and rolling resistance under a tyre; wet 0 to 1
export function tyreGrip(surf, wet = 0) { const t = T[ofSurface(surf)].tyre; return t[0] + (t[1] - t[0]) * wet }
export const tyreRoll = (surf) => T[ofSurface(surf)].tyre[2]
