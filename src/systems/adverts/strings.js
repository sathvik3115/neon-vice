import { addStrings } from '../../ui/i18n.js'

// brand: [English line, Dutch line]. Brand names themselves are not translated.
const L = {
  sunny: ['Cold drinks at any hour', 'Koude drankjes op elk uur'],
  volt: ['Synths after sunset', 'Synths na zonsondergang'],
  iron: ['Louder than your neighbour', 'Harder dan je buurman'],
  pop: ['One sip, all summer', 'Eén slok, de hele zomer'],
  kestrel: ['Arrive before the sound does', 'Eerder aankomen dan het geluid'],
  riviera: ['A sea view with every breakfast', 'Zeezicht bij elk ontbijt'],
  bank: ['Your money, near the water', 'Jouw geld, dicht bij het water'],
  club: ['Doors at ten. Memories optional', 'Open om tien uur. Herinneringen optioneel'],
  wrench: ['New colour, clean start', 'Nieuwe kleur, schone lei'],
  gym: ['Lift something heavy', 'Til eens iets zwaars'],
  flamingo: ['Dance in the slow lane', 'Dans op de rechterbaan'],
  linen: ['Too hot for anything else', 'Te warm voor iets anders'],
  moon: ['Pie until sunrise', 'Taart tot zonsopgang'],
  talk: ['Everybody has an opinion', 'Iedereen heeft een mening'],
  vane: ['Building tomorrow on your street', 'Bouwt morgen in jouw straat'],
  tolet: ['This space is free again', 'Deze plek is weer vrij'],
  clubnew: ['Under new management', 'Onder nieuwe leiding'],
  carnival: ['This weekend on Ocean Drive', 'Dit weekend op Ocean Drive'],
  holiday: ['Warm wishes from a warm city', 'Warme wensen uit een warme stad'],
  carshow: ['Polished until it hurts', 'Gepoetst tot het pijn doet'],
  marathon: ['Run now, regret it later', 'Nu rennen, later spijt'],
  fireworks: ['Tonight at nine, over the bay', 'Vanavond om negen uur, boven de baai'],
  delmar: ['Less talk. More shade', 'Minder praten. Meer schaduw'],
  okafor: ['A bridge that opens on time', 'Een brug die op tijd opengaat'],
  voted: ['Neon City has chosen', 'Neon City heeft gekozen'],
  festival: ['Three nights, four stages', 'Drie nachten, vier podia'],
  storm: ['Storm warning. Stay indoors', 'Stormwaarschuwing. Blijf binnen'],
  heat: ['Drink water. Find shade', 'Drink water. Zoek schaduw'],
}
export const LINES = Object.keys(L)
addStrings('en', Object.fromEntries(LINES.map((k) => ['ads.' + k, L[k][0]])))
addStrings('nl', Object.fromEntries(LINES.map((k) => ['ads.' + k, L[k][1]])))
addStrings('en', { 'ads.b.carnival': 'Ocean Carnival', 'ads.b.holiday': 'Happy Holidays', 'ads.b.marathon': 'Bay Marathon', 'ads.b.fireworks': 'Bay Lights', 'ads.b.vote1': 'Vote Delmar', 'ads.b.vote2': 'Vote Okafor', 'ads.b.voted': 'Thank you', 'ads.b.tolet': 'To let', 'ads.b.storm': 'NVPD notice', 'ads.b.heat': 'Heat wave' })
addStrings('nl', { 'ads.b.carnival': 'Ocean Carnaval', 'ads.b.holiday': 'Fijne Feestdagen', 'ads.b.marathon': 'Baai Marathon', 'ads.b.fireworks': 'Baailicht', 'ads.b.vote1': 'Stem Delmar', 'ads.b.vote2': 'Stem Okafor', 'ads.b.voted': 'Bedankt', 'ads.b.tolet': 'Te huur', 'ads.b.storm': 'Bericht NVPD', 'ads.b.heat': 'Hittegolf' })
