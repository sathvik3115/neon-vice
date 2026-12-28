// Which sign a place gets on the maps: the 67 kinds of rooms share these, so that one look tells what sort of place it is.
const GROUPED = {
  food: ['diner', 'burger', 'pizza', 'seafood'], cafe: ['cafe', 'bakery', 'icecream'], bar: ['bar', 'nightclub', 'poolhall'],
  grocery: ['supermarket', 'cornershop', 'greengrocer', 'butcher', 'liquor'],
  shop: ['books', 'electronics', 'florist', 'furniture', 'hardware', 'laundrette', 'records', 'surfshop', 'toys'],
  clothes: ['clothes', 'sports'], jeweller: ['jeweller', 'pawnshop'], barber: ['barber', 'beautysalon'], tattoo: ['tattoo'],
  pharmacy: ['pharmacy', 'clinic', 'dentist'], bank: ['bank'], fun: ['arcade', 'casino', 'cinema'], gym: ['gym'], dealer: ['carshowroom', 'boatshop'],
  hotel: ['hotel', 'motel'], flat: ['flatLow', 'flatMid', 'flatHigh'], civic: ['church', 'courtroom', 'library'], parking: ['carpark'],
  office: ['office', 'callcentre', 'detective', 'estateagent', 'lawoffice', 'newspaper', 'radiostudio', 'travelagent', 'warehouse'],
  mall: ['mall', 'mallSmall'], fireStation: ['fireStation'], safehouse: ['safehouse'], ammo: ['gunshop'], garage: ['garage'], hospital: ['hospital'], policeStation: ['policeStation'],
}
const BY = {}
for (const [sign, types] of Object.entries(GROUPED)) for (const type of types) BY[type] = sign
// spare: what the door list says, for a kind of room that is newer than this list
export const signOf = (type, spare) => BY[type] || spare || 'property'

// the legend, in this order
export const LEGEND = [
  ['todo', ['job', 'story', 'race', 'collectible', 'event']],
  ['help', ['hospital', 'pharmacy', 'policeStation', 'fireStation', 'garage', 'fuel', 'bank', 'parking']],
  ['shops', ['mall', 'shop', 'grocery', 'ammo', 'clothes', 'barber', 'tattoo', 'jeweller', 'dealer', 'vendor']],
  ['out', ['food', 'cafe', 'bar', 'fun', 'gym']],
  ['homes', ['safehouse', 'property', 'hotel', 'flat', 'office', 'civic']],
  ['street', ['site', 'roadworks', 'weather', 'vehicle', 'pickup']],
]
// From which scale (points a metre) a kind shows on the city map; the rest always does.
const LATER = {}
for (const k of ['shop', 'grocery', 'barber', 'tattoo', 'jeweller', 'dealer', 'pharmacy', 'cafe', 'bar', 'fun', 'gym', 'hotel']) LATER[k] = 0.6
for (const k of ['parking', 'flat', 'office', 'civic']) LATER[k] = 1.1
for (const k of ['vehicle', 'pickup']) LATER[k] = 1.6
export const showsFrom = (kind) => LATER[kind] || 0
