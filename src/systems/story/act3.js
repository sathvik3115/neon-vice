// Act three: the garden gets weeded.
export const ACT3 = [
  {
    id: 'cross', act: 3, who: 'odette', pose: 'read', needs: ['cells'], start: { door: 'cafe-3', out: 1.4, side: 1.6 }, cash: 9000, flag: 'lionel',
    name: ['Cross-Examination', 'Kruisverhoor'], info: ['Lionel Pruitt has a ticket, a suitcase and the only copy of the ledger. Stop him before the airport.', 'Lionel Pruitt heeft een ticket, een koffer en het enige exemplaar van het grootboek. Stop hem voor het vliegveld.'],
    sms: ['One lawyer, one ticket, one way. We should see him off. Odette', 'Eén advocaat, één ticket, enkele reis. We moeten hem uitzwaaien. Odette'],
    cars: { mine: { id: 'riptide', at: { kerb: [628, 991] }, color: 0x14101c }, limo: { id: 'phantasma', at: { kerb: [788, 351] }, color: 0xcfd6e6 }, tail: { id: 'belmonte', at: { kerb: [760, 300] }, color: 0x2a1440 } },
    cuts: {
      intro: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.1], cast: { odette: [0, 0.2, 0], tess: [1.5, 1.2, 250] }, shots: [
        ['odette', ['Lionel flies at six. With our ledger, under his own name. Arrogance saves so much time.', 'Lionel vliegt om zes uur. Met ons grootboek, onder zijn eigen naam. Arrogantie bespaart zo veel tijd.'], { v: 'wide' }],
        ['tess', ['He drives a Phantasma. V-twelve, no soul. And his brakes are mine, remember. They squeal. Listen for the squeal.', 'Hij rijdt een Phantasma. Twaalf cilinders, geen ziel. En zijn remmen zijn van mij. Ze piepen. Let op het piepen.'], { of: ['tess', 'odette'], do: { tess: 'argue' } }],
        ['odette', ['Alive, please. I have one question, and he charges for silence.', 'Levend, graag. Ik heb één vraag, en voor zwijgen rekent hij.'], { v: 'close' }],
      ] },
      end: { at: (R) => ({ kerb: [R.caught.x, R.caught.z] }), you: [2.6, 2.4, 180], cast: { lionel: [2.6, 0.4, 0] }, shots: [
        ['lionel', ['Let us not be hasty. I can offer a settlement.', 'Laten we niets overhaasten. Ik kan een schikking aanbieden.'], { v: 'two', do: { lionel: 'handsup' } }],
        ['you', ['Junior sat in a cell while you had tea.', 'Junior zat in een cel terwijl jij thee dronk.']],
        ['lionel', ['Vane closes on Club Neon tonight. After that the shore is his, and the ledger is fiction. Take it. Please.', 'Vane neemt vanavond Club Neon over. Daarna is de kust van hem en is het grootboek fictie. Neem het. Alsjeblieft.'], { v: 'over', do: { lionel: 'handsup' } }],
        ['you', ['You are free to go, Lionel. Your phone number is not.', 'Je mag gaan, Lionel. Je telefoonnummer blijft hier.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'mine', cut: 'intro', gun: ['smg'], text: ['Get in the car', 'Stap in de auto'] },
      { k: 'goto', bring: ['mine'], ride: true, at: { kerb: [700, 420] }, r: 14, text: ['Drive to Harbour House', 'Rijd naar Harbour House'] },
      { k: 'chase', cp: true, near: ['mine'], car: 'limo', driver: 'cast:lionel', keep: true, look: 'diamonds', guns: [null, 'smg'], surrender: true, escort: [{ car: 'tail', guns: ['smg', 'pistol'] }], goal: { kerb: [-870, 640] }, speed: 22, wait: 4, text: ['Stop Lionel before he reaches the airport', 'Stop Lionel voordat hij bij het vliegveld is'], say: [['tess', ['Hear that squeal? That is my work!', 'Hoor je dat gepiep? Dat is mijn werk!']]] },
      { k: 'kill', foes: [], here: true, look: 'diamonds', text: ['Deal with his guards', 'Reken af met zijn bewakers'] },
    ],
  },
  {
    id: 'closing', act: 3, who: 'coco', pose: 'smoke', needs: ['cross'], start: { door: 'nightclub-1', out: 1.5, side: 1.8 }, cash: 12000, prop: 'nightclub-1', rep: { dockers: 0.1, diamonds: -0.2 },
    name: ['Closing Time', 'Sluitingstijd'], info: ['Vane\'s people come to collect Club Neon at midnight. The band keeps playing.', 'De mensen van Vane komen Club Neon ophalen. De band speelt door.'],
    sms: ['Darling. The flowers have arrived. He always sends flowers first. Come to the club. Coco', 'Schat. De bloemen zijn er. Hij stuurt altijd eerst bloemen. Kom naar de club. Coco'],
    after: ['Half the takings are yours. The other half is also yours, but let me pretend. Coco', 'De helft van de omzet is voor jou. De andere helft ook, maar laat mij doen alsof. Coco'],
    cars: {},
    world: (S) => S.game.gangs?.take('prawn', 'dockers', 'story'),
    cuts: {
      intro: { at: { door: 'nightclub-1', out: 0.8 }, you: [0.3, 2.3], cast: { coco: [0, 0.2, 0], ines: [1.6, 1.1, 250] }, shots: [
        ['coco', ['White lilies. A hundred of them. Do you know what he writes on the card? Nothing.', 'Witte lelies. Honderd stuks. Weet je wat hij op het kaartje schrijft? Niets.'], { v: 'wide', do: { coco: 'argue' } }],
        ['you', ['We could close for one night.', 'We kunnen één avond dichtgaan.']],
        ['coco', ['I have not closed since the hurricane. The roof was in Bimini, darling, and we did two shows.', 'Ik ben sinds de orkaan niet dicht geweest. Het dak lag in Bimini, schat, en we deden twee shows.']],
        ['ines', ['Pressure is falling. Three waves, then the eye.', 'De druk daalt. Drie golven, dan het oog.'], { of: ['ines', 'coco'], do: { ines: 'watch' } }],
      ] },
      end: { at: { door: 'nightclub-1', out: 0.8 }, you: [0.3, 2.3], cast: { coco: [0, 0.2, 0], odette: [1.6, 1.1, 250] }, shots: [
        ['coco', ['They ran! In Italian shoes! I will treasure it.', 'Ze renden! Op Italiaanse schoenen! Dat vergeet ik nooit.'], { v: 'two', do: { coco: 'dance' } }],
        ['odette', ['The ledger, the club, the beach. Vane has one address left.', 'Het grootboek, de club, het strand. Vane heeft nog één adres.'], { of: ['odette', 'coco'] }],
        ['you', ['Starfish Island.', 'Starfish Island.']],
        ['odette', ['He will be in the garden. He is always in the garden.', 'Hij is in de tuin. Hij is altijd in de tuin.'], { v: 'close', of: ['odette', 'you'] }],
      ] },
    },
    stages: [
      { k: 'hold', cut: 'intro', gun: ['smg', 'shotgun'], friends: ['smg', 'shotgun'], at: { door: 'nightclub-1', out: 7 }, r: 28, time: 80, look: 'diamonds', waves: [['pistol', 'pistol', 'smg'], ['smg', 'smg', 'pistol'], ['smg', 'shotgun', 'rifle', 'pistol']], text: ['Defend Club Neon', 'Verdedig Club Neon'], say: [['coco', ['Louder, boys! They are off beat!', 'Harder, jongens! Ze lopen uit de maat!']]] },
      { k: 'kill', cp: true, at: { door: 'nightclub-1', out: 26 }, spread: 16, look: 'diamonds', foes: ['smg', 'pistol', 'shotgun'], boss: { look: 'diamonds', weapon: 'rifle', hp: 380, name: 'Facet' }, text: ['Defeat Facet, who runs the Diamond Set', 'Versla Facet, de baas van de Diamond Set'] },
    ],
  },
  {
    id: 'starfish', act: 3, who: 'odette', pose: 'watch', needs: ['closing'], start: { door: 'cafe-3', out: 1.4, side: 1.6 }, cash: 25000, prop: 'garage-4', flag: 'end', rep: { dockers: 0.2 },
    name: ['Starfish', 'Zeester'], info: ['One bridge, one gate, one garden. End it.', 'Eén brug, één poort, één tuin. Maak er een eind aan.'],
    sms: ['Everybody is here. I counted twice. Odette', 'Iedereen is er. Ik heb twee keer geteld. Odette'],
    after: ['I have opened a file with your name on it. It has nothing in it. That is a compliment. Odette', 'Ik heb een dossier met jouw naam geopend. Er zit niets in. Dat is een compliment. Odette'],
    cars: { limo: { id: 'limo', at: { kerb: [628, 991] }, color: 0x15151c } },
    cuts: {
      intro: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.3], cast: { odette: [0, 0, 0], tess: [1.6, 1, 250], ines: [-1.6, 1, 110], junior: [2.2, 2.4, 240] }, shots: [
        ['odette', ['Fourteen guards at the gate, ten in the garden, and Volk.', 'Veertien bewakers bij de poort, tien in de tuin, en Volk.'], { v: 'wide' }],
        ['junior', ['That is Volk, so that is like, five more.', 'Dat is Volk, dus dat is er zeg maar vijf bij.'], { of: ['junior', 'odette'] }],
        ['ines', ['No wind at all. The sea is waiting too.', 'Helemaal geen wind. De zee wacht ook.'], { of: ['ines', 'odette'], do: { ines: 'watch' } }],
        ['tess', ['I tuned the limousine. Do not ask why. I was nervous.', 'Ik heb de limousine opgevoerd. Vraag niet waarom. Ik was zenuwachtig.'], { of: ['tess', 'odette'], do: { tess: 'shrug' } }],
        ['you', ['One suitcase, no plan. Look at us now.', 'Eén koffer, geen plan. En kijk ons nu.'], { v: 'over', to: 'odette' }],
      ] },
      garden: { at: { x: 60, z: 280, yaw: 1.57 }, cast: { vane: [0.6, 0, 300], volk: [-0.8, 0.6, 90] }, shots: [
        ['vane', ['Do you hear that? They are walking on the lawn.', 'Hoor je dat? Ze lopen over het gazon.'], { v: 'two' }],
        ['volk', ['I will stop them.', 'Ik hou ze tegen.'], { v: 'over' }],
        ['vane', ['Mind the orchids. And tell the pilot to start the engine.', 'Let op de orchideeën. En zeg de piloot dat hij de motor start.'], { v: 'close', do: { vane: null } }],
      ] },
      end: { at: { x: -52, z: 208, yaw: 0.8 }, you: [0.2, 2.4], cast: { vane: [0, 0, 0] }, shots: [
        ['vane', ['Eleven years I grew this coast. You have been here for one summer.', 'Elf jaar heb ik deze kust gekweekt. Jij bent hier één zomer.'], { v: 'wide', do: { vane: null } }],
        ['you', ['You bought it. The people you planted over were already here.', 'Je hebt haar gekocht. De mensen waar je overheen plantte waren er al.']],
        ['vane', ['And what will you do with it? You do not even garden.', 'En wat ga jij ermee doen? Je tuiniert niet eens.'], { v: 'over' }],
        ['you', ['I will leave the gate open.', 'Ik laat het hek open.'], { v: 'low' }],
        ['vane', ['Sergeant Huckaby is at my gate, I presume. Laughing.', 'Brigadier Huckaby staat bij mijn poort, neem ik aan. Te lachen.'], { v: 'close', do: { vane: 'shrug' } }],
        [null, null, { v: 'high', s: 5, of: ['you', 'vane'] }],
      ] },
    },
    stages: [
      { k: 'board', car: 'limo', cut: 'intro', gun: ['rifle', 'smg'], text: ['Get in the limousine', 'Stap in de limousine'] },
      { k: 'goto', bring: ['limo'], ride: true, at: { kerb: [210, 235] }, r: 14, text: ['Cross the bridge to Starfish Island', 'Rijd over de brug naar Starfish Island'], say: [['odette', ['Whatever happens, I had you at a ninety percent.', 'Wat er ook gebeurt, ik gaf je negentig procent.']], ['you', ['Generous.', 'Royaal.']]] },
      { k: 'kill', cp: true, friends: ['smg', 'rifle', 'shotgun'], at: [128, 259], spread: 20, look: 'guard', hot: true, waves: [['pistol', 'smg', 'pistol'], ['smg', 'rifle', 'pistol', 'shotgun']], text: ['Break through the gate', 'Breek door de poort'] },
      { k: 'kill', cut: 'garden', cp: { x: 118, z: 262 }, friends: ['smg', 'smg'], at: [60, 285], spread: 22, look: 'guard', waves: [['smg', 'pistol', 'rifle'], ['smg', 'smg', 'shotgun']], text: ['Take the garden', 'Neem de tuin over'] },
      { k: 'kill', cp: true, at: [40, 262], spread: 14, look: 'guard', foes: ['smg', 'pistol'], boss: { who: 'volk', weapon: 'shotgun', hp: 520, name: 'Volk', acc: 1.2 }, text: ['Defeat Volk', 'Versla Volk'], say: [['volk', ['Walk away. Last time.', 'Loop weg. Laatste keer.']]] },
      { k: 'goto', cp: true, at: { x: -52, z: 208 }, r: 6, foot: true, limit: 100, text: ['Reach Vane before the helicopter leaves', 'Bereik Vane voordat de helikopter vertrekt'], enter: (R) => R.car('bird') },
    ],
  },
]
ACT3[2].cars.bird = { id: 'dragonfly', kind: 'heli', at: { pad: 8 } }
