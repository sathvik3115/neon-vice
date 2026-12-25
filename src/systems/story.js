// The story: contacts in the street, missions, scenes, side work and what they change in the city. Free roam only, alone
// or with a crew. The host decides and runs the mission; everybody who takes part sees its scenes and its objective.
// game.story: start(id), quit(), skip(), state, done, active, list, retry(). Parts live in story/.
import * as THREE from 'three'
import './story/strings.js'
import { t } from '../ui/i18n.js'
import { money } from '../ui/dom.js'
import { Guide } from './jobs/guide.js'
import { Kit } from './jobs/kit.js'
import { baseId } from '../chars/custom.js'
import { CHARACTERS } from '../chars/presets.js'
import { createPropModel } from '../chars/Props.js'
import { CAST, nameOf } from './story/cast.js'
import { Cinema, readTime } from './story/cinema.js'
import { gunName } from './economy/shops.js'
import { getCarDef } from '../vehicles/CarModels.js'
import { actor } from './story/people.js'
import { resolve } from './story/places.js'
import { Run } from './story/run.js'
import { STAGES } from './story/stages.js'
import { MAIN, MISSIONS, byId } from './story/missions.js'
import { Calls } from './story/calls.js'
import { Hunt } from './story/hunt.js'
import { Diary } from './story/diary.js'

const JOIN = 150, LATE = 40, NEAR = 85, GONE = 125
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

export default class Story {
  static id = 'story'
  static order = 77

  constructor(game) {
    this.game = game
    game.story = this
    this.kit = new Kit(game, (m) => this.kitTell(m))
    this.cinema = new Cinema(this)
    this.scenes = new Map()
    for (const m of MISSIONS) for (const c in m.cuts || {}) this.scenes.set(m.cuts[c].id, m.cuts[c])
    this.calls = new Calls(this); this.hunt = new Hunt(this); this.diary = new Diary(this)
    this.reset()
    this.on = false; this.runId = 0; this.waits = []
    game.save.register('story', { get: () => this._save(), set: (d) => this._load(d) })
  }

  reset() { this.done = {}; this.flags = {}; this.times = 0; this.resume = null; this.calls?.reset(); this.hunt?.reset() }

  start({ mode, missionId } = {}) {
    this.stop()
    const g = this.game
    this.runId++
    this.free = missionId === 'freeroam' && mode !== 'rivals'
    if (!this.free) return
    this.on = true
    this.guide = Guide.of(g)
    this.reset()
    // a crew plays on from where the host got to alone; what they do together is not written down
    if (g.net?.isHost) { try { const d = JSON.parse(localStorage.getItem(g.save.key) || 'null')?.story; if (d) this._load({ ...d, run: null }) } catch { /* no save */ } }
    this.run = null; this.open = []; this.stands = new Map(); this.lines = []; this.lineT = 0; this.items = new Map(); this.models = new Map()
    this.view = null; this.viewKey = ''; this.viewT = 0; this.checkT = 0; this.warT = 5; this.mates = new Set(); this.in = false; this.panel = false; this.bag = null
    this.blips = (l) => this._blips(l)
    g.blipSources.add(this.blips)
    const on = (e, f) => g.events.on(e, (d) => { if (this.on) f(d) })
    this.offs = [
      on('raceFinished', (e) => { if (e.trial) return; if (g.isHost) { if (this.run) this.run.raced = e } else g.sysSend('story', { k: 'raced', pos: e.pos }) }),
      on('playerDied', () => { if (this.run && g.isHost && this.crew().length === 1) this.run.fail('dead') }),
      on('busted', ({ actor: a }) => { if (g.isHost && this.run && this.crew().includes(a)) this.run.fail('busted') }),
      on('propertyBought', (e) => this.calls.bought(e)),
      on('npcKilled', ({ npc, by }) => this.calls.killed(npc, by)),
    ]
    this.appOff = g.phoneApps?.add({ id: 'story', icon: 'story', label: () => t('story.app'), badge: () => this.diary.badge(), open: () => this.diary.open() })
    // rifles and grenades only come on the shelf once somebody in the story has put in a word
    const S = g.economy?.shops
    if (S && !S._story) { const old = S.stocked.bind(S); S._story = true; S.stocked = (id) => { const T = this.on && LOCKED[id]; return T ? !!this.done[T] : old(id) } }
    this.hunt.start(); this.calls.start()
    this.refresh(true)
  }

  stop() {
    if (!this.on) return
    const g = this.game
    this.on = false; this.runId++
    for (const w of this.waits.splice(0)) w.r()
    this.cinema.stop()
    this.run = null
    for (const f of this.offs) f()
    this.appOff?.()
    g.blipSources.delete(this.blips)
    this._uses([]); this._props([])
    for (const q of this.spots?.values() || []) q.item.remove()
    this.spots = null
    this.kit.people.clear(); this.stands?.clear()
    this.hunt.stop(); this.calls.stop()
    this.guide?.hide('story')
    if (this.panel) this._closePanel()
  }

  // ---- small services -------------------------------------------------------------------------------------------------
  wait(s) { return new Promise((r) => this.waits.push({ t: s, r })) }
  tellAll(m) { this.hear(m); if (this.game.net) for (const id of this.mates) this.game.sysSend('story', m, id) }
  kitTell(m) { this.game.sysSend('story', m) }
  hire(look, at, o) { return actor(this.kit, look, at, o) }
  crew() { const g = this.game, l = [g.player]; for (const [id, a] of g.remotePlayers) if (this.mates.has(id)) l.push(a); return l }
  myName() { const g = this.game, c = CHARACTERS.find((q) => q.id === baseId(g.character)); return c ? c.name.split(' ')[0] : g.player.name || t('story.you') }
  broke(e) { console.warn('[story]', e); if (this.run) { this.run.state = 'play'; this.run.fail('broke') } }
  get state() { const R = this.run; return { active: R?.m.id || null, stage: R ? R.i : -1, kind: R?.stage?.k || null, phase: R?.state || null, scene: this.cinema.on?.scene.id || null, done: { ...this.done } } }
  // a building the running mission uses: it does not close for a storm or after trouble
  needs(id) { return !!id && (this.run ? doorsOf(this.run.m) : this.doors || NONE).has(id) }
  get active() { return this.run?.m.id || (this.in ? 'guest' : null) }
  skip() { this.cinema.skip() }
  get list() { return MISSIONS.map((m) => ({ id: m.id, name: t(m.nameKey), act: m.act || 0, who: m.who, done: !!this.done[m.id], open: this.available(m) })) }

  // ---- who has work -------------------------------------------------------------------------------------------------
  available(m) { return !this.done[m.id] && !m.hidden && (m.needs || []).every((id) => this.done[id]) && !(m.gone && this.flags[m.gone]) }
  // the door of a contact shows one thing at a time: the story first
  refresh(quiet = false) {
    const g = this.game
    if (!g.isHost) return
    const seen = new Set(), l = []
    for (const m of [...MAIN, ...MISSIONS.filter((q) => !q.act)]) if (this.available(m) && !seen.has(m.who)) { seen.add(m.who); l.push(m) }
    const old = new Set(this.open.map((o) => o.id))
    this.open = l.map((m) => ({ id: m.id, p: null }))
    for (const m of l) if (!old.has(m.id) && !quiet && m.smsKey) this.wait(9 + Math.random() * 6).then(() => { if (this.on && this.available(m) && !this.run) g.ui.phone.message({ from: nameOf(m.who), text: t(m.smsKey) }) })
    const run = this.runId
    Promise.all(this.open.map(async (o) => { o.p = await resolve(g, this.kit, byId(o.id).start) })).then(() => { if (run === this.runId) this._offer() })
  }
  _offer() { this.hear({ k: 'open', l: this.open.filter((o) => o.p).map((o) => [o.id, o.p.x, o.p.y, o.p.z, o.p.yaw]) }); this.game.sysSend('story', this.offers) }

  // every machine: blips, prompts. The people themselves are the host's
  _spots(l) {
    const g = this.game
    for (const q of this.spots?.values() || []) q.item.remove()
    this.spots = new Map()
    for (const [id, x, y, z, yaw] of l) {
      const m = byId(id), q = { id, m, x, y, z, yaw }
      q.item = g.interact.add({
        pos: () => { const p = this.stands.get(id); return p?.n ? _p.copy(p.n.pos) : _p.set(q.x, q.y, q.z) }, radius: 2.3, priority: 0.6,
        label: () => t(g.isHost ? 'story.talk' : 'story.hostonly', { who: nameOf(m.who), name: t(m.nameKey) }),
        canUse: (a) => !this.run && !this.in && !a.wanted && !this.cinema.active && !g.interiors?.busy,
        onUse: () => { if (g.isHost) this.start_(id) },
      })
      this.spots.set(id, q)
    }
  }

  _stand() {
    const g = this.game
    for (const [id, p] of this.stands) { const q = this.spots?.get(id), far = !q || g.playerList().every((a) => flat(a.pos, q) > GONE); if (!p.alive || far || (this.run && this.run.m.id !== id && this.run.m.who === byId(id).who)) { p.remove(); this.stands.delete(id) } }
    if (this.run) return
    for (const q of this.spots?.values() || []) {
      if (this.stands.has(q.id) || !g.world.ready(q.x, q.z, 12) || !g.playerList().some((a) => a.pos.y < 500 && flat(a.pos, q) < NEAR)) continue
      const y = this.kit.floor(q.x, q.z, q.y), p = this.hire('cast:' + q.m.who, { x: q.x, y, z: q.z }, { yaw: q.yaw, floor: false })
      p.pose = q.m.pose || 'smoke'
      this.stands.set(q.id, p)
      return
    }
  }

  _blips(l) {
    if (this.run || this.in) return
    for (const q of this.spots?.values() || []) l.push({ x: q.x, z: q.z, kind: 'story', label: nameOf(q.m.who), edge: !!q.m.act })
    this.hunt.blips(l)
  }

  // ---- a mission ------------------------------------------------------------------------------------------------------
  start_(id) { return this.begin(id) }
  begin(id, { from = null } = {}) {
    const g = this.game, m = typeof id === 'string' ? byId(id) : id
    if (!this.on || !g.isHost || this.run || !m || !g.player.alive) return false
    if (g.jobs?.active || g.races?.active || (this.guide.owner && this.guide.owner !== 'race-results')) { g.ui.hud.notify(t('story.busy'), 'warn'); return false }
    if (this.guide.owner === 'race-results') this.guide.hide('race-results')
    this.mates.clear()
    for (const [key, a] of g.remotePlayers) if (a.alive && flat(a.pos, g.player.pos) < JOIN) this.mates.add(key)
    const R = this.run = new Run(this, m)
    this.kill = null
    g.sysSend('story', { k: 'busy', m: m.id })
    this.tellAll({ k: 'go', m: [m.nameKey, m.vars || null], w: m.who, d: [...doorsOf(m)], c: !from && !!m.stages[0].cut })
    // whoever gave the job is already there for the first scene
    const p = this.stands.get(m.id)
    if (p?.alive) { this.stands.delete(m.id); R.host = p; R.who.set(m.who, p); p.key = m.who }
    for (const q of this.stands.values()) q.remove()
    this.stands.clear()
    if (from) { R.cp = R.cp0 = null; R.seen.add(from.i); for (let i = 0; i <= from.i; i++) R.seen.add(i); R.cp = { i: from.i, at: from.at }; R.retry().catch((e) => this.broke(e)) } else R.enter(0).then(() => this._settle(R)).catch((e) => this.broke(e))
    return true
  }
  // the one who gave the job goes about their own business once it is under way
  _settle(R) { const p = R.host; if (p?.alive && this.run === R && !R.m.stays) { R.who.delete(R.m.who); p.t = 0; p.mode = 'stay'; R.leaving = p } }

  quit() { const R = this.run; if (!R) return; R.token++; R.state = 'over'; this._over(R); this.tellAll({ k: 'quit' }); this._free() }
  progress() { this.saveSoon() }
  saveSoon() { this.game.economy?.saveSoon?.() }

  async passed(R) {
    const g = this.game, m = R.m, run = this.runId
    if (m.cuts?.end) { await R.cut('end'); if (run !== this.runId) return }
    if (m.id && !m.again) this.done[m.id] = Math.round(g.time - R.t0) || 1
    this.times++
    try { m.world?.(this, R) } catch (e) { console.warn('[story] world', e) }
    for (const f in m.rep || {}) for (const a of this.crew()) g.rep?.add(f, m.rep[f], a)
    if (m.flag) this.flags[m.flag] = 1
    this._over(R, true)
    this.tellAll({ k: 'won', m: m.id, n: [m.nameKey, m.vars || null], c: m.cash || 0, pr: m.prop || null, v: m.car || null, g: m.guns || null, a: m.afterKey ? [m.after_ || m.who, m.afterKey] : null })
    this.calls.finished(m, R)
    this._free()
    g.events.emit('storyPassed', { id: m.id })
    this.saveSoon()
    this.refresh()
  }
  _over(R, keep = false) { if (R.leaving?.alive) R.leaving.remove(); R.leaving = null; R.clear(keep); this.run = null; this.sendView(true, null); this.checkT = 1.5 }
  _free() { this.mates.clear(); this.game.sysSend('story', { k: 'free' }); this.sendOffers() }
  sendOffers() { if (this.offers) this.game.sysSend('story', this.offers) }

  failed(R, why, vars) {
    this.tellAll({ k: 'lost', w: why, v: vars || null })
    this.sendView(true, null)
    const run = this.runId
    this.wait(2.6).then(async () => {
      for (let i = 0; i < 80 && run === this.runId && this.game.police?.custody?.trip; i++) await this.wait(0.2)
      if (run === this.runId && this.run === R && R.state === 'failed') this._ask(R)
    })
  }
  retry(whole = false) { const R = this.run; if (R && R.state === 'failed') { this._closePanel(); R.retry(whole).catch((e) => this.broke(e)) } }

  _ask(R) {
    const g = this.game, P = g.ui.menuPanel
    if (g.ui.phone.isOpen) g.ui.phone.close()
    g.ui.hideDeath()
    if (!g.player.alive) g._respawnAt = Infinity
    this.panel = true
    g.audio?.play('retrySting') // nv-audio
    let picked = false
    const pick = (id) => {
      picked = true
      this._closePanel()
      if (id === 'give') { if (!g.player.alive) g._respawnAt = g.time; this.quit() } else this.retry(id === 'whole')
    }
    g.modal.open('story', { onClose: () => { if (P.isOpen) P.close() } })
    P.open({
      title: t('story.retry'), subtitle: t(R.m.nameKey, R.m.vars),
      items: [
        { id: 'cp', icon: 'play', label: t(R.cp?.i ? 'story.retry.cp' : 'story.retry.again'), detail: t(R.stage?.key || 'story.retry.start', R.m.vars) },
        ...(R.cp?.i ? [{ id: 'whole', icon: 'reload', label: t('story.retry.whole'), detail: t('story.retry.wholed') }] : []),
        { id: 'give', icon: 'close', label: t('story.retry.give'), detail: t('story.retry.gived') },
      ],
      onPick: pick, onClose: () => { if (!picked) pick('give') },
    })
  }
  _closePanel() { const g = this.game; this.panel = false; if (g.modal.id === 'story') g.modal.close(); else if (g.ui.menuPanel.isOpen) g.ui.menuPanel.close() }

  // the others go in after whoever opened the door
  follow(p, id) { for (const [key, a] of this.game.remotePlayers) if (this.mates.has(key) && a !== p) this.game.sysSend('story', { k: 'into', i: id }, key); if (p !== this.game.player) this.hear({ k: 'into', i: id }) }

  // ---- what the crew sees ---------------------------------------------------------------------------------------------
  sendView(now = false, view = this.run?.view() || null) {
    const o = view && { ...view, timer: null }, key = JSON.stringify(o)
    if (key === this.viewKey && !(view?.timer != null && (now || this.viewT <= 0))) return
    this.viewKey = key; this.viewT = 1
    this.tellAll({ k: 'view', v: view })
  }

  _show(v) {
    this.view = v
    this._uses(v?.uses || []); this._props(v?.props || [])
    if (!v) { this.guide?.hide('story'); return }
    const g = this.game, inside = g.player.pos.y > 500, at = v.at && (v.at.y > 500) === inside ? v.at : v.at && inside ? this._doorOut() : v.at
    this.guide.show('story', { ...v, at: at || null, line: at ? !inside && !(at.y > 500) : false, list: v.list })
  }
  _doorOut() { const p = this.game.interiors?.current; return p ? { x: p.at[0] - 0, y: p.cellY, z: p.at[2] - 0, r: 1.2, color: 'go', beam: false } : null }

  _uses(l) {
    const g = this.game, keep = new Set()
    for (const u of l) {
      const id = u.i + ':' + u.p.join(); keep.add(id)
      if (this.items.has(id)) continue
      const pos = new THREE.Vector3(...u.p)
      this.items.set(id, g.interact.add({ pos, radius: u.r, hold: u.h, priority: 0.8, label: () => t(...u.l), canUse: () => !this.cinema.active, onUse: () => this.use(u.i, u.e) }))
    }
    for (const [id, it] of this.items) if (!keep.has(id)) { it.remove(); this.items.delete(id) }
  }
  use(i, emote = null) {
    const g = this.game, a = g.player
    if (emote === 'photo') g.audio?.play('cameraClick') // nv-audio
    if (emote) { a.emote = emote; this.wait(1.6).then(() => { if (a.emote === emote) a.emote = null }) } else a.vis.reach?.(1)
    if (g.isHost) this._used(i, a); else g.sysSend('story', { k: 'use', i })
  }
  _used(i, by) { const R = this.run; if (R?.state === 'play' && R.stage) STAGES[R.stage.k].used?.(R, R.stage, i, by) }

  _props(l) {
    const g = this.game, keep = new Set()
    for (const p of l) {
      if (p.m === 'none') continue
      const id = p.m + p.i + p.p.join(); keep.add(id)
      if (this.models.has(id)) continue
      const m = createPropModel(p.m) || new THREE.Group()
      m.scale.setScalar(p.f ? 4.5 : p.m === 'box' ? 1.6 : 1.3); m.position.set(p.p[0], p.p[1] + (p.f ? 0.1 : 0.16), p.p[2]); m.castShadow = true
      m.userData.float = p.f ? p.p[1] : null
      g.scene.add(m); this.models.set(id, m)
    }
    for (const [id, m] of this.models) if (!keep.has(id)) { m.removeFromParent(); this.models.delete(id) }
  }

  // ---- messages. `hear` is for everybody in the crew, the host included --------------------------------------------------
  hear(m) {
    const g = this.game, H = g.ui.hud
    switch (m.k) {
      case 'open': this.offers = m; this._spots(m.l); break
      case 'busy': break
      case 'go': this.in = !g.isHost; this.lines = []; this._snap(); this.title = m; this.doors = g.isHost ? null : new Set(m.d); if (!m.c) this.showTitle(); break
      case 'cp': this._snap(); if (m.q) H.notify(t('story.checkpoint'), 'info'); break
      case 'gun': for (const id of m.g) g.local.inv.give(id); g.local.inv.select(m.g[0]); this._snap(); break
      case 'say': for (const l of m.l) this.lines.push(l); break
      case 'snd': g.audio?.play(m.n); break
      case 'view': this._show(m.v); break
      case 'into': if (!g.interiors.current) g.interiors.enter(m.i); break
      case 'tp': this._lift(m.p); break
      case 'lost': this.lines = []; H.clearSubtitle(); H.banner(t('story.failed'), t('story.why.' + m.w, m.v && { ...m.v, name: nameOf(m.v.name) || t('story.who.friend') }), 'failed'); g.audio?.play('missionFailed'); break
      case 'back': this._back(m); break
      case 'quit': this.in = false; this.lines = []; this._show(null); break
      case 'won': this._won(m); break
      case 'free': this.in = false; this.doors = null; this._show(null); break
      case 'cut': case 'cast': case 'shot': case 'cutend': if (m.k === 'cut') this.lines = []; this.cinema.hear(m).catch((e) => console.warn('[story] scene', e)); break
    }
  }

  // the name of the mission, once its first scene is over
  showTitle() { const m = this.title, g = this.game; this.title = null; if (!m) return; g.ui.hud.banner(t(...m.m), t('story.with', { who: nameOf(m.w) || t('story.crew') }), 'mission'); /* nv-audio */ g.audio?.play('storyTitle') }

  _won(m) {
    const g = this.game, H = g.ui.hud
    this.in = false; this.lines = []
    this._show(null)
    H.banner(t('story.passed'), `${t(...m.n)}${m.c ? '  ' + money(m.c) : ''}`, 'passed')
    g.audio?.play('missionPassed')
    if (m.c) { if (g.economy?.earn) g.economy.earn(m.c, 'story', t(...m.n)); else g.addCash(m.c) }
    if (m.pr) this.grant(m.pr)
    if (m.v) this._gift(m.v)
    for (const id of m.g || []) if (LOCKED[id]) H.notify(t('story.gun', { name: gunName(id) }), 'ok')
    if (m.a) this.wait(7).then(() => { if (this.on) g.ui.phone.message({ from: nameOf(m.a[0]), text: t(m.a[1]) }) })
  }
  _gift(id) {
    const G = this.game.economy?.garage, d = getCarDef(id)
    if (!G || !d) return
    G.cars.push({ n: ++G.seq, car: id, color: 0x2a1440, tune: {}, plate: '', fuel: 1, hp: 1000, st: 'in', vid: null, at: null })
    this.game.ui.hud.notify(t('story.car', { name: d.name }), 'ok')
  }
  // a place changes hands without a price
  grant(id) {
    const E = this.game.economy, P = E?.property
    if (!P) return
    P._build()
    const p = P.get(id)
    if (!p || P.own.has(id)) return
    P.own.set(id, 0)
    this.game.ui.hud.notify(t('story.yours', { name: p.name }), 'ok')
    this.game.events.emit('propertyBought', { id, type: p.type, free: true })
  }

  // stairs and lifts: black, and there
  async _lift(p) { const g = this.game, H = g.ui.hud, run = this.runId; g.local.frozen = true; await H.fade(true, 0.35); if (run !== this.runId) return; g.local.teleport(p[0], p[1] + 0.05, p[2], p[3] || 0); await this.wait(0.6); if (run !== this.runId) return; if (!this.cinema.active) g.local.frozen = false; H.fade(false, 0.5) }

  // what is in the player's hands at a checkpoint comes back after a failure
  _snap() { const v = this.game.local.inv; this.bag = { now: v.current, items: JSON.parse(JSON.stringify(v.items)), armor: this.game.player.armor } }
  async _back({ p, i }) {
    const g = this.game, l = g.local, a = g.player, run = this.runId
    this.lines = []
    await g.ui.hud.fade(true, 0.35)
    if (run !== this.runId) return
    if (!a.alive) { a.revive(100); g._respawnAt = Infinity; l.eliminated = false; g.ui.hideDeath(); g.net?.send({ t: 'respawn' }) }
    g.renderer.hurt = 0
    a.hp = Math.max(a.hp, 100)
    if (this.bag) { const v = l.inv; v.items = JSON.parse(JSON.stringify(this.bag.items)); v.current = v.items[this.bag.now] ? this.bag.now : 'fist'; for (const id in v.items) { const q = v.items[id]; if (q.reserve !== undefined && id !== 'fist') q.reserve = Math.max(q.reserve, 40) } a.armor = Math.max(this.bag.armor, 30) }
    const n = g.isHost ? 0 : 1 + [...this.game.remotePlayers.keys()].length
    if (a.vehicle) { try { l.entry.leave(true) } catch { /* gone */ } }
    l.frozen = true
    l.teleport(p[0] + (n % 3) * 0.9, p[1] + 0.3, p[2] + Math.floor(n / 3) * 0.9, p[3])
    for (let k = 0; k < 90 && !g.world.ready(p[0], p[2], 35); k++) { await this.wait(0.12); if (run !== this.runId) return; l.body.pos.set(p[0], p[1] + 0.3, p[2]); l.body.vel.set(0, 0, 0) }
    l.teleport(p[0] + (n % 3) * 0.9, this.kit.floor(p[0], p[2], p[1]) + 0.04, p[2] + Math.floor(n / 3) * 0.9, p[3])
    await this.wait(1)
    if (run !== this.runId) return
    if (!this.cinema.active) { l.frozen = false; g.ui.hud.fade(false, 0.6) }
  }

  onNet(from, m) {
    const g = this.game, a = g.remotePlayers.get(from)
    if (!this.on) return
    if (this.kit.hear(m)) return
    if (g.isHost) {
      if (m.k === 'use' && a && this.mates.has(from)) this._used(m.i, a)
      else if (m.k === 'raced' && this.run && this.mates.has(from) && m.pos === 1) this.run.raced = { pos: 1 }
      return
    }
    this.hear(m)
  }
  snapshot() { return this.on ? { o: this.offers?.l || [], s: this.kit.seats(), d: this.done } : null }
  restore(d) { if (!d || !this.on) return; this.hear({ k: 'open', l: d.o }); for (const [i, v, s] of d.s || []) this.kit.hear({ k: 'in', i, v, s }) }

  // ---- progress -------------------------------------------------------------------------------------------------------
  _save() {
    const R = this.run
    return { v: 1, done: { ...this.done }, flags: { ...this.flags }, calls: this.calls.save(), hunt: this.hunt.save(), run: R && !R.m.again && R.cp ? { id: R.m.id, i: R.cp.i, at: { x: R.cp.at.x, y: R.cp.at.y, z: R.cp.at.z, yaw: R.cp.at.yaw || 0 } } : null }
  }
  _load(d) {
    if (!d || typeof d !== 'object') return
    this.done = {}
    for (const id in d.done || {}) if (Number.isFinite(d.done[id]) && (byId(id) || id.includes(':'))) this.done[id] = d.done[id]
    this.flags = {}
    for (const f in d.flags || {}) this.flags[String(f)] = 1
    this.calls.load(d.calls); this.hunt.load(d.hunt)
    const r = d.run, m = r && byId(r.id)
    this.resume = m && this.available(m) && Number.isInteger(r.i) && m.stages[r.i] && r.at && [r.at.x, r.at.y, r.at.z].every(Number.isFinite) ? { m, i: r.i, at: r.at } : null
    if (this.on) { this.open = []; this.refresh(true) }
  }
  // the game was left in the middle of a mission: go on from its checkpoint?
  _resume() {
    const g = this.game, r = this.resume
    if (!r || g.modal.isOpen || g.local.frozen || !g.player.alive || !g.interiors?.list.length) return
    this.resume = null
    const P = g.ui.menuPanel
    let picked = false
    const pick = (id) => { picked = true; this._closePanel(); if (id === 'go') this.begin(r.m.id, { from: r }) }
    this.panel = true
    g.modal.open('story', { onClose: () => { if (P.isOpen) P.close() } })
    P.open({ title: t(r.m.nameKey), subtitle: t('story.resume'), items: [{ id: 'go', icon: 'play', label: t('story.resume.go'), detail: t(r.m.stages[r.i].key || r.m.infoKey) }, { id: 'no', icon: 'close', label: t('story.resume.no'), detail: t('story.resume.nod') }], onPick: pick, onClose: () => { if (!picked) pick('no') } })
  }

  // ---- frame ----------------------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.on || !this.game.player) return
    const g = this.game
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; if ((w.t -= dt) <= 0) { this.waits.splice(i, 1); w.r() } }
    if (!this.on) return
    this.cinema.update(dt)
    // lines said on the way, one after the other
    if (this.lineT > 0) this.lineT -= dt
    else if (this.lines.length && !this.cinema.active) { const l = this.lines.shift(), s = t(l.key, l.v), n = readTime(s); g.ui.hud.subtitle(l.who === 'you' ? this.myName() : nameOf(l.who), s, n); this.lineT = n + 0.25 }
    for (const m of this.models.values()) if (m.userData.float !== null) { m.position.y = m.userData.float + Math.sin(g.time * 1.4 + m.position.x) * 0.16; m.rotation.y += dt * 0.3 }
    if (this.view && !this.cinema.active) { const up = g.player.pos.y > 500; if (up !== this.up) { this.up = up; this._show(this.view) } }
    this.hunt.update(dt)
    if (!g.isHost) return
    const R = this.run
    if (R) {
      R.update(dt)
      if (this.run === R && !this.cinema.active) {
        this.viewT -= dt
        if ((this.sendT = (this.sendT || 0) - dt) <= 0) { this.sendT = 0.3; if (R.state === 'play') this.sendView(); this._late(R) }
      }
      const p = R.leaving
      if (p && g.playerList().every((a) => flat(a.pos, p.n?.pos || a.pos) > 45)) { p.remove(); R.leaving = null }
      return
    }
    if (this.resume) this._resume()
    if ((this.checkT -= dt) <= 0) { this.checkT = 0.4; this._stand() }
    this.calls.update(dt)
    // an open war does not fade like other grudges
    if ((this.warT -= dt) <= 0) { this.warT = 20; if (this.flags.war && g.rep) for (const a of g.playerList()) if (g.rep.get('diamonds', a) > -0.5) g.rep.add('diamonds', -0.5 - g.rep.get('diamonds', a), a) }
  }
  // somebody who catches up with the crew takes part from then on
  _late(R) {
    const g = this.game
    for (const [key, a] of g.remotePlayers) {
      if (this.mates.has(key) || !a.alive || !this.crew().some((p) => flat(p.pos, a.pos) < LATE)) continue
      this.mates.add(key)
      g.sysSend('story', { k: 'go', m: [R.m.nameKey, R.m.vars || null], w: R.m.who, d: [...doorsOf(R.m)] }, key)
      g.sysSend('story', { k: 'view', v: R.view() }, key)
    }
    for (const key of this.mates) if (!g.remotePlayers.has(key)) this.mates.delete(key)
  }
}
// what the gun shops keep under the counter, and the mission that changes that
export const LOCKED = { smg: 'rounds', shotgun: 'tide', rifle: 'vault', grenade: 'convoy' }
const _p = new THREE.Vector3(), NONE = new Set(), DOORS = new WeakMap()
// every building a mission mentions, found once
function doorsOf(m) {
  let l = DOORS.get(m)
  if (l) return l
  DOORS.set(m, l = new Set())
  const look = (o, n) => { if (!o || typeof o !== 'object' || n > 5) return; for (const k of ['door', 'in', 'into', 'out', 'inside', 'prop_']) if (typeof o[k] === 'string') l.add(o[k]); for (const k in o) if (k !== 'shots') look(o[k], n + 1) }
  look(m, 0)
  return l
}
