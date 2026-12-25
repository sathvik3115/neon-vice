import { castLook } from './cast.js'

export const KINDS = ['player', 'civilian', 'tourist', 'gang_a', 'gang_b', 'guard', 'cop', 'dealer']

export function rng(seed) {
  let a = (seed >>> 0) + 0x6d2b79f5
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashSeed(seed) {
  const s = String(seed)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const SKIN = [0xf3b48a, 0xe6a273, 0xd48d5c, 0xb87344, 0x935733, 0x6f4027, 0x512c1b]
const HAIR = [0x1c1512, 0x2e1c12, 0x4d2c17, 0x7a4a22, 0xb9803a, 0xe3bd6b, 0x8c2f16]
const PASTEL = [0xff9ec4, 0x8fe3d8, 0xffc48a, 0xb8a6ff, 0xfff0a0, 0x9fd0ff, 0xffffff]
const VIVID = [0xff3d7f, 0x12b5b0, 0xff7a2f, 0x7a4dff, 0xffc21f, 0x1f8fff, 0xe8344a]
const HAWAII = [
  [0x0fa3a8, 0xfff2d0, 0xffb52e], [0xff4f86, 0xffffff, 0xffd23e], [0x2456c9, 0xff8f6b, 0xffe08a],
  [0xffa531, 0xfff6e0, 0xe8344a], [0x6a3fd0, 0xff9ad5, 0xffe27a], [0x1c2a4a, 0xff5f8f, 0x4fe0d0],
  [0xe8344a, 0xfff0d0, 0xffc83a],
]
const DENIM = [0x3f6db3, 0x2c4d86, 0x7fa8d8]
const TROUSER = [0xf3ead8, 0x2f3a56, 0xcdb48c, 0x4a4f5c, 0xe9e9ee, 0x7a5a42]
const SHOE = [0xf7f7f5, 0x6b3b22, 0x22242c, 0xe8d9b8]

export function randomLook(seed = 0, kind = 'civilian') {
  if (kind.startsWith?.('cast:')) { const l = castLook(kind.slice(5)); if (l) return l; kind = 'civilian' }
  const r = rng(hashSeed(`${kind}:${seed}`))
  const pick = (a) => a[Math.floor(r() * a.length)]
  const chance = (p) => r() < p
  const sex = kind === 'dealer' ? 'm' : chance(kind === 'civilian' || kind === 'tourist' ? 0.5 : kind === 'guard' ? 0.2 : 0.3) ? 'f' : 'm'
  const f = sex === 'f'
  const skin = pick(SKIN)
  const darkSkin = SKIN.indexOf(skin) > 3
  const look = {
    v: 1, kind, seed, sex,
    height: +((f ? 1.7 : 1.8) + (r() - 0.5) * 0.12).toFixed(3),
    build: +(r() * 0.7 + (f ? 0 : 0.15)).toFixed(2), // 0 slim .. 1 heavy
    skin,
    hair: darkSkin ? pick(HAIR.slice(0, 2)) : pick(HAIR),
    hairStyle: f ? pick(['long', 'long', 'ponytail', 'bob', darkSkin ? 'afro' : 'bob']) : pick(['short', 'slick', 'quiff', 'mullet', darkSkin ? 'afro' : 'short', darkSkin ? 'buzz' : 'quiff']),
    facial: f ? 'none' : pick(['none', 'none', 'stubble', 'moustache', 'beard']),
    hat: 'none', hatColor: 0xffffff,
    glasses: chance(0.25) ? pick(['aviator', 'wayfarer']) : 'none',
    top: 'tee', topColor: pick(PASTEL), topColor2: 0xffffff, topColor3: 0xffffff,
    bottom: 'trousers', bottomColor: pick(TROUSER),
    shoeColor: pick(SHOE), belt: 0x3a2418, chain: false, watch: chance(0.4), gloves: false,
    team: null,
  }
  const hawaiian = () => { const p = pick(HAWAII); look.top = 'hawaiian'; [look.topColor, look.topColor2, look.topColor3] = p }

  switch (kind) {
    case 'player': {
      const t = r()
      if (t < 0.5) hawaiian()
      else if (t < 0.8) { look.top = 'suit'; look.topColor = pick([0xf6f1e6, 0xffb3cf, 0xa8e6df, 0xc9d4ff]); look.topColor2 = pick(VIVID) }
      else { look.top = 'jacket'; look.topColor = pick(VIVID); look.topColor2 = 0xfaf6ea; look.topColor3 = 0x2b2f3a }
      look.bottomColor = look.top === 'suit' ? look.topColor : pick([0xf3ead8, 0x7fa8d8, 0x2c4d86, 0xe9e9ee])
      look.bottom = look.top === 'suit' ? 'trousers' : 'jeans'
      look.build = +(0.3 + r() * 0.2).toFixed(2)
      look.height = f ? 1.74 : 1.82
      look.watch = true
      break
    }
    case 'civilian': {
      const t = r()
      if (t < 0.25) { look.top = 'suit'; look.topColor = pick(PASTEL); look.topColor2 = pick([0xffffff, ...VIVID]); look.bottomColor = pick([look.topColor, 0xf3ead8, 0xffffff]) }
      else if (t < 0.45) { look.top = 'jacket'; look.topColor = pick(VIVID); look.topColor2 = pick(PASTEL); look.topColor3 = pick([0xffffff, 0x2b2f3a]); look.bottom = 'jeans'; look.bottomColor = pick(DENIM) }
      else if (t < 0.7) { look.top = 'tee'; look.topColor = pick([...VIVID, ...PASTEL]); look.topColor2 = pick(PASTEL); look.bottom = 'jeans'; look.bottomColor = pick(DENIM) }
      else if (t < 0.85) { look.top = 'tank'; look.topColor = pick(VIVID); look.bottom = f ? 'hotpants' : 'shorts'; look.bottomColor = pick([...PASTEL, ...DENIM]) }
      else { look.top = 'shirt'; look.topColor = pick(PASTEL); look.topColor2 = pick(VIVID) }
      if (chance(0.12)) { look.hat = 'headband'; look.hatColor = pick(VIVID) }
      break
    }
    case 'tourist':
      hawaiian()
      look.bottom = f && chance(0.5) ? 'hotpants' : 'shorts'
      look.bottomColor = pick([0xf3ead8, 0xcdb48c, 0xffffff, 0x9fd0ff])
      look.hat = pick(['straw', 'straw', 'baseball', 'none'])
      look.hatColor = look.hat === 'straw' ? 0xf0d79a : pick(VIVID)
      look.glasses = chance(0.6) ? pick(['aviator', 'wayfarer']) : 'none'
      look.build = +(0.3 + r() * 0.7).toFixed(2)
      look.shoeColor = pick([0xf7f7f5, 0xb06a3a])
      break
    case 'gang_a':
    case 'gang_b': {
      const a = kind === 'gang_a'
      const main = a ? 0xe0245e : 0x10a7b5
      look.top = pick(['vest', 'tank', 'vest', 'jacket'])
      look.topColor = look.top === 'tank' ? (a ? 0xffffff : 0x22252e) : look.top === 'vest' ? (a ? 0x23212b : 0x3a62a8) : main
      look.topColor2 = look.top === 'jacket' ? (a ? 0x23212b : 0xffd23e) : pick([0xffffff, main])
      look.bottom = 'jeans'
      look.bottomColor = a ? pick([0x22242c, 0x3a3440]) : pick(DENIM)
      look.hat = 'bandana'
      look.hatColor = main
      look.belt = main
      look.chain = chance(0.5)
      look.glasses = chance(0.35) ? 'wayfarer' : 'none'
      look.shoeColor = a ? 0xf7f7f5 : 0xffd23e
      break
    }
    case 'guard':
      Object.assign(look, { top: 'uniform', topColor: 0xf4f4f0, topColor2: 0x15171e, topColor3: 0xe8b93c, bottomColor: 0x23262f, belt: 0x111318, shoeColor: 0x15171c, hat: 'baseball', hatColor: 0x23262f, glasses: 'none', watch: true })
      look.build = +(0.5 + r() * 0.5).toFixed(2)
      if (!f) look.hairStyle = pick(['short', 'buzz'])
      break
    case 'cop':
      Object.assign(look, { top: 'uniform', topColor: 0x6fa3dc, topColor2: 0x14213f, topColor3: 0xffcb45, bottomColor: 0x1b2a4d, belt: 0x0f1218, shoeColor: 0x12141a, hat: 'police', hatColor: 0x1b2a4d, glasses: chance(0.6) ? 'aviator' : 'none' })
      look.facial = f ? 'none' : pick(['none', 'moustache', 'moustache'])
      look.hairStyle = f ? pick(['ponytail', 'bob']) : pick(['short', 'buzz'])
      break
    case 'dealer':
      Object.assign(look, { top: 'suit', topColor: pick([0x7a2bd0, 0xf6f1e6, 0xc2185b]), topColor2: pick([0x15171e, 0x12b5b0]), hairStyle: pick(['slick', 'mullet']), facial: pick(['moustache', 'stubble', 'beard']), glasses: 'aviator', chain: true, watch: true })
      look.bottomColor = look.topColor
      look.shoeColor = 0xf7f7f5
      break
  }
  return look
}
