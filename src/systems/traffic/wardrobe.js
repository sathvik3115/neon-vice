// Drivers, passengers and customers wear one of these outfits. Building a body takes milliseconds and is remembered for
// as long as somebody has it on, so one dummy per outfit keeps them all at hand. Kind and seed are fixed: guests, who
// build people from those two values, find them ready as well.
import { Humanoid, randomLook } from '../../chars/Humanoid.js'
import { ARCHETYPES, dress } from '../peds/archetypes.js'
import { CHAR_SCALE } from '../../game/Scale.js'

const OUTFITS = [
  ['local', 11], ['office', 12], ['shopper', 13], ['tourist', 14], ['labourer', 15], ['pensioner', 16], ['clubber', 17], ['local', 18], ['office', 19], ['local', 20], ['shopper', 21], ['tourist', 22],
  ['cop', 31], ['cop', 32], ['gang_a', 41], ['gang_b', 42],
]
const CIVIL = OUTFITS.filter(([k]) => ARCHETYPES[k]), dummies = []
let building = null

export function buildWardrobe() {
  return building ??= (async () => {
    for (const [kind, seed] of OUTFITS) {
      const look = ARCHETYPES[kind] ? dress(kind, seed) : randomLook(seed, kind)
      const h = new Humanoid({ ...look, height: (look.height ?? 1.8) * CHAR_SCALE })
      h.setLOD(1)
      dummies.push(h)
      await new Promise(r => setTimeout(r, 25))
    }
  })()
}

// options for npcs.spawn
export function outfit(kind = null, rng = Math.random) {
  const l = kind ? OUTFITS.filter(o => o[0] === kind) : CIVIL, [lookKind, seed] = l[Math.floor(rng() * l.length)] || OUTFITS[0]
  return { lookKind, seed }
}
