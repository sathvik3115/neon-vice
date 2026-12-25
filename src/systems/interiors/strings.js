import { addStrings } from '../../ui/i18n.js'

// key: [English, Dutch]
const S = {
  enter: ['Enter {name}', '{name} binnengaan'], leave: ['Leave', 'Naar buiten'], drivein: ['Drive into {name}', '{name} binnenrijden'], driveout: ['Drive out', 'Naar buiten rijden'],
  open: ['Open', 'Openen'], close: ['Close', 'Sluiten'], locked: ['Locked', 'Op slot'],
  'part.door': ['door', 'deur'], 'part.staff': ['staff door', 'personeelsdeur'], 'part.room': ['room door', 'kamerdeur'], 'part.cell': ['cell', 'cel'], 'part.vault': ['vault', 'kluis'],
  'part.drawer': ['drawer', 'la'], 'part.cupboard': ['cupboard', 'kast'], 'part.fridge': ['fridge', 'koelkast'], 'part.locker': ['locker', 'kluisje'],
  do: ['{what} the {thing}', '{thing} {what}'],
  loot: ['Found ${n} in here', 'Je vindt hier ${n}'], snack: ['A cold snack. Feels better.', 'Een koude hap. Dat scheelt.'], empty: ['Nothing useful', 'Niets bruikbaars'],
  sit: ['Sit down', 'Gaan zitten'], stand: ['Move to stand up', 'Beweeg om op te staan'], sleep: ['Sleep', 'Slapen'], slept: ['You wake up rested', 'Je wordt uitgerust wakker'],
  tap: ['Drink some water', 'Water drinken'], tv: ['Watch TV', 'Tv kijken'], tvoff: ['Turn off the TV', 'Tv uitzetten'], vending: ['Buy a soda ($2)', 'Frisdrank kopen ($2)'], poor: ['Not enough cash', 'Niet genoeg geld'],
  atm: ['Use the cash machine', 'Geldautomaat gebruiken'], jukebox: ['Play the jukebox', 'Jukebox aanzetten'], jukeoff: ['Stop the jukebox', 'Jukebox stoppen'], song: ['Now playing: {name}', 'Je hoort nu: {name}'],
  terminal: ['Use the computer', 'Computer gebruiken'], lift1: ['Take the lift up', 'Met de lift omhoog'], lift0: ['Take the lift down', 'Met de lift omlaag'], liftcall: ['Call the lift', 'Lift roepen'],
  knock: ['Knock', 'Aankloppen'], bell: ['Ring the bell', 'Aanbellen'], phone: ['Use the phone', 'Bellen'], light: ['Light switch', 'Lichtknop'], wardrobe: ['Look at the clothes', 'Kleding bekijken'],
  shower: ['Take a shower', 'Douchen'], shop: ['Talk to the staff', 'Personeel aanspreken'], pool: ['Take a shot', 'Een bal spelen'], dance: ['Dance', 'Dansen'], copier: ['Use the copier', 'Kopieermachine gebruiken'],
  water: ['Drink some water', 'Water drinken'], weights: ['Lift weights', 'Gewichten heffen'], bag: ['Hit the bag', 'Op de zak slaan'], heal: ['Get patched up ($50)', 'Laat je oplappen ($50)'], healed: ['Good as new', 'Zo goed als nieuw'], fine: ['You are in good health', 'Je bent kerngezond'],
  nobody: ['Nobody answers', 'Er doet niemand open'],
  'shop.food': ['Menu', 'Menukaart'], 'shop.drink': ['Drinks', 'Drankjes'], 'shop.grocery': ['Groceries', 'Boodschappen'], 'shop.gym': ['Front desk', 'Balie'], 'shop.ammo': ['Ammunition', 'Munitie'], 'shop.clothes': ['Clothes', 'Kleding'], 'shop.bank': ['Counter', 'Loket'], 'shop.garage': ['Workshop', 'Werkplaats'],
  'item.burger': ['Burger and fries', 'Hamburger met friet'], 'item.pancakes': ['Pancakes', 'Pannenkoeken'], 'item.coffee': ['Coffee', 'Koffie'], 'item.beer': ['Beer', 'Bier'], 'item.cola': ['Cola on ice', 'Cola met ijs'], 'item.daiquiri': ['Strawberry daiquiri', 'Aardbeiendaiquiri'],
  'item.sandwich': ['Sandwich', 'Broodje'], 'item.milk': ['Milk', 'Melk'], 'item.firstaid': ['First aid kit', 'Verbanddoos'], 'item.shake': ['Protein shake', 'Eiwitshake'], 'item.ammo': ['Ammunition for what you carry', 'Munitie voor wat je draagt'], 'item.repair': ['Repair the car in the bay', 'Auto op de brug repareren'],
  'item.look': ['Just looking', 'Alleen even kijken'], 'item.hp': ['+{n} health', '+{n} gezondheid'], nocar: ['There is no car in the bay', 'Er staat geen auto in de werkplaats'], noguns: ['You carry no gun', 'Je hebt geen wapen bij je'], repaired: ['The car is as good as new', 'De auto is zo goed als nieuw'],
  'atm.title': ['Cash machine', 'Geldautomaat'], 'atm.cash': ['Cash on you: ${n}', 'Contant op zak: ${n}'], 'atm.down': ['The bank computer is not answering. Try later.', 'De computer van de bank antwoordt niet. Probeer het later.'],
  'sys.bank': ['Vice Savings, accounts', 'Vice Savings, rekeningen'], 'sys.police': ['Police records', 'Politiearchief'], 'sys.office': ['Office mail', 'Kantoorpost'], 'sys.garage': ['Work orders', 'Werkbonnen'],
  'sys.bank.0': ['Accounts open today: 1,204', 'Rekeningen vandaag: 1.204'], 'sys.bank.1': ['Vault timer: opens at 09:00', 'Kluisklok: opent om 09.00 uur'], 'sys.bank.2': ['Memo: count the till twice', 'Memo: tel de kassa twee keer'],
  'sys.police.0': ['Your wanted level: {n}', 'Jouw opsporingsniveau: {n}'], 'sys.police.1': ['Open cases: 311. Closed: 4', 'Open zaken: 311. Gesloten: 4'], 'sys.police.2': ['Coffee fund: $3 short', 'Koffiepot: $3 tekort'],
  'sys.office.0': ['Re: fax machine is not a toy', 'Re: de fax is geen speelgoed'], 'sys.office.1': ['Lunch at one? Bring the blue folder', 'Lunch om één uur? Neem de blauwe map mee'], 'sys.office.2': ['Sales are up. Nobody knows why', 'De verkoop stijgt. Niemand weet waarom'],
  'sys.garage.0': ['White convertible: smells of fish', 'Witte cabrio: ruikt naar vis'], 'sys.garage.1': ['Taxi: customer left teeth marks', 'Taxi: klant liet tandafdrukken achter'], 'sys.garage.2': ['Van: do not open the back', 'Busje: achterdeur dicht laten'],
  'phone.title': ['Telephone', 'Telefoon'], 'phone.time': ['Speaking clock', 'Tijdmelding'], 'phone.weather': ['Weather line', 'Weerlijn'], 'phone.wrong': ['Dial a number at random', 'Zomaar een nummer bellen'],
  'phone.time.say': ['At the tone it is {n}.', 'Bij de volgende toon is het {n}.'], 'phone.who': ['Voice', 'Stem'], 'phone.house': ['Behind the door', 'Achter de deur'],
  'wx.clear': ['Clear skies, bring sunglasses.', 'Helder weer, neem een zonnebril mee.'], 'wx.cloudy': ['Some clouds, no worries.', 'Wat wolken, niets aan de hand.'], 'wx.overcast': ['Grey all over.', 'Overal grijs.'], 'wx.rain': ['Rain. Stay inside.', 'Regen. Blijf binnen.'], 'wx.storm': ['Thunderstorm. Unplug the TV.', 'Onweer. Trek de stekker uit de tv.'], 'wx.fog': ['Fog. Drive slowly.', 'Mist. Rijd rustig.'],
  'type.safehouse': ['Safehouse', 'Schuilplaats'], 'type.hotel': ['Hotel', 'Hotel'], 'type.gunshop': ['Gun shop', 'Wapenwinkel'], 'type.clothes': ['Clothes shop', 'Kledingwinkel'], 'type.diner': ['Diner', 'Diner'], 'type.cafe': ['Café', 'Café'], 'type.bar': ['Bar', 'Bar'], 'type.nightclub': ['Nightclub', 'Nachtclub'], 'type.supermarket': ['Supermarket', 'Supermarkt'], 'type.bank': ['Bank', 'Bank'], 'type.policeStation': ['Police station', 'Politiebureau'], 'type.hospital': ['Hospital', 'Ziekenhuis'], 'type.office': ['Office', 'Kantoor'], 'type.gym': ['Gym', 'Sportschool'], 'type.garage': ['Garage', 'Garage'],
}
const L = {
  shop: [['Welcome! Need any help?', 'Welkom! Kan ik helpen?'], ['Everything you see is for sale.', 'Alles wat je ziet is te koop.'], ['You break it, you buy it.', 'Wat je breekt, betaal je.']],
  bar: [['What can I get you?', 'Wat mag het zijn?'], ['First one is never free.', 'De eerste is nooit gratis.'], ['Long day?', 'Lange dag gehad?']],
  diner: [['Sit anywhere, honey.', 'Ga maar ergens zitten, schat.'], ['Coffee is fresh. Mostly.', 'De koffie is vers. Zo goed als.'], ['The pie is good today.', 'De taart is lekker vandaag.']],
  gun: [['Safety on in my shop.', 'In mijn winkel blijft de pal erop.'], ['Home defence? Say no more.', 'Voor thuis? Zeg maar niets.'], ['The range is round the back.', 'De schietbaan is achterin.']],
  police: [['Take a seat and take a number.', 'Ga zitten en neem een nummertje.'], ['Reporting something?', 'Komt u aangifte doen?'], ['Hands where I can see them.', 'Handen waar ik ze kan zien.']],
  hospital: [['The doctor will see you soon.', 'De dokter komt zo.'], ['Name and insurance, please.', 'Naam en verzekering, graag.'], ['Is that blood?', 'Is dat bloed?']],
  bank: [['Next, please.', 'De volgende, graag.'], ['Deposit or withdrawal?', 'Storten of opnemen?'], ['No sunglasses in the bank.', 'Geen zonnebril in de bank.']],
  hotel: [['Welcome to the hotel.', 'Welkom in het hotel.'], ['The lift is straight ahead.', 'De lift is rechtdoor.'], ['Breakfast until ten.', 'Ontbijt tot tien uur.']],
  office: [['Do you have an appointment?', 'Heeft u een afspraak?'], ['Visitors sign in here.', 'Bezoekers melden zich hier.'], ['He is in a meeting. Always.', 'Hij zit in een vergadering. Altijd.']],
  prisoner: [['Psst. Got a file?', 'Psst. Heb je een vijl?'], ['I am innocent!', 'Ik ben onschuldig!'], ['Tell my mother I am fine.', 'Zeg mijn moeder dat het goed gaat.']],
  bouncer: [['Behave yourself in there.', 'Gedraag je daarbinnen.'], ['Nice shoes. Go on in.', 'Mooie schoenen. Loop maar door.']],
  garage: [['Give me a minute.', 'Momentje.'], ['Mind the oil.', 'Pas op voor de olie.']],
  guest: [['Hi.', 'Hoi.'], ['Busy today.', 'Druk vandaag.'], ['Have you been here before?', 'Ben je hier vaker?'], ['Nice place, this.', 'Leuke tent, dit.']],
  fear: [['Please, no trouble!', 'Alsjeblieft, geen gedoe!'], ['Take what you want!', 'Neem wat je wilt!'], ['I have a family!', 'Ik heb een gezin!']],
  home: [['Not today, thank you.', 'Vandaag niet, dank u.'], ['Who is it?', 'Wie is daar?'], ['We already have a vacuum cleaner.', 'We hebben al een stofzuiger.'], ['Go away or I call the police!', 'Ga weg of ik bel de politie!'], ['Mario? Did you forget your keys?', 'Mario? Ben je je sleutels vergeten?'], ['One moment, I am in the bath!', 'Momentje, ik zit in bad!'], ['You have the wrong house.', 'Je hebt het verkeerde huis.'], ['Leave the parcel by the door.', 'Zet het pakje maar bij de deur.']],
  tv: [['Tonight: is your neighbour a parrot?', 'Vanavond: is je buurman een papegaai?'], ['...and the crocodile won the election.', '...en de krokodil won de verkiezingen.'], ['Buy two, get none free!', 'Koop er twee, krijg er nul gratis!'], ['Weather next, after more weather.', 'Straks het weer, na nog meer weer.'], ['He was my twin all along!', 'Hij was al die tijd mijn tweelingbroer!']],
  wrong: [['Pizza? This is the coastguard.', 'Pizza? U spreekt met de kustwacht.'], ['The money is under the palm tree. Forget I said that.', 'Het geld ligt onder de palm. Vergeet dat maar.'], ['...breathing...', '...gehijg...']],
}
export const COUNT = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]))
const en = {}, nl = {}
for (const k in S) { en['in.' + k] = S[k][0]; nl['in.' + k] = S[k][1] }
for (const k in L) L[k].forEach(([a, b], i) => { en[`in.say.${k}.${i}`] = a; nl[`in.say.${k}.${i}`] = b })
addStrings('en', en); addStrings('nl', nl)
export const SONGS = ['Neon Heartbeat', 'Causeway at Two', 'Flamingo Phone Call', 'Palm Sugar']
