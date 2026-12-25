// Opening hours, who works where, and where each kind of person goes at which hour.
export const HOURS = { // from, to; nothing listed: always open
  bank: [9, 17], office: [8, 19], clothes: [9, 22], cafe: [6, 23], bar: [11, 4], nightclub: [20, 6], gunshop: [7, 1], gym: [6, 23],
}
const within = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
export const openAt = (type, hour) => { const h = HOURS[type]; return !h || within(hour, h[0], h[1]) }

// who comes out at closing time, and how many
export const STAFF = { bank: ['office', 3], office: ['office', 3], clothes: ['shopper', 2], cafe: ['local', 1], bar: ['local', 2], nightclub: ['clubber', 3], gunshop: ['labourer', 1], gym: ['jogger', 1] }

const FUN = ['bar', 'nightclub'], FOOD = ['cafe', 'diner'], SHOP = ['supermarket', 'clothes'], HOME = ['home'], BED = ['hotel']
//          from  to  kinds                                             doors             weight
const PLANS = [
  [6, 10, ['office'], ['office', 'bank'], 3], [6, 10, ['labourer'], ['garage', 'supermarket', 'diner'], 1.5], [7, 9.5, ['local', 'shopper'], FOOD, 1],
  [11.5, 14, ['office', 'labourer', 'local', 'tourist', 'shopper'], FOOD, 2.5], [13, 14.5, ['office'], ['office', 'bank'], 2],
  [9, 20, ['shopper', 'local', 'pensioner', 'tourist'], SHOP, 1.4], [6, 22, ['jogger'], ['gym'], 0.8], [9, 17, ['office', 'pensioner'], ['bank'], 0.6],
  [17, 21, ['office', 'labourer', 'pensioner', 'shopper'], HOME, 2], [18, 22, ['local', 'tourist', 'shopper', 'office'], FOOD, 1.4], [10, 18, ['pensioner', 'local'], HOME, 0.5],
  [19, 3, ['clubber', 'dancer', 'tourist', 'drunk', 'labourer'], FUN, 2.2], [21, 6, ['tourist', 'beachgoer'], BED, 1.6], [16, 21, ['beachgoer', 'tourist'], BED, 1],
  [22, 6, ['local', 'office', 'labourer', 'pensioner', 'shopper', 'dancer', 'drunk', 'clubber'], HOME, 1.6],
]
// where somebody of this kind is going now: [door types, weight]
export function plansFor(kind, hour) { const out = []; for (const [a, b, kinds, doors, w] of PLANS) if (kinds.includes(kind) && within(hour, a, b)) out.push([doors, w]); return out }

// and where they have just come from
const FROM = [
  [5, 10, null, HOME, 3], [5, 10, ['tourist', 'beachgoer', 'jogger'], BED, 3], [11.5, 13, ['office'], ['office', 'bank'], 3], [13, 14.5, null, FOOD, 2],
  [16.5, 19.5, ['office'], ['office', 'bank'], 4], [9, 21, ['shopper', 'local', 'pensioner', 'tourist'], SHOP, 1.5], [18, 22, ['clubber', 'dancer', 'tourist'], ['home', 'hotel'], 2],
  [22, 7, ['clubber', 'drunk', 'dancer', 'tourist'], FUN, 3], [10, 18, null, HOME, 0.7],
]
export function originsFor(kind, hour) { const out = []; for (const [a, b, kinds, doors, w] of FROM) if ((!kinds || kinds.includes(kind)) && within(hour, a, b)) out.push([doors, w]); return out }
