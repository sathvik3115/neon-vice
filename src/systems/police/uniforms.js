// Clothes for people the wardrobe in looks.js does not know. NPC spawn messages carry only a kind and a seed, so
// guests dress these people themselves (redress).
import { Humanoid, randomLook } from '../../chars/Humanoid.js'
import { CHAR_SCALE } from '../../game/Scale.js'

const SUITS = {
  swat: { top: 'uniform', topColor: 0x1a1d24, topColor2: 0x0c0e12, topColor3: 0x5a6270, bottomColor: 0x16181e, belt: 0x0a0b0e, shoeColor: 0x0c0d10, hat: 'baseball', hatColor: 0x101216, glasses: 'aviator', gloves: true },
  soldier: { top: 'uniform', topColor: 0x55603a, topColor2: 0x343c22, topColor3: 0x8a8f5a, bottomColor: 0x4a5432, belt: 0x23281a, shoeColor: 0x1d1a14, hat: 'baseball', hatColor: 0x3f482a, glasses: 'none', gloves: true },
  agent: { top: 'suit', topColor: 0x23262f, topColor2: 0xf4f4f0, bottom: 'trousers', bottomColor: 0x23262f, hat: 'none', glasses: 'wayfarer', shoeColor: 0x101114, belt: 0x101114 },
  medic: { top: 'uniform', topColor: 0xf4f4f0, topColor2: 0xd8232a, topColor3: 0xd8232a, bottomColor: 0x2b4a78, belt: 0x15171e, shoeColor: 0x22242c, hat: 'none', glasses: 'none', gloves: true },
  firefighter: { top: 'uniform', topColor: 0xc79a2e, topColor2: 0xf2ee5a, topColor3: 0xe9e9ee, bottomColor: 0xb58a28, belt: 0x2b2417, shoeColor: 0x15130f, hat: 'baseball', hatColor: 0xc4161c, glasses: 'none', gloves: true },
}
export const DRESSED = Object.keys(SUITS)

export function uniform(kind, seed) {
  const s = SUITS[kind]
  if (!s) return randomLook(seed, kind)
  const look = { ...randomLook(seed, 'guard'), ...s, chain: false }
  if (look.facial === 'beard') look.facial = 'none'
  return look
}

// guest: this person arrived in the wrong clothes
export function redress(game, npc) {
  if (npc._dressed || !SUITS[npc.lookKind]) return
  npc._dressed = true
  const look = uniform(npc.lookKind, npc.seed), old = npc.vis, hit = {}
  const vis = new Humanoid({ ...look, height: (look.height ?? 1.8) * CHAR_SCALE })
  vis.setGround?.((x, z, y) => game.world.ground(x, z, y + 1.2, 3.5, hit)?.y ?? null)
  game.scene.add(vis.root)
  npc.look = look
  npc.vis = vis
  vis.snap()
  old.dispose()
}
