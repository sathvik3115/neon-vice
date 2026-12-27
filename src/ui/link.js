// What the interface reads from and asks of the running game: weapons for the wheel, the situation for the touch buttons,
// the numbers for the statistics page. Everything works without a game too (menus, the preview page).
import { t, hasKey } from './i18n.js'
import { WEAPONS, WEAPON_ORDER, likeOf } from '../game/Weapons.js'

// the places of the ring; weapons of one sort share a place
export const WHEEL = ['fist', 'knife', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'grenade', 'molotov']
const kindOf = (id) => (WEAPONS[id].thrown ? 'thrown' : WEAPONS[id].melee ? 'melee' : 'gun')
const DRIVE_BY = new Set(WEAPON_ORDER.filter((id) => WEAPONS[id].driveBy))
const SLOW = 0.45
const EVERY = 120

const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`

export class Link {
  constructor(ui) {
    this.ui = ui
    this.game = null
    this.last = 0
    this.wall = 0
    this.near = false
    this.took = {}
    this.held = new Set()
  }

  connect(game) { this.game = game }

  // a match with a body in it
  get live() { return !!(this.game?.player && this.game.local?.inv) }
  get inv() { return this.live ? this.game.local.inv : null }

  // ---- weapons
  get canArm() {
    const g = this.game
    return this.live && g.state === 'playing' && !!g.player.alive && !g.local.handsFull && !g.local.frozen && !g.cam?.cinematicActive && !g.modal?.isOpen
  }

  weapons() {
    const inv = this.inv
    const car = !!this.game?.player?.vehicle
    const away = !!this.game?.local?.gun?.away
    return WEAPON_ORDER.map((id) => {
      const it = inv?.items?.[id]
      const kind = kindOf(id)
      return {
        id, kind, name: t('combat.w.' + id), have: !!it, usable: !!it && (!car || DRIVE_BY.has(id)), current: inv?.current === id && !(away && kind === 'gun'),
        clip: it && kind !== 'melee' ? it.clip : null, reserve: it && kind === 'gun' ? it.reserve : null,
      }
    })
  }

  // One entry for each place: the weapon in the hand, else the one last taken from there, else the first there is.
  ring() {
    const all = this.weapons()
    return WHEEL.map((id) => {
      const sort = all.filter((w) => likeOf(w.id) === id && w.usable)
      const w = sort.find((x) => x.current) || sort.find((x) => x.id === this.took[id]) || sort[0] || all.find((x) => x.id === id)
      return Object.assign(w, { sort })
    })
  }

  choose(id) {
    this.took[likeOf(id)] = id
    const g = this.game
    if (!this.canArm) return false
    const gun = g.local.gun
    const drawn = !!gun?.away
    if (gun) gun.away = false
    return g.local.inv.select(id) || drawn
  }

  // The same from the inventory, which is a modal itself.
  arm(id) {
    const g = this.game
    if (!this.live || g.local.handsFull || (g.player.vehicle && !DRIVE_BY.has(id))) return 'bag.incar'
    if (g.local.gun) g.local.gun.away = false
    return g.local.inv.select(id)
  }

  // Only alone: with others in the match the clock is not ours.
  slow(on) { if (this.game) this.game.timeScale = on && !this.game.net ? SLOW : 1 }

  // ---- keys
  press(name) { this.game?.input?.pressed.add(name) }

  hold(name, on) {
    const d = this.game?.input?.down
    if (!d) return
    if (on) { d.add(name); this.held.add(name) } else { d.delete(name); this.held.delete(name) }
  }

  release() { for (const k of [...this.held]) this.hold(k, false) }

  // Greet or insult whoever is in front of the player, without the list panel in between.
  say(what) {
    const T = this.game?.city?.talk
    if (T?.partner?.alive && T._ask) T._ask(what, T.partner)
  }

  radio(d) { const r = this.game?.audio?.radio; if (d < 0 && r?.previous) r.previous(); else r?.next?.() }

  // For keys that a system listens to by itself.
  key(code) { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })) }

  // ---- the situation, for the touch buttons
  tick(now = performance.now()) {
    if (!this.live || !this.ui.touch.active || now - this.last < EVERY) return
    this.last = now
    this.ui.touch.setSituation(this.situation(now))
  }

  situation(now) {
    const g = this.game
    const l = g.local
    const a = g.player
    const v = a.vehicle
    const busy = !!l.handsFull
    const driver = !!v && a.seat === 0
    const s = { view: true, job: null, act: g.interact?.current?.act || null }
    const races = g.races?.active
    if (races || g.jobs?.active) s.job = 'stop'
    else if (driver && g.jobs?.kindFor?.(v) && !g.jobs.guide?.busy && !g.jobs.guide?.owner && !g.interact?.current) s.job = 'start'
    if (v) {
      const road = v.kind !== 'boat' && v.kind !== 'heli' && v.kind !== 'plane'
      s.vehicle = v.kind === 'plane' ? 'heli' : v.kind === 'heli' || v.kind === 'boat' ? v.kind : 'car'
      s.driver = driver
      s.signal = driver && road ? v.signal || 0 : null
      s.siren = driver && v.beacon ? !!v.sirenOn : null
      s.radio = !!g.audio?.radio
      s.shoot = v.kind !== 'heli' && [...DRIVE_BY].some((id) => l.inv.has(id))
      s.cannon = v.carId === 'firetruck' && !!g.jobs?.active
      return s
    }
    const id = l.inv.current
    const away = !!l.gun?.away
    const kind = away ? 'melee' : KIND[id] || 'gun'
    s.hand = busy ? 'full' : kind
    s.reload = !busy && kind === 'gun' && !!l.inv.canReload?.()
    s.holster = !busy && id !== 'fist' && (away ? 'draw' : kind === 'gun' && (l.gun?.quietT ?? 0) > 4 && !a.aiming ? 'away' : null)
    s.throwing = !busy && kind !== 'thrown' && (l.inv.has('grenade') || l.inv.has('molotov'))
    s.inCover = !!l.cover?.on
    s.cover = !busy && kind === 'gun' && (s.inCover || this._wall(now))
    return s
  }

  // Is there something to stand against? Four short rays, a few times a second.
  _wall(now) {
    if (now - this.wall < 300) return this.near
    this.wall = now
    const g = this.game
    const from = g.player.pos.clone()
    from.y += 0.62
    const dir = from.clone()
    this.near = [0, 1, 2, 3].some((i) => {
      const y = g.cam.viewYaw + (i * Math.PI) / 2
      return !!g.world.raycast(from, dir.set(Math.sin(y), 0, Math.cos(y)), 1.7)
    })
    return this.near
  }

  // ---- statistics: null when there is nothing to show
  stats() {
    const g = this.game
    if (!this.live || !g.skills || !g.stats) return null
    const n = (id) => g.stats.get(id)
    const km = (id) => this.ui.number(n(id) / 1000, 1) + ' km'
    const show = {
      time: () => clock(n('time')), walked: () => km('walked'), driven: () => km('driven'), sailed: () => km('sailed'), flown: () => km('flown'),
      earned: () => '$' + this.ui.number(n('earned')), spent: () => '$' + this.ui.number(n('spent')),
      hits: () => this.ui.number(n('hits')) + (n('shots') ? ` (${Math.min(100, Math.round((n('hits') / n('shots')) * 100))}%)` : ''),
    }
    const label = (k) => (hasKey(k) ? k : null)
    return {
      day: g.economy?.day ?? null,
      cash: g.local.cash ?? null,
      bank: g.economy?.bank?.n ?? null,
      skills: g.skills.ids.map((id) => ({ id, key: label('eco.skill.' + id), detail: label('eco.skill.' + id + '.d'), v: g.skills.get(id) })),
      stats: g.stats.ids.map((id) => ({ id, key: label('eco.stat.' + id), value: show[id] ? show[id]() : this.ui.number(n(id)) })),
    }
  }

  // ---- the game before the newest one, which the save system keeps aside
  oldSave() {
    try {
      const w = JSON.parse(localStorage.getItem('nv.save.1.old') || 'null')
      return w?.world ? { day: w.world.day || 1, clock: String(w.world.clock || ''), cash: Math.round(w.economy?.cash || 0) } : null
    } catch { return null }
  }

  // The two change places, so neither is lost.
  swapSaves() {
    try {
      const now = localStorage.getItem('nv.save.1')
      const old = localStorage.getItem('nv.save.1.old')
      if (!old) return false
      localStorage.setItem('nv.save.1', old)
      if (now) localStorage.setItem('nv.save.1.old', now)
      else localStorage.removeItem('nv.save.1.old')
      return true
    } catch { return false }
  }
}
