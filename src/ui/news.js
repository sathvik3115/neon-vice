// The news app on the phone: what is going on right now (weather, calendar), then the headlines the city keeps itself.
import { addStrings, t } from './i18n.js'

const S = {
  'news.app': ['News', 'Nieuws'], 'news.title': ['Neon Courier Wire', 'Neon Courier Kort'], 'news.none': ['No news. Nobody believes it either.', 'Geen nieuws. Niemand gelooft het.'],
  'news.now': ['Now', 'Nu'], 'news.over': ['Over', 'Voorbij'], 'news.city': ['City', 'Stad'], 'news.day': ['Day {n}, {h}', 'Dag {n}, {h}'],
  'news.story': ['Heard in the bar', 'Gehoord in de bar'],
  'news.storyn': ['People keep talking about "{name}". Nobody saw anything, everybody has details.', 'Men blijft praten over "{name}". Niemand zag iets, iedereen weet details.'],
  'news.storyend': ['After "{name}" the city has a new boss. The mayor calls it a coincidence.', 'Na "{name}" heeft de stad een nieuwe baas. De burgemeester noemt het toeval.'],
  'news.flood': ['Streets under water in {zone}. Ducks report excellent conditions.', 'Straten blank in {zone}. Eenden spreken van topomstandigheden.'],
  'news.palm': ['Palm tree gives up in {zone}, road blocked by a crew with a saw.', 'Palmboom geeft het op in {zone}, ploeg met zaag blokkeert de weg.'],
  'news.strike': ['Lightning hits {zone}. The palm did nothing wrong.', 'Bliksem slaat in bij {zone}. De palm had niets gedaan.'],
  'news.blackout': ['Part of {zone} without power. Candles sold out.', 'Deel van {zone} zonder stroom. Kaarsen uitverkocht.'],
  'news.heat': ['Heat wave: engines and tempers overheat.', 'Hittegolf: motoren en humeuren raken oververhit.'],
  'news.fog': ['Fog over the city. The sea is presumed still there.', 'Mist over de stad. De zee ligt er vermoedelijk nog.'],
  'news.hurricane': ['Hurricane off the coast. Shops shut, windows boarded up.', 'Orkaan voor de kust. Winkels dicht, ramen dichtgetimmerd.'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[i]])))

const KEEP = 5
const ICON = { flood: 'wx-rain', palm: 'warn', strike: 'wx-storm', blackout: 'wx-storm', heat: 'wx-clear', fog: 'wx-fog', hurricane: 'wx-storm' }

export class News {
  constructor(ui) {
    this.ui = ui
    this.log = []
    this.fresh = 0
  }

  connect(game) {
    if (this.game) return
    this.game = game
    game.events?.on('weatherEvent', (e) => this._weather(e))
    this.ensure()
  }

  // The phone's own list belongs to the economy, which may come later than the interface.
  ensure() {
    const P = this.game?.phoneApps
    if (this.apps === P || !P) return
    this.apps = P
    P.add({ id: 'news', icon: 'news', label: () => t('news.app'), badge: () => this.fresh, open: () => { this.fresh = 0; this.ui.phone.page(() => this._page()) } })
  }

  clear() { this.log.length = 0; this.fresh = 0 }

  _weather(e) {
    if (!(('news.' + e.kind) in S)) return
    const g = this.game
    const was = this.log.find((q) => q.id === e.id)
    if (was) { if (e.phase === 'end') was.over = true; return }
    if (e.phase !== 'start') return
    this.log.unshift({ id: e.id, kind: e.kind, zone: (e.at && g.nav?.zoneAt?.(e.at.x, e.at.z)) || 'Neon City', day: g.economy?.day || 1, clock: g.sky?.clock || '' })
    if (this.log.length > KEEP) this.log.pop()
    this.fresh = Math.min(9, this.fresh + 1)
  }

  _page() {
    const g = this.game
    const rows = this.log.map((e) => ({
      icon: ICON[e.kind], head: t('wx.' + e.kind), meta: e.over ? t('news.over') : t('news.now'), now: !e.over,
      text: t('news.' + e.kind, { zone: e.zone }),
    }))
    for (const id of g.seasons?.active || []) if (!(('news.' + id) in S)) rows.push({ icon: 'event', head: t('season.n.' + id), meta: t('news.now'), now: true, text: t('season.d.' + id) })
    rows.sort((a, b) => !!b.now - !!a.now)
    // how far the story is: the last chapter that was finished
    const main = (g.story?.list || []).filter((m) => m.act > 0)
    const done = main.filter((m) => m.done)
    if (done.length) rows.push({ icon: 'story', head: t('news.story'), meta: `${done.length} / ${main.length}`, text: t(done.length === main.length ? 'news.storyend' : 'news.storyn', { name: done[done.length - 1].name }) })
    for (const text of (g.city?.news || g.vendors?.news)?.headlines?.(8) || []) rows.push({ icon: 'news', text })
    return { title: t('news.title'), rows, none: t('news.none') }
  }
}
