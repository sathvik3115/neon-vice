// Act one: a room above a bar, and a first name on the beach.
export const ACT1 = [
  {
    id: 'anchor', act: 1, who: 'benny', pose: 'lean', start: { door: 'bar-1', out: 1.3, side: 1.7 }, cash: 600, prop: 'safehouse-2', rep: { dockers: 0.05 },
    name: ['Dead Weight', 'Blok aan het been'], info: ['Benny Sorrel wants his cash box back from the Sharks.', 'Benny Sorrel wil zijn geldkist terug van de Sharks.'],
    after: ['The flat round the corner is yours. The bed is terrible. Try to win on points.', 'De flat om de hoek is van jou. Het bed is waardeloos. Probeer op punten te winnen.'],
    cars: { truck: { id: 'hauler', at: { kerb: [574, 1005] }, color: 0x8a3020 } },
    cuts: {
      intro: { at: { door: 'bar-1', out: 0.6 }, you: [0.3, 2.2], cast: { benny: [0, 0.3, 0] }, shots: [
        ['benny', ['You are the one who came in on the night bus. One suitcase, no plan.', 'Jij bent met de nachtbus gekomen. Eén koffer, geen plan.'], { v: 'wide', do: { benny: 'lean' } }],
        ['you', ['I have a plan. It starts with breakfast.', 'Ik heb een plan. Het begint met ontbijt.']],
        ['benny', ['Kitchen is closed. The Sharks walked out with my cash box an hour ago.', 'De keuken is dicht. De Sharks zijn een uur geleden met mijn geldkist weggelopen.'], { do: { benny: 'argue' } }],
        ['benny', ['I had forty fights. My knees remember all of them. Yours look new.', 'Ik heb veertig partijen gebokst. Mijn knieën weten ze allemaal nog. Die van jou zien er nieuw uit.']],
        ['you', ['What does the box pay?', 'Wat levert die kist op?']],
        ['benny', ['A room, a key, and nobody asks your name twice. Truck is at the kerb.', 'Een kamer, een sleutel, en niemand vraagt twee keer hoe je heet. De truck staat langs de stoep.'], { do: { benny: 'point' } }],
      ] },
      end: { at: { door: 'bar-1', out: 0.6 }, you: [0.3, 2.2], cast: { benny: [0, 0.3, 0] }, shots: [
        ['benny', ['Down to the last coin. You counted it?', 'Tot de laatste cent. Heb je het geteld?'], { v: 'two' }],
        ['you', ['I weighed it.', 'Ik heb het gewogen.']],
        ['benny', ['Ha. Corner flat, second floor. And go see Odette. She collects people who can weigh things.', 'Ha. De flat op de hoek, tweede verdieping. En ga langs bij Odette. Zij verzamelt mensen die kunnen wegen.'], { do: { benny: 'clap' } }],
      ] },
    },
    stages: [
      { k: 'board', car: 'truck', cut: 'intro', text: ['Get in Benny\'s truck', 'Stap in de truck van Benny'] },
      { k: 'goto', at: { kerb: [400, 1215] }, ride: 'truck', stop: true, r: 9, bring: ['truck'], text: ['Drive to the Sharks\' yard on the south side', 'Rijd naar de binnenplaats van de Sharks aan de zuidkant'], say: [['benny', ['They count money behind the gun shop. Badly.', 'Ze tellen geld achter de wapenwinkel. Slecht.']], ['benny', ['Keep your chin down and your hands up.', 'Kin omlaag, handen omhoog.']]] },
      { k: 'kill', cp: true, gun: ['bat', 'pistol'], at: [400, 1238], spread: 14, look: 'sharks', foes: ['bat', 'fist', 'bat', 'pistol'], text: ['Knock out the Sharks', 'Schakel de Sharks uit'] },
      { k: 'use', at: [400, 1238], prop: 'box', hold: 1, label: ['Take the cash box', 'Pak de geldkist'], text: ['Take back the cash box', 'Pak de geldkist terug'] },
      { k: 'goto', cp: true, at: { door: 'bar-1', out: 3 }, r: 7, stop: true, text: ['Bring the box back to the Rusty Anchor', 'Breng de kist terug naar de Rusty Anchor'], say: [['you', ['Heavy for a slow Tuesday.', 'Zwaar voor een rustige dinsdag.']]] },
    ],
  },
  {
    id: 'lens', act: 1, who: 'odette', pose: 'read', needs: ['anchor'], start: { door: 'cafe-3', out: 1.4, side: 1.6 }, cash: 900,
    name: ['Long Lens', 'Telelens'], info: ['Odette Marchand wants a photograph of a man who does not like photographs.', 'Odette Marchand wil een foto van een man die niet van foto\'s houdt.'],
    sms: ['Benny says you can weigh things. Café Havana. I am the one not smiling. Odette', 'Benny zegt dat je kunt wegen. Café Havana. Ik ben degene die niet lacht. Odette'],
    cars: { mine: { id: 'pico', at: { kerb: [628, 991] } }, target: { id: 'limo', at: { kerb: [660, 900] }, color: 0x2a1440 } },
    cuts: {
      intro: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.1], cast: { odette: [0, 0.2, 0] }, shots: [
        ['odette', ['You are four minutes late. I bill in minutes.', 'Je bent vier minuten te laat. Ik reken per minuut.'], { v: 'wide', do: { odette: 'read' } }],
        ['you', ['Benny said you find work for people.', 'Benny zei dat je werk zoekt voor mensen.']],
        ['odette', ['I find people for work. That limousine belongs to Augustin Vane. He bought eleven buildings on this beach since spring.', 'Ik zoek mensen voor werk. Die limousine is van Augustin Vane. Hij kocht sinds het voorjaar elf panden aan dit strand.'], { do: { odette: 'point' } }],
        ['odette', ['The large one driving is Volk. He meets somebody today. I want one face, in focus.', 'De grote achter het stuur is Volk. Hij ontmoet vandaag iemand. Ik wil één gezicht, scherp.']],
        ['you', ['And if he sees me?', 'En als hij me ziet?']],
        ['odette', ['Then I will need a new person. Two car lengths is a greeting. Ten is a stranger.', 'Dan zoek ik iemand anders. Twee autolengtes is een groet. Tien is een vreemde.']],
      ] },
      meet: { at: { door: 'office-4', out: 2.4 }, cast: { volk: [0.7, 0, 270], huckaby: [-0.7, 0, 90] }, shots: [
        ['huckaby', ['There is my favourite envelope! And look, it brought a big fella with it!', 'Daar is mijn lievelingsenvelop! En kijk, er zit een grote vent aan vast!'], { v: 'two' }],
        ['volk', ['Count it.', 'Tel het.'], { v: 'over' }],
        ['huckaby', ['Never insult a man\'s envelope. Ocean Drive had no witnesses. I checked my own report.', 'Beledig nooit iemands envelop. Ocean Drive had geen getuigen. Ik heb mijn eigen rapport nagekeken.'], { v: 'close', do: { volk: null } }],
      ] },
      end: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.1], cast: { odette: [0, 0.2, 0] }, shots: [
        ['odette', ['Sergeant Huckaby. I paid him for two years to look away. It seems I was renting.', 'Brigadier Huckaby. Ik betaalde hem twee jaar om weg te kijken. Blijkbaar was het huur.'], { do: { odette: 'photo' } }],
        ['you', ['What do we do with it?', 'Wat doen we ermee?']],
        ['odette', ['Nothing. A photograph is worth most on the day before you show it.', 'Niets. Een foto is het meest waard op de dag voordat je hem laat zien.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'mine', cut: 'intro', text: ['Get in the car', 'Stap in de auto'] },
      { k: 'tail', cp: true, bring: ['mine'], car: 'target', driver: 'cast:volk', look: 'guard', n: 1, goal: { kerb: [788, 351] }, speed: 13, wait: 6, text: ['Follow Volk without being seen', 'Volg Volk zonder gezien te worden'], say: [['odette', ['He is moving. Stay behind other cars.', 'Hij rijdt weg. Blijf achter andere auto\'s.']]] },
      { k: 'use', cp: true, at: { door: 'office-4', out: 11, side: 5 }, hold: 2.5, emote: 'photo', label: ['Take the photograph', 'Maak de foto'], text: ['Find a good angle and take the photograph', 'Zoek een goede hoek en maak de foto'], limit: 90 },
      { k: 'goto', cut: 'meet', cp: true, at: { door: 'cafe-3', out: 3 }, r: 7, stop: true, text: ['Bring the film to Odette', 'Breng het filmpje naar Odette'], say: [['you', ['That was a police badge.', 'Dat was een politiepenning.']]] },
    ],
  },
  {
    id: 'rounds', act: 1, who: 'benny', pose: 'lean', needs: ['lens'], start: { door: 'bar-1', out: 1.3, side: 1.7 }, cash: 1400, guns: ['smg'], rep: { dockers: 0.1 },
    name: ['House Rounds', 'Huisbezoek'], info: ['Three shops refuse to pay the Sharks. Stand next to them when the Sharks ask again.', 'Drie winkels weigeren de Sharks te betalen. Ga naast ze staan als de Sharks het nog eens vragen.'],
    sms: ['Bell just rang, kid. Come by the Anchor. Benny', 'De bel ging net, jochie. Kom langs in de Anchor. Benny'],
    cars: {},
    cuts: {
      intro: { at: { door: 'bar-1', out: 0.6 }, you: [0.3, 2.2], cast: { benny: [0, 0.3, 0] }, shots: [
        ['benny', ['Three shops told the Sharks no this morning. First time in five years.', 'Drie winkels zeiden vanochtend nee tegen de Sharks. Voor het eerst in vijf jaar.'], { v: 'two' }],
        ['you', ['What changed?', 'Wat is er veranderd?']],
        ['benny', ['You did. I may have said you were bigger.', 'Jij. Misschien heb ik gezegd dat je groter was.'], { do: { benny: 'shrug' } }],
        ['benny', ['Café Havana, Threads, the Riviera. Protect your body, then protect theirs.', 'Café Havana, Threads, de Riviera. Bescherm je lichaam, dan dat van hen.'], { do: { benny: 'point' } }],
      ] },
      end: { at: { door: 'hotel-6', out: 1 }, you: [0.3, 2.4], cast: { benny: [0, 0.3, 0] }, shots: [
        ['benny', ['Three rounds, three knockouts. The street is talking.', 'Drie rondes, drie knock-outs. De straat praat erover.'], { do: { benny: 'clap' } }],
        ['you', ['What is it saying?', 'Wat zegt ze?']],
        ['benny', ['That the Sharks bleed. A man on Beach Road will sell you something faster now. Say my name.', 'Dat de Sharks bloeden. Een man in de wapenwinkel verkoopt je nu iets snellers. Noem mijn naam.']],
      ] },
    },
    stages: [
      { k: 'goto', cut: 'intro', at: { door: 'cafe-3', out: 5 }, r: 9, text: ['Go to Café Havana', 'Ga naar Café Havana'] },
      { k: 'kill', cp: true, at: { door: 'cafe-3', out: 6 }, look: 'sharks', hot: true, waves: [['bat', 'bat', 'fist'], ['pistol', 'bat']], text: ['Defend Café Havana', 'Verdedig Café Havana'] },
      { k: 'goto', at: { door: 'clothes-1', out: 5 }, r: 9, limit: 150, text: ['Hurry to Threads', 'Snel naar Threads'], say: [['benny', ['They skipped a round. Threads, now!', 'Ze slaan een ronde over. Threads, nu!']]] },
      { k: 'kill', cp: true, at: { door: 'clothes-1', out: 6 }, look: 'sharks', hot: true, waves: [['pistol', 'bat'], ['pistol', 'pistol', 'bat']], text: ['Defend Threads', 'Verdedig Threads'] },
      { k: 'goto', at: { door: 'hotel-6', out: 5 }, r: 10, text: ['Go to the Hotel Riviera', 'Ga naar Hotel Riviera'] },
      { k: 'hold', cp: true, gun: ['smg'], at: { door: 'hotel-6', out: 6 }, r: 26, time: 60, look: 'sharks', waves: [['pistol', 'pistol'], ['smg', 'bat', 'pistol'], ['smg', 'pistol', 'pistol']], text: ['Hold the door of the Riviera', 'Houd de deur van de Riviera'] },
    ],
  },
  {
    id: 'meter', act: 1, who: 'tess', pose: 'smoke', needs: ['rounds'], start: { door: 'garage-3', out: 1.6, side: 2.6 }, cash: 2000,
    name: ['Meter Running', 'De meter loopt'], info: ['Tess has a fast car, a slow getaway and a friend at the wrong counter.', 'Tess heeft een snelle auto, een trage vlucht en een vriend aan het verkeerde loket.'],
    sms: ['Tess Okafor, garage in Neonport. Odette says you drive like you mean it. Got five minutes? Three?', 'Tess Okafor, garage in Neonport. Odette zegt dat je rijdt alsof je het meent. Heb je vijf minuten? Drie?'],
    cars: { fast: { id: 'stallion', at: { kerb: [-430, 1065] }, color: 0xe8541e } },
    cuts: {
      intro: { at: { door: 'garage-3', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0] }, shots: [
        ['tess', ['You the driver? Good, talk while walking, no, stand still, listen.', 'Jij bent de chauffeur? Mooi, praat onder het lopen, nee, blijf staan, luister.'], { v: 'wide' }],
        ['tess', ['Junior is at the Bank of the Bay, taking back what they took from his mother. He cannot drive. He says he can. He cannot.', 'Junior is bij de Bank of the Bay en haalt terug wat ze van zijn moeder namen. Hij kan niet rijden. Hij zegt van wel. Hij kan het niet.'], { do: { tess: 'argue' } }],
        ['you', ['So this is a robbery.', 'Dus dit is een overval.']],
        ['tess', ['It is a withdrawal with a cold start. Orange car. Rev it past four thousand and she sings.', 'Het is een opname met een koude start. Oranje auto. Boven de vierduizend toeren gaat ze zingen.'], { do: { tess: 'point' } }],
      ] },
      end: { at: { door: 'garage-3', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0], junior: [1.5, 1.2, 250] }, shots: [
        ['junior', ['Did you see that? We were like, and they were like, and then we were gone!', 'Zag je dat? Wij zo van, en zij zo van, en toen waren we weg!'], { v: 'two', of: ['junior', 'tess'], do: { junior: 'clap' } }],
        ['tess', ['Breathe, Junior. Idle speed.', 'Ademen, Junior. Stationair.'], { to: 'junior' }],
        ['tess', ['And you. No dents. I had a bet with myself about the dents.', 'En jij. Geen deuken. Ik had met mezelf gewed over de deuken.'], { v: 'over' }],
        ['junior', ['I can work for you. I am fast. I know everybody. I do not eat much.', 'Ik kan voor je werken. Ik ben snel. Ik ken iedereen. Ik eet weinig.'], { v: 'close' }],
        ['you', ['Then you are crew. Start by sitting down.', 'Dan hoor je bij de crew. Begin met gaan zitten.']],
      ] },
    },
    stages: [
      { k: 'board', car: 'fast', cut: 'intro', text: ['Get in the orange car', 'Stap in de oranje auto'] },
      { k: 'goto', bring: ['fast'], ride: 'fast', stop: true, at: { kerb: [259, 1102] }, r: 9, text: ['Drive to the Bank of the Bay', 'Rijd naar de Bank of the Bay'], say: [['tess', ['Across the causeway, then left. Easy on the clutch.', 'Over de brug, dan links. Rustig met de koppeling.']]] },
      { k: 'fetch', cp: true, bring: ['fast'], ride: 'fast', who: 'junior', from: { door: 'bank-3', out: 2.5 }, at: { kerb: [259, 1102] }, r: 12, text: ['Wait for Junior', 'Wacht op Junior'], shout: ['Go go go! They pressed the button!', 'Rijden rijden rijden! Ze hebben op de knop gedrukt!'] },
      { k: 'lose', cp: true, bring: ['fast'], with: ['junior'], wanted: 3, text: ['Lose the police', 'Schud de politie af'], say: [['junior', ['Left! No, the other left!', 'Links! Nee, het andere links!']], ['you', ['Are you holding the map upside down?', 'Hou je de kaart ondersteboven?']]] },
      { k: 'goto', cp: true, bring: ['fast'], with: ['junior'], ride: 'fast', stop: true, at: { kerb: [-430, 1065] }, r: 9, text: ['Bring Junior and the car to the garage', 'Breng Junior en de auto naar de garage'] },
    ],
  },
  {
    id: 'tide', act: 1, who: 'ines', pose: 'watch', needs: ['meter'], start: [662, 1450], cash: 2600, guns: ['shotgun'], rep: { dockers: 0.1 },
    name: ['Low Tide', 'Laag water'], info: ['Captain Caldera dropped three crates in the sea. On purpose, mostly.', 'Kapitein Caldera liet drie kratten in zee vallen. Grotendeels met opzet.'],
    sms: ['South Point marina. Wind is dropping, coast guard is at lunch. Come now. Captain Caldera', 'Jachthaven South Point. De wind gaat liggen, de kustwacht luncht. Kom nu. Kapitein Caldera'],
    cars: { boat: { id: 'squall', kind: 'boat', at: { berth: 16 } } },
    cuts: {
      intro: { at: { x: 662, z: 1450, yaw: -1.57 }, you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['Light wind from the east. Bad news from the north.', 'Lichte wind uit het oosten. Slecht nieuws uit het noorden.'], { v: 'wide', do: { ines: 'watch' } }],
        ['you', ['Which one is mine?', 'Welke is voor mij?']],
        ['ines', ['I put three crates overboard last night. A patrol was coming, and crates float better than excuses.', 'Ik heb vannacht drie kratten overboord gezet. Er kwam een patrouille, en kratten drijven beter dan smoesjes.'], { do: { ines: 'shrug' } }],
        ['ines', ['Take the Squall. Bring them in before the Sharks learn to swim.', 'Neem de Squall. Haal ze binnen voordat de Sharks leren zwemmen.'], { do: { ines: 'point' } }],
      ] },
      end: { at: { x: 662, z: 1450, yaw: -1.57 }, you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['Three crates, and the dock is quiet again. That is what I call clearing up.', 'Drie kratten, en de steiger is weer rustig. Dat noem ik nou opklaren.'], { v: 'two' }],
        ['you', ['What is in them?', 'Wat zit erin?']],
        ['ines', ['Pump guns. The Dockside boys paid for them. They want the beach back, and they asked who you are.', 'Hagelgeweren. De jongens van de haven hebben ervoor betaald. Ze willen het strand terug, en ze vroegen wie jij bent.'], { v: 'over' }],
        ['ines', ['Storm coming. The good kind.', 'Er komt storm. De goede soort.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'boat', cut: 'intro', text: ['Take the boat', 'Neem de boot'] },
      { k: 'gather', cp: { x: 664, z: 1458 }, bring: ['boat'], ride: 'boat', sea: true, r: 9, points: [[900, 1610], [1120, 1480], [1090, 1260]], text: ['Pick up the floating crates', 'Haal de drijvende kratten op'], say: [['ines', ['Follow the smoke of nothing. Look for brown on blue.', 'Zoek naar bruin op blauw. Meer is het niet.']]] },
      { k: 'goto', cp: { x: 664, z: 1458 }, bring: ['boat'], ride: 'boat', at: { x: 712, z: 1482, y: 0.4, water: true }, r: 18, text: ['Take the crates back to the marina', 'Breng de kratten terug naar de jachthaven'], say: [['ines', ['There are Sharks on my dock. The ugly weather kind.', 'Er staan Sharks op mijn steiger. Van het lelijke-weersoort.']]] },
      { k: 'kill', cp: { x: 664, z: 1456 }, gun: ['shotgun'], at: [656, 1428], look: 'sharks', spread: 22, foes: ['pistol', 'pistol', 'smg', 'bat', 'pistol'], text: ['Clear the marina', 'Maak de jachthaven vrij'] },
    ],
  },
  {
    id: 'beach', act: 1, who: 'benny', pose: 'lean', needs: ['tide'], start: { door: 'bar-1', out: 1.3, side: 1.7 }, cash: 4000, prop: 'bar-1', flag: 'benny', rep: { dockers: 0.35 },
    name: ['Whose Beach', 'Wiens strand'], info: ['With the Dockside Crew behind you, take Ocean Drive from the Sharks.', 'Neem met de Dockside Crew Ocean Drive over van de Sharks.'],
    sms: ['Last round tonight. Come early, eat something. Benny', 'Laatste ronde vanavond. Kom vroeg, eet wat. Benny'],
    after: ['The keys are behind the till. Do not call. I will be fishing. Benny', 'De sleutels liggen achter de kassa. Niet bellen. Ik ben vissen. Benny'],
    cars: {},
    world: (S) => S.game.gangs?.take('ocean-drive', 'dockers', 'story'),
    cuts: {
      intro: { at: { door: 'bar-1', out: 0.6 }, you: [0.3, 2.3], cast: { benny: [0, 0.3, 0], ines: [-1.6, 1.4, 110] }, shots: [
        ['benny', ['The Dockside boys are in. Tonight Ocean Drive changes corners.', 'De jongens van de haven doen mee. Vanavond wisselt Ocean Drive van hoek.'], { v: 'wide' }],
        ['ines', ['Six of theirs for every four of ours. I have sailed into worse.', 'Zes van hen op elke vier van ons. Ik heb slechter weer gezien.'], { of: ['ines', 'benny'] }],
        ['benny', ['One thing. After this I hang up the gloves. My sister has a boat, a lake, and no phone.', 'Eén ding. Hierna hang ik de handschoenen op. Mijn zus heeft een boot, een meer en geen telefoon.']],
        ['you', ['Then we make it a good last round.', 'Dan maken we er een mooie laatste ronde van.']],
      ] },
      end: { at: { x: 682, z: 1046, yaw: 0 }, you: [0, 1.4], cast: { benny: [0.2, -0.9, 0] }, shots: [
        ['benny', ['Listen to that. Nobody is running.', 'Hoor je dat? Er rent niemand.'], { v: 'high', do: { benny: 'watch' } }],
        ['you', ['It is just the sea, Benny.', 'Dat is gewoon de zee, Benny.'], { v: 'two' }],
        ['benny', ['That is what I mean. The Anchor is yours. Do not water the rum.', 'Dat bedoel ik. De Anchor is van jou. Doe geen water bij de rum.'], { v: 'over' }],
        ['benny', ['And watch the man who grows flowers. The Sharks were only his garden hose.', 'En let op de man die bloemen kweekt. De Sharks waren alleen zijn tuinslang.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'goto', cut: 'intro', at: [668, 1040], r: 10, text: ['Meet the Dockside Crew on Ocean Drive', 'Ontmoet de Dockside Crew op Ocean Drive'] },
      { k: 'kill', cp: true, friends: ['smg', 'pistol', 'shotgun'], at: [676, 985], spread: 24, look: 'sharks', hot: true, waves: [['pistol', 'pistol', 'bat'], ['smg', 'pistol', 'bat', 'pistol']], text: ['Take the south end', 'Neem de zuidkant over'], say: [['benny', ['Ring the bell!', 'Luid de bel!']]] },
      { k: 'kill', cp: true, friends: ['smg', 'shotgun'], at: [690, 860], spread: 24, look: 'sharks', waves: [['smg', 'pistol', 'pistol'], ['smg', 'shotgun', 'pistol', 'bat']], text: ['Take the middle of the street', 'Neem het midden van de straat over'] },
      { k: 'kill', cp: true, friends: ['smg'], at: [705, 750], spread: 20, look: 'sharks', foes: ['smg', 'pistol', 'shotgun'], boss: { look: 'sharks', weapon: 'shotgun', hp: 360, name: 'Reef' }, text: ['Defeat Reef, who runs the Sharks', 'Versla Reef, de baas van de Sharks'] },
    ],
  },
]
