// Names for the street map. All of them our own; Ocean Drive and the districts were in the game already.
// Numbers are the streets that atlas-streets.mjs finds; long ones change name on the way.
const NAMES = {
  0: (x, z) => (z > -1010 ? 'Cinder Street' : x < -485 ? 'Arena Way' : z < -1560 || x > -430 ? 'Exchange Loop' : 'Paragon Avenue'),
  1: 'Arena Circle', 2: 'Turnstile Lane',
  3: (x, z) => (z < -930 ? 'Ledger Avenue' : x < -480 && z > 440 ? 'Cargo Way' : z > 800 ? 'Drydock Road' : 'Sundial Boulevard'),
  4: (x) => (x < -150 ? 'Skyline Boulevard' : x < 760 ? 'Coral Causeway' : 'Palisade Avenue'),
  5: 'Backlot Loop',
  6: (x, z) => (z > 90 ? 'Flamingo Avenue' : x < 860 && z < -860 || z < -1470 ? 'Galleria Drive' : 'Atlantic Parade'),
  7: 'Lantern Street', 8: 'Mimosa Street', 9: 'Hibiscus Avenue', 10: 'Parasol Street',
  11: (x, z) => (z < -900 ? 'Bayline Drive' : z > 800 ? 'Anchor Road' : 'Sundial Boulevard'),
  12: 'Jacaranda Avenue', 13: 'Fern Court', 14: 'Depot Lane', 15: 'Orchid Street', 16: 'Magnolia Street', 17: 'Villa Crescent', 18: 'Juniper Court',
  19: 'Calypso Street', 20: 'Tamarind Lane', 21: (x) => (x < -330 ? 'Marigold Street' : x < 560 ? 'Links Causeway' : 'Fairway Street'), 22: 'Clubhouse Drive',
  23: 'Heron Street', 24: 'Egret Street', 25: 'Soleil Street', 26: 'Baptiste Street', 27: 'Wren Lane', 28: 'Ibis Street', 29: 'Celestine Avenue', 30: 'Cabana Close', 31: 'Scrapyard Road',
  32: (x) => (x < 250 ? 'Harbour Causeway' : 'Lagoon Drive'), 33: 'Mango Street', 34: 'Marina Way', 35: 'Guava Street', 36: 'Avenida Sol', 37: 'Calle Luna',
  38: (x, z) => (x < 470 && z > 900 ? 'South Point Drive' : 'Ocean Drive'), 39: 'Calle Rosa', 40: 'Estate Lane', 41: 'Monterey Avenue', 42: 'Calle Perla', 43: 'Pelican Causeway',
  44: 'Seashell Street', 45: 'Sandpiper Lane', 46: 'Terminal Loop', 47: 'Avenida Mariposa', 48: 'Hangar Road', 49: 'Citrus Lane', 50: 'Tide Lane',
  51: (x, z) => (x < -1130 || z < 400 ? 'Perimeter Road' : 'Airport Road'), 52: 'Departures Way', 53: 'Grand Palm Avenue', 54: 'Grand Palm Avenue', 55: 'Conch Street', 56: 'Aster Street', 57: 'South Point Drive',
  58: 'Customs Lane', 59: 'Freight Road', 60: 'Quay Street', 61: 'Starlight Street', 62: 'Freight Road', 63: 'Dahlia Street', 64: 'Pilot Street', 65: 'Driftwood Lane', 66: 'Lime Court', 67: 'Saffron Street',
  68: 'Estate Crescent', 69: 'Container Row', 70: 'Crane Row',
}
export const nameOf = (id, x, z) => { const n = NAMES[id]; return typeof n === 'function' ? n(x, z) : n }

// how a street is drawn: 3 main road, 2 through road, 1 side street
const MAIN = ['Skyline Boulevard', 'Coral Causeway', 'Links Causeway', 'Harbour Causeway', 'Pelican Causeway', 'Sundial Boulevard', 'Ocean Drive', 'Atlantic Parade', 'Palisade Avenue']
const THROUGH = ['Flamingo Avenue', 'Airport Road', 'Grand Palm Avenue', 'South Point Drive', 'Drydock Road', 'Monterey Avenue', 'Ledger Avenue', 'Paragon Avenue', 'Bayline Drive', 'Lagoon Drive', 'Cargo Way', 'Galleria Drive', 'Anchor Road', 'Fairway Street', 'Marigold Street', 'Hibiscus Avenue', 'Celestine Avenue', 'Avenida Sol', 'Exchange Loop', 'Cinder Street', 'Perimeter Road']
export const classOf = (n) => (MAIN.includes(n) ? 3 : THROUGH.includes(n) ? 2 : 1)

// [name in src/world/Nav.js, x, z] where the big label goes
export const DISTRICTS = [
  ['Marlin Memorial Stadium', -935, -1565], ['Bayside International', -1120, 760], ['Neonport', -560, 1075], ['Little Havana', -640, 300], ['Little Haiti', -590, -330],
  ['Downtown', -300, -1330], ['Coral Island', 395, -1270], ['Pelican Island', -40, 170], ['Palm Links', 440, -430], ['Neon Point', 850, -720], ['Flamingo Beach', 700, 250], ['Ocean Beach', 500, 960],
]

// Landmarks: [kind, x, z, English, Dutch (left out when the same)]. Kinds: l landmark, w water, b beach, i island, r bridge
export const PLACES = [
  ['w', 40, -560, 'Neon Bay'], ['w', -140, 440, 'Lower Bay', 'Zuidbaai'], ['w', 150, -1650, 'North Inlet', 'Noordelijke Inham'], ['w', 1330, 900, 'Atlantic Ocean', 'Atlantische Oceaan'], ['w', 60, 1450, 'Harbour Mouth', 'Havenmond'],
  ['b', 1180, -640, 'Atlantic Beach', 'Atlantic Beach'], ['b', 960, 900, 'Ocean Beach Sands', 'Strand van Ocean Beach'], ['b', -700, -1000, 'West Shore', 'Westoever'],
  ['l', 1190, -1040, 'Dune Raceway', 'Duinencircuit'], ['l', 830, -1390, 'Neon Point Galleria'], ['l', -75, -1690, 'Hillside Track', 'Heuvelcircuit'], ['l', 435, -510, 'Links Clubhouse', 'Clubhuis'],
  ['l', 30, 335, 'Pelican Mansion', 'Villa Pelican'], ['l', 505, 120, 'Marina Pier', 'Marinapier'], ['l', 960, 60, 'Coral Grand Resort'], ['l', 415, 705, 'Palmetto Arcade'],
  ['l', -1035, 620, 'Terminal'], ['l', -1255, 200, 'Air Base', 'Luchtbasis'], ['l', -1260, 940, 'Runways', 'Startbanen'], ['l', -240, 1080, 'Freighter Dock', 'Vrachtkade'], ['l', -600, 1010, 'Boatyard', 'Scheepswerf'],
  ['l', -880, -330, 'Scrapyard', 'Schroothoop'], ['l', -640, 590, 'Little Havana Park', 'Park van Little Havana'], ['l', 150, 1060, 'Yacht Harbour', 'Jachthaven'], ['l', 860, 1480, 'South Point Light', 'Vuurtoren South Point'], ['l', -690, -20, 'Kiln Yard', 'Steenoven'],
  ['r', 90, -1320, 'Coral Causeway'], ['r', -60, -262, 'Links Causeway'], ['r', -40, 690, 'Harbour Causeway'], ['r', 380, 216, 'Pelican Causeway'],
]
