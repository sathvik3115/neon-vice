// Names of the slots and options in custom.js, for the character screen and the shops.
import { addStrings, t } from '../ui/i18n.js'

const S = {
  'g.body': ['Body', 'Lichaam'], 'g.face': ['Face', 'Gezicht'], 'g.hair': ['Hair', 'Haar'], 'g.extras': ['Accessories', 'Accessoires'], 'g.ink': ['Tattoos', 'Tatoeages'],
  own: ['Own', 'Eigen'], none: ['None', 'Geen'], cm: ['{n} cm', '{n} cm'], pct: ['{n}%', '{n}%'],

  skin: ['Skin tone', 'Huidskleur'], ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ['skin.s' + n, ['Tone ' + n, 'Tint ' + n]])),
  outfit: ['Outfit', 'Kleding'], ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => ['outfit.o' + n, ['Outfit ' + n, 'Outfit ' + n]])),
  clothColour: ['Clothes colour', 'Kleur kleding'], ...Object.fromEntries([['red', 'Red', 'Rood'], ['pink', 'Pink', 'Roze'], ['orange', 'Orange', 'Oranje'], ['yellow', 'Yellow', 'Geel'], ['teal', 'Teal', 'Zeegroen'], ['blue', 'Blue', 'Blauw'], ['purple', 'Purple', 'Paars'], ['black', 'Black', 'Zwart'], ['white', 'White', 'Wit'], ['sand', 'Sand', 'Zand']].map(([k, a, b]) => ['clothColour.' + k, [a, b]])),
  height: ['Height', 'Lengte'], build: ['Build', 'Postuur'],
  shoulders: ['Shoulders', 'Schouders'], 'shoulders.narrow': ['Narrow', 'Smal'], 'shoulders.normal': ['Normal', 'Normaal'], 'shoulders.broad': ['Broad', 'Breed'], 'shoulders.wide': ['Very broad', 'Heel breed'],
  face: ['Face shape', 'Gezichtsvorm'], 'face.oval': ['Oval', 'Ovaal'], 'face.round': ['Round', 'Rond'], 'face.square': ['Square', 'Vierkant'], 'face.long': ['Long', 'Lang'], 'face.heart': ['Heart', 'Hart'], 'face.chiselled': ['Chiselled', 'Markant'],
  nose: ['Nose', 'Neus'], 'nose.small': ['Small', 'Klein'], 'nose.straight': ['Straight', 'Recht'], 'nose.wide': ['Wide', 'Breed'], 'nose.strong': ['Strong', 'Fors'],
  eyes: ['Eye colour', 'Oogkleur'], 'eyes.brown': ['Brown', 'Bruin'], 'eyes.dark': ['Dark brown', 'Donkerbruin'], 'eyes.hazel': ['Hazel', 'Hazelnoot'], 'eyes.green': ['Green', 'Groen'], 'eyes.blue': ['Blue', 'Blauw'], 'eyes.grey': ['Grey', 'Grijs'], 'eyes.violet': ['Violet', 'Violet'],
  age: ['Skin', 'Huid'], 'age.young': ['Smooth', 'Glad'], 'age.lined': ['Lined', 'Doorleefd'],
  lips: ['Lips', 'Lippen'], 'lips.bare': ['Natural', 'Naturel'], 'lips.red': ['Red', 'Rood'], 'lips.rose': ['Rose', 'Oudroze'], 'lips.pink': ['Pink', 'Roze'], 'lips.plum': ['Plum', 'Pruim'], 'lips.coral': ['Coral', 'Koraal'], 'lips.black': ['Black', 'Zwart'],

  hair: ['Hairstyle', 'Kapsel'], 'hair.bald': ['Bald', 'Kaal'], 'hair.buzz': ['Buzz cut', 'Gemillimeterd'], 'hair.crop': ['Crop', 'Kortgeknipt'], 'hair.short': ['Short', 'Kort'], 'hair.sidepart': ['Side parting', 'Zijscheiding'], 'hair.slick': ['Slicked back', 'Achterover'], 'hair.quiff': ['Quiff', 'Kuif'], 'hair.flattop': ['Flat top', 'Platte kop'], 'hair.undercut': ['Undercut', 'Undercut'], 'hair.bowl': ['Bowl cut', 'Bloempotkapsel'], 'hair.curtains': ['Curtains', 'Middenscheiding'], 'hair.mullet': ['Mullet', 'Matje'], 'hair.shag': ['Shag', 'Warrig'], 'hair.mohawk': ['Mohawk', 'Hanenkam'], 'hair.topknot': ['Top knot', 'Knotje bovenop'], 'hair.afro': ['Afro', 'Afro'], 'hair.cornrows': ['Cornrows', 'Ingevlochten'], 'hair.dreads': ['Dreadlocks', 'Dreadlocks'],
  'hair.bob': ['Bob', 'Boblijn'], 'hair.bangs': ['Fringe', 'Pony'], 'hair.long': ['Long', 'Lang'], 'hair.perm': ['Perm', 'Permanent'], 'hair.bouffant': ['Bouffant', 'Suikerspin'], 'hair.ponytail': ['Ponytail', 'Paardenstaart'], 'hair.sidepony': ['Side ponytail', 'Staart opzij'], 'hair.pigtails': ['Pigtails', 'Twee staartjes'], 'hair.braid': ['Braid', 'Vlecht'], 'hair.bun': ['Bun', 'Knot'],
  hairColour: ['Hair colour', 'Haarkleur'], 'hairColour.black': ['Black', 'Zwart'], 'hairColour.darkbrown': ['Dark brown', 'Donkerbruin'], 'hairColour.brown': ['Brown', 'Bruin'], 'hairColour.chestnut': ['Chestnut', 'Kastanje'], 'hairColour.copper': ['Copper', 'Koper'], 'hairColour.red': ['Red', 'Rood'], 'hairColour.honey': ['Honey', 'Honing'], 'hairColour.blonde': ['Blonde', 'Blond'], 'hairColour.platinum': ['Platinum', 'Platina'], 'hairColour.grey': ['Grey', 'Grijs'], 'hairColour.white': ['White', 'Wit'], 'hairColour.pink': ['Pink', 'Roze'], 'hairColour.teal': ['Teal', 'Zeegroen'], 'hairColour.blue': ['Blue', 'Blauw'], 'hairColour.purple': ['Purple', 'Paars'], 'hairColour.green': ['Green', 'Groen'],
  beard: ['Facial hair', 'Gezichtshaar'], 'beard.stubble': ['Stubble', 'Stoppels'], 'beard.pencil': ['Pencil moustache', 'Potloodsnor'], 'beard.moustache': ['Moustache', 'Snor'], 'beard.handlebar': ['Horseshoe moustache', 'Hoefijzersnor'], 'beard.soulpatch': ['Soul patch', 'Vlieg'], 'beard.goatee': ['Goatee', 'Ringbaard'], 'beard.vandyke': ['Van Dyke', 'Puntbaardje'], 'beard.chinstrap': ['Chin strap', 'Kinrandje'], 'beard.chops': ['Mutton chops', 'Bakkebaarden'], 'beard.beard': ['Beard', 'Baard'], 'beard.bigbeard': ['Big beard', 'Volle baard'],

  glasses: ['Glasses', 'Bril'], 'glasses.aviator': ['Aviators', 'Pilotenbril'], 'glasses.wayfarer': ['Dark classics', 'Donkere klassieker'], 'glasses.round': ['Round lenses', 'Ronde glazen'], 'glasses.cat': ['Cat eyes', 'Vlinderbril'], 'glasses.visor': ['Neon shades', 'Neonbril'], 'glasses.square': ['Square frames', 'Vierkant montuur'], 'glasses.reading': ['Reading glasses', 'Leesbril'],
  hat: ['Hat', 'Hoofddeksel'], 'hat.baseball': ['Baseball cap', 'Honkbalpet'], 'hat.backwards': ['Cap, backwards', 'Pet achterstevoren'], 'hat.visor': ['Sun visor', 'Zonneklep'], 'hat.bandana': ['Bandana', 'Bandana'], 'hat.headband': ['Headband', 'Hoofdband'], 'hat.beanie': ['Beanie', 'Muts'], 'hat.beret': ['Beret', 'Baret'], 'hat.straw': ['Straw hat', 'Strohoed'], 'hat.fedora': ['Fedora', 'Gleufhoed'], 'hat.cowboy': ['Cowboy hat', 'Cowboyhoed'],
  hatColour: ['Hat colour', 'Kleur hoofddeksel'], 'hatColour.red': ['Red', 'Rood'], 'hatColour.pink': ['Pink', 'Roze'], 'hatColour.orange': ['Orange', 'Oranje'], 'hatColour.yellow': ['Yellow', 'Geel'], 'hatColour.teal': ['Teal', 'Zeegroen'], 'hatColour.blue': ['Blue', 'Blauw'], 'hatColour.purple': ['Purple', 'Paars'], 'hatColour.black': ['Black', 'Zwart'], 'hatColour.white': ['White', 'Wit'], 'hatColour.sand': ['Sand', 'Zand'],
  mask: ['Mask', 'Masker'], 'mask.bandana': ['Bandana mask', 'Bandana voor'], 'mask.balaclava': ['Balaclava', 'Bivakmuts'],
  ears: ['Earrings', 'Oorbellen'], 'ears.stud': ['Studs', 'Knopjes'], 'ears.hoop': ['Hoops', 'Ringen'], 'ears.drop': ['Drops', 'Hangers'],
  neck: ['Neck', 'Hals'], 'neck.chain': ['Chain', 'Ketting'], 'neck.pendant': ['Pendant', 'Hanger'], 'neck.choker': ['Choker', 'Choker'],
  wrists: ['Wrists', 'Polsen'], 'wrists.watch': ['Watch', 'Horloge'], 'wrists.bangles': ['Bangles', 'Armbanden'], 'wrists.both': ['Watch and bangles', 'Horloge en armbanden'],
  metal: ['Jewellery metal', 'Metaal sieraden'], 'metal.gold': ['Gold', 'Goud'], 'metal.silver': ['Silver', 'Zilver'], 'metal.rose': ['Rose gold', 'Roségoud'],

  inkArms: ['Arms', 'Armen'], 'inkArms.left': ['Left arm', 'Linkerarm'], 'inkArms.right': ['Right arm', 'Rechterarm'], 'inkArms.both': ['Both arms', 'Beide armen'],
  inkStyle: ['Arm design', 'Ontwerp armen'], 'inkStyle.bands': ['Bands and diamonds', 'Banden en ruiten'], 'inkStyle.waves': ['Waves', 'Golven'], 'inkStyle.flames': ['Flames', 'Vlammen'], 'inkStyle.sleeve': ['Full sleeve', 'Hele mouw'],
  inkBody: ['Chest and back', 'Borst en rug'], 'inkBody.chestSun': ['Sunset on the chest', 'Zonsondergang op de borst'], 'inkBody.collar': ['Collarbones', 'Sleutelbeenderen'], 'inkBody.backWings': ['Wings on the back', 'Vleugels op de rug'], 'inkBody.backPalm': ['Palm on the back', 'Palm op de rug'], 'inkBody.backSun': ['Sunset on the back', 'Zonsondergang op de rug'], 'inkBody.full': ['The whole canvas', 'Het hele doek'],
  inkNeck: ['Neck and face', 'Hals en gezicht'], 'inkNeck.star': ['Star', 'Ster'], 'inkNeck.bars': ['Bars', 'Strepen'], 'inkNeck.cheek': ['On the cheek', 'Op de wang'],
  inkLegs: ['Calves', 'Kuiten'], 'inkLegs.left': ['Left calf', 'Linkerkuit'], 'inkLegs.right': ['Right calf', 'Rechterkuit'], 'inkLegs.both': ['Both calves', 'Beide kuiten'],
  inkColour: ['Ink colour', 'Inktkleur'], 'inkColour.black': ['Black', 'Zwart'], 'inkColour.blue': ['Blue', 'Blauw'], 'inkColour.red': ['Red', 'Rood'], 'inkColour.green': ['Green', 'Groen'],
}
const en = {}, nl = {}
for (const k in S) { en['cu.' + k] = S[k][0]; nl['cu.' + k] = S[k][1] }
addStrings('en', en)
addStrings('nl', nl)

export const slotName = (s) => t('cu.' + s.id)
export function optionName(s, id) {
  if (id == null) return t('cu.own')
  if (id === 'none') return t('cu.none')
  if (s.range === 'cm') return t('cu.cm', { n: Math.round(id * 100) })
  if (s.range === 'pct') return t('cu.pct', { n: Math.round(id * 100) })
  return t(`cu.${s.id}.${id}`)
}
