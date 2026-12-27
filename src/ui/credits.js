// Who made what this game is built from. The motion capture line is a condition of its source: keep the wording.
import { h } from './dom.js'
import { addStrings } from './i18n.js'

addStrings('en', {
  'menu.credits': 'Credits', 'credits.motion': 'Movement', 'credits.motionText': 'Other movements come from Adobe Mixamo.',
  'credits.models': 'Models', 'credits.modelsText': 'People, animals, plants, furniture, weapons, cars, motorbikes, boats, aircraft and machines are based on model packs published on Sketchfab, converted, repaired, rigged and repainted for this game. Names, badges and markings in the city are invented.',
  'credits.software': 'Software', 'credits.softwareText': 'three.js, three-mesh-bvh and PeerJS, used under the MIT licence.',
  'credits.note': 'A free, non-commercial fan project. Not connected to, or approved by, any game company.',
})
addStrings('nl', {
  'menu.credits': 'Credits', 'credits.motion': 'Beweging', 'credits.motionText': 'Andere bewegingen komen uit Adobe Mixamo.',
  'credits.models': 'Modellen', 'credits.modelsText': 'Mensen, dieren, planten, meubels, wapens, auto\'s, motoren, boten, vliegtuigen en machines zijn gebaseerd op modelpakketten die op Sketchfab staan, en zijn voor dit spel omgezet, hersteld, van een skelet voorzien en overgeschilderd. Namen, emblemen en opschriften in de stad zijn verzonnen.',
  'credits.software': 'Software', 'credits.softwareText': 'three.js, three-mesh-bvh en PeerJS, gebruikt onder de MIT-licentie.',
  'credits.note': 'Een gratis, niet-commercieel fanproject. Niet verbonden aan of goedgekeurd door een gamebedrijf.',
})
// as asked for by the library itself, in its own words
const CMU = 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.'

export const creditsPanel = () => h('div.credits', null,
  h('h3', { t: 'credits.motion' }), h('p', { lang: 'en' }, CMU), h('p', { t: 'credits.motionText' }),
  h('h3', { t: 'credits.models' }), h('p', { t: 'credits.modelsText' }),
  h('h3', { t: 'credits.software' }), h('p', { t: 'credits.softwareText' }),
  h('p.small', { t: 'credits.note' }))
