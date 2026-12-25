// People at work: what they wear and how they spend a shift. Host only, except for the clothes: guests learn a kind and
// a seed, and dress them here.
import { Humanoid, randomLook } from '../../chars/Humanoid.js'
import { CHAR_SCALE } from '../../game/Scale.js'
import { walk, stand, dist } from '../police/officer.js'

export const CREW = 'roadcrew', BINMEN = 'bincrew'
const SEEDS = [3101, 3102, 3103, 3104, 3105]
const VEST = [0xff7a1a, 0xff7a1a, 0xf4e02a, 0xff7a1a, 0xf4e02a], HELMET = [0xf6c61e, 0xf4f1e6, 0xf6c61e, 0xe8662a, 0x3f7fb0], SHIRT = [0xe9e4d6, 0x4a6a8c, 0xb9422f, 0x55606a, 0xd8cfb8], JEANS = [0x3a5578, 0x4a4436, 0x2f4260, 0x5a5040, 0x3c4a5c]
export const dressed = (kind) => kind === CREW || kind === BINMEN

export function crewLook(kind, seed) {
  const i = Math.max(0, SEEDS.indexOf(seed)), look = randomLook(seed, 'guard')
  Object.assign(look, { top: 'vest', topColor: VEST[i], topColor2: SHIRT[i], topColor3: SHIRT[i], bottom: 'trousers', bottomColor: JEANS[i], belt: 0x3a2a1a, shoeColor: 0x7a5530, hat: 'baseball', hatColor: HELMET[i], glasses: 'none', gloves: true, chain: false })
  if (kind === BINMEN) Object.assign(look, { top: 'overalls', topColor: 0x2f7a5c, topColor2: 0xf08a1c, bottomColor: 0x2f7a5c, hatColor: 0x24634a })
  if (look.facial === 'beard') look.facial = 'moustache'
  return look
}
const vis = (kind, seed) => { const l = crewLook(kind, seed); return new Humanoid({ ...l, height: (l.height ?? 1.8) * CHAR_SCALE }) }

// bodies are remembered while somebody wears them: one dummy of each keeps them ready
let ready = null
export const wardrobe = () => ready ??= (async () => {
  const keep = []
  for (const [k, s] of [...SEEDS.map(s => [CREW, s]), [BINMEN, SEEDS[0]], [BINMEN, SEEDS[1]]]) { const h = vis(k, s); h.setLOD(1); keep.push(h); await new Promise(r => setTimeout(r, 30)) }
  return keep
})()

export function redress(game, npc) {
  if (npc._dressed || !dressed(npc.lookKind)) return
  npc._dressed = true
  const old = npc.vis, hit = {}, v = vis(npc.lookKind, npc.seed)
  v.setGround?.((x, z, y) => game.world.ground(x, z, y + 1.2, 3.5, hit)?.y ?? null)
  game.scene.add(v.root)
  npc.look = v.look || crewLook(npc.lookKind, npc.seed); npc.vis = v
  v.snap(); old.dispose()
}

export function hire(game, kind, n, x, y, z, yaw = 0) {
  const seed = SEEDS[n % SEEDS.length], a = game.npcs.spawn('ped', x, y, z, { lookKind: kind, seed, look: crewLook(kind, seed), yaw, group: 'works', hp: 80 })
  a._dressed = true
  return a
}

// from now on somebody like everybody else
export function letGo(game, a) {
  if (!game.npcs.byId.has(a.id)) return
  a.brain = null; a.group = null; a.emote = null; a.crouch = false; a.ped = undefined; a.worker = null; a.gaze = null
}

const R = Math.random
// what the hands do: [emote, crouching, seconds from, to]
const ACT = {
  dig: [['sweep', 0, 8, 16], [null, 0, 2, 4]], lay: [['point', 1, 5, 9], [null, 1, 4, 8]], build: [['point', 0, 3, 5], [null, 1, 4, 8], ['shrug', 0, 1, 2]], look: [['watch', 0, 4, 9], ['point', 0, 2, 3]],
  plan: [['read', 0, 8, 15], ['point', 0, 2, 4], ['talk', 0, 3, 6]], break: [['smoke', 0, 9, 16], ['talk', 0, 3, 6]], drink: [['drink', 0, 8, 14], [null, 0, 2, 4]], stand: [[null, 0, 4, 8]], flag: [['hail', 0, 3, 5], [null, 0, 2, 4], ['wave', 0, 2, 3]],
}

// One worker with a list of posts { x, y, z, yaw, act, via?, climb? } in world metres. `shared` posts are taken in turn.
export class Worker {
  constructor(game, kind, i, posts, at, home, stay = false) {
    this.game = game; this.posts = posts; this.home = home; this.stay = stay
    this.p = at; this.act = 0; this.t = 0; this.left = false; this.gone = false
    this.up = !!at.climb
    const n = this.n = hire(game, kind, i, at.x, at.y, at.z, at.yaw)
    n.worker = this
    at.by = this
    this.mode = 'work'; this.for = 6 + R() * 16; this.step(0)
    n.brain = (a, dt, npcs) => this.mind(a, dt, npcs)
  }
  get alive() { return this.n.alive && this.game.npcs.byId.has(this.n.id) }

  step(i) { const l = ACT[this.p.act] || ACT.stand, s = l[(this.act = i % l.length)]; this.n.emote = s[0]; this.n.crouch = !!s[1]; this.hold = s[2] + R() * (s[3] - s[2]) }
  release() { if (this.p.by === this) this.p.by = null }

  // end of the day: off the scaffold, out of the gate
  leave() { if (this.left) return; this.left = true; this.release(); this.n.emote = null; this.n.crouch = false; this.way = [...(this.up ? [] : this.p.via ? [this.p.via] : []), ...this.home]; this.mode = this.up ? 'down' : 'go' }
  remove() { this.release(); this.gone = true; if (this.game.npcs.byId.has(this.n.id)) this.game.npcs.remove(this.n) }

  next() {
    // those on a scaffold stay on their level, now and then somebody comes down
    const free = this.posts.filter(p => !p.by && p !== this.p && (this.up ? p.climb && p.y === this.p.y : !p.climb))
    this.for = 14 + R() * 26
    if (!free.length || this.stay) return
    const q = free[Math.floor(R() * free.length)], from = this.p
    this.release(); q.by = this; this.p = q
    this.way = this.up ? [] : [...(from.via ? [from.via] : []), ...(q.via ? [q.via] : [])]
    this.mode = 'go'; this.stuck = 0; this.n.emote = null; this.n.crouch = false
  }

  mind(a, dt, npcs) {
    this.t += dt
    if (a.ai?.fleeT > 0 && !this.up) { this.release(); this.gone = true; letGo(this.game, a); return }
    if (this.mode === 'down') {
      // to the ladder, then down it
      const c = this.p.climb
      if (c.on !== undefined && !this.onLadder) { const d = walk(a, c.x, c.z, 1.3, dt, npcs, true); if (d < 1 || this.t > 25 || a.ai.stuck > 0.8) { this.onLadder = true; a.pos.x = c.x; a.pos.z = c.z } return }
      a.vel.set(0, 0, 0); npcs.face(a, Math.atan2(this.p.x - c.x, this.p.z - c.z), dt)
      a.pos.y = Math.max(c.y, a.pos.y - 1.5 * dt)
      if (a.pos.y <= c.y + 0.01) { this.up = false; this.mode = 'go' }
      return
    }
    if (this.mode === 'go') {
      const to = this.way?.length ? this.way[0] : this.left ? null : this.p
      if (!to) { this.gone = true; letGo(this.game, a); return }
      const d = walk(a, to.x ?? to[0], to.z ?? to[1], this.left ? 1.75 : 1.5, dt, npcs, true)
      this.stuck = a.ai.stuck > 0.3 ? (this.stuck || 0) + dt : Math.max(0, (this.stuck || 0) - dt)
      if (d < (to === this.p ? 0.35 : 1.1) || this.stuck > 1.6) {
        if (this.stuck > 1.6 && to !== this.p && !this.left && dist(a.pos, to) > 6) { this.stuck = 0; this.way.length = 0; return }
        this.stuck = 0
        if (this.way?.length) { this.way.shift(); return }
        if (!this.left) { this.mode = 'work'; this.step(0) }
      }
      return
    }
    stand(a)
    npcs.face(a, this.p.yaw, dt, 6)
    if ((this.hold -= dt) <= 0) this.step(this.act + 1)
    if ((this.for -= dt) <= 0) this.next()
  }
}
