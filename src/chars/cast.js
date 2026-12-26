// The people of the story, with fixed looks. NPCs of kind 'cast:<id>' are dressed from here on every machine,
// because looks.js answers for that kind: randomLook(seed, 'cast:odette').
const BASE = {
  v: 1, kind: 'civilian', seed: 0, sex: 'm', height: 1.8, build: 0.35, skin: 0xe6a273, hair: 0x2e1c12, hairStyle: 'short',
  facial: 'none', hat: 'none', hatColor: 0xffffff, glasses: 'none', top: 'suit', topColor: 0xffffff, topColor2: 0xffffff, topColor3: 0xffffff,
  bottom: 'trousers', bottomColor: 0xf3ead8, shoeColor: 0xf7f7f5, belt: 0x3a2418, chain: false, watch: false, gloves: false, team: null,
}

export const CAST_LOOKS = {
  odette: { seed: 201, sex: 'f', height: 1.72, build: 0.25, shoulders: 1.4, skin: 0xb87344, hair: 0xd9d6d0, brow: 0x6a645c, hairStyle: 'bob', age: 1, eyes: 0x3a5a30, earrings: 'hoop', metal: 0xffd76a, lips: 0x9a1838,
    top: 'suit', topColor: 0x0f7a5a, topColor2: 0xf7efd8, sleeve: 'long', skirt: 'pencil', skirtColor: 0x0f7a5a, bottom: 'hotpants', bottomColor: 0x0f7a5a, belt: 0xffd76a, shoe: 'pump', shoeColor: 0x15151c, chain: true },
  lionel: { seed: 202, height: 1.87, build: 0.15, shoulders: 0.6, skin: 0xf0c4a0, hair: 0x4a4038, hairStyle: 'slick', glasses: 'round', frame: 0xd8b24a, lens: 0xe8f0f0, eyes: 0x5a7a9a,
    top: 'suit', topColor: 0xcfd6e6, topColor2: 0x5b1f3a, sleeve: 'long', bottomColor: 0xcfd6e6, belt: 0x2a1a14, shoeColor: 0x3a2018, watch: true },
  vane: { seed: 203, height: 1.83, build: 0.45, shoulders: 1, skin: 0xe9b48c, hair: 0xe8e4dc, hairStyle: 'slick', facial: 'goatee', age: 1, eyes: 0x8aa0b0,
    top: 'suit', topColor: 0xf8f4ea, topColor2: 0x6a1fb0, sleeve: 'long', bottomColor: 0xf8f4ea, belt: 0x6a1fb0, shoeColor: 0xf8f4ea, soleColor: 0x3a2018, chain: 'pendant', metal: 0xc89cff, watch: true, gloves: true, gloveColor: 0xffffff },
  huckaby: { seed: 204, height: 1.78, build: 1, skin: 0xf0a884, hair: 0xb0683a, hairStyle: 'short', facial: 'moustache', glasses: 'aviator', lens: 0x4a2a10, age: 1,
    top: 'shirt', topColor: 0xf0e0b8, topColor2: 0x8a4a20, sleeve: 'short', bottomColor: 0x6a4a34, belt: 0x2a1a10, shoeColor: 0x4a2c1a, chain: true, watch: true },
  tess: { seed: 205, sex: 'f', height: 1.69, build: 0.35, shoulders: 0.7, skin: 0x6f4027, hair: 0x14100e, hairStyle: 'afro', eyes: 0x3a2010, hat: 'headband', hatColor: 0xff9f1c, earrings: 'stud',
    top: 'overalls', topColor: 0xe8541e, topColor2: 0xf7f2e6, sleeve: 'short', bottom: 'jeans', bottomColor: 0xe8541e, belt: null, gloves: true, gloveColor: 0x2a2a30, shoe: 'boot', shoeColor: 0x3a2a20 },
  coco: { seed: 206, sex: 'f', height: 1.77, build: 0.25, skin: 0xd48d5c, hair: 0xa8281c, hairStyle: 'perm', eyes: 0x2a7a5a, earrings: 'hoop', bangles: true, lips: 0xff2f6a, metal: 0xffe9a0,
    top: 'dress', topColor: 0x1e2fe0, topColor2: 0xff4fd0, gloss: 0.5, skirt: 'mini', bottom: 'hotpants', bottomColor: 0x1e2fe0, belt: 0xff4fd0, shoe: 'pump', shoeColor: 0xff4fd0, chain: true },
  ines: { seed: 207, sex: 'f', height: 1.75, build: 0.4, shoulders: 1.1, skin: 0xb87344, hair: 0x3a2014, hairStyle: 'ponytail', eyes: 0x4a2a14, hat: 'baseball', hatColor: 0x14487a, glasses: 'aviator', lens: 0x10303c, tattoo: 'left', ink: 0x14303c,
    top: 'jacket', topColor: 0xa86a30, topColor2: 0xf3ead8, topColor3: 0x3a2418, bottom: 'jeans', bottomColor: 0xe8dcc0, belt: 0x3a2418, shoe: 'boot', shoeColor: 0x5a3820, watch: true },
  junior: { seed: 208, height: 1.76, build: 0.1, shoulders: 0.2, skin: 0x5a3420, hair: 0x120d0b, hairStyle: 'flattop', eyes: 0x3a2010,
    top: 'track', topColor: 0xffc21f, topColor2: 0x1f5fd8, topColor3: 0xffffff, stripes: true, emblem: 'number', number: '07', emblemColor: 0x1f5fd8, bottomColor: 0xffc21f, legStripe: 0x1f5fd8, shoeColor: 0xffffff, soleColor: 0x1f5fd8, chain: true },
  benny: { seed: 209, height: 1.8, build: 0.9, shoulders: 1.5, skin: 0xe0a070, hair: 0xc8c4bc, hairStyle: 'buzz', facial: 'beard', age: 1, eyes: 0x5a7a9a, tattoo: 'both', ink: 0x1c2c54,
    top: 'vest', topColor: 0x7a2418, topColor2: 0xf3ead8, bottom: 'jeans', bottomColor: 0x2c4d86, belt: 0x2a1a10, shoe: 'boot', shoeColor: 0x3a2418 },
  volk: { seed: 210, height: 1.97, build: 0.75, shoulders: 1.8, skin: 0xf3c8a8, hair: 0xe8dcb0, hairStyle: 'flattop', eyes: 0x9ab0c0,
    top: 'suit', topColor: 0x15151c, topColor2: 0x8a3ff0, gloss: 0.3, sleeve: 'long', bottomColor: 0x15151c, belt: 0x8a3ff0, gloves: true, gloveColor: 0x0c0c10, shoeColor: 0x0c0c10 },
}

export function castLook(id) { const l = CAST_LOOKS[id]; return l ? { ...BASE, ...l, cast: id } : null }
