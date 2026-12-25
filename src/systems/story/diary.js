// The Crew app on the phone: what is next, who to call, work for your businesses, the photographs and the story so far.
import { t } from '../../ui/i18n.js'
import { CAST } from './cast.js'
import { CONTACTS } from './calls.js'
import { BOXES } from './hunt.js'
import { MAIN, MISSIONS, byId } from './missions.js'

export class Diary {
  constructor(story) { this.story = story; this.game = story.game }
  badge() { return this.story.calls.trouble ? 1 : 0 }
  open() { this.game.economy.menu.open(() => this.home(), { back: () => this.game.economy.phone.open() }) }

  home() {
    const S = this.story, g = this.game, M = g.economy.menu, host = g.isHost, items = []
    const done = MAIN.filter((m) => S.done[m.id]).length, run = S.run, next = MAIN.find((m) => S.available(m))
    if (run) items.push({ icon: 'close', label: t('story.d.quit'), detail: t(run.m.nameKey, run.m.vars), fn: () => { M.close(); S.quit() } })
    else if (next) items.push({ icon: 'story', label: t('story.d.next', { name: t(next.nameKey) }), detail: t('story.d.nextd', { who: CAST[next.who].name }), fn: () => this.way(next.id) })
    else if (done === MAIN.length) items.push({ icon: 'story', label: t('story.d.end'), detail: t('story.d.endd'), disabled: true })
    for (const o of S.open || []) { const m = byId(o.id); if (m && !m.act && !run) items.push({ icon: 'story', label: t(m.nameKey), detail: t(m.infoKey), fn: () => this.way(m.id) }) }
    items.push({ icon: 'phone', label: t('story.d.contacts'), detail: t(host ? 'story.d.contactsd' : 'story.d.host'), disabled: !host || !!run, fn: () => M.push(() => this.contacts()) })
    items.push({ icon: 'property', label: t('story.d.biz'), detail: t(S.calls.businesses().length ? 'story.d.bizd' : 'story.d.nobiz'), disabled: !host || !!run || !S.calls.businesses().length, fn: () => M.push(() => this.biz()) })
    if (S.hunt.open) items.push({ icon: 'collectible', label: t('story.d.hunt'), detail: t('story.d.huntd', { n: S.hunt.n, of: BOXES.length }), fn: () => M.push(() => this.photos()) })
    items.push({ icon: 'message', label: t('story.d.recap'), detail: t('story.d.recapd'), fn: () => M.push(() => this.recap()) })
    return { title: t('story.app'), subtitle: t('story.d.sub', { n: done, of: MAIN.length }), items }
  }

  way(id) { const g = this.game, q = this.story.spots?.get(id); g.economy.menu.close(); if (!q) return; g.waypoint = { x: q.x, z: q.z }; g.ui.hud.notify(t('story.d.way'), 'info') }

  contacts() {
    const S = this.story, C = S.calls, M = this.game.economy.menu
    return { title: t('story.d.contacts'), items: Object.keys(CONTACTS).map((id) => {
      const known = C.known(id), silent = known && C.silent(id), ready = C.ready(id)
      return { icon: 'person', label: known ? CAST[id].name : '?', detail: t(!known ? 'story.d.later' : silent ? 'story.d.silent' : !ready ? 'story.d.wait' : CAST[id].roleKey), disabled: !known || silent || !ready, fn: () => { M.close(); C.ask(id) } }
    }) }
  }

  biz() {
    const C = this.story.calls, M = this.game.economy.menu, bad = C.trouble, items = []
    if (bad) items.push({ icon: 'fire', label: t('story.d.vandal'), detail: bad.p.name, fn: () => { M.close(); C.vandals(bad.p) } })
    for (const p of C.businesses()) items.push({ icon: 'property', label: p.name, detail: t('story.d.stock'), fn: () => { M.close(); C.stock(p) } })
    return { title: t('story.d.biz'), items }
  }

  photos() {
    const H = this.story.hunt, M = this.game.economy.menu
    return { title: t('story.d.hunt'), subtitle: t('story.d.huntd', { n: H.n, of: BOXES.length }), items: BOXES.map((_, i) => ({ icon: i > H.n ? 'lock' : 'camera', label: t('story.d.photo', { n: i + 1 }), detail: i < H.n ? t('story.d.found') : i === H.n ? t('story.d.look') : '', owned: i < H.n, disabled: i > H.n, fn: () => { M.close(); H.show(i) } })) }
  }

  recap() {
    const S = this.story, l = MISSIONS.filter((m) => S.done[m.id])
    return { title: t('story.d.recap'), items: l.length ? l.map((m) => ({ icon: 'check', label: t(m.nameKey), detail: (m.act ? t('story.d.act', { n: m.act }) + '. ' : '') + t(m.infoKey), fn: () => {} })) : [{ icon: 'story', label: t('story.d.none'), disabled: true }] }
  }
}
