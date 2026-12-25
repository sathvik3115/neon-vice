// Act two: the crew gets a name, and the name gets a price.
const sign = (id) => (g) => { const r = g.races.list.find((q) => q.id === id); return [r.x, r.z] }
export const ACT2 = [
  {
    id: 'room', act: 2, who: 'ines', pose: 'watch', needs: ['beach'], start: [372, 1352], cash: 3200,
    name: ['Room Service', 'Roomservice'], info: ['Fly Coco Belmar off one roof and on to another before her lunch gets cold.', 'Vlieg Coco Belmar van het ene dak naar het andere voordat haar lunch koud is.'],
    sms: ['Clear sky, one passenger, two roofs. Heliport by the beach. Captain Caldera', 'Heldere lucht, één passagier, twee daken. Helihaven bij het strand. Kapitein Caldera'],
    cars: { bird: { id: 'dragonfly', kind: 'heli', at: { pad: 3 } } },
    cuts: {
      intro: { at: [372, 1352], you: [0.2, 2.2], cast: { ines: [0, 0, 0] }, shots: [
        ['ines', ['You steered a boat and did not cry. So today you get a sky.', 'Je hebt een boot bestuurd en niet gehuild. Dus vandaag krijg je een hemel.'], { v: 'wide' }],
        ['you', ['Who is the passenger?', 'Wie is de passagier?']],
        ['ines', ['Coco Belmar. Club Neon is hers, on paper that Vane bought. She is hiding on a hotel roof from a man with a contract.', 'Coco Belmar. Club Neon is van haar, op papier dat Vane heeft gekocht. Ze verstopt zich op een hoteldak voor een man met een contract.'], { do: { ines: 'point' } }],
        ['ines', ['Slow down before the roof, not after. Everybody gets that wrong once.', 'Rem af vóór het dak, niet erna. Iedereen doet dat één keer fout.']],
      ] },
      end: { at: { x: -399, y: 85.87, z: -1249, yaw: 1.57 }, you: [1.2, -4.2, 200], cast: { coco: [-0.4, -5.8, 20] }, shots: [
        ['coco', ['Darling! My hair is a crime scene, but my heart is grateful.', 'Schat! Mijn haar is een plaats delict, maar mijn hart is dankbaar.'], { v: 'two', do: { coco: 'wave' } }],
        ['you', ['What does Vane want with a night club?', 'Wat moet Vane met een nachtclub?']],
        ['coco', ['The ground under it. He wants the whole shore in one hand. Eleven buildings, then twelve, then a wall.', 'De grond eronder. Hij wil de hele kust in één hand. Elf panden, dan twaalf, dan een muur.'], { do: { coco: 'argue' } }],
        ['coco', ['My lawyer is up here. A sweet man. Lionel. He says he can help both of us.', 'Mijn advocaat zit hier. Een schat van een man. Lionel. Hij zegt dat hij ons allebei kan helpen.'], { v: 'close' }],
      ] },
    },
    stages: [
      { k: 'board', car: 'bird', cut: 'intro', text: ['Take the helicopter', 'Neem de helikopter'] },
      { k: 'fetch', cp: { x: 370, z: 1350 }, bring: ['bird'], ride: 'bird', who: 'coco', from: { x: 603, y: 21.19, z: 939, fixed: true }, at: { pad: 10 }, r: 9, text: ['Land on the hotel roof and pick up Coco', 'Land op het hoteldak en haal Coco op'], shout: ['You are late and I forgive you! Go, go!', 'Je bent laat en ik vergeef het je! Gaan, gaan!'] },
      { k: 'goto', cp: { x: 370, z: 1350 }, bring: ['bird'], with: ['coco'], ride: 'bird', stop: true, at: { pad: 5 }, r: 10, high: 6, text: ['Fly Coco to the tower downtown', 'Vlieg Coco naar de toren in het centrum'], say: [['coco', ['Is it always this high?', 'Is het altijd zo hoog?']], ['you', ['Only until we land.', 'Alleen tot we landen.']]] },
    ],
  },
  {
    id: 'slips', act: 2, who: 'tess', pose: 'smoke', needs: ['room'], start: { door: 'garage-3', out: 1.6, side: 2.6 }, cash: 3000, car: 'belmonte',
    name: ['Pink Slips', 'Alles op één race'], info: ['Volk races for papers. Win his Belmonte before he wins yours.', 'Volk racet om papieren. Win zijn Belmonte voordat hij die van jou wint.'],
    sms: ['Volk put his Belmonte on the line. LITERALLY on a line. Come here now now now. Tess', 'Volk zet zijn Belmonte op het spel. LETTERLIJK. Kom hierheen nu nu nu. Tess'],
    cars: { racer: { id: 'stallion', at: { kerb: [-430, 1065] }, color: 0xe8541e } },
    cuts: {
      intro: { at: { door: 'garage-3', out: 0.8 }, you: [0.3, 2.3], cast: { tess: [0, 0.2, 0], junior: [1.5, 1.2, 250] }, shots: [
        ['tess', ['Volk races on Ocean Beach tonight. Winner takes the papers. His Belmonte, my Stallion.', 'Volk racet vanavond op Ocean Beach. De winnaar krijgt de papieren. Zijn Belmonte, mijn Stallion.'], { v: 'wide' }],
        ['junior', ['Tess fitted a new, a new, what is it called?', 'Tess heeft een nieuwe, een nieuwe, hoe heet het?'], { of: ['junior', 'tess'] }],
        ['tess', ['Everything. It is called everything. Two laps, brake before the palm tree, not in it.', 'Alles. Het heet alles. Twee rondes, rem vóór de palmboom, niet erin.'], { do: { tess: 'point' } }],
        ['you', ['And if I lose your car?', 'En als ik jouw auto verlies?']],
        ['tess', ['Then you will learn to walk. Quickly.', 'Dan leer je lopen. Snel.'], { v: 'close' }],
      ] },
      end: { at: (R) => { const p = R.game.player.pos; return { kerb: [p.x, p.z] } }, you: [2.6, 2.2, 180], cast: { volk: [2.6, 0.4, 0], tess: [4, 1.7, 250] }, shots: [
        ['volk', ['Papers.', 'Papieren.'], { v: 'two' }],
        ['tess', ['Look at that, he even signed it. Neat handwriting! Who knew!', 'Kijk nou, hij heeft zelfs getekend. Net handschrift! Wie had dat gedacht!'], { of: ['tess', 'volk'], do: { tess: 'read' } }],
        ['volk', ['Mister Vane knows your name.', 'Meneer Vane kent je naam.'], { v: 'over' }],
        ['you', ['Good. Then he can spell it on the cheque.', 'Mooi. Dan kan hij hem op de cheque zetten.']],
      ] },
    },
    stages: [
      { k: 'board', car: 'racer', cut: 'intro', text: ['Get in Tess\'s Stallion', 'Stap in de Stallion van Tess'] },
      { k: 'goto', bring: ['racer'], ride: 'racer', stop: true, at: sign('neon'), r: 12, text: ['Drive to the start on Ocean Beach', 'Rijd naar de start op Ocean Beach'] },
      { k: 'race', cp: true, bring: ['racer'], track: 'neon', pos: 1, text: ['Win the race', 'Win de race'] },
    ],
  },
  {
    id: 'vault', act: 2, who: 'lionel', pose: 'read', needs: ['slips'], start: { door: 'office-4', out: 1.5, side: 1.6 }, cash: 9000, guns: ['rifle'],
    name: ['Safe Deposit', 'Kluisje'], info: ['Vane keeps his real books in a bank vault. Lionel Pruitt knows the number of the box.', 'Vane bewaart zijn echte boekhouding in een bankkluis. Lionel Pruitt weet het nummer van het kluisje.'],
    sms: ['Without prejudice: I may have an opportunity. Harbour House, at your convenience, meaning today. L. Pruitt', 'Onder voorbehoud: ik heb mogelijk een kans. Harbour House, wanneer het u schikt, dus vandaag. L. Pruitt'],
    cars: { van: { id: 'regent', at: { kerb: [788, 351] }, color: 0x1c1c24 } },
    cuts: {
      intro: { at: { door: 'office-4', out: 0.8 }, you: [0.3, 2.2], cast: { lionel: [0, 0.2, 0], odette: [-1.5, 1.1, 110] }, shots: [
        ['lionel', ['Hypothetically, there is a ledger. Hypothetically, it lists every payment Mister Vane ever denied.', 'Hypothetisch is er een grootboek. Hypothetisch staat daarin elke betaling die meneer Vane ooit heeft ontkend.'], { v: 'wide' }],
        ['odette', ['He means box forty-one, Vice Savings Bank.', 'Hij bedoelt kluisje eenenveertig, Vice Savings Bank.'], { of: ['odette', 'lionel'] }],
        ['lionel', ['I mean nothing of the kind, and the manager has a key at the counter, subject to persuasion.', 'Dat bedoel ik geenszins, en de directeur heeft een sleutel bij de balie, mits overtuigd.'], { do: { lionel: 'shrug' } }],
        ['you', ['Why help us?', 'Waarom helpt u ons?']],
        ['lionel', ['I bill by the winning side.', 'Ik factureer aan de winnende partij.'], { v: 'close' }],
      ] },
      end: { at: { door: 'office-4', out: 0.8 }, you: [0.3, 2.2], cast: { lionel: [0, 0.2, 0], odette: [-1.5, 1.1, 110] }, shots: [
        ['odette', ['Forty-one. Every judge, every inspector. He pays the lighthouse keeper.', 'Eenenveertig. Elke rechter, elke inspecteur. Hij betaalt zelfs de vuurtorenwachter.'], { v: 'two', of: ['odette', 'lionel'], do: { odette: 'read' } }],
        ['lionel', ['I shall keep the original somewhere safe, naturally.', 'Het origineel bewaar ik uiteraard op een veilige plek.'], { v: 'over' }],
        ['odette', ['Naturally.', 'Uiteraard.'], { v: 'close', of: ['odette', 'lionel'] }],
      ] },
    },
    stages: [
      { k: 'goto', cut: 'intro', at: { door: 'bank-1', out: 6 }, r: 10, text: ['Go to the Vice Savings Bank', 'Ga naar de Vice Savings Bank'], enter: (R) => R.car('van') },
      { k: 'goto', cp: true, into: 'bank-1', text: ['Go into the bank', 'Ga de bank in'] },
      { k: 'use', at: { in: 'bank-1', at: 'counter' }, reach: 2.8, hold: 1.5, label: ['Ask for the key, firmly', 'Vraag dringend om de sleutel'], text: ['Get the vault key at the counter', 'Haal de kluissleutel bij de balie'], used: (R) => { const I = R.game.interiors; I.setPart('bank-1', 'staff', true); R.tidy = () => { I.setPart('bank-1', 'vault', false); I.setPart('bank-1', 'staff', false) } } },
      { k: 'use', at: { in: 'bank-1', p: [0, 11.9] }, reach: 2.4, hold: 5, label: ['Open the vault', 'Open de kluis'], text: ['Go through the staff door and open the vault', 'Ga door de personeelsdeur en open de kluis'], say: [['you', ['Nobody move. This is a very specific withdrawal.', 'Niemand bewegen. Dit is een heel specifieke opname.']]], used: (R) => R.game.interiors.setPart('bank-1', 'vault', true) },
      { k: 'use', reach: 2.2, hold: 2, label: ['Empty it', 'Maak leeg'], text: ['Find box forty-one, and take something for the road', 'Zoek kluisje eenenveertig, en neem iets mee voor onderweg'], spots: [
        { at: { in: 'bank-1', p: [-1.3, 15.2] }, name: ['Box forty-one', 'Kluisje eenenveertig'], label: ['Take the ledger', 'Pak het grootboek'] },
        { at: { in: 'bank-1', p: [1.3, 15.6] }, prop: 'bag', name: ['A bag of cash', 'Een tas met geld'], label: ['Take the cash', 'Pak het geld'] },
      ], used: (R, i, by) => { if (i === 0) R.game.interiors.room?.people?.alarm?.(by) } },
      { k: 'goto', wanted: 2, out: 'bank-1', text: ['Get out of the bank', 'Ga de bank uit'] },
      { k: 'lose', cp: { door: 'bank-1', out: 8 }, wanted: 3, text: ['Lose the police', 'Schud de politie af'], say: [['odette', ['Three minutes and forty seconds. I had you at five.', 'Drie minuten en veertig seconden. Ik had je op vijf geschat.']]] },
      { k: 'goto', cp: true, at: { door: 'office-4', out: 4 }, r: 7, stop: true, text: ['Bring the ledger to Harbour House', 'Breng het grootboek naar Harbour House'] },
    ],
  },
  {
    id: 'convoy', act: 2, who: 'odette', pose: 'read', needs: ['vault'], start: { door: 'cafe-3', out: 1.4, side: 1.6 }, cash: 8000, guns: ['grenade'], rep: { dockers: 0.1, diamonds: -0.15 },
    name: ['Rush Hour', 'Spitsuur'], info: ['A truck full of Vane\'s cash crosses the city with two cars around it. Make it yours.', 'Een truck vol geld van Vane rijdt door de stad met twee auto\'s eromheen. Maak hem van jou.'],
    sms: ['The ledger has a timetable in it. Café Havana. Bring something heavy. Odette', 'Er staat een dienstregeling in het grootboek. Café Havana. Neem iets zwaars mee. Odette'],
    cars: { mine: { id: 'riptide', at: { kerb: [628, 991] }, color: 0x14101c }, truck: { id: 'packhorse', at: { kerb: [690, 120] } }, front: { id: 'belmonte', at: { kerb: [700, 60] }, color: 0x2a1440 }, back: { id: 'belmonte', at: { kerb: [690, 190] }, color: 0x2a1440 } },
    cuts: {
      intro: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.1], cast: { odette: [0, 0.2, 0], junior: [1.5, 1.2, 250] }, shots: [
        ['odette', ['Every month one truck, two cars, eight men. Page nineteen.', 'Elke maand één truck, twee auto\'s, acht man. Bladzijde negentien.'], { v: 'wide', do: { odette: 'read' } }],
        ['junior', ['I counted them! It is six men and a dog. No. Six men.', 'Ik heb ze geteld! Het zijn zes man en een hond. Nee. Zes man.'], { of: ['junior', 'odette'] }],
        ['odette', ['The Diamond Set drives. They lend their best suits to Mister Vane.', 'De Diamond Set rijdt. Ze lenen hun beste pakken uit aan meneer Vane.']],
        ['you', ['The truck in one piece?', 'De truck heel?']],
        ['odette', ['Money burns at the same temperature as paper. Think about that.', 'Geld brandt bij dezelfde temperatuur als papier. Denk daar even over na.'], { v: 'close' }],
      ] },
      end: { at: { door: 'garage-3', out: 0.8 }, you: [0.3, 2.3], cast: { odette: [0, 0.2, 0], junior: [1.5, 1.2, 250] }, shots: [
        ['junior', ['There is so much of it that it is not even fun to count!', 'Het is zo veel dat tellen niet eens meer leuk is!'], { v: 'two', of: ['junior', 'odette'], do: { junior: 'clap' } }],
        ['odette', ['It is fun. Junior, take the small bag to your mother. Straight there. No detours.', 'Het is wel leuk. Junior, breng de kleine tas naar je moeder. Rechtstreeks. Geen omwegen.'], { do: { odette: 'point' }, to: 'junior' }],
        ['junior', ['No detours!', 'Geen omwegen!'], { v: 'wide', go: { junior: [5, 5] }, run: true, of: ['junior', 'odette'] }],
      ] },
    },
    stages: [
      { k: 'board', car: 'mine', cut: 'intro', gun: ['smg'], text: ['Get in the black car', 'Stap in de zwarte auto'] },
      { k: 'goto', bring: ['mine'], ride: true, at: { kerb: [640, 330] }, r: 14, text: ['Drive to where the convoy will pass', 'Rijd naar de plek waar het konvooi langskomt'] },
      { k: 'chase', cp: true, near: ['mine'], car: 'truck', keep: true, look: 'diamonds', guns: ['pistol', 'smg'], toughness: 1600, escort: [{ car: 'front', guns: ['smg', 'pistol'] }, { car: 'back', guns: ['pistol', 'smg'] }], goal: { kerb: [-552, 1085] }, speed: 17, wait: 5, text: ['Stop the truck', 'Stop de truck'], say: [['odette', ['Shoot the tyres, not the till.', 'Schiet op de banden, niet op de kassa.']]] },
      { k: 'kill', at: (R) => [0, 0], foes: [], look: 'diamonds', text: ['Deal with the guards', 'Reken af met de bewakers'], here: true },
      { k: 'board', car: 'truck', text: ['Take the truck', 'Neem de truck'] },
      { k: 'goto', cp: true, bring: ['truck'], ride: 'truck', stop: true, at: { kerb: [-430, 1065] }, r: 12, text: ['Drive the truck to Tess\'s garage', 'Rijd de truck naar de garage van Tess'] },
    ],
  },
  {
    id: 'ground', act: 2, who: 'huckaby', pose: 'eat', needs: ['convoy'], start: { door: 'hotel-5', out: 1.4, side: 1.8 }, cash: 7000,
    name: ['High Ground', 'Hoog en droog'], info: ['Sergeant Huckaby wants to change sides. Keep him alive long enough to do it.', 'Brigadier Huckaby wil van kant wisselen. Hou hem daarvoor lang genoeg in leven.'],
    sms: ['Hey partner! Funny story, somebody is trying to kill me. Hotel on Ocean Drive. Ha! Hurry. Dale H.', 'Hé partner! Grappig verhaal, iemand wil me vermoorden. Hotel aan Ocean Drive. Ha! Schiet op. Dale H.'],
    cars: {},
    cuts: {
      intro: { at: { door: 'hotel-5', out: 0.8 }, you: [0.3, 2.2], cast: { huckaby: [0, 0.2, 0] }, shots: [
        ['huckaby', ['You know what is funny? I am in that ledger eleven times. Eleven! I am a chapter!', 'Weet je wat grappig is? Ik sta elf keer in dat grootboek. Elf! Ik ben een hoofdstuk!'], { v: 'two', do: { huckaby: 'argue' } }],
        ['you', ['Vane reads too.', 'Vane kan ook lezen.']],
        ['huckaby', ['His men are coming for a talk, and they are not bringing chairs. You get the roof. I will be the bait. I have the figure for it.', 'Zijn mannen komen praten, en ze brengen geen stoelen mee. Jij neemt het dak. Ik ben het lokaas. Ik heb er het figuur voor.'], { do: { huckaby: 'point' } }],
        ['you', ['And what do we get?', 'En wat krijgen wij?']],
        ['huckaby', ['A name. Somebody in your own kitchen is talking.', 'Een naam. Er praat iemand uit je eigen keuken.'], { v: 'close' }],
      ] },
      end: { at: { door: 'hotel-5', out: 0.8 }, you: [0.3, 2.2], cast: { huckaby: [0, 0.2, 0] }, shots: [
        ['huckaby', ['I have never sweated so much standing still, and I have been married!', 'Ik heb nog nooit zo gezweet van stilstaan, en ik ben getrouwd geweest!'], { v: 'two' }],
        ['you', ['The name, Sergeant.', 'De naam, brigadier.']],
        ['huckaby', ['I only know the briefcase. Nice leather, gold lock. It visits Vane on Thursdays.', 'Ik ken alleen de aktetas. Mooi leer, gouden slot. Die gaat op donderdag bij Vane langs.'], { v: 'over' }],
        ['huckaby', ['And your boy Junior was picked up an hour ago. I am sorry. That one is not a joke.', 'En jullie jongen Junior is een uur geleden opgepakt. Het spijt me. Dat is geen grap.'], { v: 'close', do: { huckaby: null } }],
      ] },
    },
    stages: [
      { k: 'use', cut: 'intro', at: [634, 950, 4], reach: 2.4, hold: 1, label: ['Take the stairs to the roof', 'Neem de trap naar het dak'], text: ['Get up on the hotel roof', 'Ga naar het dak van het hotel'], used: (R) => R.story.tellAll({ k: 'tp', p: [612, 21.3, 948, 1.57] }) },
      { k: 'guard', cp: { x: 612, y: 21.2, z: 948, yaw: 1.57 }, gun: ['rifle'], who: 'huckaby', at: [664, 952], look: 'guard', hp: 420, every: 20, waves: [['pistol', 'pistol'], ['pistol', 'smg', 'pistol'], ['smg', 'smg', 'pistol', 'pistol']], text: ['Protect Huckaby from the roof', 'Bescherm Huckaby vanaf het dak'], say: [['huckaby', ['Here they come! I am smiling! Why am I smiling!', 'Daar komen ze! Ik lach! Waarom lach ik!']]] },
      { k: 'use', at: { x: 609, y: 21.2, z: 942 }, reach: 2.6, hold: 0.5, label: ['Go down', 'Ga naar beneden'], text: ['Go back down', 'Ga weer naar beneden'], used: (R) => { const p = R.kit.kerbBy(676, 950)?.foot || { x: 664, y: 4, z: 950 }; R.story.tellAll({ k: 'tp', p: [p.x, p.y, p.z, -1.57] }) } },
      { k: 'goto', cp: { door: 'hotel-5', out: 6 }, at: { door: 'hotel-5', out: 3 }, r: 6, text: ['Meet Huckaby at the hotel', 'Ga naar Huckaby bij het hotel'] },
    ],
  },
  {
    id: 'cells', act: 2, who: 'odette', pose: 'argue', needs: ['ground'], start: { door: 'cafe-3', out: 1.4, side: 1.6 }, cash: 9000, flag: 'war', rep: { diamonds: -0.6 },
    name: ['Visiting Hours', 'Bezoekuur'], info: ['Junior is in a cell. The paperwork says never. Get him out.', 'Junior zit in een cel. Volgens de papieren voorgoed. Haal hem eruit.'],
    sms: ['They have Junior. Come now. I have not counted how fast. Odette', 'Ze hebben Junior. Kom nu. Ik heb niet geteld hoe snel. Odette'],
    cars: { ride: { id: 'regent', at: { kerb: [483, 551] }, color: 0x33506a } },
    world: (S) => S.game.gangs?.take('washington-s', 'diamonds', 'story'),
    cuts: {
      intro: { at: { door: 'cafe-3', out: 0.8 }, you: [0.2, 2.1], cast: { odette: [0, 0.2, 0] }, shots: [
        ['odette', ['He went straight to his mother. No detours. They were waiting at her door.', 'Hij ging rechtstreeks naar zijn moeder. Geen omwegen. Ze stonden bij haar deur te wachten.'], { v: 'two', do: { odette: null } }],
        ['you', ['Who knew he was going there?', 'Wie wist dat hij daarheen ging?']],
        ['odette', ['I have a list. It is short, and I do not like it.', 'Ik heb een lijst. Hij is kort en hij bevalt me niet.'], { v: 'over' }],
        ['odette', ['The station in Washington Beach. The cell doors open from the front desk. Walk in like you pay taxes.', 'Het bureau in Washington Beach. De celdeuren gaan open vanaf de balie. Loop naar binnen alsof je belasting betaalt.'], { v: 'close' }],
      ] },
      end: { at: { door: 'garage-3', out: 0.8 }, you: [0.3, 2.3], cast: { odette: [0, 0.2, 0], junior: [1.5, 1.2, 250], tess: [-1.5, 1.2, 110] }, shots: [
        ['junior', ['They did not ask me anything. They already knew. All of it. He was in the room, drinking tea.', 'Ze vroegen me niets. Ze wisten het al. Alles. Hij zat erbij en dronk thee.'], { v: 'two', of: ['junior', 'odette'] }],
        ['you', ['Who was?', 'Wie?']],
        ['junior', ['Mister Pruitt.', 'Meneer Pruitt.'], { v: 'close', do: { junior: null } }],
        ['tess', ['The LAWYER? I fixed his brakes! For free!', 'De ADVOCAAT? Ik heb zijn remmen gemaakt! Gratis!'], { of: ['tess', 'junior'], do: { tess: 'argue' } }],
        ['odette', ['Then he will stop well. The Diamond Set has declared for Vane, and Lionel has stopped answering. Now we know the price of everybody.', 'Dan staat hij goed stil. De Diamond Set heeft voor Vane gekozen en Lionel neemt niet meer op. Nu weten we van iedereen de prijs.'], { v: 'over' }],
      ] },
    },
    stages: [
      { k: 'goto', cut: 'intro', at: { door: 'policeStation-4', out: 6 }, r: 10, text: ['Go to the police station in Washington Beach', 'Ga naar het politiebureau in Washington Beach'] },
      { k: 'goto', cp: true, into: 'policeStation-4', text: ['Walk into the station', 'Loop het bureau binnen'], enter: (R) => R.car('ride') },
      { k: 'use', at: { in: 'policeStation-4', at: 'terminal' }, reach: 2.4, hold: 3, emote: 'read', label: ['Open the cells', 'Open de cellen'], text: ['Open the cells from the desk', 'Open de cellen vanaf de balie'],
        enter: (R) => { const p = R.person('junior', null, { ...R.inside('policeStation-4', 9.5, 8.7), fixed: true, yaw: R.yawIn('policeStation-4', 270) }); p.mode = 'stay'; p.pose = 'lean'; p.keep = false; R.game.interiors.setPart('policeStation-4', 1, true); R.game.interiors.setPart('policeStation-4', 6, true) },
        used: (R) => { const I = R.game.interiors; I.setPart('policeStation-4', 'cell', true); R.tidy = () => I.setPart('policeStation-4', 'cell', false) } },
      { k: 'use', at: { in: 'policeStation-4', p: [7.3, 9.2] }, reach: 2.2, hold: 1, label: ['Get Junior', 'Haal Junior'], text: ['Get Junior out of the cell', 'Haal Junior uit de cel'], with: ['junior'], used: (R, i, by) => { const p = R.who.get('junior'); p.keep = true; p.mode = 'follow'; p.lead = by; p.pose = null }, say: [['junior', ['You came! I told them you would come! I told them everything about you! No, wait.', 'Je bent gekomen! Ik zei dat je zou komen! Ik heb alles over je verteld! Nee, wacht.']]] },
      { k: 'goto', out: 'policeStation-4', with: ['junior'], text: ['Leave the station with Junior', 'Verlaat het bureau met Junior'] },
      { k: 'lose', cp: { door: 'policeStation-4', out: 7 }, wanted: 3, with: ['junior'], text: ['Lose the police', 'Schud de politie af'], say: [['junior', ['Walk normal. Walk normal. Okay, run.', 'Normaal lopen. Normaal lopen. Oké, rennen.']]] },
      { k: 'goto', cp: true, with: ['junior'], together: true, at: { kerb: [-430, 1065] }, r: 10, stop: true, text: ['Bring Junior to Tess\'s garage', 'Breng Junior naar de garage van Tess'] },
    ],
  },
]
