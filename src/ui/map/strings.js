// The words of the map, English and Dutch.
import { addStrings } from '../i18n.js'

const S = {
  'map.hint': ['Click a spot for details, right click for a route', 'Klik op een plek voor details, rechtsklik voor een route'],
  'map.hintTouch': ['Tap a spot for details, hold for a route', 'Tik op een plek voor details, houd vast voor een route'],
  'map.style': ['Map style', 'Kaartstijl'], 'map.style.atlas': ['Atlas', 'Atlas'], 'map.style.aerial': ['Aerial', 'Luchtfoto'],
  'map.search': ['Find a place, street or district', 'Zoek een plek, straat of wijk'], 'map.nothing': ['Nothing found', 'Niets gevonden'], 'map.clear': ['Clear', 'Wissen'],
  'map.near': ['Nearest', 'Dichtstbij'], 'map.near.none': ['None on the map', 'Niets op de kaart'],
  'map.near.hospital': ['Hospital', 'Ziekenhuis'], 'map.near.ammo': ['Weapons', 'Wapens'], 'map.near.garage': ['Garage', 'Garage'], 'map.near.safehouse': ['Safehouse', 'Schuiladres'], 'map.near.food': ['Food', 'Eten'], 'map.near.clothes': ['Clothes', 'Kleding'],
  'map.marks': ['My markers', 'Mijn markeringen'], 'map.marks.none': ['None yet. Pick a spot and choose Mark.', 'Nog geen. Kies een plek en dan Markeer.'], 'map.marks.all': ['Remove all', 'Alles weg'], 'map.marks.full': ['All ten markers are in use', 'Alle tien markeringen zijn in gebruik'],
  'map.kinds': ['On the map', 'Op de kaart'], 'map.layers': ['Layers', 'Lagen'], 'map.panel': ['Legend', 'Legenda'], 'map.panel.close': ['Fold away', 'Inklappen'],
  'map.layer.turf': ['Gang turf', 'Bendegebied'], 'map.layer.police': ['Police search', 'Politiezoekgebied'], 'map.layer.roads': ['Closed roads, queues', 'Afgesloten wegen, files'], 'map.layer.happen': ['Weather and events', 'Weer en evenementen'],
  'map.layer.found': ['Packages found', 'Gevonden pakketjes'], 'map.layer.own': ['My property', 'Mijn vastgoed'], 'map.layer.players': ['Other players', 'Andere spelers'], 'map.layer.fog': ['Dim unexplored parts', 'Onbekend gebied dimmen'],
  'map.explored': ['Explored', 'Verkend'], 'map.show': ['Show {name}', 'Toon {name}'], 'map.next': ['Next {name}', 'Volgende {name}'],
  'map.route': ['Set route', 'Route'], 'map.unroute': ['Clear route', 'Route wissen'], 'map.mark': ['Mark', 'Markeer'], 'map.unmark': ['Remove', 'Verwijder'], 'map.zoomTo': ['Zoom in', 'Inzoomen'],
  'map.pin': ['Marker {n}', 'Markering {n}'], 'map.colour': ['Colour {n}', 'Kleur {n}'], 'map.spot': ['Unnamed spot', 'Naamloze plek'], 'map.water': ['Open water', 'Open water'],
  'map.sort.spot': ['Spot', 'Plek'], 'map.sort.street': ['Street', 'Straat'], 'map.sort.district': ['District', 'Wijk'], 'map.sort.landmark': ['Landmark', 'Herkenningspunt'], 'map.sort.water': ['Water', 'Water'], 'map.sort.beach': ['Beach', 'Strand'], 'map.sort.island': ['Island', 'Eiland'], 'map.sort.bridge': ['Bridge', 'Brug'],
  'map.group': ['{n} places here', '{n} plekken hier'], 'map.more': ['and {n} more', 'en nog {n}'],
  'map.i.away': ['{d}, {t} by car', '{d}, {t} met de auto'], 'map.i.straight': ['{d} away', '{d} hiervandaan'], 'map.i.here': ['You are here', 'Hier ben je'],
  'map.i.open': ['Open until {h}', 'Open tot {h}'], 'map.i.closed': ['Closed until {h}', 'Dicht tot {h}'], 'map.i.always': ['Always open', 'Altijd open'], 'map.i.robbed': ['Closed after a robbery', 'Dicht na een overval'], 'map.i.hours': ['{a} to {b}', '{a} tot {b}'],
  'map.i.sale': ['For sale: ${n}', 'Te koop: ${n}'], 'map.i.own': ['Yours', 'Van jou'], 'map.i.income': ['${n} a day', '${n} per dag'], 'map.i.due': ['${n} waiting for you', '${n} ligt klaar'], 'map.i.nodue': ['Till is empty', 'Kassa is leeg'],
  'map.i.giver': ['Mission from {who}', 'Missie van {who}'], 'map.i.race': ['{km} km, prize ${n}', '{km} km, prijs ${n}'], 'map.i.best': ['Best time {n}', 'Beste tijd {n}'], 'map.i.wins': ['Won {n} times', '{n} keer gewonnen'],
  'map.i.turf': ['{f} turf, {s}', 'Gebied van {f}, {s}'], 'map.i.found': ['Found', 'Gevonden'], 'map.i.team': ['Plays for the {team}', 'Speelt voor de {team}'],
  'map.way': ['Route', 'Route'], 'map.arrived': ['You have arrived', 'Je bent er'],
  'map.turn.L': ['turn left', 'links af'], 'map.turn.R': ['turn right', 'rechts af'], 'map.turn.U': ['turn round', 'omkeren'], 'map.turn': ['{d}, {turn}', '{d}, {turn}'],
  'map.min': ['{n} min', '{n} min'], 'map.sec': ['{n} s', '{n} s'],
  'map.k.move': ['Move', 'Schuiven'], 'map.k.zoom': ['Zoom', 'Zoomen'], 'map.k.select': ['Select', 'Kiezen'], 'map.k.find': ['Search', 'Zoeken'], 'map.k.me': ['Centre on me', 'Naar mij'], 'map.k.back': ['Back', 'Terug'],
  'map.kind.pin': ['My marker', 'Mijn markering'],
  'controls.mapBig': ['Larger minimap', 'Grotere minikaart'], 'controls.mapMove': ['Move over the map', 'Over de kaart schuiven'], 'controls.mapZoom': ['Zoom the map', 'Kaart zoomen'], 'controls.mapRoute': ['Route on the map', 'Route op de kaart'], 'controls.mapNear': ['Nearest places on the map', 'Dichtstbijzijnde plekken op de kaart'], 'controls.mapFind': ['Search the map', 'Zoeken op de kaart'],
  'settings.group.map': ['Map', 'Kaart'], 'settings.mapNorth': ['Minimap points north', 'Minikaart naar het noorden'], 'settings.mapShape': ['Minimap shape', 'Vorm minikaart'], 'settings.mapShape.round': ['Round', 'Rond'], 'settings.mapShape.square': ['Square', 'Vierkant'],
  'settings.mapSize': ['Minimap size', 'Grootte minikaart'], 'settings.mapSize.small': ['Small', 'Klein'], 'settings.mapSize.normal': ['Normal', 'Normaal'], 'settings.mapSize.large': ['Large', 'Groot'], 'settings.mapFog': ['Dim unexplored parts', 'Onbekend gebied dimmen'], 'settings.mapStyle': ['Map style', 'Kaartstijl'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[i]])))
