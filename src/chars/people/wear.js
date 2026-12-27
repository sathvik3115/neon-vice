// Who somebody is and what they have on. A look (presets.js, cast.js, looks.js, the shops) names colours and kinds of clothes; here that
// becomes something the models can wear: colours for the parts of their own clothes, garments over them, shorter sleeves, accessories.
import { suits } from './accessories.js'
import { OUTFITS, LOOKS, WORN } from './looks.js'
import { CHARACTERS } from '../presets.js'
import { castLook } from '../cast.js'
import { personOf, LOOSE_HAIR, SIMPLE, RETRO } from './who.js'

const hex = (n) => (typeof n === 'string' ? n : '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6))
// parts: 2 hair 3 top 4 what is under it 5 legs 6 shoes 7 scarf or gloves 8 hat. [colour, how much shading of the picture to keep, pattern, colour, colour, fabric]
const suit = (c, k = 0.9) => [c, k, 0, 0, 0, 'suit'], cotton = (c, k = 0.9) => [c, k, 0, 0, 0, 'cotton'], denim = (c, k = 0.8) => [c, k, 0, 0, 0, 'denim'], leather = (c, k = 0.9) => [c, k, 0, 0, 0, 'leather']

// own clothes of the roles; who plays them is in who.js
const PLAYERS = {
  101: { tuck: 0.026, tint: { 3: suit('#18b8b4'), 4: cotton('#f7f2e6'), 5: suit('#f7f2e6'), 6: leather('#8a5a34') }, over: [['jacket', ['#ff8fb8', 1], 'suit']], acc: ['shades'] },
  102: { tint: { 2: ['#2a130c', 0.9], 3: cotton('#e0187a'), 6: leather('#ffc93c') }, cut: { legs: 'skirt' }, over: [['mini', ['#e0187a', 1], 'cotton']], acc: [{ type: 'bighoops', metal: 'gold' }, { type: 'bangles', metal: 'gold', side: 'Right' }] },
  103: { tint: { 3: cotton('#e32636'), 4: cotton('#ffffff', 0.7), 5: cotton('#e32636'), 6: leather('#f7f7f5') }, acc: [{ type: 'snapback', color: '#15171e' }] },
  104: { tint: { 3: denim('#2f62b8', 0.9), 5: denim('#2f62b8') }, acc: [{ type: 'bandana', color: '#c42a2a' }, { type: 'hoops', metal: 'gold' }] },
  105: { tint: { 3: cotton('#f0ede4', 0.8), 5: ['#f3ead8', 0.12] }, cut: { legs: 'knee' }, over: [['shirt', ['#0fa3a8', 1, 'floral', '#fff2d0', '#ffb52e'], 'cotton']], acc: [{ type: 'fedora', color: '#f0d79a' }, { type: 'thickchain', metal: 'gold' }] },
  106: { tint: { 3: cotton('#18d0c4'), 5: cotton('#7a3fe0'), 6: leather('#ff3d9a') }, cut: { sleeves: 'none' }, acc: [{ type: 'headband', color: '#ff3d9a' }, 'studs'] },
  107: { tint: { 3: cotton('#6f6f78', 0.8), 5: denim('#2c4470'), 8: ['#15151a', 0.8] }, over: [['jacket', ['#17171c', 1], 'leather']], acc: ['aviators'] },
  108: { tint: { 3: leather('#15151c'), 5: ['#1b1b22', 0.3, 0, 0, 0, 'suit'] }, over: [['coat', ['#ffd034', 1], 'suit']], acc: [{ type: 'bighoops', metal: 'gold' }, { type: 'thickchain', metal: 'gold' }] },
  109: { tint: { 3: cotton('#1f8f9c', 0.8), 4: cotton('#fff4e0'), 5: cotton('#ff6a2a', 0.7) }, cut: { sleeves: 'short', legs: 'knee' }, acc: ['aviators', { type: 'pendant', metal: 'silver' }] },
  110: { tint: { 2: ['#15121a', 0.9], 3: ['#5a2bd6', 0.8], 5: leather('#15151c', 0.8) }, cut: { legs: 'skirt', tights: '#2a2433' }, acc: ['cateye'] },
  111: { tint: { 3: suit('#6a2bb8'), 4: cotton('#ffe9b8', 0.7), 5: suit('#3c1a70'), 6: leather('#f7f2e6') }, acc: [{ type: 'fedora', felt: true, color: '#6a2bb8' }, { type: 'round', metal: 'gold' }] },
  112: { tint: { 3: ['#ff7a4a', 0.8, 'floral', '#ffffff', '#18b07a'], 4: cotton('#ffffff'), 5: cotton('#a8e6df'), 7: ['#ffc93c', 0.8] }, acc: ['cateye', 'studs'] },
}
const CAST = {
  odette: { tint: { 3: cotton('#0f7a5a'), 4: cotton('#f7efd8'), 5: suit('#0f7a5a'), 7: ['#e8c25a', 0.8] }, over: [['coat', ['#0f7a5a', 1], 'suit']], acc: [{ type: 'hoops', metal: 'gold' }] },
  lionel: { tint: { 3: suit('#cfd6e6'), 4: cotton('#5b1f3a'), 5: suit('#cfd6e6'), 6: leather('#3a2018') }, acc: [{ type: 'round', metal: 'gold' }] },
  vane: { tint: { 3: suit('#6a1fb0'), 4: cotton('#15151c'), 5: suit('#f8f4ea'), 6: leather('#f8f4ea') }, over: [['coat', ['#f8f4ea', 1], 'suit']], acc: ['shades', { type: 'signet', metal: 'gold', side: 'Right', finger: 'Pinky' }] },
  huckaby: { tint: { 3: leather('#b08850'), 4: cotton('#f0e0b8'), 5: cotton('#6a4a34') }, acc: ['aviators'] },
  tess: { tint: { 3: cotton('#e8541e'), 5: cotton('#e8541e') }, acc: [{ type: 'headband', color: '#ff9f1c' }, 'studs'] },
  coco: { tint: { 2: ['#a8281c', 0.9], 3: ['#ff4fd0', 0.8] }, cut: { legs: 'skirt' }, over: [['mini', ['#1e2fe0', 1], 'leather']], acc: [] },
  ines: { tint: { 3: cotton('#f3ead8'), 5: denim('#e8dcc0') }, over: [['jacket', ['#a86a30', 1], 'leather']], acc: [{ type: 'cap', color: '#14487a' }, 'aviators'] },
  junior: { tint: { 3: cotton('#1f5fd8'), 4: cotton('#ffffff', 0.7), 5: cotton('#1f5fd8'), 6: leather('#ffffff') }, over: [['puffer', ['#ffc21f', 1], 'cotton']], acc: [{ type: 'snapback', color: '#ffc21f' }] },
  benny: { tint: { 3: ['#f3ead8', 0.8], 5: denim('#2c4d86'), 8: ['#1c2c54', 0.8] }, over: [['puffer', ['#7a2418', 1], 'cotton']], acc: [] },
  volk: { tint: { 3: cotton('#8a3ff0', 0.8), 5: ['#15151c', 0.12] }, over: [['coat', ['#15151c', 1], 'suit']], acc: [] },
}
const roleOf = (look) => (look.cast ? CAST[look.cast] : look.kind === 'player' ? PLAYERS[look.seed] : null)

// ---- from a look to clothes
const HAT = { baseball: 'cap', backwards: 'capback', visor: 'cap', bandana: 'bandana', headband: 'headband', beanie: 'beanie', beret: 'beanie', straw: 'fedora', fedora: 'fedora', cowboy: 'fedora' }
const EYES = { aviator: 'aviators', wayfarer: 'shades', round: 'round', cat: 'cateye', visor: 'sport', square: 'reading', reading: 'reading' }
const EARS = { stud: 'studs', hoop: 'hoops', drop: 'drops' }
const metal = (l) => ((l.metal ?? 0xffc93c) === 0xdfe4ec || l.metal === 0xf4f0e4 ? 'silver' : 'gold')
const FIELDS = ['hat', 'hatColor', 'glasses', 'chain', 'earrings', 'watch', 'bangles', 'mask']

function accessories(id, l) {
  const out = [], add = (type, o = {}) => { if (type && suits(type, id)) out.push({ type, ...o }) }
  if (l.hat && l.hat !== 'none') add(HAT[l.hat], { color: hex(l.hatColor ?? 0xffffff), felt: l.hat === 'fedora' })
  if (l.glasses && l.glasses !== 'none') add(suits(EYES[l.glasses], id) ? EYES[l.glasses] : 'shades')
  if (l.earrings) add(EARS[l.earrings], { metal: metal(l) })
  if (l.chain) add(l.chain === 'pendant' ? 'pendant' : l.chain === 'choker' ? 'choker' : 'thinchain', { metal: metal(l) })
  if (l.watch) add('metalwatch', { side: 'Left' })
  if (l.bangles) add('bangles', { metal: metal(l), side: 'Right' })
  if (l.mask) add('bandanamask')
  return out
}

// garments that were built (GARMENTS in tools/people/build.mjs)
export const HAS = { '04': 'coat puffer', '09': 'coat puffer', 11: 'coat jacket shirt', 13: 'coat jacket shirt', 15: 'jacket puffer shirt', '06': 'coat midi mini', '07': 'jacket maxi midi mini shirt', '08': 'coat jacket midi mini shirt', 14: 'midi mini', 17: 'coat maxi midi mini shirt' }
const has = (id, garment) => (HAS[id] || '').split(' ').includes(garment)
const JACKET = { '04': 'leather', '09': 'suit', 14: 'fur', 15: 'cotton', '06': 'knit', 17: 'leather' } // whose own top is a jacket already
const f3 = (l) => hex(l.topColor3 ?? l.topColor2 ?? 0xffffff)
// the ten with one weight: colours and patterns on their own clothes
const LONG = new Set(['01', '02', '03', '05', '16'])
function plain(id, l) {
  if (id > '16' || id === '16') return { tint: {}, cut: {}, over: [], acc: [] } // uniforms and camouflage stay as they are
  const tint = {}, cut = {}, c = hex(l.topColor ?? 0xffffff), c2 = hex(l.topColor2 ?? 0xffffff), top = l.top
  tint[3] = top === 'hawaiian' ? [c, 0.7, 'floral', c2, f3(l)] : top === 'suit' ? suit(c) : [c, 0.85]
  tint[4] = [top === 'suit' || id === '03' ? c2 : '#f3efe6', 0.8]
  tint[5] = [hex(l.bottomColor ?? 0x2f3a56), 0.85]
  if (LONG.has(id) && l.bottom === 'shorts') cut.legs = 'knee'
  if ((id === '01' || id === '02') && (top === 'tee' || top === 'hawaiian' || top === 'tank')) cut.sleeves = 'short'
  return { tint, cut, over: [], acc: [] }
}
export function wearFrom(id, l) {
  if (RETRO(id)) return { tint: {}, cut: {}, over: [], acc: [] }
  if (SIMPLE.has(id)) return plain(id, l)
  const c = hex(l.topColor ?? 0xffffff), c2 = hex(l.topColor2 ?? 0xffffff), tint = {}, cut = {}, over = [], top = l.top
  if (l.hair !== undefined && LOOSE_HAIR.has(id) && ((l.hair >> 8) & 255) < 100) tint[2] = [hex(l.hair), 0.9] // blondes keep their own
  tint[3] = [c, 0.85]; tint[4] = [c2, 0.85]
  if (top === 'suit') { if (!has(id, 'jacket')) { tint[3] = suit(c) } else { tint[3] = cotton(c2, 0.8); over.push(['jacket', [c, 1], 'suit']) } }
  else if (top === 'jacket' || top === 'track') { if (JACKET[id]) tint[3] = [c, 0.85, 0, 0, 0, top === 'track' ? 'cotton' : 'leather']; else { tint[3] = cotton(c2, 0.8); over.push(['jacket', [c, 1], top === 'track' ? 'cotton' : 'leather']) } }
  else if (top === 'hawaiian' && JACKET[id] && id !== '15' && id !== '17') { tint[3] = [c, 0.7, 'floral', c2, f3(l), 'cotton']; cut.sleeves = 'short' }
  else if (top === 'hawaiian') { tint[3] = cotton('#f3efe6', 0.8); cut.sleeves = 'short'; over.push(['shirt', [c, 1, 'floral', c2, f3(l)], 'cotton']) }
  else {
    tint[3] = cotton(c, 0.85)
    if (top === 'shirt') tint[3] = [c, 0.9, 0, 0, 0, 'cotton']
    if (top === 'tee' || top === 'uniform' || l.sleeve === 'short') cut.sleeves = 'short'
    if (top === 'tank' || top === 'vest' || top === 'dress' || top === 'leotard' || top === 'sport' || top === 'bare') cut.sleeves = 'none'
    if (top === 'bare') tint[3] = cotton('#f7f4ec', 0.85)
  }
  const b = l.bottom, bc = hex(l.bottomColor ?? 0x2f3a56)
  tint[5] = b === 'jeans' ? denim(bc) : cotton(bc, 0.8)
  if (b === 'shorts') cut.legs = 'knee'
  if (b === 'hotpants') cut.legs = 'hot'
  const women = !JACKET[id] ? ['07', '08'].includes(id) : ['06', '14', '17'].includes(id)
  if (women && (l.skirt || top === 'dress')) {
    const s = l.skirt === 'pencil' ? 'midi' : l.skirt === 'long' ? 'maxi' : 'mini'
    delete tint[5]; cut.legs = 'skirt'
    over.unshift([s, [hex(top === 'dress' ? l.topColor : l.skirtColor ?? l.bottomColor), 1], 'cotton'])
    if (over.length > 1) over.length = 1 // one garment at a time
  }
  if (l.shoeColor !== undefined && l.shoe !== 'bare') tint[6] = [hex(l.shoeColor), 0.85]
  if (id === '15' && l.hat === 'beanie') tint[8] = [hex(l.hatColor), 0.8]
  return { tint, cut, over: over.filter((o) => has(id, o[0])), acc: accessories(id, l) }
}

const CLOTHES = ['top', 'topColor', 'topColor2', 'bottom', 'bottomColor', 'skirt'], born = new Map()
const key = (l, F) => F.map((k) => l[k] ?? '').join()
const bornOf = (look) => { const k = look.cast || look.seed; if (!born.has(k)) born.set(k, look.cast ? castLook(k) : CHARACTERS.find((c) => c.look.seed === k)?.look); return born.get(k) }
// an outfit of the library: 0 to 2 the first three, then the ones with garments
function ready(id, n) {
  if (n < 3) return { tint: { ...OUTFITS[id][n] }, cut: {}, over: [], acc: WORN[id][n] }
  const o = LOOKS[id][(n - 3) % LOOKS[id].length]
  return { cut: {}, over: [], ...o, tint: { ...o.tint } }
}
// the piece that catches the eye in another colour
function recolour(w, c) {
  if (w.over.length) w.over = w.over.map(([n, , f], i) => (i ? w.over[i] : [n, [c, 1], f]))
  else { const t = w.tint[3] || []; w.tint = { ...w.tint, 3: [c, t[1] ?? 0.85, 0, 0, 0, t[5]] } }
}

// what to put on: a role's own clothes while the look still has them, otherwise what the look says
// Light trousers over the picture of worn blue jeans: at full strength their fading and stitching look like dirt.
const light = (c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255 }
export function wearOf(look) {
  const w = worn(look), t = w.tint?.[5]
  if (!t || typeof t[0] !== 'string' || light(t[0]) < 0.6 || t[1] <= 0.35) return w
  return { ...w, tint: { ...w.tint, 5: [t[0], 0.35, ...t.slice(2)] } }
}
function worn(look) {
  const id = personOf(look), n = /^o[1-6]$/.test(look.outfit || '') ? +look.outfit[1] - 1 : -1, own = roleOf(look), was = own && bornOf(look)
  if (!was) return look.wear || wearFrom(id, look)
  const same = key(was, CLOTHES) === key(look, CLOTHES), w = same && n >= 0 ? ready(id, n) : same ? { cut: {}, over: [], ...own } : wearFrom(id, look)
  if (same && look.clothColour !== undefined) recolour(w, hex(look.clothColour))
  if (key(was, FIELDS) !== key(look, FIELDS)) w.acc = accessories(id, look)
  else if (!(same && n >= 0)) w.acc = own.acc
  if (was.eyes !== look.eyes && look.eyes !== undefined) w.eyes = hex(look.eyes)
  if (was.hair !== look.hair && LOOSE_HAIR.has(id)) w.tint = { ...w.tint, 2: [hex(look.hair), 0.9] }
  return w
}
