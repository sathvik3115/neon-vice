// What people say, in English and Dutch. kind -> lines; a line may be kept for one archetype with 'kind.archetype'.
import { addStrings, t } from '../../ui/i18n.js'

const LINES = {
  greet: [['Morning!', 'Morgen!'], ['Hey there.', 'Hoi daar.'], ['Lovely day.', 'Lekker weer.'], ['How is it going?', 'Hoe gaat ie?'], ['Nice outfit.', 'Leuke kleren.']],
  'greet.dealer': [['You looking for something?', 'Zoek je iets?'], ['Psst. Over here.', 'Psst. Hier.']],
  'greet.tourist': [['Is this Ocean Drive?', 'Is dit Ocean Drive?'], ['Could you take our picture?', 'Kun jij een foto maken?']],
  'greet.guard': [['Keep moving, please.', 'Doorlopen alstublieft.'], ['Evening.', 'Goedenavond.']],
  'greet.drunk': [['Heyyy, my friend!', 'Heee, vriend!'], ['You got a quarter?', 'Heb je een kwartje?']],
  thanks: [['Hey, it is you! Thanks!', 'Hé, jij bent het! Bedankt!'], ['I owe you one.', 'Ik sta bij je in het krijt.']],
  annoyed: [['Watch it!', 'Kijk uit!'], ['Hey! Mind where you walk.', 'Hé! Let eens op.'], ['Excuse you!', 'Pardon zeg!'], ['What is your problem?', 'Wat is jouw probleem?'], ['Some manners!', 'Wat een manieren!']],
  thrown: [['Hey! Who threw that?', 'Hé! Wie gooide dat?'], ['Are you out of your mind?', 'Ben je niet goed wijs?'], ['Throw it at a bin!', 'Gooi het in de prullenbak!']],
  tidy: [['Look at this mess.', 'Wat een troep.'], ['Every single day...', 'Elke dag weer...'], ['Who does this?', 'Wie doet nou zoiets?']],
  'annoyed.office': [['I have a meeting!', 'Ik heb een vergadering!']],
  'annoyed.pensioner': [['Young people today!', 'De jeugd van tegenwoordig!']],
  scared: [['Look out, a gun!', 'Kijk uit, een wapen!'], ['Run!', 'Rennen!'], ['Somebody help!', 'Help, iemand!'], ['Oh no, oh no!', 'O nee, o nee!'], ['Get out of here!', 'Wegwezen!']],
  plead: [['Do not shoot!', 'Niet schieten!'], ['Take my wallet!', 'Neem mijn portemonnee!'], ['Please, I have a family!', 'Alsjeblieft, ik heb een gezin!']],
  recognise: [['You again! Stay away!', 'Jij weer! Blijf uit de buurt!'], ['That is the one who hit me!', 'Dat is degene die mij sloeg!']],
  angry: [['You asked for it!', 'Jij vraagt erom!'], ['Come on then!', 'Kom maar op!'], ['Big mistake, pal!', 'Grote fout, maat!']],
  gangwar: [['There he is! Get him!', 'Daar is hij! Grijp hem!'], ['You have some nerve showing up here!', 'Jij durft, om hier te komen!'], ['Wrong block, friend!', 'Verkeerde buurt, vriend!']],
  gangwarn: [['Keep walking.', 'Doorlopen, jij.'], ['We know your face.', 'We kennen jouw gezicht.'], ['You are not welcome here.', 'Jij bent hier niet welkom.']],
  gangwarn0: [['This is our corner.', 'Dit is onze hoek.'], ['What are you looking at?', 'Wat kijk jij?'], ['You lost?', 'Verdwaald?']],
  gangidle: [['Quiet night.', 'Rustig vandaag.'], ['You buying or browsing?', 'Koop je iets of kijk je alleen?'], ['Nice shoes.', 'Mooie schoenen.']],
  gangfriend: [['There is our friend!', 'Daar is onze vriend!'], ['Anything you need, just ask.', 'Zeg het maar als je iets nodig hebt.'], ['Good to see you.', 'Goed je te zien.']],
  insult: [['I remember you. Creep!', 'Ik ken jou nog. Engerd!'], ['You should be locked up!', 'Jij hoort achter de tralies!'], ['Everybody here knows what you did!', 'Iedereen hier weet wat jij deed!']],
  payback: [['This is for last time!', 'Dit is voor vorige keer!'], ['Remember me?', 'Ken je mij nog?']],
  heard: [['I heard about you. Stay back.', 'Ik heb over je gehoord. Blijf weg.'], ['My neighbour warned me about you.', 'Mijn buurvrouw waarschuwde me voor jou.']],
  helpme: [['Help! He has my bag!', 'Help! Hij heeft mijn tas!'], ['Somebody stop him!', 'Houd hem tegen!']],
  saved: [['You saved me! Thank you!', 'Je hebt me gered! Dank je!'], ['Here, take this. You earned it.', 'Hier, neem dit. Je hebt het verdiend.']],
  protest: [['Hands off our beach!', 'Blijf van ons strand af!'], ['No more towers!', 'Geen torens meer!'], ['Whose streets? Our streets!', 'Van wie is de straat? Van ons!']],
  camera: [['Say cheese!', 'Lachen!'], ['Oh, that is a lovely one!', 'O, dat is een mooie!']],
  stranded: [['Stupid car!', 'Stomme auto!'], ['Do you know anything about engines?', 'Heb jij verstand van motoren?']],
  argue: [['You call that parking?', 'Noem je dat parkeren?'], ['You owe me twenty!', 'Ik krijg nog twintig van je!'], ['Say that again!', 'Zeg dat nog eens!'], ['That is not what you said!', 'Dat zei je niet!']],
  pain: [['Ow!', 'Au!'], ['Argh!', 'Aargh!']],
  dodge: [['Whoa!', 'Ho!'], ['Learn to drive!', 'Leer rijden!'], ['Are you crazy?', 'Ben je gek?'], ['Hey, pavement!', 'Hé, dit is de stoep!']],
  cheer: [['Woo!', 'Woehoe!'], ['Go on!', 'Ga door!'], ['Bravo!', 'Bravo!']],
  gawk: [['Did you see that?', 'Zag je dat?'], ['Oh my god.', 'O mijn god.'], ['Is anybody hurt?', 'Is er iemand gewond?'], ['That looks bad.', 'Dat ziet er slecht uit.']],
  body: [['Call an ambulance!', 'Bel een ambulance!'], ['Still breathing?', 'Is er nog adem?'], ['There is somebody lying there!', 'Daar ligt iemand!']],
  police: [['Police? Come quickly!', 'Politie? Kom snel!'], ['I want to report a crime!', 'Ik wil een misdaad melden!']],
  chat: [['So I told her: no way.', 'Dus ik zei: echt niet.'], ['And then the pool boy says...', 'En toen zei die badmeester...'], ['Did you hear about the mall?', 'Heb je het gehoord van het winkelcentrum?'], ['This heat, honestly.', 'Die hitte, eerlijk waar.'], ['My cousin knows the owner.', 'Mijn neef kent de eigenaar.'], ['Best sandwich in town.', 'Beste broodje van de stad.']],
  phone: [['Buy, buy, buy!', 'Kopen, kopen, kopen!'], ['I am five minutes away.', 'Ik ben er over vijf minuten.'], ['No, you hang up.', 'Nee, hang jij maar op.']],
  hail: [['Taxi!', 'Taxi!']],
  rain: [['Where did that come from?', 'Waar komt dat nou vandaan?'], ['My hair!', 'Mijn haar!']],
  'cry.hotdog': [['Hot dogs! Get them hot!', 'Hotdogs! Lekker heet!'], ['Extra mustard, no questions!', 'Extra mosterd, geen vragen!'], ['Best dogs on the block!', 'De beste hotdogs van de buurt!']],
  'cry.ice': [['Ice cream! Ice cold!', 'IJs! IJskoud!'], ['Two scoops, one price!', 'Twee bollen, één prijs!'], ['It melts faster than your wallet!', 'Smelt sneller dan je spaargeld!']],
  'cry.coffee': [['Fresh coffee!', 'Verse koffie!'], ['Strong as a door!', 'Zo sterk als een deur!'], ['Cortado, cafecito, coffee!', 'Cortado, cafecito, koffie!']],
  'cry.fruit': [['Mangoes! Sweet mangoes!', 'Mango! Zoete mango!'], ['Cold coconuts here!', 'Koude kokosnoten hier!'], ['Squeeze it, you bought it!', 'Erin knijpen is kopen!']],
  'cry.news': [['Courier! Read all about it!', 'Courier! Lees alles!'], ['Fresh paper, old lies!', 'Verse krant, oude leugens!'], ['One dollar for the truth!', 'Eén dollar voor de waarheid!']],
  'cry.gift': [['Take some sunshine home!', 'Neem wat zon mee naar huis!'], ['Flamingos! Real plastic!', 'Flamingo\'s! Echt plastic!'], ['Sunglasses for every sin!', 'Een zonnebril voor elke zonde!']],
  'cry.flower': [['Roses for somebody special?', 'Rozen voor iemand speciaal?'], ['Flowers! Say sorry in style!', 'Bloemen! Sorry zeggen met stijl!'], ['Fresh this morning!', 'Vanochtend vers!']],
  order: [['One of those, please.', 'Zo een, alstublieft.'], ['The usual.', 'Het gebruikelijke.'], ['How much is that one?', 'Hoeveel kost die?'], ['Make it two.', 'Doe er maar twee.'], ['Is it fresh?', 'Is het vers?']],
  served: [['There you go.', 'Alsjeblieft.'], ['Keep the change.', 'Laat maar zitten.'], ['Enjoy!', 'Smakelijk!'], ['Thanks, have a good one.', 'Bedankt, fijne dag.']],
  ruined: [['My cart! Look at my cart!', 'Mijn kraam! Kijk nou naar mijn kraam!'], ['Twenty years I had that cart!', 'Twintig jaar had ik die kraam!']],
  refuse: [['Not to you.', 'Niet aan jou.'], ['I remember your face. Go.', 'Ik ken je gezicht nog. Weg.']],
  dog: [['Good boy.', 'Brave hond.'], ['Come on, Rex.', 'Kom, Rex.']],
}
// the sound to ask for, for each kind of line
export const VOICE_KIND = {
  row: 'angry', shout: 'greet', again: 'greet', fond: 'greet', cold: 'annoyed', hurt: 'annoyed', back: 'angry', revenge: 'angry', noway: 'annoyed', thankyou: 'greet', flowers: 'greet', ganggift: 'greet',
  cry: 'cry'/* nv-audio */, order: 'chat', served: 'greet', ruined: 'angry', refuse: 'annoyed', greet: 'greet', thanks: 'greet', annoyed: 'annoyed', scared: 'scared', plead: 'scared', recognise: 'scared', angry: 'angry', argue: 'angry', pain: 'pain',
  thrown: 'annoyed', tidy: 'annoyed', gangwar: 'angry', gangwarn: 'annoyed', gangwarn0: 'annoyed', gangidle: 'chat', gangfriend: 'greet', insult: 'angry', payback: 'angry', heard: 'annoyed', helpme: 'scared', saved: 'greet', protest: 'cheer', camera: 'greet', stranded: 'annoyed', dodge: 'annoyed', cheer: 'cheer', gawk: 'scared', body: 'scared', police: 'chat', chat: 'chat', phone: 'chat', hail: 'annoyed', rain: 'annoyed', dog: 'chat',
}
const en = {}, nl = {}, count = {}, last = {}
for (const k in LINES) { count[k] = LINES[k].length; LINES[k].forEach(([a, b], i) => { en[`ped.${k}.${i}`] = a; nl[`ped.${k}.${i}`] = b }) }
addStrings('en', en)
addStrings('nl', nl)

// a line key for this kind of remark, or null
export function lineFor(kind, arch) {
  const own = kind + '.' + arch
  const k = count[own] && Math.random() < 0.6 ? own : kind
  if (!count[k]) return null
  // never the same one twice in a row
  let i = Math.floor(Math.random() * count[k])
  if (count[k] > 1 && last[k] === i) i = (i + 1 + Math.floor(Math.random() * (count[k] - 1))) % count[k]
  last[k] = i
  return `ped.${k}.${i}`
}
export function lineText(key, vars) {
  if (!vars) return t(key)
  const v = {}
  for (const k in vars) v[k] = vars[k]
  for (const k in v) if (typeof v[k] === 'string' && v[k][0] === '@') v[k] = t(v[k].slice(1), v)
  const s = t(key, v)
  return s[0].toUpperCase() + s.slice(1)
}
