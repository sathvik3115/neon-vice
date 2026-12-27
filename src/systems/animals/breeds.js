// Which dog or cat lives where and walks with whom. New ones go at the end: the number travels over the network.
// k: size against the model; pup: model of its young; tints: other colours of the same coat
export const DOGS = [
  { id: 'beagle' }, { id: 'collie' }, { id: 'boxer' }, { id: 'bullterrier', k: 0.92 }, { id: 'corgi' }, { id: 'dalmatian' }, { id: 'doberman', k: 0.96 }, { id: 'frenchie', k: 0.95 }, { id: 'husky' }, { id: 'jack', k: 0.95 },
  { id: 'labrador', tints: [0xffffff, 0xffffff, 0x3a3436, 0x8a5a3c] }, { id: 'pitbull', k: 0.9 }, { id: 'pug', k: 0.88 }, { id: 'retriever' }, { id: 'rottweiler' }, { id: 'shepherd' }, { id: 'shiba' }, { id: 'spitz' }, { id: 'toy' },
  { id: 'basenji', k: 0.6, pup: { id: 'basenji_p', k: 0.52 } }, { id: 'malinois', k: 0.8, pup: { id: 'malinois_p', k: 0.76 } }, { id: 'hound', k: 0.8, pup: { id: 'hound_p', k: 0.74 } }, { id: 'gsd', k: 0.73, pup: { id: 'gsd_p', k: 0.62 } },
]
export const CATS = 14
const W = Object.fromEntries(DOGS.map((d, i) => [d.id, i]))
const set = (s) => s.split(' ').map((id) => W[id])
// strays by district, and dogs by their owner
const STRAY = { docks: set('pitbull rottweiler malinois gsd bullterrier hound'), havana: set('basenji pitbull hound jack malinois boxer'), downtown: set('jack basenji pitbull shepherd hound'), beach: set('retriever labrador jack beagle hound basenji'), strip: set('jack toy pitbull hound basenji'), rich: set('dalmatian retriever gsd shiba'), airport: set('malinois gsd hound'), suburb: set('beagle labrador retriever hound collie gsd') }
const OWNED = { pensioner: set('pug corgi spitz toy frenchie beagle jack'), jogger: set('labrador husky collie dalmatian boxer doberman'), shopper: set('frenchie toy spitz shiba pug corgi'), local: set('labrador retriever shepherd beagle bullterrier husky gsd basenji') }
const RICH = set('dalmatian doberman spitz shiba retriever corgi')

export const pick = (l, r) => l[Math.floor(r * l.length) % l.length]
export const strayIn = (district, r) => pick(STRAY[district] || STRAY.suburb, r)
export const dogOf = (kind, district, r) => pick(district === 'rich' ? RICH : OWNED[kind] || OWNED.local, r)

// what is drawn for an animal: model, coat, size, tint
export function look(a) {
  if (a.type === 'cat') return { id: 'cat', coat: 'cat_' + (1 + (a.breed | 0) % CATS), k: 0.98 + (a.seed % 10) * 0.012, tint: 0xffffff }
  const B = DOGS[a.breed] || DOGS[0], m = a.parent && B.pup ? B.pup : B
  return { id: m.id, coat: m.id, k: (m.k || 1) * (1.0 + (a.seed % 10) * 0.012), tint: m.tints ? pick(m.tints, (a.seed % 97) / 97) : 0xffffff }
}
