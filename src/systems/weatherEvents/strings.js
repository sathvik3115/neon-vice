import { addStrings } from '../../ui/i18n.js'

const L = {
  station: ['Bay Talk 1340', 'Bay Talk 1340'],
  flood: ['The streets around {zone} are under water. Slow down, or learn to row.', 'De straten rond {zone} staan blank. Rij langzaam, of leer roeien.'],
  floodEnd: ['The water in {zone} is going down.', 'Het water in {zone} zakt.'],
  palm: ['A palm tree is lying across the road in {zone}. A crew is on its way.', 'In {zone} ligt een palmboom over de weg. Een ploeg is onderweg.'],
  palmEnd: ['The road in {zone} is clear again.', 'De weg in {zone} is weer vrij.'],
  blackout: ['Lightning took out the power in part of {zone}.', 'Door blikseminslag is in een deel van {zone} de stroom uitgevallen.'],
  blackoutEnd: ['The lights are back on in {zone}.', 'In {zone} is er weer stroom.'],
  strike: ['Lightning struck nearby and something is burning.', 'De bliksem sloeg vlakbij in en er brandt iets.'],
  heat: ['Hot enough to fry an egg on your bonnet. Watch your engine.', 'Heet genoeg om een ei op je motorkap te bakken. Let op je motor.'],
  fog: ['Thick fog this morning. If you can read this sign, you are too close.', 'Dichte mist vanochtend. Kun je dit bord lezen, dan sta je te dichtbij.'],
  fogEnd: ['The fog is lifting.', 'De mist trekt op.'],
  hurricane: ['Hurricane warning. Shops are closing. Go indoors and stay there.', 'Orkaanwaarschuwing. Winkels gaan dicht. Ga naar binnen en blijf daar.'],
  hurricaneEnd: ['The hurricane passed us by. Shutters may come down.', 'De orkaan is langs ons heen getrokken. De luiken mogen eraf.'],
}
addStrings('en', Object.fromEntries(Object.keys(L).map((k) => ['wev.' + k, L[k][0]])))
addStrings('nl', Object.fromEntries(Object.keys(L).map((k) => ['wev.' + k, L[k][1]])))
