import { addStrings, t } from '../ui/i18n.js'
import { applyPicks, baseId, decode } from './custom.js'

const BASE = {
  v: 1, kind: 'player', seed: 0, sex: 'm', height: 1.8, build: 0.35, skin: 0xe6a273, hair: 0x2e1c12, hairStyle: 'short',
  facial: 'none', hat: 'none', hatColor: 0xffffff, glasses: 'none', top: 'tee', topColor: 0xffffff, topColor2: 0xffffff, topColor3: 0xffffff,
  bottom: 'trousers', bottomColor: 0xf3ead8, shoeColor: 0xf7f7f5, belt: 0x3a2418, chain: false, watch: false, gloves: false, team: null,
}

const list = [
  ['marlo', 'Marlo Vance', 'Smooth talker in a pink jacket', 'Gladde prater in een roze jasje', {
    seed: 101, height: 1.82, build: 0.3, shoulders: 0.8, eyes: 0x4a2a14, skin: 0xe0a070, hair: 0x2a1a12, hairStyle: 'quiff', facial: 'stubble', glasses: 'wayfarer',
    top: 'suit', topColor: 0xff8fb8, topColor2: 0x18b8b4, bottomColor: 0xf7f2e6, belt: 0xf7f2e6, shoeColor: 0xe9dcc0, soleColor: 0x8a5a34, watch: true,
  }],
  ['valentina', 'Valentina Cruz', 'Owns every dance floor on the strip', 'Heerst op elke dansvloer aan de boulevard', {
    seed: 102, sex: 'f', height: 1.73, build: 0.2, skin: 0xd48d5c, hair: 0x2a130c, hairStyle: 'perm', eyes: 0x4a2a14, earrings: 'hoop', bangles: true, lips: 0xd01f4c,
    top: 'dress', topColor: 0xe0187a, topColor2: 0xffc93c, gloss: 0.32, skirt: 'mini', bottom: 'hotpants', bottomColor: 0xe0187a, belt: null, shoe: 'pump', shoeColor: 0xffc93c,
  }],
  ['dez', 'Dez Carter', 'Fastest feet south of the causeway', 'Snelste benen ten zuiden van de dam', {
    seed: 103, height: 1.88, build: 0.25, shoulders: 0.4, skin: 0x6f4027, hair: 0x14100e, hairStyle: 'flattop', eyes: 0x3a2010, chain: true,
    top: 'track', topColor: 0xe32636, topColor2: 0xffffff, topColor3: 0x15171e, stripes: true, emblem: 'number', number: '86', emblemColor: 0xffffff,
    bottomColor: 0xe32636, legStripe: 0xffffff, shoeColor: 0xffffff, soleColor: 0x15171e,
  }],
  ['jo', 'Jo Hendricks', 'If it has an engine, it is hers', 'Heeft het een motor, dan is hij van haar', {
    seed: 104, sex: 'f', height: 1.71, build: 0.4, shoulders: 0.5, skin: 0xb87344, hair: 0x2e1c12, hairStyle: 'bun', eyes: 0x5a3418, hat: 'bandana', hatColor: 0xe32f2f, tattoo: 'both', ink: 0x14303c, lips: 0xb0483c,
    top: 'overalls', topColor: 0x2f62b8, topColor2: 0xffd23e, sleeve: 'short', bottom: 'jeans', bottomColor: 0x2f62b8, belt: null, gloves: true, gloveColor: 0x8a5a34, shoe: 'boot', shoeColor: 0x7a4422,
  }],
  ['beto', 'Beto Salazar', 'Knows a man who knows a man', 'Kent iemand die iemand kent', {
    seed: 105, height: 1.74, build: 0.95, skin: 0xd48d5c, hair: 0xb9b4ac, hairStyle: 'short', facial: 'moustache', age: 1, hat: 'straw', hatColor: 0xf0d79a,
    top: 'hawaiian', topColor: 0x0fa3a8, topColor2: 0xfff2d0, topColor3: 0xffb52e, chain: true, bottom: 'shorts', bottomColor: 0xf3ead8, belt: null, sock: 'none', shoe: 'sandal', shoeColor: 0x7a4422, watch: true,
  }],
  ['skye', 'Skye Larsen', 'Aerobics at dawn, trouble by noon', 'Bij zonsopgang aerobics, voor de middag onrust', {
    seed: 106, sex: 'f', height: 1.7, build: 0.15, skin: 0xf3b48a, hair: 0xf0cf72, hairStyle: 'sidepony', hat: 'headband', hatColor: 0xff3d9a, earrings: 'stud', eyes: 0x3a86c8, lips: 0xff5f8f,
    top: 'leotard', topColor: 0x18d0c4, topColor2: 0xff3d9a, topColor3: 0xffe14d, gloss: 0.45, bottom: 'leggings', bottomColor: 0x7a3fe0, bottomGloss: 0.45, warmers: 0xff3d9a, belt: null, shoeColor: 0xffffff, soleColor: 0xff3d9a, bangles: true, metal: 0xffe14d,
  }],
  ['axel', 'Axel Stroud', 'Loud pipes, short temper', 'Luide uitlaten, kort lontje', {
    seed: 107, height: 1.9, build: 0.85, shoulders: 1.2, skin: 0xf0b088, hair: 0x9a4a1c, hairStyle: 'bald', facial: 'bigbeard', hat: 'bandana', hatColor: 0x15151a, glasses: 'aviator', lens: 0x30180c, tattoo: 'both', ink: 0x101828,
    top: 'vest', topColor: 0x17171c, topColor2: 0x8f8f98, gloss: 0.32, studs: true, emblem: 'wings', emblemColor: 0xf4f0e4, emblemColor2: 0xe0402a,
    bottom: 'jeans', bottomColor: 0x2c4470, belt: 0x0f0f12, gloves: true, shoe: 'boot', shoeColor: 0x18181c, chain: false,
  }],
  ['imani', 'Imani Brooks', 'Runs the room before she sits down', 'Heeft de leiding voor ze zit', {
    seed: 108, sex: 'f', height: 1.76, build: 0.25, shoulders: 1.6, skin: 0x5a3420, hair: 0x120d0b, hairStyle: 'crop', eyes: 0x3a2010, earrings: 'hoop', lips: 0xb01838, glasses: 'none',
    top: 'suit', topColor: 0xffd034, topColor2: 0x15151c, sleeve: 'long', skirt: 'pencil', skirtColor: 0xffd034, bottom: 'hotpants', bottomColor: 0xffd034, belt: 0x15151c, shoe: 'pump', shoeColor: 0x15151c, watch: false, chain: true,
  }],
  ['kai', 'Kai Nakoa', 'Only answers to the tide', 'Luistert alleen naar het getij', {
    seed: 109, height: 1.84, build: 0.3, shoulders: 1, skin: 0xb87344, hair: 0xc98a3c, brow: 0x5a3418, hairStyle: 'shag', chain: 'pendant', metal: 0xf4f0e4, tattoo: 'left', ink: 0x1c2c34,
    top: 'bare', topColor: 0xb87344, emblem: 'sun', emblemColor: 0x3a3634, emblemColor2: 0xb87344, bottom: 'shorts', bottomColor: 0xff6a2a, belt: 0xffffff, shoe: 'bare', shoeColor: 0xb87344, sock: 'none', watch: true,
  }],
  ['mei', 'Mei Tanaka', 'Midnight racer, never signals', 'Nachtracer, geeft nooit richting aan', {
    seed: 110, sex: 'f', height: 1.66, build: 0.1, skin: 0xf3bd94, hair: 0x100d14, hairStyle: 'bangs', glasses: 'none', earrings: 'stud', lips: 0xe0324c, eyes: 0x3a2414,
    top: 'jacket', topColor: 0x5a2bd6, topColor2: 0xffffff, topColor3: 0x15151c, gloss: 0.35, yoke: false, emblem: 'sun', emblemColor: 0xff5a3c, emblemColor2: 0x5a2bd6,
    skirt: 'flare', skirtColor: 0x15151c, bottom: 'leggings', bottomColor: 0x2a2433, belt: null, shoe: 'boot', shoeColor: 0xff4a5c,
  }],
  ['otis', 'Otis Bellamy', 'Played every club, forgot no face', 'Speelde in elke club, vergat geen gezicht', {
    seed: 111, height: 1.79, build: 0.45, skin: 0x512c1b, hair: 0xd6d2ca, hairStyle: 'short', facial: 'goatee', age: 1, hat: 'fedora', hatColor: 0x6a2bb8, hatBand: 0xffc93c, glasses: 'round', frame: 0xffc93c, lens: 0x2a1238,
    top: 'suit', topColor: 0x6a2bb8, topColor2: 0xffe9b8, sleeve: 'long', bottomColor: 0x3c1a70, belt: 0xffc93c, shoeColor: 0xf7f2e6, soleColor: 0x2a1a12, chain: true,
  }],
  ['gloria', 'Gloria Paz', 'Retired twice, bored both times', 'Twee keer met pensioen, twee keer verveeld', {
    seed: 112, sex: 'f', height: 1.64, build: 0.75, skin: 0xe0a070, hair: 0xf1eef4, brow: 0x8a8490, hairStyle: 'bouffant', age: 1, glasses: 'cat', frame: 0xff3d7f, lens: 0x3a1230, earrings: 'stud', lips: 0xe8486a,
    top: 'hawaiian', topColor: 0xff7a4a, topColor2: 0xffffff, topColor3: 0x18b07a, bottomColor: 0xa8e6df, belt: null, shoe: 'sandal', shoeColor: 0xffc93c, bangles: true,
  }],
]

const en = {}, nl = {}
for (const [id, , a, b] of list) { en[`char.${id}.tagline`] = a; nl[`char.${id}.tagline`] = b }
addStrings('en', en)
addStrings('nl', nl)

// Selectable characters, women and men alternating. `tagline` follows the current language.
export const CHARACTERS = list.map(([id, name, , , look]) => ({
  id, name,
  get tagline() { return t(`char.${id}.tagline`) },
  look: { ...BASE, ...look },
}))

// id: a character id, or the code of a customised character ('marlo~...', see custom.js)
export function characterLook(code) {
  const id = baseId(code), look = (CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0]).look
  return applyPicks(look, decode(code))
}
