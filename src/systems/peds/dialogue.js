// Conversations between people on the street, in English and Dutch. topic -> scripts, a script is a list of turns taken
// by the speakers one after the other. Keys: talk.<topic>.<script>.<turn>. A variable that starts with @ is a string key.
import { addStrings } from '../../ui/i18n.js'

const TALK = {
  rain: [
    [['It said sunny. It said sunny all week.', 'Zonnig, zeiden ze. De hele week zonnig.'], ['Who said that?', 'Wie zei dat?'], ['My horoscope.', 'Mijn horoscoop.']],
    [['Do you have an umbrella?', 'Heb jij een paraplu?'], ['I have a newspaper.', 'Ik heb een krant.'], ['That will do for the bad news.', 'Dat helpt tegen slecht nieuws.']],
    [['Ten minutes and it is dry again.', 'Tien minuten en het is weer droog.'], ['You said that an hour ago.', 'Dat zei je een uur geleden ook.']],
    [['At least it washes the cars.', 'De auto\'s worden er wel schoon van.'], ['Mine is a convertible.', 'De mijne is een cabrio.']],
  ],
  hot: [
    [['Is it always this hot?', 'Is het altijd zo heet?'], ['No. In summer it is hotter.', 'Nee. In de zomer is het heter.']],
    [['I left a candle in the car.', 'Ik had een kaars in de auto laten liggen.'], ['And?', 'En?'], ['Now I have a wax car.', 'Nu heb ik een wassen auto.']],
    [['You are getting red.', 'Je wordt rood.'], ['I am getting bronze.', 'Ik word bruin.'], ['Red bronze, then.', 'Roodbruin dan.']],
    [['Shade is free, you know.', 'Schaduw is gratis, hoor.'], ['Here? Give them a week.', 'Hier? Geef ze een week.']],
  ],
  night: [
    [['Where is everybody going?', 'Waar gaat iedereen heen?'], ['Wherever the music is.', 'Waar de muziek is.'], ['I hear three kinds.', 'Ik hoor drie soorten.']],
    [['One more and then home.', 'Nog eentje en dan naar huis.'], ['You said that at ten.', 'Dat zei je om tien uur ook.']],
    [['I love this light.', 'Ik hou van dit licht.'], ['It is a sign for a car wash.', 'Het is een reclame voor een wasstraat.'], ['Still.', 'Toch.']],
    [['Do you walk here alone at night?', 'Loop jij hier \'s nachts alleen?'], ['Never. I run.', 'Nooit. Ik ren.']],
  ],
  event: [
    [['Did you read it? {what}.', 'Heb je het gelezen? {what}.'], ['In {zone}? My sister lives there.', 'In {zone}? Mijn zus woont daar.'], ['Call your sister.', 'Bel je zus.']],
    [['Were you there? {what}.', 'Was jij erbij? {what}.'], ['I heard the noise. I closed the window.', 'Ik hoorde het lawaai. Ik deed het raam dicht.']],
    [['Now this again. {what}.', 'Nu dit weer. {what}.'], ['And tomorrow something else.', 'En morgen weer iets anders.'], ['Tomorrow I am on holiday.', 'Morgen heb ik vakantie.']],
    [['{what}. It is in the Courier.', '{what}. Het staat in de Courier.'], ['Then half of it is true.', 'Dan klopt de helft.'], ['Which half?', 'Welke helft?']],
  ],
  feared: [
    [['They say that lunatic was here again.', 'Die gek was hier weer, zeggen ze.'], ['Which lunatic? We have several.', 'Welke gek? We hebben er meer.'], ['The one with the gun.', 'Die met het pistool.']],
    [['I do not let the children out any more.', 'Ik laat de kinderen niet meer naar buiten.'], ['I do not let myself out any more.', 'Ik laat mezelf niet meer naar buiten.']],
    [['Look normal. Keep walking. Over there.', 'Doe gewoon. Doorlopen. Daar.'], ['Is that really the one?', 'Is dat echt diegene?'], ['Do not point!', 'Niet wijzen!']],
    [['{zone} used to be quiet.', '{zone} was vroeger rustig.'], ['You used to be young.', 'Jij was vroeger jong.'], ['I am serious. Somebody is going to get killed.', 'Ik meen het. Straks vallen er doden.']],
  ],
  liked: [
    [['There are still good people in {zone}.', 'Er zijn nog goede mensen in {zone}.'], ['You mean the one who stopped that thief?', 'Je bedoelt die ene die de dief tegenhield?'], ['Did not even give a name.', 'Wilde niet eens een naam zeggen.']],
    [['See that person there?', 'Zie je die persoon daar?'], ['Yes. Helped my neighbour.', 'Ja. Hielp mijn buurvrouw.'], ['Somebody should buy them a coffee.', 'Iemand moet eens koffie kopen.']],
    [['It feels safer here lately.', 'Het voelt hier veiliger de laatste tijd.'], ['I noticed. I lock only two of the three locks.', 'Ja. Ik doe nog maar twee van de drie sloten dicht.']],
  ],
  turf: [
    [['Whose corner is this now?', 'Van wie is deze hoek nu?'], ['The {f}. Do not stare.', 'Van de {f}. Niet staren.'], ['I am staring at my shoes.', 'Ik staar naar mijn schoenen.']],
    [['New paint on the wall again.', 'Weer nieuwe verf op de muur.'], ['{f}. They cannot even spell it.', '{f}. Ze kunnen het niet eens spellen.']],
    [['The {f} asked my cousin for rent.', 'De {f} vroegen mijn neef om huur.'], ['He owns the shop.', 'Het is zijn eigen winkel.'], ['That is what he said. Once.', 'Dat zei hij ook. Eén keer.']],
  ],
  price: [
    [['Four dollars for a coconut!', 'Vier dollar voor een kokosnoot!'], ['It comes with a straw.', 'Je krijgt er een rietje bij.']],
    [['My rent went up again.', 'Mijn huur is weer omhoog.'], ['Did they fix the lift?', 'Is de lift gemaakt?'], ['They fixed the letter about the rent.', 'De brief over de huur is gemaakt.']],
    [['I remember when a coffee was a quarter.', 'Ik weet nog dat koffie een kwartje kostte.'], ['It tasted like a quarter.', 'Zo smaakte het ook.']],
    [['Petrol, bread, shoes. Everything.', 'Benzine, brood, schoenen. Alles.'], ['Walk barefoot and eat less.', 'Loop op blote voeten en eet minder.'], ['You should be mayor.', 'Jij moet burgemeester worden.']],
  ],
  match: [
    [['Are you going tonight?', 'Ga jij vanavond?'], ['Kick-off at half past seven. I have two tickets.', 'Aftrap om half acht. Ik heb twee kaartjes.'], ['And one friend. Me.', 'En één vriend. Ik.']],
    [['We are going to win this one.', 'Deze gaan we winnen.'], ['You always say that.', 'Dat zeg je altijd.'], ['One day I will be right.', 'Ooit heb ik gelijk.']],
  ],
  won: [
    [['{score}! Did you see it?', '{score}! Heb je het gezien?'], ['I lost my voice.', 'Ik ben mijn stem kwijt.'], ['Your neighbours thank you.', 'Je buren zijn je dankbaar.']],
    [['What a match. {score}.', 'Wat een wedstrijd. {score}.'], ['The referee helped.', 'De scheidsrechter hielp mee.'], ['Let me enjoy it.', 'Laat me er nou van genieten.']],
  ],
  lost: [
    [['{score}. At home.', '{score}. Thuis nog wel.'], ['It was the humidity.', 'Het kwam door de vochtigheid.'], ['It was the goalkeeper.', 'Het kwam door de keeper.']],
    [['Do not talk to me about yesterday.', 'Begin niet over gisteren.'], ['{score}?', '{score}?'], ['I said do not.', 'Ik zei: niet doen.']],
  ],
  small: [
    [['So I told her: no way.', 'Dus ik zei: echt niet.'], ['And she?', 'En zij?'], ['She said: yes way.', 'Zij zei: echt wel.']],
    [['Have you been to the new place on the corner?', 'Ben je al bij die nieuwe tent op de hoek geweest?'], ['The one that was a shoe shop?', 'Die vroeger een schoenenwinkel was?'], ['The soup still tastes of it.', 'De soep smaakt er nog naar.']],
    [['I am thinking about a moustache.', 'Ik denk aan een snor.'], ['Think longer.', 'Denk nog even door.']],
    [['My brother bought a boat.', 'Mijn broer heeft een boot gekocht.'], ['Can he sail?', 'Kan hij varen?'], ['He can now. The rope broke.', 'Nu wel. Het touw brak.']],
    [['I dreamt about pelicans again.', 'Ik droomde weer over pelikanen.'], ['Were they angry?', 'Waren ze boos?'], ['They were disappointed.', 'Ze waren teleurgesteld.']],
    [['He plays the saxophone. On the balcony.', 'Hij speelt saxofoon. Op het balkon.'], ['Is he any good?', 'Is hij goed?'], ['He is loud.', 'Hij is luid.']],
    [['How is work?', 'Hoe gaat het op het werk?'], ['They gave me a plant.', 'Ik heb een plant gekregen.'], ['Is that good?', 'Is dat goed?'], ['The last one with a plant was fired.', 'De vorige met een plant is ontslagen.']],
    [['You look different.', 'Je ziet er anders uit.'], ['New glasses.', 'Nieuwe bril.'], ['No, happy.', 'Nee, blij.']],
    [['Did you lock the door?', 'Heb jij de deur op slot gedaan?'], ['I thought you did.', 'Ik dacht dat jij dat deed.'], ['We should walk faster.', 'We moeten iets sneller lopen.']],
    [['I am on a diet since Monday.', 'Ik ben sinds maandag op dieet.'], ['You have ice cream on your chin.', 'Er zit ijs op je kin.'], ['Since next Monday.', 'Sinds volgende week maandag.']],
  ],
  gang: [
    [['Anybody asking questions?', 'Stelt er iemand vragen?'], ['Only my mother.', 'Alleen mijn moeder.'], ['What does she want to know?', 'Wat wil ze weten?'], ['Same as you.', 'Hetzelfde als jij.']],
    [['Boss wants this corner clean.', 'De baas wil deze hoek schoon.'], ['I am not sweeping.', 'Ik ga niet vegen.'], ['Not that kind of clean.', 'Niet dat soort schoon.']],
    [['You brought the wrong car again.', 'Je hebt weer de verkeerde auto meegenomen.'], ['It was the right colour.', 'De kleur klopte wel.']],
    [['Did it go well last night?', 'Ging het goed gisteravond?'], ['Nobody saw us.', 'Niemand heeft ons gezien.'], ['It is on the front page.', 'Het staat op de voorpagina.']],
  ],
  row: [
    [['You call that parking?', 'Noem je dat parkeren?'], ['It is a car, not a picture frame!', 'Het is een auto, geen schilderijlijst!'], ['It is on my foot!', 'Hij staat op mijn voet!'], ['Then move your foot!', 'Haal je voet dan weg!']],
    [['Twenty dollars. You said Friday.', 'Twintig dollar. Vrijdag, zei je.'], ['I did not say which Friday!', 'Ik zei niet welke vrijdag!'], ['You thief!', 'Dief!']],
    [['I saw you with him!', 'Ik zag je met hem!'], ['He is my dentist!', 'Dat is mijn tandarts!'], ['On the beach?', 'Op het strand?'], ['He takes his work seriously!', 'Hij neemt zijn werk serieus!']],
    [['Turn that radio down!', 'Zet die radio zachter!'], ['Turn your face down!', 'Zet jij je gezicht maar zachter!'], ['Say that again!', 'Zeg dat nog eens!']],
    [['That was my taxi!', 'Dat was mijn taxi!'], ['Did it have your name on it?', 'Stond je naam erop?'], ['I waved first!', 'Ik zwaaide het eerst!']],
  ],
  shout: [
    [['Hey! Is that you?', 'Hé! Ben jij dat?'], ['Depends who is asking!', 'Ligt eraan wie het vraagt!']],
    [['You still have my ladder!', 'Jij hebt mijn ladder nog!'], ['What ladder?', 'Welke ladder?']],
    [['Dinner on Sunday?', 'Zondag eten?'], ['Only if you do not cook!', 'Alleen als jij niet kookt!']],
    [['Nice car!', 'Mooie auto!'], ['It is not mine!', 'Hij is niet van mij!']],
    [['Call me!', 'Bel me!'], ['You never pick up!', 'Jij neemt nooit op!']],
    [['Your shoe is untied!', 'Je veter zit los!'], ['I am wearing sandals!', 'Ik draag sandalen!']],
  ],
  phone: [
    [['Yes. No. Yes. Wait, which question was that?', 'Ja. Nee. Ja. Wacht, welke vraag was dat?'], ['No, I am not outside. That is the television.', 'Nee, ik ben niet buiten. Dat is de televisie.'], ['A very big television.', 'Een heel grote televisie.']],
    [['Buy. No, sell. What does he say?', 'Kopen. Nee, verkopen. Wat zegt hij?'], ['Then do the opposite.', 'Doe dan het tegenovergestelde.'], ['How much did we lose?', 'Hoeveel zijn we kwijt?']],
    [['I am five minutes away.', 'Ik ben er over vijf minuten.'], ['Yes, the same five minutes.', 'Ja, dezelfde vijf minuten.'], ['Start without me.', 'Begin maar zonder mij.']],
    [['Mum. Mum. I am eating well.', 'Mam. Mam. Ik eet goed.'], ['A hot dog has vegetables.', 'Een hotdog heeft groente.'], ['Mustard is a plant, mum.', 'Mosterd is een plant, mam.']],
    [['Is the cat back?', 'Is de kat terug?'], ['Which cat is it, then?', 'Welke kat is het dan?'], ['Do not feed both.', 'Geef ze niet allebei eten.']],
    [['You will not believe what I just heard. {what}.', 'Je gelooft niet wat ik net hoorde. {what}.'], ['Yes, in {zone}. Yes, really.', 'Ja, in {zone}. Ja, echt.'], ['I will tell you the rest tonight.', 'De rest vertel ik vanavond.']],
  ],
}
// answers to a player: re.<kind>
const RE = {
  cophi: [['Morning, noon or night: behave.', 'Ochtend, middag of avond: gedraag je.'], ['Move along, nothing to see. Yet.', 'Doorlopen, niets te zien. Nog niet.'], ['Quiet shift. Keep it that way.', 'Rustige dienst. Hou dat zo.'], ['NVPD. How can I help?', 'NVPD. Waarmee kan ik helpen?']],
  copfond: [['There is our helper! The coffee is on me.', 'Daar is onze helper! De koffie is van mij.'], ['The station still talks about what you did.', 'Op het bureau hebben ze het nog over wat jij deed.']],
  copcold: [['I know your face. From the wall at the station.', 'Ik ken jouw gezicht. Van de muur op het bureau.'], ['Hands where I can see them. And walk on.', 'Handen waar ik ze kan zien. En doorlopen.']],
  copwarn: [['Say that again and you explain it at the station.', 'Zeg dat nog eens en je legt het uit op het bureau.'], ['That was your one free insult.', 'Dat was je ene gratis belediging.']],
  copfine: [['That is it. Insulting an officer!', 'Nu is het genoeg. Belediging van een agent!'], ['Right, that will cost you!', 'Goed, dat gaat je geld kosten!']],
  copcalm: [['Nothing on the radio. Enjoy it while it lasts.', 'Niets op de radio. Geniet ervan zolang het duurt.'], ['All quiet here. I do not trust it.', 'Alles rustig hier. Ik vertrouw het niet.']],
  copnews: [['You did not hear it from me. {what}.', 'Je hebt het niet van mij. {what}.'], ['Busy day in {zone}. {what}.', 'Drukke dag in {zone}. {what}.']],
  copfear: [['People in {zone} are scared. We walk extra rounds here.', 'De mensen in {zone} zijn bang. Wij lopen hier extra rondes.']],
  greet: [['Hello to you too.', 'Jij ook hallo.'], ['Hi. Do I know you?', 'Hoi. Ken ik jou?'], ['Good day!', 'Goeiedag!'], ['Hey. Nice shirt.', 'Hé. Leuk shirt.'], ['All good here. You?', 'Alles goed hier. Met jou?']],
  again: [['Hello again.', 'Hallo, daar ben je weer.'], ['You said that already.', 'Dat zei je al.'], ['Still hello.', 'Nog steeds hallo.']],
  tourist: [['Hello! We are here for a week!', 'Hallo! Wij zijn hier een week!'], ['Oh, a real local!', 'O, een echte inwoner!']],
  pensioner: [['Finally somebody with manners.', 'Eindelijk iemand met manieren.'], ['Good day, dear.', 'Goeiedag, lieverd.']],
  drunk: [['I love you, man!', 'Ik hou van je, vriend!'], ['Are there two of you?', 'Zijn jullie met z\'n tweeën?']],
  office: [['Hi. Late. Sorry.', 'Hoi. Laat. Sorry.'], ['Do we have an appointment?', 'Hebben wij een afspraak?']],
  jogger: [['Cannot. Stop. Hello.', 'Kan niet. Stoppen. Hallo.']],
  fond: [['There you are! Good to see you.', 'Daar ben je! Goed je te zien.'], ['I tell everybody what you did.', 'Ik vertel iedereen wat jij hebt gedaan.'], ['For you I always have time.', 'Voor jou heb ik altijd tijd.']],
  cold: [['I have nothing to say to you.', 'Ik heb jou niets te zeggen.'], ['Please, just go.', 'Ga alsjeblieft weg.'], ['Not after what you did.', 'Niet na wat jij hebt gedaan.']],
  gang: [['Say hello somewhere else.', 'Zeg maar ergens anders hallo.'], ['You are brave. Or lost.', 'Jij bent dapper. Of verdwaald.'], ['We are working. Walk on.', 'Wij zijn aan het werk. Loop door.']],
  hurt: [['What did I ever do to you?', 'Wat heb ik jou ooit gedaan?'], ['That was uncalled for.', 'Dat was nergens voor nodig.'], ['I am going to cry in my car.', 'Ik ga in mijn auto zitten huilen.']],
  back: [['Look who is talking!', 'Moet je horen wie het zegt!'], ['Your mother should hear you.', 'Dat moest je moeder horen.'], ['Was that the best you had?', 'Was dat je beste?'], ['I have heard worse from better.', 'Ik heb ergere dingen gehoord van betere mensen.']],
  fight: [['Say it to my fists!', 'Zeg dat maar tegen mijn vuisten!'], ['That was one word too many!', 'Dat was één woord te veel!']],
  drunkback: [['You are right. You are so right.', 'Je hebt gelijk. Zo gelijk.'], ['Same to you, and your twin!', 'Jij ook, en je tweelingbroer!']],
  way: [['{place}? {dir}, about {n} metres.', '{place}? Naar het {dir}, ongeveer {n} meter.'], ['Easy. Head {dir}, {n} metres or so. {place}.', 'Makkelijk. Loop naar het {dir}, een meter of {n}. {place}.'], ['{place} is in {zone}. {n} metres {dir}.', '{place} ligt in {zone}. {n} meter naar het {dir}.']],
  here: [['{place}? You are standing in front of it.', '{place}? Je staat ervoor.']],
  lost: [['I am a tourist. I was going to ask you.', 'Ik ben een toerist. Ik wilde het jou vragen.'], ['Our map is upside down, I think.', 'Onze kaart ligt op zijn kop, denk ik.']],
  noway: [['Find it yourself.', 'Zoek het zelf maar uit.'], ['For you? No.', 'Voor jou? Nee.'], ['I would not tell you if it was on fire.', 'Ik zou het niet zeggen al stond het in brand.']],
  drunkway: [['{place}! Yes! Follow the moon.', '{place}! Ja! Volg de maan.'], ['Left. Or right. One of the big ones.', 'Links. Of rechts. Een van de grote.']],
  flowers: [['For me? Nobody ever gives me flowers!', 'Voor mij? Ik krijg nooit bloemen!'], ['Oh! You made my week.', 'O! Mijn week is weer goed.']],
  thankyou: [['Wait! You helped people here. This is from all of us.', 'Wacht! Jij hebt hier mensen geholpen. Dit is van ons allemaal.'], ['You are the one, right? Here, please take it.', 'Jij bent het, toch? Hier, neem het alsjeblieft aan.']],
  revenge: [['{name} was my family. Remember that name!', '{name} was familie van mij. Onthoud die naam!'], ['This is for {name}!', 'Dit is voor {name}!']],
  ganggift: [['The {f} do not forget their friends. Here.', 'De {f} vergeten hun vrienden niet. Hier.'], ['Our friend! The boss said to give you this.', 'Onze vriend! Dit moest ik je geven van de baas.']],
}
const en = {}, nl = {}
export const TURNS = {}, ANSWERS = {}
for (const k in TALK) { TURNS[k] = TALK[k].map(s => s.length); TALK[k].forEach((s, i) => s.forEach(([a, b], n) => { en[`talk.${k}.${i}.${n}`] = a; nl[`talk.${k}.${i}.${n}`] = b })) }
for (const k in RE) { ANSWERS[k] = RE[k].length; RE[k].forEach(([a, b], i) => { en[`re.${k}.${i}`] = a; nl[`re.${k}.${i}`] = b }) }
const UI = {
  talk: ['Talk', 'Praten'], officer: ['Police officer', 'Politieagent'], tocop: ['Talk to the officer', 'Praat met de agent'], trouble: ['Any trouble around here?', 'Is er iets aan de hand hier?'], talkto: ['Talk to {name}', 'Praat met {name}'], stranger: ['A passer-by', 'Een voorbijganger'], sub: ['What do you say?', 'Wat zeg je?'], where: ['Where do you want to go?', 'Waar wil je heen?'],
  hi: ['Say hello', 'Groeten'], insult: ['Insult', 'Beledigen'], ask: ['Ask the way', 'De weg vragen'], give: ['Give the flowers', 'De bloemen geven'], bye: ['Never mind', 'Laat maar'], marked: ['Marked on your map: {place}', 'Op je kaart gezet: {place}'],
  'to.food': ['Something to eat', 'Iets te eten'], 'to.hospital': ['A hospital', 'Een ziekenhuis'], 'to.police': ['The police station', 'Het politiebureau'], 'to.guns': ['A gun shop', 'Een wapenwinkel'], 'to.clothes': ['A clothes shop', 'Een kledingwinkel'], 'to.bank': ['A bank', 'Een bank'], 'to.night': ['A bar or club', 'Een bar of club'],
  'dir.0': ['north', 'noorden'], 'dir.1': ['north-east', 'noordoosten'], 'dir.2': ['east', 'oosten'], 'dir.3': ['south-east', 'zuidoosten'], 'dir.4': ['south', 'zuiden'], 'dir.5': ['south-west', 'zuidwesten'], 'dir.6': ['west', 'westen'], 'dir.7': ['north-west', 'noordwesten'],
  pardon: ['The officer knows you as a helper. This time you get off with a warning', 'De agent kent je als helper. Deze keer kom je weg met een waarschuwing'], known: ['The NVPD has your face on file. They send more cars', 'De NVPD kent je gezicht. Ze sturen meer auto\'s'],
  gift: ['The people of {zone} thank you: ${n}', 'De mensen van {zone} bedanken je: ${n}'], crew: ['A present from the {f}: ${n}', 'Een cadeau van de {f}: ${n}'], fear: ['{zone} is afraid of you. Fewer people out, more patrols', '{zone} is bang voor je. Minder mensen op straat, meer patrouilles'],
}
for (const k in UI) { en['talk.ui.' + k] = UI[k][0]; nl['talk.ui.' + k] = UI[k][1] }
addStrings('en', en); addStrings('nl', nl)
