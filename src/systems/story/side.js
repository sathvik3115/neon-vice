// Character missions for Tess and Ines. They open beside the main story and stand on their own.
export const SIDE = [
  {
    id: 'engine', who: 'tess', pose: 'smoke', needs: ['slips'], start: { door: 'garage-2', out: 1.6, side: 2.6 }, cash: 2500,
    name: ['Cold Start', 'Koude start'], info: ['Tess wants a rebuilt engine tested by somebody she can replace.', 'Tess wil een gereviseerde motor laten testen door iemand die ze kan vervangen.'],
    sms: ['Not work. Well, work. Personal work. Garage in Little Havana. Do not tell Junior. Tess', 'Geen werk. Nou ja, werk. Privéwerk. Garage in Little Havana. Niets tegen Junior zeggen. Tess'],
    cars: { test: { id: 'kestrel', at: { kerb: [-752, -36] }, color: 0x1f7a5a } },
    cuts: {
      intro: { at: { door: 'garage-2', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0] }, shots: [
        ['tess', ['My father built this engine in our kitchen. My mother cooked round it for a year.', 'Mijn vader bouwde deze motor in onze keuken. Mijn moeder kookte er een jaar omheen.'], { v: 'two' }],
        ['tess', ['He never heard it run. I put it in a Kestrel. Four marks, before the oil gets too hot.', 'Hij heeft hem nooit horen lopen. Ik heb hem in een Kestrel gezet. Vier punten, voordat de olie te heet wordt.'], { do: { tess: 'point' } }],
        ['you', ['Why not drive it yourself?', 'Waarom rij je niet zelf?']],
        ['tess', ['Because I want to stand here and listen.', 'Omdat ik hier wil staan luisteren.'], { v: 'close', do: { tess: null } }],
      ] },
      end: { at: { door: 'garage-2', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0] }, shots: [
        ['tess', ['I heard it from four streets away. All of it.', 'Ik hoorde hem vier straten verderop. Alles.'], { v: 'two' }],
        ['you', ['She pulls to the left.', 'Ze trekt naar links.']],
        ['tess', ['He pulled to the left too. Leave it.', 'Hij trok ook naar links. Laat maar zo.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'test', cut: 'intro', text: ['Get in the Kestrel', 'Stap in de Kestrel'] },
      { k: 'gather', cp: true, bring: ['test'], ride: 'test', r: 9, limit: 190, prop: 'none', points: [{ kerb: [-600, 60] }, { kerb: [-470, 330] }, { kerb: [-740, 445] }, { kerb: [-790, 150] }], text: ['Pass the four marks before the oil overheats', 'Rijd langs de vier punten voordat de olie te heet wordt'] },
      { k: 'goto', bring: ['test'], ride: 'test', stop: true, at: { kerb: [-752, -36] }, r: 9, text: ['Bring the car back to Tess', 'Breng de auto terug naar Tess'] },
    ],
  },
  {
    id: 'father', who: 'tess', pose: 'argue', needs: ['engine', 'convoy'], start: { door: 'garage-2', out: 1.6, side: 2.6 }, cash: 5000, car: 'kestrel',
    name: ['Matching Numbers', 'Originele nummers'], info: ['The other half of the engine is in a car that belongs to the Diamond Set.', 'De andere helft van de motor zit in een auto van de Diamond Set.'],
    sms: ['Found the block with his initials. It is in somebody else\'s car. Somebody bad. Tess', 'Ik heb het blok met zijn initialen gevonden. In de auto van een ander. Een slecht iemand. Tess'],
    cars: { prize: { id: 'navaja', at: { kerb: [880, 60] }, color: 0xf0e0b0 } },
    cuts: {
      intro: { at: { door: 'garage-2', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0] }, shots: [
        ['tess', ['There were two engines. We sold one when the rent came. Look, his initials, on the block.', 'Er waren twee motoren. Eentje verkochten we toen de huur kwam. Kijk, zijn initialen, op het blok.'], { v: 'two', do: { tess: 'read' } }],
        ['you', ['Who has it now?', 'Wie heeft hem nu?']],
        ['tess', ['A Diamond who uses it to drive to breakfast. BREAKFAST. In third gear.', 'Een Diamond die er mee naar zijn ontbijt rijdt. ONTBIJT. In zijn drie.'], { do: { tess: 'argue' } }],
      ] },
      end: { at: { door: 'garage-2', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0] }, shots: [
        ['tess', ['Both of them, one floor. My mother would complain about the smell.', 'Allebei, op één vloer. Mijn moeder zou over de geur klagen.'], { v: 'two' }],
        ['tess', ['Take the Kestrel. Really. I only need the sound once a week, so drive past.', 'Neem de Kestrel. Echt. Ik hoef het geluid maar één keer per week, dus rij langs.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'goto', cut: 'intro', at: { kerb: [880, 60] }, r: 26, text: ['Find the Navaja in Washington Beach', 'Zoek de Navaja in Washington Beach'], enter: (R) => R.car('prize') },
      { k: 'kill', cp: true, at: { kerb: [880, 60] }, spread: 12, look: 'diamonds', foes: ['pistol', 'smg', 'bat'], text: ['Deal with the owners', 'Reken af met de eigenaars'] },
      { k: 'board', car: 'prize', text: ['Take the Navaja', 'Neem de Navaja'] },
      { k: 'lose', cp: true, bring: ['prize'], wanted: 2, text: ['Lose the police', 'Schud de politie af'] },
      { k: 'goto', cp: true, bring: ['prize'], ride: 'prize', stop: true, at: { kerb: [-752, -36] }, r: 9, text: ['Bring the car to Tess, gently', 'Breng de auto voorzichtig naar Tess'] },
    ],
  },
  {
    id: 'logbook', who: 'ines', pose: 'watch', needs: ['room'], start: [650, 1444], cash: 2500,
    name: ['Dead Reckoning', 'Gegist bestek'], info: ['Ines lost a ship eleven years ago. The sea has started to give pieces back.', 'Ines verloor elf jaar geleden een schip. De zee geeft er nu stukken van terug.'],
    sms: ['The current turned. I need another pair of eyes on the water. No cargo this time. Caldera', 'De stroming is gedraaid. Ik heb een extra paar ogen op het water nodig. Deze keer geen lading. Caldera'],
    cars: { boat: { id: 'skipper', kind: 'boat', at: { berth: 18 } } },
    cuts: {
      intro: { at: { x: 650, z: 1444, yaw: 1.57 }, you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['The Paloma. Nine metres, one engine, one brother.', 'De Paloma. Negen meter, één motor, één broer.'], { v: 'two', do: { ines: null } }],
        ['you', ['I am sorry.', 'Het spijt me.']],
        ['ines', ['He is fine. He sells carpets in Tampa. He sank her for the insurance and never told me.', 'Het gaat prima met hem. Hij verkoopt tapijt in Tampa. Hij liet haar zinken voor de verzekering en heeft het me nooit verteld.'], { v: 'over' }],
        ['ines', ['I want the pieces. Then I want to post them to Tampa.', 'Ik wil de stukken. Daarna wil ik ze naar Tampa sturen.'], { v: 'close' }],
      ] },
      end: { at: { x: 650, z: 1444, yaw: 1.57 }, you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['Her logbook. The last page says: weather excellent.', 'Haar logboek. Op de laatste bladzijde staat: weer uitstekend.'], { v: 'two', do: { ines: 'read' } }],
        ['you', ['Express post?', 'Per expres versturen?']],
        ['ines', ['No. I will bring it myself. By sea. He will see me coming for hours.', 'Nee. Ik breng het zelf. Over zee. Dan ziet hij me uren aankomen.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'boat', cut: 'intro', text: ['Take the Skipper', 'Neem de Skipper'] },
      { k: 'gather', cp: { x: 664, z: 1458 }, bring: ['boat'], ride: 'boat', sea: true, r: 9, points: [[560, 1600], [760, 1660], [960, 1640], [1120, 1540]], text: ['Search the water for pieces of the Paloma', 'Zoek op het water naar stukken van de Paloma'] },
      { k: 'goto', cp: { x: 664, z: 1458 }, bring: ['boat'], ride: 'boat', at: { x: 694, z: 1482, y: 0.4, water: true }, r: 18, text: ['Return to the marina', 'Ga terug naar de jachthaven'] },
    ],
  },
  {
    id: 'storm', who: 'ines', pose: 'watch', needs: ['logbook', 'vault'], start: [372, 1352], cash: 6000,
    name: ['Small Craft Warning', 'Waarschuwing voor kleine vaartuigen'], info: ['A friend of Ines is stuck on a roof on Vice Point with the wrong people downstairs.', 'Een vriend van Ines zit vast op een dak op Vice Point, met de verkeerde mensen beneden.'],
    sms: ['A friend went up when he should have gone out. Heliport. Hurry. Caldera', 'Een vriend ging omhoog toen hij naar buiten had moeten gaan. Helihaven. Snel. Caldera'],
    cars: { bird: { id: 'dragonfly', kind: 'heli', at: { pad: 3 } } },
    cuts: {
      intro: { at: [372, 1352], you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['My brother came to say sorry. He met the Diamond Set first.', 'Mijn broer kwam sorry zeggen. Hij kwam eerst de Diamond Set tegen.'], { v: 'two' }],
        ['you', ['The one from Tampa?', 'Die uit Tampa?']],
        ['ines', ['He is on a hotel roof with a carpet over his head. I would laugh, but later.', 'Hij zit op een hoteldak met een tapijt over zijn hoofd. Ik zou lachen, maar later.'], { v: 'close' }],
      ] },
      end: { at: [372, 1352], you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['He cried for nine minutes. I timed it.', 'Hij heeft negen minuten gehuild. Ik heb het bijgehouden.'], { v: 'two' }],
        ['you', ['And you?', 'En jij?']],
        ['ines', ['There was some wind in my eyes. Two minutes.', 'Er waaide wat wind in mijn ogen. Twee minuten.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'bird', cut: 'intro', text: ['Take the helicopter', 'Neem de helikopter'] },
      { k: 'fetch', cp: { x: 370, z: 1350 }, bring: ['bird'], ride: 'bird', who: 'brother', from: { x: 792, y: 16.87, z: -955, fixed: true }, at: { pad: 9 }, r: 9, limit: 260, text: ['Pick up the man on the roof at Vice Point', 'Haal de man van het dak op Vice Point'], shout: ['Is she angry? Tell me she is angry, silence is worse!', 'Is ze boos? Zeg dat ze boos is, stilte is erger!'] },
      { k: 'goto', cp: { x: 370, z: 1350 }, bring: ['bird'], with: ['brother'], drop: ['brother'], ride: 'bird', stop: true, at: { pad: 3 }, r: 10, high: 6, text: ['Fly him back to Ines', 'Vlieg hem terug naar Ines'] },
    ],
  },
]
