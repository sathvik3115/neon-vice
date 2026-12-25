// What the city talks about: recent street events, the story, the weather, the match and what the player has been up to.
// Read by the newspaper and by people in conversation. Every machine keeps its own list. game.city.news
import { addStrings, t } from '../../ui/i18n.js'

const S = {
  'paper': ['The Neon Courier', 'De Neon Courier'], 'paper.sub': ['Day {day}. All the news that did not get away', 'Dag {day}. Al het nieuws dat niet is ontsnapt'], 'paper.close': ['Fold the paper', 'Krant dichtvouwen'],
  'mugging': ['Mugging in {zone}: victim shaken, thief sought', 'Beroving in {zone}: slachtoffer geschrokken, dader gezocht'], 'mugging.stopped': ['Passer-by stops mugger in {zone}', 'Voorbijganger houdt straatrover tegen in {zone}'],
  'fight': ['Street fight in {zone} started over a parking space', 'Straatgevecht in {zone} begon om een parkeerplek'], 'crash': ['Two cars, one crossing: crash in {zone}', 'Twee auto\'s, één kruising: botsing in {zone}'],
  'chase': ['Car chase tears through {zone}', 'Achtervolging raast door {zone}'], 'chase.arrest': ['Suspect caught after chase through {zone}', 'Verdachte gepakt na achtervolging door {zone}'], 'chase.crash': ['Getaway ends against a wall in {zone}', 'Vlucht eindigt tegen een muur in {zone}'], 'chase.escape': ['NVPD loses suspect in {zone}, blames traffic', 'NVPD raakt verdachte kwijt in {zone} en geeft het verkeer de schuld'],
  'deal': ['Residents of {zone} fed up with dealing on the corner', 'Bewoners van {zone} zijn het dealen op de hoek zat'], 'race': ['Illegal racers keep {zone} awake', 'Illegale racers houden {zone} wakker'], 'fire': ['Blaze in {zone}, fire crew on the scene', 'Brand in {zone}, brandweer ter plaatse'],
  'ambulance': ['Heat claims another victim: collapse in {zone}', 'Weer iemand onwel door de hitte in {zone}'], 'driveby': ['Shots fired from moving car in {zone}', 'Schoten uit rijdende auto in {zone}'], 'busker': ['Street musician draws a crowd in {zone}', 'Straatmuzikant trekt publiek in {zone}'],
  'protest': ['Protesters march through {zone}', 'Betogers trekken door {zone}'], 'breakdown': ['Breakdown slows traffic in {zone}', 'Autopech vertraagt verkeer in {zone}'], 'photo': ['Fashion shoot stops pedestrians in {zone}', 'Modeshoot houdt voetgangers op in {zone}'], 'parade': ['Parade fills the streets', 'Optocht vult de straten'],
  'terror': ['Fear in {zone}: residents stay indoors, NVPD adds patrols', 'Angst in {zone}: bewoners blijven binnen, NVPD stuurt extra patrouilles'], 'hero': ['{zone} speaks warmly of a stranger who helps', '{zone} spreekt vol lof over een behulpzame vreemdeling'],
  'turf': ['Gang signs change overnight in {zone}', 'Bendetekens veranderen in één nacht in {zone}'], 'robbery': ['Robbery in {zone}, till emptied', 'Overval in {zone}, kassa leeg'], 'stand': ['Vendor in {zone} finds cart in pieces', 'Verkoper in {zone} vindt kraam in stukken'],
  'match': ['Tonight at Marlin Memorial: kick-off at 19:30, sun cream advised', 'Vanavond in Marlin Memorial: aftrap om 19:30, zonnebrand aanbevolen'], 'won': ['Home side wins {score}: coach credits the humidity', 'Thuisploeg wint met {score}: volgens de trainer dankzij de vochtigheid'], 'lost': ['Home side loses {score}: coach blames the seagulls', 'Thuisploeg verliest met {score}: volgens de trainer door de meeuwen'],
  'rain': ['Rain expected to stop at some point', 'Regen houdt naar verwachting ooit op'], 'sun': ['Sunny again, says man who predicts this daily', 'Weer zon, zegt man die dat elke dag voorspelt'], 'quiet': ['Pelican steals sandwich, no arrests', 'Pelikaan steelt broodje, geen arrestaties'], 'quiet2': ['Council to study plan to study parking', 'Gemeente onderzoekt plan om parkeren te onderzoeken'],
  'story.beach': ['Sharks lose Ocean Drive, new faces on the corner', 'Sharks raken Ocean Drive kwijt, nieuwe gezichten op de hoek'], 'story.lens': ['Courier photographs camera-shy businessman', 'Courier fotografeert cameraschuwe zakenman'], 'story.rounds': ['Shopkeepers in Ocean Beach stop paying', 'Winkeliers in Ocean Beach betalen niet meer'],
  'story.room': ['Helicopter on hotel roof was "catering"', 'Helikopter op hoteldak was "catering"'], 'story.vault': ['Bank: one box missing, contents "probably paper"', 'Bank: één kluisje weg, inhoud "waarschijnlijk papier"'], 'story.convoy': ['Money truck vanishes in rush hour', 'Geldtruck verdwijnt in de spits'], 'story.ground': ['NVPD sergeant turns witness', 'Brigadier van de NVPD wordt getuige'],
  'story.cells': ['Prisoner released on paperwork nobody signed', 'Gevangene vrij op papieren die niemand tekende'], 'story.cross': ['Lawyer misses flight, finds conscience', 'Advocaat mist vlucht, vindt geweten'], 'story.closing': ['Club Neon still open after "noisy inspection"', 'Club Neon nog open na "luidruchtige inspectie"'], 'story.starfish': ['Vane empire ends in a garden on Pelican Island', 'Rijk van Vane eindigt in een tuin op Pelican Island'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => ['city.news.' + k, v[i]])))

const KEEP = 14
export const MATCH = { every: 3, from: 17, start: 19.5, end: 22 }

export class News {
  constructor(game) { this.game = game; this.list = [] }
  start() {
    const E = this.game.events, on = (n, f) => E.on(n, f)
    this.list.length = 0
    this.offs = [
      on('worldEvent', (e) => { if (e.phase === 'start' || e.phase === 'done' || e.phase === 'failed') this.add(e.kind, e.at, e.phase === 'start' ? null : e.result || (e.kind === 'mugging' && e.by ? 'stopped' : null), e.id) }),
      on('robbed', (e) => { if (e?.place || e?.stand) this.add(e.stand ? 'stand' : 'robbery', e.npc?.pos || e.by?.pos || e.place) }),
    ]
  }
  stop() { for (const f of this.offs || []) f(); this.offs = null }

  // id: the same story told again replaces what was there
  add(kind, at, result = null, id = null) {
    if (!S[kind] || !Number.isFinite(at?.x + at?.z)) return
    const e = { id, kind, result, x: at.x, z: at.z, zone: this.game.nav.zoneAt(at.x, at.z), t: this.game.time }
    const i = this.list.findIndex(q => (id !== null && q.id === id) || (q.kind === kind && q.zone === e.zone))
    if (i >= 0) this.list.splice(i, 1)
    this.list.unshift(e)
    if (this.list.length > KEEP) this.list.pop()
  }
  has(k) { return !!S[k] }
  text(e) { const k = 'city.news.' + e.kind + (e.result && S[e.kind + '.' + e.result] ? '.' + e.result : ''); return t(k, { zone: e.zone }) }

  get day() { return this.game.economy?.day || 1 }
  matchDay(day = this.day) { return day % MATCH.every === 0 }
  matchOn() { const h = this.game.sky.hour; return this.matchDay() && h >= MATCH.from && h < MATCH.end }
  // the last match: { won, score }; the same for everybody
  lastMatch() { const h = this.game.sky.hour; let d = this.day; if (!(this.matchDay(d) && h >= MATCH.end)) d--; while (d > 0 && d % MATCH.every) d--; if (d < 1) return null; const a = (d * 7) % 5, b = (d * 11) % 4; return a > b ? { won: true, score: `${a}-${b}` } : { won: false, score: `${a}-${b + (a === b ? 1 : 0)}` } }

  headlines(n = 7) {
    const g = this.game, out = [], M = g.city?.memory, done = g.story?.done || {}
    for (const id of Object.keys(done).reverse()) if (S['story.' + id]) { out.push(t('city.news.story.' + id)); break }
    if (M) { let worst = null, best = null; for (const [z, v] of M.areas) { if (v < -0.35 && (!worst || v < worst[1])) worst = [z, v]; if (v > 0.3 && (!best || v > best[1])) best = [z, v] } if (worst) out.push(t('city.news.terror', { zone: worst[0] })); if (best) out.push(t('city.news.hero', { zone: best[0] })) }
    if (this.matchDay() && g.sky.hour < MATCH.end) out.push(t('city.news.match')); else { const m = this.lastMatch(); if (m) out.push(t(m.won ? 'city.news.won' : 'city.news.lost', { score: m.score })) }
    for (const e of this.list) { if (out.length >= n - 1) break; out.push(this.text(e)) }
    out.push(t((g.weather?.rain ?? 0) > 0.2 ? 'city.news.rain' : 'city.news.sun'))
    if (out.length < 5) out.push(t('city.news.quiet'))
    if (out.length < 5) out.push(t('city.news.quiet2'))
    return out.slice(0, n)
  }
  page() {
    const g = this.game
    return { title: t('city.news.paper'), subtitle: t('city.news.paper.sub', { day: this.day }), cash: null, items: [...this.headlines(6).map((h) => ({ icon: 'message', label: h, disabled: false })), { icon: 'close', label: t('city.news.paper.close'), fn: () => g.economy.menu.close() }] }
  }
}
