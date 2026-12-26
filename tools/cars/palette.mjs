import sharp from 'sharp'
// name: [sRGB hex, metalness, roughness]
export const TONES = {
  plastic: ['#0d0d0f', 0, 0.55], dark: ['#1b1c1f', 0, 0.7], grey: ['#55585d', 0.2, 0.55], silver: ['#a9adb3', 0.8, 0.35],
  chrome: ['#e6e9ee', 1, 0.12], rubber: ['#101011', 0, 0.92], rim: ['#aeb3bb', 0.85, 0.32], rimdark: ['#141518', 0.4, 0.55],
  red: ['#a80d10', 0.1, 0.3], amber: ['#f08a12', 0.1, 0.35], cabin: ['#26221f', 0, 0.85], seat: ['#6b4a35', 0, 0.8],
  blue: ['#1238d8', 0.1, 0.3], sign: ['#ffe9a0', 0, 0.4],
  lampglass: ['#39424c', 0.6, 0.12],
  plate: ['#e8e4d2', 0, 0.6], headlamp: ['#dfe7ee', 0.35, 0.14], taillamp: ['#b3080c', 0.1, 0.18], checker: ['#f4f4f4', 0, 0.5],
  reverse: ['#cfd6da', 0.1, 0.2], green: ['#0f9a4a', 0.1, 0.3], white: ['#eceef0', 0, 0.45], wood: ['#8a5a34', 0, 0.6], olive: ['#4c5238', 0, 0.7], yellow: ['#f2b51c', 0.1, 0.45], hull: ['#8f1f24', 0, 0.5],
  glass: ['#141b22', 0.35, 0.12], navy: ['#16264a', 0.1, 0.5], leather: ['#171415', 0, 0.6], gold: ['#c9a24a', 0.9, 0.3],
  coal: ['#060607', 0, 0.7], iron: ['#2f3135', 0.5, 0.5], steel: ['#7d8186', 0.85, 0.38], stone: ['#a5a49e', 0, 0.6], teal: ['#17959b', 0.1, 0.35], pink: ['#ff6a9a', 0.1, 0.35], cream: ['#f3ead6', 0, 0.35], coral: ['#e8623a', 0.1, 0.35],
  orange: ['#d9541e', 0.1, 0.35], forest: ['#14513f', 0.1, 0.35], brown: ['#4a2f1f', 0, 0.6], tan: ['#b08a5c', 0, 0.65], burgundy: ['#5a1420', 0, 0.55], mint: ['#9fd0bd', 0.05, 0.35], sky: ['#8fb9cf', 0.05, 0.35], brass: ['#b58a45', 0.9, 0.35], midnight: ['#15223f', 0.2, 0.32], blade: ['#b9bec4', 1, 0.22],
}
// PALETTE=30: the first thirty only, as in the files from before the assets wave, which then come out unchanged
export const NAMES = Object.keys(TONES).slice(0, +process.env.PALETTE || undefined)
export const toneU = t => { const i = NAMES.indexOf(t); if (i < 0) throw new Error('tone ' + t); return (i + 0.5) / NAMES.length }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export async function palettePngs() {
  const mk = f => sharp(Buffer.from(NAMES.flatMap(f)), { raw: { width: NAMES.length, height: 1, channels: 3 } }).png().toBuffer()
  return { color: await mk(n => rgb(TONES[n][0])), orm: await mk(n => [255, Math.round(TONES[n][2] * 255), Math.round(TONES[n][1] * 255)]) }
}
const MATCH = ['plastic', 'dark', 'grey', 'silver', 'chrome']
export function nearestTone([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  if (mx > 70 && r - mn > 45 && r - g > 40) return r - g < 110 && g > b * 1.6 && g > 60 ? 'amber' : 'red'
  const l = (r + g + b) / 3
  return l < 22 ? 'plastic' : l < 55 ? 'dark' : l < 110 ? 'grey' : l < 185 ? 'silver' : 'chrome'
}
