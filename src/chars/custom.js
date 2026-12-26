// What a player can change about a character. Every choice is a slot with a fixed list of options; the choices travel as a short code
// behind the character id ('marlo~Ab3...', 24 characters at most, the limit of the room protocol), so saves, rooms and rosters need
// nothing extra. A model pack can replace the drawing later: it reads slots(look code) and never needs the geometry behind it.
//
// Rules for the lists: add options at the end, never reorder or remove, and stay under the slot's `room`. Otherwise old codes change meaning.
import { personOf, LOOSE_HAIR } from './people/who.js'

const opt = (id, look) => ({ id, look })
const plain = (key, ids) => ids.map((v) => opt(String(v), { [key]: v }))
const bare = (key, ids) => plain(key, ids).map((o) => { if (o.id === 'none') o.look[key] = undefined; return o })
const tint = (key, list) => list.map(([id, hex]) => opt(id, { [key]: hex }))
const steps = (key, from, step, n) => Array.from({ length: n }, (_, i) => { const v = +(from + i * step).toFixed(3); return opt(String(v), { [key]: v }) })

export const HAIR_COLOURS = [['black', 0x14100e], ['darkbrown', 0x2e1c12], ['brown', 0x4d2c17], ['chestnut', 0x7a4a22], ['copper', 0xa8481c], ['red', 0x8c2f16], ['honey', 0xb9803a], ['blonde', 0xe3bd6b], ['platinum', 0xf0e6c8], ['grey', 0xa9a59e], ['white', 0xf1eef4], ['pink', 0xff4fa0], ['teal', 0x18b8b4], ['blue', 0x2f6bff], ['purple', 0x7a3fe0], ['green', 0x3fae4a]]
const CLOTH = [['red', 0xe8344a], ['pink', 0xff3d9a], ['orange', 0xff7a2f], ['yellow', 0xffc21f], ['teal', 0x12b5b0], ['blue', 0x2456c9], ['purple', 0x7a4dff], ['black', 0x1a1b20], ['white', 0xf7f7f5], ['sand', 0xcdb48c]]

// New slots go in front of the others: they are the highest digits of the number, and those are zero in every code made before.
// group: where the slot is offered. body: only before a game. room: how many options may ever be in it.
export const SLOTS = [
  { id: 'clothColour', group: 'body', room: 11, swatch: true, options: tint('clothColour', CLOTH) },
  { id: 'outfit', group: 'body', room: 8, options: plain('outfit', ['o1', 'o2', 'o3', 'o4', 'o5', 'o6']) },
  { id: 'skin', group: 'body', room: 11, swatch: true, options: tint('skin', [['s1', 0xf6c9a8], ['s2', 0xf3b48a], ['s3', 0xe6a273], ['s4', 0xd48d5c], ['s5', 0xb87344], ['s6', 0x935733], ['s7', 0x6f4027], ['s8', 0x5a3420], ['s9', 0x402417]]) },
  { id: 'height', group: 'body', room: 11, range: 'cm', options: steps('height', 1.6, 0.04, 10) },
  { id: 'build', group: 'body', room: 11, range: 'pct', options: steps('build', 0, 0.125, 9) },
  { id: 'shoulders', group: 'body', room: 5, options: [opt('narrow', { shoulders: -0.6 }), opt('normal', { shoulders: 0.2 }), opt('broad', { shoulders: 1 }), opt('wide', { shoulders: 1.8 })] },
  { id: 'face', group: 'face', room: 8, options: plain('face', ['oval', 'round', 'square', 'long', 'heart', 'chiselled']) },
  { id: 'nose', group: 'face', room: 5, options: plain('nose', ['small', 'straight', 'wide', 'strong']) },
  { id: 'eyes', group: 'face', room: 9, swatch: true, options: tint('eyes', [['brown', 0x5a3418], ['dark', 0x2a170c], ['hazel', 0x7a6a2a], ['green', 0x3f8a4a], ['blue', 0x3a86c8], ['grey', 0x8aa0b0], ['violet', 0x7a4dc8]]) },
  { id: 'age', group: 'face', room: 3, options: [opt('young', { age: undefined }), opt('lined', { age: 1 })] },
  { id: 'lips', group: 'face', room: 9, swatch: true, options: [opt('bare', { lips: null }), ...tint('lips', [['red', 0xd01f3c], ['rose', 0xe8687a], ['pink', 0xff4f9a], ['plum', 0x7a1f4a], ['coral', 0xff7a5a], ['black', 0x1c1218]])] },
  { id: 'hair', group: 'hair', shop: 'barber', room: 36, price: 35, options: plain('hairStyle', ['bald', 'buzz', 'crop', 'short', 'sidepart', 'slick', 'quiff', 'flattop', 'undercut', 'bowl', 'curtains', 'mullet', 'shag', 'mohawk', 'topknot', 'afro', 'cornrows', 'dreads', 'bob', 'bangs', 'long', 'perm', 'bouffant', 'ponytail', 'sidepony', 'pigtails', 'braid', 'bun']) },
  { id: 'hairColour', group: 'hair', shop: 'barber', room: 18, price: 25, swatch: true, options: tint('hair', HAIR_COLOURS).map((o) => { o.look.brow = undefined; return o }) },
  { id: 'beard', group: 'hair', shop: 'barber', room: 15, price: 20, options: plain('facial', ['none', 'stubble', 'pencil', 'moustache', 'handlebar', 'soulpatch', 'goatee', 'vandyke', 'chinstrap', 'chops', 'beard', 'bigbeard']) },
  { id: 'glasses', group: 'extras', shop: 'clothes', room: 11, options: plain('glasses', ['none', 'aviator', 'wayfarer', 'round', 'cat', 'visor', 'square', 'reading']).map((o) => { o.look.frame = o.look.lens = undefined; return o }) },
  { id: 'hat', group: 'extras', shop: 'clothes', room: 13, options: plain('hat', ['none', 'baseball', 'backwards', 'visor', 'bandana', 'headband', 'beanie', 'beret', 'straw', 'fedora', 'cowboy']) },
  { id: 'hatColour', group: 'extras', shop: 'clothes', room: 11, swatch: true, options: tint('hatColor', CLOTH).map((o) => { o.look.hatBand = undefined; return o }) },
  { id: 'mask', group: 'extras', shop: 'clothes', room: 4, price: 30, options: bare('mask', ['none', 'bandana', 'balaclava']) },
  { id: 'ears', group: 'extras', shop: 'clothes', room: 5, price: 40, options: bare('earrings', ['none', 'stud', 'hoop', 'drop']) },
  { id: 'neck', group: 'extras', shop: 'clothes', room: 5, price: 80, options: [opt('none', { chain: false }), opt('chain', { chain: true }), opt('pendant', { chain: 'pendant' }), opt('choker', { chain: 'choker' })] },
  { id: 'wrists', group: 'extras', shop: 'clothes', room: 5, price: 60, options: [opt('none', { watch: false, bangles: false }), opt('watch', { watch: true, bangles: false }), opt('bangles', { watch: false, bangles: true }), opt('both', { watch: true, bangles: true })] },
  { id: 'metal', group: 'extras', shop: 'clothes', room: 4, price: 25, swatch: true, options: tint('metal', [['gold', 0xffc93c], ['silver', 0xdfe4ec], ['rose', 0xf0a080]]) },
  { id: 'inkArms', group: 'ink', shop: 'tattoo', room: 5, price: 180, options: bare('tattoo', ['none', 'left', 'right', 'both']) },
  { id: 'inkStyle', group: 'ink', shop: 'tattoo', room: 6, price: 60, options: plain('tattooStyle', ['bands', 'waves', 'flames', 'sleeve']) },
  { id: 'inkBody', group: 'ink', shop: 'tattoo', room: 9, price: 260, options: bare('tattooBody', ['none', 'chestSun', 'collar', 'backWings', 'backPalm', 'backSun', 'full']) },
  { id: 'inkNeck', group: 'ink', shop: 'tattoo', room: 5, price: 120, options: bare('tattooNeck', ['none', 'star', 'bars', 'cheek']) },
  { id: 'inkLegs', group: 'ink', shop: 'tattoo', room: 5, price: 140, options: bare('tattooLeg', ['none', 'left', 'right', 'both']) },
  { id: 'inkColour', group: 'ink', shop: 'tattoo', room: 5, price: 40, swatch: true, options: tint('ink', [['black', 0x14181c], ['blue', 0x1c3c6c], ['red', 0x9a2028], ['green', 0x1c5a40]]) },
]
export const GROUPS = ['body', 'face', 'hair', 'extras', 'ink']
// Can this look show a choice in that slot? The modelled people have a face, hair and skin of their own; the generated body has no outfits.
const MODEL = new Set(['clothColour', 'outfit', 'height', 'eyes', 'glasses', 'hat', 'hatColour', 'ears', 'neck', 'wrists', 'metal'])
export function shows(look, id) {
  const p = personOf(look)
  if (!p) return id !== 'clothColour' && id !== 'outfit'
  return id === 'hairColour' ? LOOSE_HAIR.has(p) : id === 'mask' ? !['06', '07', '08', '14'].includes(p) : MODEL.has(id)
}
const BY = new Map(SLOTS.map((s) => [s.id, s]))
export const slot = (id) => BY.get(id)

const MARK = '~', AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', LEN = 14

export const baseId = (code) => String(code ?? '').split(MARK)[0]

// picks: { slot id: option id }. A slot that is missing keeps what the character already has.
export function encode(id, picks) {
  let n = 0n, any = false
  for (const s of SLOTS) {
    const i = s.options.findIndex((o) => o.id === picks?.[s.id]) + 1
    if (i) any = true
    n = n * BigInt(s.room) + BigInt(i)
  }
  if (!any) return baseId(id)
  let out = ''
  for (let k = 0; k < LEN; k++) { out = AB[Number(n & 63n)] + out; n >>= 6n }
  return baseId(id) + MARK + out
}

// Anything that is not a valid code reads as "nothing changed": codes also arrive from other players.
export function decode(code) {
  const [, tail] = String(code ?? '').split(MARK), picks = {}
  if (!tail || tail.length !== LEN) return picks
  let n = 0n
  for (const c of tail) { const i = AB.indexOf(c); if (i < 0) return {}; n = (n << 6n) | BigInt(i) }
  for (let k = SLOTS.length - 1; k >= 0; k--) {
    const s = SLOTS[k], room = BigInt(s.room), i = Number(n % room)
    n /= room
    if (i && s.options[i - 1]) picks[s.id] = s.options[i - 1].id
  }
  return n ? {} : picks
}

export const withPick = (code, id, option) => {
  const picks = decode(code)
  if (option == null) delete picks[id]; else picks[id] = option
  return encode(code, picks)
}

// The look of a character with somebody's choices on it
export function applyPicks(look, picks) {
  const out = { ...look }
  let any = false
  for (const s of SLOTS) {
    const o = s.options.find((q) => q.id === picks[s.id])
    if (!o) continue
    any = true
    Object.assign(out, o.look)
  }
  if (!any) return out
  if (picks.skin) for (const k of ['topColor', 'shoeColor', 'emblemColor2']) if (look[k] === look.skin) out[k] = out.skin // bare chest and feet
  if (picks.inkBody && look.top === 'bare') delete out.emblem // a drawing on bare skin is a tattoo too
  if (picks.hairColour && out.age && !picks.age) delete out.age
  if (picks.hat && !picks.hatColour && look.hat === 'none') out.hatColor = 0xe8344a
  out.kept = ['neck', 'wrists'].filter((k) => picks[k]).join() || undefined // jewellery that stays on with other clothes
  for (const k in out) if (out[k] === undefined) delete out[k]
  return out
}

const RESET = new Set(['frame', 'lens', 'brow', 'hatBand'])
// What a look has in a slot, chosen or not: the option id, or null when the character's own is not on the list
export function current(look, picks, id) {
  if (picks[id]) return picks[id]
  const s = BY.get(id)
  const o = s.options.find((q) => Object.entries(q.look).every(([k, v]) => (v === undefined ? RESET.has(k) || look[k] == null : (look[k] ?? (v === false || v === 'none' ? v : null)) === v)))
  if (o) return o.id
  if (!s.range) return null
  const key = Object.keys(s.options[0].look)[0], v = look[key]
  return s.options.reduce((a, b) => (Math.abs(b.look[key] - v) < Math.abs(a.look[key] - v) ? b : a)).id
}

let bits = 1n
for (const s of SLOTS) { if (s.options.length >= s.room) throw new Error('slot too full: ' + s.id); bits *= BigInt(s.room) }
if (bits > 1n << BigInt(6 * LEN)) throw new Error('character code too long')
