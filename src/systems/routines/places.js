// Opening hours, who works where, and where each kind of person goes at which hour.
export const HOURS = { // from, to; nothing listed: always open. Newer kinds bring theirs in world/doors.json (interiors.js)
  bank: [9, 17], office: [8, 19], clothes: [9, 22], cafe: [6, 23], bar: [11, 4], nightclub: [20, 6], gunshop: [7, 1], gym: [6, 23],
}
export const within = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b)
export const openAt = (type, hour) => { const h = HOURS[type]; return !h || within(hour, h[0], h[1]) }
const L = (s) => s.split(' ')

// who opens up and who comes out at closing time, and how many
export const STAFF = {}
for (const [kind, s] of Object.entries({
  office: 'bank3 office3 callcentre4 carshowroom2 casino3 clinic2 courtroom3 dentist1 estateagent2 jeweller1 lawoffice2 newspaper3 pharmacy1 travelagent1',
  shopper: 'clothes2 beautysalon2 florist1 toys1 mall5 mallSmall3', labourer: 'gunshop1 butcher1 furniture2 hardware1 poolhall1 warehouse3', pensioner: 'books1 church1',
  local: 'cafe1 bar2 arcade1 bakery2 barber1 boatshop1 cinema2 electronics1 greengrocer1 icecream1 library2 liquor1 pawnshop1 pizza2 seafood3', clubber: 'nightclub3 records1 tattoo1', jogger: 'gym1 sports1', beachgoer: 'surfshop1',
})) for (const e of L(s)) STAFF[e.slice(0, -1)] = [kind, +e.slice(-1)]

export const FUN = L('bar nightclub casino poolhall arcade'), FOOD = L('cafe diner burger pizza seafood'), DAILY = L('supermarket cornershop bakery butcher greengrocer pharmacy')
export const SHOP = L('supermarket clothes mall mallSmall books electronics furniture toys sports records florist'), HOME = L('home flatLow flatMid flatHigh'), BED = L('hotel motel')
export const DESK = L('office bank callcentre lawoffice estateagent newspaper radiostudio courtroom'), CARE = L('barber beautysalon'), HANDS = L('garage supermarket diner warehouse hardware')
//          from  to  kinds                                    doors            weight
const PLANS = [
  [6, 10, 'office', DESK, 3], [5.5, 10, 'labourer', HANDS, 1.5], [7, 9.5, 'local shopper', FOOD, 1], [6, 11, 'local pensioner shopper', L('bakery'), 1],
  [11.5, 14, 'office labourer local tourist shopper', FOOD, 2.5], [13, 14.5, 'office', DESK, 2],
  [8, 20, 'local pensioner shopper', DAILY, 1.3], [9, 21, 'shopper local pensioner tourist', SHOP, 1.4], [9, 19, 'shopper local office pensioner labourer', CARE, 0.5],
  [6, 22, 'jogger', L('gym sports'), 0.8], [9, 17, 'office pensioner', L('bank'), 0.6], [10, 22, 'tourist beachgoer shopper', L('icecream surfshop'), 1.2],
  [7, 19, 'pensioner local', L('church library clinic hospital dentist'), 0.7], [9, 18, 'tourist office', L('travelagent jeweller carshowroom boatshop estateagent'), 0.5], [9, 17, 'local', L('courtroom lawoffice detective'), 0.3],
  [7, 21, 'labourer local', L('hardware gunshop pawnshop'), 0.5], [7, 23, 'local labourer pensioner drunk', L('laundrette liquor'), 0.5], [10, 23, 'clubber labourer', L('tattoo records arcade'), 0.7],
  [12, 23.5, 'local tourist shopper', L('cinema'), 0.9], [12, 3, 'labourer local drunk', L('poolhall'), 0.7],
  [17, 21, 'office labourer pensioner shopper', HOME, 2], [17, 20, 'office', L('carpark'), 0.6], [18, 22, 'local tourist shopper office', FOOD, 1.4], [10, 18, 'pensioner local', HOME, 0.5],
  [19, 3, 'clubber dancer tourist drunk labourer', FUN, 2.2], [18, 1, 'local shopper', L('casino bar poolhall'), 0.6], [19, 2, 'office', L('casino bar'), 0.7], [23, 4, 'clubber drunk dancer', L('burger pizza diner cornershop'), 1.2],
  [21, 6, 'tourist beachgoer', BED, 1.6], [16, 21, 'beachgoer tourist', BED, 1], [22, 6, 'local office labourer pensioner shopper dancer drunk clubber', HOME, 1.6],
]
// and where they have just come from
const FROM = [
  [5, 10, '', HOME, 3], [5, 10, 'tourist beachgoer jogger', BED, 3], [7, 10, 'office', L('carpark'), 1.5], [6.5, 11, 'local pensioner shopper', L('bakery church'), 1], [11.5, 13, 'office', DESK, 3], [11.5, 15, '', FOOD, 2],
  [16.5, 19.5, 'office', DESK, 4], [15, 18, 'labourer', HANDS, 2], [9, 21, 'shopper local pensioner tourist', [...SHOP, ...DAILY, ...CARE], 1.8], [9, 19, 'local pensioner office', L('library clinic dentist hospital bank travelagent estateagent'), 0.6],
  [10, 23, 'tourist beachgoer', L('icecream surfshop'), 1], [14, 1, 'local shopper tourist', L('cinema'), 0.8], [19, 1, '', FOOD, 1], [18, 22, 'clubber dancer tourist', [...HOME, ...BED], 2],
  [19, 4, 'clubber drunk dancer tourist labourer office local', FUN, 1.6], [22, 7, 'clubber drunk dancer tourist', FUN, 2], [10, 18, '', HOME, 0.7],
]
const ask = (T, kind, hour) => { const out = []; for (const [a, b, kinds, doors, w] of T) if ((!kinds || kinds.split(' ').includes(kind)) && within(hour, a, b)) out.push([doors, w]); return out }
// where somebody of this kind is going now, or comes from: [[door types, weight]...]
export const plansFor = (kind, hour) => ask(PLANS, kind, hour), originsFor = (kind, hour) => ask(FROM, kind, hour)
