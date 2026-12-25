import { addStrings } from '../../ui/i18n.js'

const L = {
  app: ['Calendar', 'Agenda'], title: ['City calendar', 'Stadsagenda'], sub: ['Day {n}', 'Dag {n}'], from: ['City of Neon', 'Gemeente Neon'],
  today: ['Today, {h}', 'Vandaag, {h}'], now: ['Now', 'Nu bezig'], tomorrow: ['Tomorrow', 'Morgen'], indays: ['In {n} days', 'Over {n} dagen'], route: ['Waypoint set', 'Bestemming gezet'],
  'n.carnival': ['Ocean Carnival', 'Ocean Carnaval'], 'd.carnival': ['Ocean Drive turns into one long party. Stalls, music and far too much confetti.', 'Ocean Drive wordt één lang feest. Kraampjes, muziek en veel te veel confetti.'],
  'n.heat': ['Heat wave', 'Hittegolf'], 'd.heat': ['Very hot today. Stay in the shade at noon and keep an eye on your engine.', 'Vandaag erg heet. Blijf rond het middaguur in de schaduw en let op je motor.'],
  'n.marathon': ['Bay Marathon', 'Baai Marathon'], 'd.marathon': ['Ocean Drive is closed for the runners until half past eleven.', 'Ocean Drive is tot half twaalf afgesloten voor de lopers.'],
  'n.carshow': ['Chrome & Palms car show', 'Autoshow Chrome & Palms'], 'd.carshow': ['Two days of polished bonnets on the lawn by the beach. Look, do not touch.', 'Twee dagen gepoetste motorkappen op het gras bij het strand. Kijken mag, aankomen niet.'],
  'n.fireworks': ['Bay Lights', 'Baailicht'], 'd.fireworks': ['Fireworks over the bay tonight from nine.', 'Vanavond vanaf negen uur vuurwerk boven de baai.'],
  'n.election': ['City elections', 'Gemeenteverkiezingen'], 'd.election': ['Delmar or Okafor? The whole city hangs full of faces.', 'Delmar of Okafor? De hele stad hangt vol gezichten.'],
  'n.voted': ['Election result', 'Uitslag verkiezingen'], 'd.voted': ['The votes are counted. The posters come down tonight.', 'De stemmen zijn geteld. Vanavond gaan de posters weg.'],
  'n.hurricane': ['Hurricane warning', 'Orkaanwaarschuwing'], 'd.hurricane': ['Hurricane warning from three o\'clock. Shops close early. Stay indoors.', 'Orkaanwaarschuwing vanaf drie uur. Winkels sluiten eerder. Blijf binnen.'],
  'n.festival': ['Neon Nights festival', 'Festival Neon Nights'], 'd.festival': ['Neon Nights on the beach lawn, from six until late.', 'Neon Nights op het strandgras, van zes uur tot laat.'],
  'n.holiday': ['Winter holidays', 'Winterfeest'], 'd.holiday': ['The lights are on in the palms and the big tree stands by the beach.', 'De lampjes in de palmen branden en de grote boom staat bij het strand.'],
  'n.newyear': ['New Year\'s Eve', 'Oudejaarsavond'], 'd.newyear': ['Fireworks over the bay tonight, from nine until midnight.', 'Vanavond vuurwerk boven de baai, van negen uur tot middernacht.'],
}
addStrings('en', Object.fromEntries(Object.keys(L).map((k) => ['season.' + k, L[k][0]])))
addStrings('nl', Object.fromEntries(Object.keys(L).map((k) => ['season.' + k, L[k][1]])))
