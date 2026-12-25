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
  dog: [['Good boy.', 'Brave hond.'], ['Come on, Rex.', 'Kom, Rex.']],
}
// the sound to ask for, for each kind of line
export const VOICE_KIND = {
  greet: 'greet', thanks: 'greet', annoyed: 'annoyed', scared: 'scared', plead: 'scared', recognise: 'scared', angry: 'angry', argue: 'angry', pain: 'pain',
  thrown: 'annoyed', tidy: 'annoyed', dodge: 'annoyed', cheer: 'cheer', gawk: 'scared', body: 'scared', police: 'chat', chat: 'chat', phone: 'chat', hail: 'annoyed', rain: 'annoyed', dog: 'chat',
}
const en = {}, nl = {}, count = {}
for (const k in LINES) { count[k] = LINES[k].length; LINES[k].forEach(([a, b], i) => { en[`ped.${k}.${i}`] = a; nl[`ped.${k}.${i}`] = b }) }
addStrings('en', en)
addStrings('nl', nl)

// a line key for this kind of remark, or null
export function lineFor(kind, arch) {
  const own = kind + '.' + arch
  const k = count[own] && Math.random() < 0.6 ? own : kind
  return count[k] ? `ped.${k}.${Math.floor(Math.random() * count[k])}` : null
}
export const lineText = (key) => t(key)
