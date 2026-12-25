// What the vendors sell, when they are open and what a customer walks away with.
// item: [id, base price, health, sound]; walk: emote of a customer afterwards
export const KIND = {
  hotdog: { hours: [10, 2], shade: true, walk: ['eat', 'eat', 'drink'], serve: 5, items: [['hotdog', 4, 35, 'bite'], ['chili', 6, 50, 'bite'], ['cola', 2, 12, 'gulp']], price: 'food', tint: [0xe8413a, 0xff8a1f] },
  ice: { hours: [11, 21], shade: true, walk: ['eat'], serve: 4.5, items: [['cone', 3, 18, 'bite'], ['lolly', 2, 12, 'bite'], ['sundae', 6, 34, 'bite']], price: 'food', tint: [0xff7fb0, 0x38c7bd] },
  coffee: { hours: [6, 16], shade: true, walk: ['drink'], serve: 6, items: [['coffee', 2, 12, 'gulp'], ['cortado', 3, 16, 'gulp'], ['pastry', 3, 20, 'bite']], price: 'drink', tint: [0x2f8f83, 0xd8a13a] },
  fruit: { hours: [8, 19], shade: true, walk: ['eat', 'bag'], serve: 5, items: [['mango', 2, 15, 'bite'], ['coconut', 4, 25, 'gulp'], ['orange', 1, 8, 'bite']], price: 'food', tint: [0x4aa65a, 0xffa62b] },
  news: { hours: [6, 20], walk: ['read', 'read', 'bag'], serve: 3, items: [['paper', 1, 0, 'page'], ['gum', 1, 3, 'bite']], price: 'food', tint: [0xffd23f, 0xf2f2ee] },
  gift: { hours: [10, 22], shade: true, walk: ['bag', 'photo'], serve: 6, items: [['disguise', 25, 0, 'till'], ['map', 8, 0, 'page'], ['flamingo', 5, 0, 'till']], price: 'clothes', tint: [0xff3d7f, 0x7a4dff] },
  flower: { hours: [8, 20], shade: true, walk: ['bag'], serve: 5, items: [['bouquet', 12, 0, 'till'], ['rose', 3, 0, 'till']], price: 'clothes', tint: [0xff9ec4, 0x7ac143] },
}
export const openAt = (kind, h) => { const [a, b] = KIND[kind].hours; return a < b ? h >= a && h < b : h >= a || h < b }

// how many of what in each part of town; `prom`: along the promenade by the sand; match: only on match days
export const PLAN = [
  ['Ocean Beach', ['ice', 'hotdog', 'fruit', 'gift', 'news', 'coffee'], 'prom'], ['Flamingo Beach', ['ice', 'gift', 'hotdog', 'coffee', 'flower'], 'prom'], ['Neon Point', ['ice', 'gift', 'fruit'], 'prom'],
  ['Downtown', ['coffee', 'news', 'hotdog', 'flower', 'coffee', 'fruit', 'news']], ['Little Havana', ['fruit', 'coffee', 'flower', 'hotdog', 'news']], ['Little Haiti', ['fruit', 'hotdog']],
  ['Neonport', ['hotdog', 'coffee']], ['Coral Island', ['flower']], ['Palm Links', ['ice']], ['Bayside International', ['coffee', 'news', 'gift', 'hotdog']],
  ['Marlin Memorial Stadium', ['hotdog', 'hotdog', 'ice', 'gift', 'news'], 'match'],
]
