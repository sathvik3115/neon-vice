// How each kind of particle behaves once it is in the air. What differs from one to the next (speed, size, colour,
// life) travels with the particle; what is the same for all of a kind stands here and goes to the shader as a table.
//
// pic, pics: first picture and how many to choose from (see sheet.worker.js). stretch: seconds of its own speed it is drawn
// out by. hop: share of the speed kept at a bounce; 0 none, -1 gone when it reaches the ground. wander, beat: how far and
// how fast it drifts about. rise: share of its life in which it appears. tear: how much it breaks up with age. spin: turns.
// heat: glow while young. stand: 1 lies flat, 2 stands on its foot, 3 stays upright. thin: light comes through it.
// wind: how much of the wind it takes. drag: used when the caller names none.
const K = {
  // blended, lit by sun and sky
  smoke: { pic: 0, pics: 3, wander: 0.35, beat: 0.8, rise: 0.1, tear: 0.4, spin: 0.35, thin: 0.35, wind: 0.75, drag: 1.1 },
  soot: { pic: 0, pics: 3, wander: 0.4, beat: 0.8, rise: 0.06, tear: 0.55, spin: 0.3, heat: 0.5, thin: 0.15, wind: 0.75, drag: 0.9 },
  steam: { pic: 3, pics: 3, wander: 0.35, beat: 1.1, rise: 0.16, tear: 0.3, spin: 0.3, thin: 0.8, wind: 0.85, drag: 1.3 },
  dust: { pic: 4, pics: 2, wander: 0.2, beat: 0.7, rise: 0.08, tear: 0.7, spin: 0.25, thin: 0.45, wind: 0.8, drag: 1.8 },
  blast: { pic: 8, pics: 2, wander: 0.25, beat: 1.4, rise: 0.02, tear: 0.4, spin: 0.5, heat: 5, thin: 0.1, wind: 0.5, drag: 2.6 },
  veil: { pic: 15, wander: 0.5, beat: 0.4, rise: 0.3, tear: 0.2, spin: 0, stand: 3, thin: 0.8, wind: 0.8, drag: 0.6 },
  spray: { pic: 11, wander: 0, rise: 0.04, tear: 0.35, spin: 0.8, hop: -1, thin: 0.75, wind: 0.25, drag: 0.7 },
  drop: { pic: 10, stretch: 0.03, hop: -1, rise: 0, thin: 0.6, wind: 0.1, drag: 0.1 },
  crown: { pic: 12, stand: 2, rise: 0.02, tear: 0.5, thin: 0.7, wind: 0, drag: 1 },
  foam: { pic: 4, pics: 2, stand: 1, rise: 0.1, tear: 0.8, spin: 0.1, thin: 0.3, wind: 0.1, drag: 1.4 },
  chip: { pic: 14, hop: 0.36, spin: 9, rise: 0, wind: 0.05, drag: 0.1 },
  leaf: { pic: 13, wander: 0.55, beat: 1.9, rise: 0.04, spin: 2.6, wind: 0.8, drag: 1.6, thin: 0.5 },
  flake: { pic: 14, wander: 0.4, beat: 2.4, rise: 0.02, spin: 3.4, wind: 0.6, drag: 1.2 },
  bead: { pic: 10, rise: 0.05, wind: 0, drag: 0.05, thin: 0.5 },
  // light of its own, added
  flame: { glow: 1, pic: 6, pics: 2, wander: 0.12, beat: 5, rise: 0.12, tear: 0.6, stand: 3, heat: 3.2, wind: 0.45, drag: 0.8 },
  ball: { glow: 1, pic: 8, pics: 2, wander: 0.15, beat: 2, rise: 0.01, tear: 0.6, spin: 0.6, heat: 5, wind: 0.3, drag: 3 },
  jet: { glow: 1, pic: 6, pics: 2, stretch: 0.02, rise: 0, tear: 0.3, heat: 5, wind: 0, drag: 0.1 },
  spark: { glow: 1, pic: 10, stretch: 0.022, hop: 0.42, rise: 0, wind: 0.05, drag: 0.1 },
  ember: { glow: 1, pic: 10, wander: 0.6, beat: 1.7, rise: 0.03, wind: 0.8, drag: 0.9 },
  dot: { glow: 1, pic: 10, rise: 0, wind: 0, drag: 0.05 },
  // seen only by how they bend what stands behind them (medium and high). pic: 1 a ring, 0 air that trembles; pics: how
  // much wider than high; colour and alpha: alpha is the shift in pixels on a picture 1080 high
  hot: { bend: 1, pic: 0, wander: 0.2, beat: 1.2, rise: 0.2, wind: 0.6, drag: 1.2 },
  ring: { bend: 1, pic: 1, rise: 0.02, wind: 0, drag: 1 },
  mirage: { bend: 1, pic: 0, pics: 6, stand: 2, rise: 0.35, wind: 0, drag: 1 },
  mote: { glow: 1, pic: 10, wander: 0.5, beat: 0.5, rise: 0.3, wind: 0.25, drag: 1 },
}
export const KINDS = Object.entries(K).map(([name, k], id) => ({ name, id, glow: 0, bend: 0, pics: 1, stretch: 0, hop: 0, wander: 0, beat: 1, rise: 0.05, tear: 0, spin: 0, heat: 0, stand: 0, thin: 0, wind: 0.5, drag: 1, ...k }))
for (const k of KINDS) k.puff = !k.glow && !k.bend && k.tear > 0 // cloudy, large on the screen
export const KIND = Object.fromEntries(KINDS.map((k) => [k.name, k]))

// three rows of four numbers for each kind
export function table() {
  const t = new Float32Array(KINDS.length * 12)
  KINDS.forEach((k, i) => t.set([k.pic, k.pics, k.stretch, k.hop, k.wander, k.beat, k.rise, k.tear, k.spin, k.heat, k.stand, k.thin], i * 12))
  return t
}
