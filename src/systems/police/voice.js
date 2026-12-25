// What the police say: shouts, megaphone and radio, each with a subtitle in the player's language.
import { addStrings, t } from '../../ui/i18n.js'

const LINES = {
  halt: [['Police! Stop right there!', 'Politie! Blijf staan!'], ['Hey! Stop running!', 'Hé! Niet rennen!'], ['Get back here!', 'Kom terug, jij!']],
  freeze: [['Freeze!', 'Geen beweging!'], ['Police! Hands where I can see them!', 'Politie! Handen waar ik ze kan zien!'], ['Shots cleared! Take them down!', 'Toestemming om te schieten!']],
  drop: [['Drop the weapon! Now!', 'Laat dat wapen vallen! Nu!'], ['Put the gun away or I will shoot!', 'Wapen weg of ik schiet!']],
  stop: [['Stop the car!', 'Stop de auto!'], ['Pull over, you!', 'Aan de kant, jij!']],
  out: [['Out of the car!', 'Uitstappen!'], ['Step out of the vehicle!', 'Uit de auto komen!']],
  lost: [['Where did they go?', 'Waar zijn ze gebleven?'], ['Check the alley.', 'Kijk in de steeg.'], ['They were right here.', 'Ze waren net nog hier.']],
  inside: [['Police! Nobody move!', 'Politie! Niemand beweegt!'], ['Search the building!', 'Doorzoek het gebouw!'], ['We know you are in here!', 'We weten dat je hier bent!']],
  room: [['Clear!', 'Veilig!'], ['Check behind the counter.', 'Kijk achter de balie.'], ['Nobody here. Next one.', 'Niemand hier. De volgende.']],
  cuffed: [['You are under arrest.', 'U bent aangehouden.'], ['Got you. Do not move.', 'Hebbes. Niet bewegen.']],
  away: [['Put that away, friend.', 'Stop dat weg, vriend.'], ['That gun stays in your pocket.', 'Dat wapen blijft in je zak.']],
  hello: [['Good day. Everything all right?', 'Goedendag. Alles in orde?'], ['Keep your doors locked tonight.', 'Doe vanavond de deur op slot.'], ['Nice day for it.', 'Mooi weertje, hè?']],
  ask: [['Did you see what happened here?', 'Hebt u gezien wat hier gebeurde?'], ['Can you describe them?', 'Kunt u ze beschrijven?']],
  clear: [['Nothing to see here. Move along.', 'Er is niets te zien. Doorlopen graag.'], ['All clear. We are done here.', 'Alles veilig. We zijn klaar hier.']],
  traffic: [['Keep it moving, please.', 'Doorrijden alstublieft.'], ['Mind the wreck, go round.', 'Let op het wrak, eromheen.']],
  pull: [['This is the police. Pull over now!', 'Hier de politie. Zet de auto aan de kant!'], ['Driver, stop the vehicle!', 'Bestuurder, stop de auto!'], ['There is nowhere to go. Pull over!', 'U kunt nergens heen. Aan de kant!']],
  sky: [['You in the street, stop where you are!', 'U daar op straat, blijf staan!'], ['We can see you from up here!', 'We zien u van hierboven!']],
  r1: [['Dispatch: suspect reported in {zone}. Have a look.', 'Meldkamer: verdachte gemeld in {zone}. Ga even kijken.']],
  r2: [['Dispatch: suspect is dangerous. All cars to {zone}.', 'Meldkamer: verdachte is gevaarlijk. Alle auto\'s naar {zone}.']],
  r3: [['Dispatch: close the roads around {zone}. Helicopter is up.', 'Meldkamer: sluit de wegen rond {zone}. Heli is onderweg.']],
  r4: [['Dispatch: tactical team rolling to {zone}.', 'Meldkamer: arrestatieteam onderweg naar {zone}.']],
  r5: [['Dispatch: federal agents are taking over in {zone}.', 'Meldkamer: de federale recherche neemt het over in {zone}.']],
  r6: [['Dispatch: the army is moving into {zone}. Stay clear.', 'Meldkamer: het leger trekt {zone} in. Blijf weg.']],
  rlost: [['Dispatch: we lost them. Return to patrol.', 'Meldkamer: we zijn ze kwijt. Hervat de patrouille.']],
}
const en = { 'police.officer': 'Officer', 'police.radio': 'Police radio', 'police.megaphone': 'Megaphone', 'police.pilot': 'Air One' }
const nl = { 'police.officer': 'Agent', 'police.radio': 'Politieradio', 'police.megaphone': 'Megafoon', 'police.pilot': 'Air One' }
for (const k in LINES) LINES[k].forEach(([a, b], i) => { en[`police.l.${k}.${i}`] = a; nl[`police.l.${k}.${i}`] = b })
addStrings('en', en)
addStrings('nl', nl)

const pick = (k) => Math.floor(Math.random() * LINES[k].length)

export class Voice {
  constructor(S) { this.S = S; this.reset() }
  reset() { this.last = -9; this.keys = new Map(); this.radioT = 8 }

  // way: 0 shout, 1 megaphone, 2 helicopter
  say(key, pos, voice = 0, way = 0) {
    const g = this.S.game, now = g.time
    if (now - this.last < (way ? 1.4 : 2.4) || now - (this.keys.get(key) ?? -99) < (way ? 8 : 5)) return false
    if (!g.playerList().some(p => p.pos.distanceToSquared(pos) < (way ? 90 : 34) ** 2)) return false
    this.last = now
    this.keys.set(key, now)
    const m = { k: 'say', l: key, i: pick(key), p: [pos.x, pos.y + 1.6, pos.z].map(n => +n.toFixed(1)), v: voice % 24, w: way }
    this.hear(m)
    g.sysSend('police', m)
    return true
  }

  hear(m) {
    const g = this.S.game, a = g.player
    if (!a || !LINES[m.l]) return
    const pos = { x: m.p[0], y: m.p[1], z: m.p[2] }
    if (Math.hypot(pos.x - a.pos.x, pos.z - a.pos.z) > (m.w ? 90 : 34)) return
    g.audio?.play(m.w ? 'megaphone' : 'bark', m.w ? { pos, volume: 0.9 } : { pos, kind: 'angry', voice: m.v })
    g.ui.hud.subtitle?.(t(['police.officer', 'police.megaphone', 'police.pilot'][m.w] || 'police.officer'), t(`police.l.${m.l}.${m.i}`), 2.6)
  }

  // to one player, wherever they are
  radio(player, key, zone) {
    const m = { k: 'rad', l: key, i: pick(key), z: zone }
    if (player === this.S.game.player) this.receive(m); else this.S.game.sysSend('police', m, player.id)
  }

  receive(m) {
    const g = this.S.game
    if (!LINES[m.l]) return
    g.audio?.play('radio', { volume: 0.7 })
    g.ui.hud.subtitle?.(t('police.radio'), t(`police.l.${m.l}.${m.i}`, { zone: m.z }), 3.6)
  }

  // crackle from officers and cars close by; every machine for itself
  update(dt) {
    if ((this.radioT -= dt) > 0) return
    this.radioT = 7 + Math.random() * 13
    const g = this.S.game, a = g.player
    if (!a?.alive) return
    let best = null, bd = 26 * 26
    for (const n of g.npcs.list) if (n.kind === 'cop' && n.alive) { const d = n.pos.distanceToSquared(a.pos); if (d < bd) { bd = d; best = n } }
    if (best) g.audio?.play('radio', { pos: best.pos, volume: 0.55 })
  }
}
