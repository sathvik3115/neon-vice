// Clothes for the player: complete outfits, a few hats and glasses. Body, face and hair stay those of the character.
import { Humanoid } from '../../chars/Humanoid.js'
import { CHARACTERS, characterLook } from '../../chars/presets.js'
import { applyPicks, baseId, decode, slot } from '../../chars/custom.js'
import { CHAR_SCALE } from '../../game/Scale.js'
import { TEAM_COLOR } from '../../game/Actor.js'

const BODY = ['v', 'kind', 'seed', 'sex', 'height', 'build', 'shoulders', 'skin', 'hair', 'hairStyle', 'brow', 'eyes', 'facial', 'age', 'tattoo', 'ink', 'lips', 'earrings', 'metal', 'watch', 'team', 'face', 'nose', 'mask', 'tattooStyle', 'tattooBody', 'tattooNeck', 'tattooLeg', 'kept']
const PLAIN = { hat: 'none', hatColor: 0xffffff, glasses: 'none', topColor2: 0xffffff, topColor3: 0xffffff, bottom: 'trousers', bottomColor: 0xf3ead8, shoeColor: 0xf7f7f5, belt: 0x3a2418, chain: false, gloves: false }

// colours: [name, topColor, topColor2, topColor3, bottomColor]
export const OUTFITS = [
  { id: 'street', price: 45, look: { top: 'tee', bottom: 'jeans' }, colours: [['white', 0xf7f7f5, 0xffffff, 0xffffff, 0x3f6db3], ['black', 0x1a1b20, 0xff3d7f, 0xffffff, 0x2c4d86], ['teal', 0x12b5b0, 0xffffff, 0xffffff, 0x7fa8d8], ['pink', 0xff8fb8, 0xffffff, 0xffffff, 0x3f6db3], ['yellow', 0xffc21f, 0xffffff, 0xffffff, 0x2c4d86]] },
  { id: 'beach', price: 60, look: { top: 'tank', bottom: 'shorts', belt: null, shoe: 'sandal', shoeColor: 0x7a4422, sock: 'none' }, colours: [['orange', 0xff7a2f, 0xffffff, 0xffffff, 0xf3ead8], ['blue', 0x1f8fff, 0xffffff, 0xffffff, 0xffc21f], ['pink', 0xff3d7f, 0xffffff, 0xffffff, 0x8fe3d8], ['white', 0xf7f7f5, 0xffffff, 0xffffff, 0xe8344a]] },
  { id: 'tropic', price: 95, look: { top: 'hawaiian', bottom: 'shorts', belt: null, shoe: 'sandal', shoeColor: 0x7a4422, sock: 'none' }, colours: [['teal', 0x0fa3a8, 0xfff2d0, 0xffb52e, 0xf3ead8], ['pink', 0xff4f86, 0xffffff, 0xffd23e, 0xf7f2e6], ['blue', 0x2456c9, 0xff8f6b, 0xffe08a, 0xf3ead8], ['purple', 0x6a3fd0, 0xff9ad5, 0xffe27a, 0x2f3a56], ['red', 0xe8344a, 0xfff0d0, 0xffc83a, 0xf3ead8]] },
  // f: what differs on a female body
  { id: 'swim', price: 40, look: { top: 'bare', bottom: 'shorts', belt: 0xf7f7f5, shoe: 'bare', sock: 'none' }, f: { top: 'sport', bottom: 'hotpants' }, colours: [['orange', 0xff7a2f, 0xffffff, 0xffffff, 0xff7a2f], ['teal', 0x12b5b0, 0xffffff, 0xffffff, 0x12b5b0], ['pink', 0xff3d7f, 0xffffff, 0xffffff, 0xff3d7f], ['black', 0x1a1b20, 0xffffff, 0xffffff, 0x1a1b20]] },
  { id: 'track', price: 130, look: { top: 'track', stripes: true, legStripe: 0xffffff, belt: null, soleColor: 0x15171e }, colours: [['red', 0xe32636, 0xffffff, 0x15171e, 0xe32636], ['blue', 0x1d4fd0, 0xffffff, 0x15171e, 0x1d4fd0], ['green', 0x128a4e, 0xffe14d, 0x15171e, 0x128a4e], ['black', 0x1a1b20, 0xffffff, 0xff3d7f, 0x1a1b20]] },
  { id: 'work', price: 80, look: { top: 'overalls', sleeve: 'short', bottom: 'jeans', belt: null, shoe: 'boot', shoeColor: 0x7a4422 }, colours: [['blue', 0x2f62b8, 0xffffff, 0xffffff, 0x2f62b8], ['orange', 0xd96a1e, 0x22242c, 0xffffff, 0xd96a1e], ['green', 0x4f6b3a, 0xf3ead8, 0xffffff, 0x4f6b3a]] },
  { id: 'jacket', price: 220, look: { top: 'jacket', gloss: 0.4, bottom: 'jeans', shoe: 'boot', shoeColor: 0x22242c }, colours: [['purple', 0x5a2bd6, 0xffffff, 0x15151c, 0x2c4d86], ['red', 0xd81f3a, 0xfaf6ea, 0x2b2f3a, 0x2c4d86], ['black', 0x17171c, 0x8f8f98, 0x2b2f3a, 0x3f6db3], ['white', 0xf4f1ea, 0xff3d7f, 0x2b2f3a, 0xf3ead8]] },
  { id: 'office', price: 180, look: { top: 'shirt', shoeColor: 0x6b3b22, soleColor: 0x2a1a12 }, colours: [['white', 0xf7f7f5, 0x1f8fff, 0xffffff, 0x2f3a56], ['blue', 0x9fd0ff, 0xe8344a, 0xffffff, 0x4a4f5c], ['pink', 0xffb3cf, 0x5a2bd6, 0xffffff, 0xcdb48c]] },
  { id: 'suit', price: 480, look: { top: 'suit', sleeve: 'long', shoeColor: 0x2a1a12, soleColor: 0x1a100a }, colours: [['pink', 0xff8fb8, 0x18b8b4, 0xffffff, 0xf7f2e6], ['white', 0xf6f1e6, 0xff3d7f, 0xffffff, 0xf6f1e6], ['teal', 0x5fd0c8, 0xf7f7f5, 0xffffff, 0x5fd0c8], ['black', 0x1b1c22, 0xf7f7f5, 0xffffff, 0x1b1c22], ['blue', 0x7f9fe0, 0xfff0a0, 0xffffff, 0x7f9fe0]] },
  { id: 'gala', price: 1500, look: { top: 'suit', sleeve: 'long', gloss: 0.3, chain: true, metal: 0xffc93c, shoeColor: 0xf7f2e6, soleColor: 0x8a5a34 }, colours: [['gold', 0xe8b93a, 0x15151c, 0xffffff, 0x15151c], ['purple', 0x6a2bb8, 0xffe9b8, 0xffffff, 0x3c1a70], ['silver', 0xc9ccd6, 0x15151c, 0xffffff, 0xc9ccd6]] },
]
export const HATS = [
  { id: 'none', price: 0, look: { hat: 'none' } }, { id: 'baseball', price: 25, look: { hat: 'baseball', hatColor: 0xe8344a } }, { id: 'visor', price: 20, look: { hat: 'visor', hatColor: 0x12b5b0 } },
  { id: 'bandana', price: 15, look: { hat: 'bandana', hatColor: 0xe32f2f } }, { id: 'headband', price: 12, look: { hat: 'headband', hatColor: 0xff3d9a } }, { id: 'straw', price: 40, look: { hat: 'straw', hatColor: 0xf0d79a } },
  { id: 'fedora', price: 90, look: { hat: 'fedora', hatColor: 0xf3ead8, hatBand: 0x15151c } },
  { id: 'backwards', price: 25, look: { hat: 'backwards', hatColor: 0x2456c9 } }, { id: 'beanie', price: 18, look: { hat: 'beanie', hatColor: 0x1a1b20 } },
  { id: 'beret', price: 30, look: { hat: 'beret', hatColor: 0xe8344a } }, { id: 'cowboy', price: 110, look: { hat: 'cowboy', hatColor: 0xcdb48c } },
]
// index into this list: wear.k
export const HAT_COLOURS = slot('hatColour').options.map((o) => [o.id, o.look.hatColor])
export const GLASSES = [
  { id: 'none', price: 0, look: { glasses: 'none' } }, { id: 'aviator', price: 60, look: { glasses: 'aviator' } }, { id: 'wayfarer', price: 45, look: { glasses: 'wayfarer' } },
  { id: 'round', price: 35, look: { glasses: 'round' } }, { id: 'cat', price: 40, look: { glasses: 'cat', frame: 0xff3d7f, lens: 0x3a1230 } },
  { id: 'visor', price: 55, look: { glasses: 'visor' } }, { id: 'square', price: 38, look: { glasses: 'square' } }, { id: 'reading', price: 22, look: { glasses: 'reading' } },
]
const by = (l, id) => l.find((o) => o.id === id)

// wear: { o: outfit id or null for the character's own clothes, c: colour index, h: hat id, k: hat colour index or null, g: glasses id }; anything unknown is ignored
export function clean(w) {
  const o = by(OUTFITS, w?.o)
  return { o: o ? o.id : null, c: o && Number.isInteger(w.c) && o.colours[w.c] ? w.c : 0, h: by(HATS, w?.h)?.id || null, k: Number.isInteger(w?.k) && HAT_COLOURS[w.k] ? w.k : null, g: by(GLASSES, w?.g)?.id || null }
}

export function lookFor(base, wear) {
  const w = clean(wear), o = by(OUTFITS, w.o)
  let look = { ...base }
  if (o) {
    look = {}
    for (const k of BODY) if (base[k] !== undefined) look[k] = base[k]
    const [, topColor, topColor2, topColor3, bottomColor] = o.colours[w.c]
    look = { ...PLAIN, ...look, hat: base.hat, hatColor: base.hatColor, hatBand: base.hatBand, glasses: base.glasses, frame: base.frame, lens: base.lens, ...o.look, ...(base.sex === 'f' ? o.f : null), topColor, topColor2, topColor3, bottomColor }
    if (look.top === 'bare') look.topColor = base.skin
    if (look.shoe === 'bare') look.shoeColor = base.skin
    // jewellery somebody chose stays on
    if (base.kept?.includes('neck')) { look.chain = base.chain; look.metal = base.metal }
    if (base.kept?.includes('wrists')) look.bangles = base.bangles
  }
  if (w.h) Object.assign(look, { hatBand: undefined }, by(HATS, w.h).look, w.k !== null && w.h !== 'none' ? { hatColor: HAT_COLOURS[w.k][1] } : null)
  if (w.g) Object.assign(look, { frame: undefined, lens: undefined }, by(GLASSES, w.g).look)
  for (const k in look) if (look[k] === undefined) delete look[k]
  return look
}

// the character's own look with the changes of the code on it; somebody without a character keeps the look they arrived with
export function baseLook(actor, code) {
  if (actor._own && actor._code === code) return actor._own
  actor._born ||= actor.look
  actor._code = code
  return actor._own = CHARACTERS.some((c) => c.id === baseId(code)) ? characterLook(code) : applyPicks(actor._born, decode(code))
}
export const cleanCode = (c) => (typeof c === 'string' && /^[a-z]{0,9}(~[\w-]{14})?$/.test(c) ? c : null)

// a new body in the same place
export function dress(game, actor, look) {
  const old = actor.vis, hit = {}
  const vis = new Humanoid({ ...look, team: null, height: (look.height ?? 1.8) * CHAR_SCALE })
  vis.setGround?.(actor === game.player ? (x, z, y) => game.local.mover._floor(x, z, y) : (x, z, y) => game.world.ground(x, z, y + 1.2, 3.5, hit)?.y ?? null)
  game.scene.add(vis.root)
  vis.root.position.copy(old.root.position); vis.root.quaternion.copy(old.root.quaternion); vis.root.visible = old.root.visible
  if (actor.team) vis.setTeamColor(TEAM_COLOR[actor.team])
  actor.look = look; actor.vis = vis
  vis.snap()
  old.dispose()
}
