import * as THREE from 'three'
import Peer from 'peerjs'
import { Actor } from './Actor.js'
import { WEAPONS } from './Weapons.js'
import { randomLook } from '../chars/Humanoid.js'
import { characterLook } from '../chars/presets.js'
import { hashSeed } from '../chars/looks.js'
import { packMove, applyMove } from './move/netState.js'

const PREFIX = 'neonvice-'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_PLAYERS = 10
const RELAY = new Set(['ps', 'vs', 'shot', 'died', 'respawn', 'enter', 'exit', 'chat', 'vexp', 'vsp', 'vrm', 'vc'])
// voice: only the host decides who is in the room and on which side; a guest that sends one of these is ignored
const HOST_ONLY = new Set(['full', 'lobby', 'start', 'tolobby', 'joined', 'left', 'end'])
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3()
const r2 = (n) => Math.round(n * 100) / 100

// Peer-to-peer star: every guest connects to the host's browser, which relays and owns NPCs, pickups and missions.
const PART = 4000 // characters; quotes double and accents take more bytes
export class Net {
  constructor({ name, character = null, onLobby, onStart, onClosed }) {
    this.name = name
    this.character = character
    this.onLobby = onLobby
    this.onStart = onStart
    this.onClosed = onClosed
    this.isHost = false
    this.open = false
    this.id = null
    this.short = ''
    this.conns = new Map()
    this.host_ = null
    this.game = null
    this.lobby = { code: '', mode: 'coop', missionId: 'freeroam', players: [] }
    this.inMatch = false
    this.roster = {}
    this.voice = null // voice: set by main.js
    this._ps = 0; this._vs = 0; this._ns = 0
  }

  // the public matchmaking server is at times slow to answer: a second and third knock usually gets through
  async _peer(make) {
    for (let i = 0; ; i++) {
      try { return await this._knock(make?.(), 9000 + i * 4000) } catch (e) { if (!e.slow || i === 2) throw e }
    }
  }

  _knock(id, patience) {
    return new Promise((resolve, reject) => {
      const peer = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 })
      const timer = setTimeout(() => { peer.destroy(); reject(Object.assign(new Error('Could not reach the matchmaking service'), { slow: true })) }, patience)
      peer.on('open', (pid) => { clearTimeout(timer); this.peer = peer; this.id = pid; this.short = '-' + pid.slice(-3); resolve(peer) })
      peer.on('error', (e) => {
        clearTimeout(timer)
        if (!this.open) reject(new Error(e.type === 'unavailable-id' ? 'Room code already in use, try again' : e.type === 'peer-unavailable' ? 'Room not found' : 'Network error: ' + e.type))
        else if (e.type === 'peer-unavailable') { // voice: a player who has just left cannot be called; that must not close the room
          const who = /peer (\S+)$/.exec(e.message || '')?.[1]
          if (who && who !== this.host_?.peer) this.voice?.missed(who); else this._closed('Room not found')
        }
      })
      peer.on('call', (c) => { if (this.voice) this.voice.incoming(c); else c.close() }) // voice
      peer.on('disconnected', () => { try { peer.reconnect() } catch { /* ignored */ } })
    })
  }

  async host() {
    let code = ''
    const peer = await this._peer(() => { // a new code for every try: the server may still hold the last one
      code = ''
      for (let i = 0; i < 5; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
      return PREFIX + code
    })
    this.isHost = true
    this.open = true
    this.lobby.code = code
    this.lobby.players = [{ id: this.id, name: this.name, team: 1, isHost: true, character: this.character }]
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (this.lobby.players.length >= MAX_PLAYERS) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return }
        this.conns.set(conn.peer, conn)
      })
      conn.on('data', (m) => this._recv(conn.peer, m))
      conn.on('close', () => this._left(conn.peer))
      conn.on('error', () => this._left(conn.peer))
    })
    this._pushLobby()
  }

  async join(code) {
    code = String(code || '').trim().toUpperCase()
    if (code.length < 4) throw new Error('Enter the room code')
    const peer = await this._peer(null)
    await new Promise((resolve, reject) => {
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' })
      const timer = setTimeout(() => reject(new Error('Room not found')), 12000)
      conn.on('open', () => {
        clearTimeout(timer)
        this.host_ = conn
        this.open = true
        this.lobby.code = code
        conn.send({ t: 'hello', name: this.name, ch: this.character })
        resolve()
      })
      conn.on('data', (m) => this._recv(conn.peer, m))
      conn.on('close', () => this._closed('The host left the game'))
      conn.on('error', (e) => { clearTimeout(timer); reject(new Error('Could not connect to the room')) })
      peer.on('error', (e) => { if (e.type === 'peer-unavailable') { clearTimeout(timer); reject(new Error('Room not found')) } })
    })
  }

  close() {
    this.voice?.dispose() // voice
    this.open = false
    this.onClosed = null
    try { this.peer?.destroy() } catch { /* ignored */ }
    this.conns.clear()
    this.host_ = null
  }

  _closed(reason) {
    if (!this.open) return
    this.voice?.dispose() // voice
    this.open = false
    const cb = this.onClosed
    try { this.peer?.destroy() } catch { /* ignored */ }
    cb?.(reason)
  }

  // ---- transport ----
  send(m) {
    if (!this.open) return
    if (!this.isHost) { this.host_?.send(m); return }
    m.from = this.id
    if (m.to) { if (m.to !== this.id) this.conns.get(m.to)?.send(m) } else for (const c of this.conns.values()) c.send(m)
  }

  broadcast(m) {
    if (!this.open) return
    if (this.isHost) { m.from = this.id; if (m.t === 'end') this.voice?.match(false)/* voice: results are for everybody */; for (const c of this.conns.values()) c.send(m) } else { m.r = 1; this.host_?.send(m) }
  }

  // nv-peds: PeerJS refuses a JSON message over 16 kB and the host then drops the guest, so the welcome travels in parts
  _sendParts(conn, m) {
    const s = JSON.stringify(m), n = Math.ceil(s.length / PART)
    for (let i = 0; i < n; i++) conn?.send({ t: 'part', i, n, d: s.slice(i * PART, (i + 1) * PART) })
  }
  _part(from, m) {
    if (this.isHost || !(m.n <= 200) || typeof m.d !== 'string') return
    if (m.i === 0) this._parts = []
    if (!this._parts || this._parts.length !== m.i) { this._parts = null; return }
    this._parts.push(m.d)
    if (m.i === m.n - 1) { const s = this._parts.join(''); this._parts = null; this._recv(from, JSON.parse(s)) }
  }

  _recv(from, m) {
    if (!m || typeof m !== 'object') return
    if (m.t === 'part') { this._part(from, m); return }
    if (this.isHost) {
      m.from = from
      if (HOST_ONLY.has(m.t)) return // voice
      if (m.to && m.to !== this.id) { this.conns.get(m.to)?.send(m); return }
      if (m.r || RELAY.has(m.t)) for (const [id, c] of this.conns) if (id !== from) c.send(m)
    }
    try { this._handle(m.from ?? from, m) } catch (e) { console.warn('[net]', m.t, e) }
  }

  // ---- lobby ----
  _pushLobby() {
    const l = this.lobby
    const state = { code: l.code, mode: l.mode, missionId: l.missionId, players: l.players }
    if (this.isHost) for (const c of this.conns.values()) c.send({ t: 'lobby', s: state })
    this.onLobby?.({ ...state, isHost: this.isHost, localId: this.id })
    this.voice?.sync() // voice
  }

  _left(id) {
    if (!this.conns.has(id) && !this.lobby.players.some(p => p.id === id)) return
    this.conns.delete(id)
    this.lobby.players = this.lobby.players.filter(p => p.id !== id)
    this._pushLobby()
    for (const c of this.conns.values()) c.send({ t: 'left', id })
    this._handle(id, { t: 'left', id })
  }

  setTeam(team) {
    if (this.isHost) this._setTeam(this.id, team)
    else this.host_?.send({ t: 'team', team })
  }

  _setTeam(id, team) {
    const p = this.lobby.players.find(p => p.id === id)
    if (!p || (team !== 1 && team !== 2)) return
    if (this.lobby.players.filter(q => q.team === team && q !== p).length >= 5) return
    p.team = team
    this._pushLobby()
  }

  setCharacter(ch) {
    this.character = ch
    if (this.isHost) this._setCharacter(this.id, ch)
    else this.host_?.send({ t: 'char', ch })
  }

  _setCharacter(id, ch) {
    const p = this.lobby.players.find(p => p.id === id)
    if (!p || typeof ch !== 'string' || this.inMatch) return
    p.character = ch.slice(0, 24)
    this._pushLobby()
  }

  setOptions({ mode, missionId }) {
    if (!this.isHost) return
    if (mode) this.lobby.mode = mode
    if (missionId) this.lobby.missionId = missionId
    this._pushLobby()
  }

  startMatch({ mode, missionId } = {}) {
    if (!this.isHost) return
    this.setOptions({ mode, missionId })
    const l = this.lobby
    this.roster = {}
    for (const p of l.players) this.roster[p.id] = { name: p.name, team: l.mode === 'rivals' ? p.team : 1, ch: p.character || null }
    const start = { t: 'start', mode: l.mode, missionId: l.missionId, hour: 9 + Math.random() * 9, roster: this.roster }
    this.inMatch = true
    this._start = start
    this.voice?.match(l.mode === 'rivals') // voice
    for (const c of this.conns.values()) c.send(start)
    this.onStart?.({ mode: start.mode, missionId: start.missionId, hour: start.hour, team: this.roster[this.id].team, character: this.roster[this.id].ch })
  }

  backToLobby() {
    this.inMatch = false
    this.game = null
    if (this.isHost) this.voice?.match(false) // voice: a guest who steps out of a running match still belongs to a team
    if (this.isHost) for (const c of this.conns.values()) c.send({ t: 'tolobby' })
    this._pushLobby()
  }

  chat(text) {
    const m = { t: 'chat', n: this.name, m: String(text).slice(0, 160), tm: this.game?.player?.team || 1 }
    this.send(m)
    this.game?.ui.hud.chat(m.n, m.m, m.tm)
  }

  // ---- match ----
  attach(game) {
    this.game = game
    for (const id in this.roster) if (id !== this.id) this._remote(id)
    // guests ask for the world snapshot once they can build cars from it
    if (!this.isHost) game.whenCars(() => { if (this.game === game) this.host_?.send({ t: 'ready' }) })
  }

  _remote(id) {
    const g = this.game
    if (!g || id === this.id) return null
    let a = g.remotePlayers.get(id)
    if (a) return a
    const r = this.roster[id] || { name: 'Player', team: 1 }
    a = new Actor(g, { id, kind: 'player', look: r.ch ? characterLook(r.ch) : randomLook(hashSeed(r.name + id), 'player'), team: r.team, name: r.name })
    a.remote = true
    a.wanted = 0; a.kills = 0; a.deaths = 0
    a.vis.root.visible = false
    g.remotePlayers.set(id, a)
    return a
  }

  _snapshot() {
    const g = this.game
    return { t: 'snap', n: g.npcs.list.map(a => g.npcs.spawnState(a)), v: g.vehicles.list.map(v => v.state()), p: g.pickups.list.map(p => g.pickups.state(p)), ms: g.mission.state(), h: g.sky.hour, sys: g.systems.snapshot() }
  }

  sendNpcSpawn(a) { if (this.isHost) this.broadcast({ t: 'nsp', s: this.game.npcs.spawnState(a) }) }
  sendNpcRemove(a) { if (this.isHost) this.broadcast({ t: 'nrm', id: a.id }) }
  sendVehicleSpawn(v) { this.broadcast({ t: 'vsp', s: v.state() }) }
  sendVehicleRemove(v) { this.broadcast({ t: 'vrm', id: v.id }) }
  sendPickup(p) { if (this.isHost) this.broadcast({ t: 'pkup', s: this.game.pickups.state(p) }) }
  sendPickupRemove(p) { if (this.isHost) this.broadcast({ t: 'pkrm', id: p.id }) }
  sendEnter(v, seat) { this.send({ t: 'enter', v: v.id, s: seat }) }
  sendExit(v) { this.send({ t: 'exit', v: v.id }) }

  update(dt) {
    const g = this.game
    if (!g || !this.open || !g.player) return
    this._ps -= dt; this._vs -= dt; this._ns -= dt
    if (this._ps <= 0) {
      this._ps = 1 / 15
      const a = g.player, w = g.local.inv.def
      this.send({ t: 'ps', s: [r2(a.pos.x), r2(a.pos.y), r2(a.pos.z), r2(a.yaw), r2(a.vel.x), r2(a.vel.y), r2(a.vel.z), Math.ceil(a.hp), Math.round(a.armor),
        (a.aiming ? 1 : 0) | (a.crouch ? 2 : 0) | (a.alive ? 4 : 0) | (a.grounded ? 8 : 0), r2(a.aimPitch), w.model || 0, a.vehicle?.id || 0, a.seat, a.wanted || 0, a.kills || 0, a.deaths || 0,
        ...packMove(g.local) /* movement: s[17] to s[20] */] })
    }
    if (this._vs <= 0) {
      this._vs = 1 / 12
      const l = []
      for (const v of g.vehicles.list) {
        const mine = v.owner === this.id || (v.owner === null && this.isHost)
        if (!mine) continue
        if (v.release) { v.release = false; v.owner = null; l.push(v.state()); continue }
        if (v.ai && !this._carDue(v)) continue // traffic: distant cars less often
        if (v.active || v.driver === g.player) l.push(v.state())
      }
      this._vn = (this._vn || 0) + 1 // traffic
      if (l.length) this.send({ t: 'vs', l })
    }
    if (this.isHost && this._ns <= 0) {
      this._ns = 0.1
      const l = []
      for (const a of g.npcs.list) l.push(g.npcs.state(a))
      const w = []
      for (const p of g.playerList()) if (p.wanted) w.push([p.id, p.wanted])
      this.broadcast({ t: 'ns', l, h: r2(g.sky.hour), w })
    }
  }

  // traffic: 12, 6 or 3 states a second, by the distance to the nearest other player
  _carDue(v) {
    let d = 1e9
    for (const r of this.game.remotePlayers.values()) d = Math.min(d, (r.pos.x - v.pos.x) ** 2 + (r.pos.z - v.pos.z) ** 2)
    const n = d < 3600 ? 1 : d < 16900 ? 2 : 4
    return ((this._vn || 0) + v.netPhase) % n === 0
  }

  _handle(from, m) {
    const g = this.game
    switch (m.t) {
      // lobby
      case 'full': this._closed('That room is full'); return
      case 'hello': {
        if (!this.isHost || this.lobby.players.some(p => p.id === from)) return
        const a = this.lobby.players.filter(p => p.team === 1).length, b = this.lobby.players.filter(p => p.team === 2).length
        this.lobby.players.push({ id: from, name: String(m.name || 'Player').slice(0, 16), team: a <= b ? 1 : 2, isHost: false, character: typeof m.ch === 'string' ? m.ch.slice(0, 24) : null })
        this._pushLobby()
        if (this.inMatch && this._start) {
          const p = this.lobby.players.find(p => p.id === from)
          this.roster[from] = { name: p.name, team: this.lobby.mode === 'rivals' ? p.team : 1, ch: p.character || null }
          this.conns.get(from)?.send({ ...this._start, roster: this.roster, hour: g?.sky.hour ?? this._start.hour })
          for (const [id, c] of this.conns) if (id !== from) c.send({ t: 'joined', id: from, r: this.roster[from] })
          this._remote(from)
          this.voice?.sync() // voice: the late player has a team now
        }
        return
      }
      case 'lobby': this.lobby = { ...this.lobby, ...m.s }; this.onLobby?.({ ...m.s, isHost: false, localId: this.id }); this.voice?.sync()/* voice */; return
      case 'team': if (this.isHost) this._setTeam(from, m.team); return
      case 'char': if (this.isHost) this._setCharacter(from, m.ch); return
      case 'vc': this.voice?.state(from, m); return // voice
      case 'start': this.roster = m.roster; this.inMatch = true; this.voice?.match(m.mode === 'rivals')/* voice */; this.onStart?.({ mode: m.mode, missionId: m.missionId, hour: m.hour, team: m.roster[this.id]?.team || 1, character: m.roster[this.id]?.ch || this.character }); return
      case 'tolobby': if (g) { g.stopMatch(); g.input.exitLock(); g.ui.showScreen('lobby') } this.inMatch = false; this.game = null; this.voice?.match(false)/* voice */; return
      case 'joined': this.roster[m.id] = m.r; this.voice?.sync()/* voice */; this._remote(m.id); g?.ui.hud.notify(`${m.r.name} joined`, 'info'); return
      case 'left': {
        if (!g) return
        const a = g.remotePlayers.get(m.id)
        if (a) { g.ui.hud.notify(`${a.name} left`, 'warn'); if (a.vehicle) a.vehicle.removeOccupant(a); for (const v of g.vehicles.list) if (v.owner === m.id) v.owner = null; a.dispose(); g.remotePlayers.delete(m.id) }
        return
      }
    }
    if (m.t === 'end') this.voice?.match(false) // voice
    if (!g || !g.player) return
    switch (m.t) {
      case 'sys': g.systems.get(m.s)?.onNet?.(from, m.m); return
      case 'ready': if (this.isHost) this._sendParts(this.conns.get(from), this._snapshot()); return // parts: nv-peds
      case 'snap': {
        for (const s of m.v) { const v = g.vehicles.byId.get(s.id) || g.vehicles.spawn(s.c, s.p[0], s.p[1], s.p[2], 0, { id: s.id, color: s.col }); v.applyState(s); v.pos.fromArray(s.p); v.quat.fromArray(s.q); v.settled = true }
        for (const s of m.n) g.npcs.spawnRemote(s)
        for (const s of m.p) if (!g.pickups.byId.has(s.id)) { const p = g.pickups.add(s.kind, s.p[0], s.p[1], s.p[2], { id: s.id, value: s.v, tag: s.tag, silent: true }); p.active = !!s.a; p.model.visible = p.active }
        g.mission.applyState(m.ms)
        g.sky.hour = m.h
        g.systems.restore(m.sys)
        return
      }
      case 'ps': {
        const a = this._remote(from)
        if (!a) return
        const s = m.s
        if (!a.net) { a.net = { p: new THREE.Vector3(), v: new THREE.Vector3(), yaw: 0 }; a.pos.set(s[0], s[1], s[2]); a.vis.root.visible = true }
        a.net.p.set(s[0], s[1], s[2]); a.net.yaw = s[3]; a.net.v.set(s[4], s[5], s[6])
        a.hp = s[7]; a.armor = s[8]
        a.aiming = !!(s[9] & 1); a.crouch = !!(s[9] & 2); a.grounded = !!(s[9] & 8)
        const alive = !!(s[9] & 4)
        if (alive !== a.alive) { if (alive) a.revive(s[7]); else a.kill() }
        a.aimPitch = s[10]; a.weapon = s[11] || null
        const veh = s[12] ? g.vehicles.byId.get(s[12]) : null
        if (veh !== a.vehicle) { if (a.vehicle) a.vehicle.removeOccupant(a); if (veh) { veh.enter(a, s[13]); if (s[13] === 0) veh.owner = from } }
        if (!this.isHost) a.wanted = s[14]
        if (!this.isHost) a.kills = s[15]
        a.deaths = s[16]
        applyMove(g, a, s[17], s[18], s[19], s[20]) // movement
        return
      }
      case 'vs': if (!g.carsReady) return; for (const s of m.l) {
        let v = g.vehicles.byId.get(s.id)
        if (!v) { v = g.vehicles.spawn(s.c, s.p[0], s.p[1], s.p[2], 0, { id: s.id, color: s.col }); v.quat.fromArray(s.q); v.settled = true }
        if (v.driver === g.player) continue
        v.applyState(s)
      } return
      case 'vsp': if (g.carsReady && !g.vehicles.byId.has(m.s.id)) { const s = m.s; const v = g.vehicles.spawn(s.c, s.p[0], s.p[1], s.p[2], 0, { id: s.id, color: s.col }); v.quat.fromArray(s.q); v.yaw = Math.atan2(2 * (s.q[1] * s.q[3] + s.q[0] * s.q[2]), 1 - 2 * (s.q[1] * s.q[1] + s.q[0] * s.q[0])); v.applyState(s); v.sirenOn = !!s.sr } return
      case 'vrm': { const v = g.vehicles.byId.get(m.id); if (v && !v.occupants.some(o => o?.isPlayer) /* traffic: an AI driver goes with the car */) g.vehicles.remove(v); return }
      case 'vexp': { const v = g.vehicles.byId.get(m.id); if (v && !v.wrecked) v.explode(); return }
      case 'vhit': { const v = g.vehicles.byId.get(m.id); if (!v) return; const mine = v.owner === this.id || (v.owner === null && this.isHost); if (mine) { v.damage(m.d, g.actorById(from)); v.active = true; v.idle = 0 } else if (this.isHost && v.owner) this.conns.get(v.owner)?.send(m); return }
      case 'enter': { const a = this._remote(from), v = g.vehicles.byId.get(m.v); if (a && v) { if (a.vehicle) a.vehicle.removeOccupant(a); v.enter(a, m.s); if (m.s === 0) v.owner = from } return }
      case 'exit': { const a = this._remote(from); if (a?.vehicle) a.vehicle.removeOccupant(a); return }
      case 'ns': {
        if (this.isHost) return
        for (const s of m.l) g.npcs.applyState(s)
        if (Math.abs(g.sky.hour - m.h) > 0.05) g.sky.hour = m.h
        let mine = 0
        for (const [id, s] of m.w) if (id === this.id) mine = s
        if (mine !== (g.player.wanted || 0)) { const before = g.player.wanted || 0; g.player.wanted = mine; g.onWantedChanged(g.player, mine, before) }
        return
      }
      case 'nsp': g.npcs.spawnRemote(m.s); return
      case 'nrm': { const a = g.npcs.byId.get(m.id); if (a) g.npcs.remove(a, true); return }
      case 'ndead': { const a = g.npcs.byId.get(m.id); if (a && a.alive) { a.kill(); g.audio?.play('death', { pos: a.pos }) } return }
      case 'hit': {
        const by = m.by ? g.actorById(m.by) : null
        g.hurtLocal(m.d, by, m.dir ? _d.fromArray(m.dir) : null, m.z, m.w)
        return
      }
      case 'nhit': {
        if (!this.isHost) return
        const npc = g.npcs.byId.get(m.id)
        if (npc) g._hurtNpc(npc, m.d, g.actorById(from), m.dir ? _d.fromArray(m.dir) : null, m.z, m.w)
        return
      }
      case 'shot': {
        _a.fromArray(m.f); _b.fromArray(m.e)
        g.fx.muzzle(_a); g.fx.tracer(_a, _b)
        g.vehicles.onShot(_a, _b, WEAPONS[m.w], g.remotePlayers.get(from)) // vehicles: marks, glass, tyres
        g.audio?.play(WEAPONS[m.w]?.sound || 'pistol', { pos: _a, volume: 0.9 })
        g.remotePlayers.get(from)?.playFire()
        if (this.isHost) g.npcs.makeNoise(_a.x, _a.z, g.remotePlayers.get(from))
        return
      }
      case 'nshot': {
        const a = g.npcs.byId.get(m.id)
        if (!a) return
        a.playFire(); a.vis.muzzleWorld(_a); _b.fromArray(m.e)
        g.fx.muzzle(_a); g.fx.tracer(_a, _b)
        g.audio?.play(WEAPONS[m.w]?.sound || 'pistol', { pos: _a, volume: 0.8 })
        return
      }
      case 'died': {
        const a = g.remotePlayers.get(from)
        if (!a) return
        if (a.alive) a.kill()
        a.deaths = (a.deaths || 0) + 0
        const by = m.by ? g.actorById(m.by) : null
        if (by && by !== a && this.isHost) by.kills = (by.kills || 0) + 1
        if (by === g.player) { g.local.kills++; g.ui.hud.hitmarker(true) }
        if (this.isHost) { g.wanted.clear(a); g.mission.playerDied(a) }
        return
      }
      case 'respawn': { const a = g.remotePlayers.get(from); if (a && !a.alive) a.revive(100); return }
      case 'feed': g.ui.hud.killfeed(m.k); return
      case 'banner': g.ui.hud.banner(m.a, m.b, m.k); g.audio?.play('objective'); return
      case 'note': g.ui.hud.notify(m.m, m.k); return
      case 'chat': g.ui.hud.chat(m.n, m.m, m.tm); return
      case 'pkup': { const s = m.s; if (!g.pickups.byId.has(s.id)) g.pickups.add(s.kind, s.p[0], s.p[1], s.p[2], { id: s.id, value: s.v, tag: s.tag, silent: true }); return }
      case 'pkrm': { const p = g.pickups.byId.get(m.id); if (p) g.pickups.remove(p, true); return }
      case 'pk': { const p = g.pickups.byId.get(m.on); if (p) { p.active = true; p.model.visible = true } return }
      case 'take': {
        if (!this.isHost) return
        const p = g.pickups.byId.get(m.id), a = g.remotePlayers.get(from)
        if (p && a && p.active && a.alive && a.pos.distanceTo(p.pos) < 5) g.pickups.collect(p, a)
        return
      }
      case 'took': {
        const p = g.pickups.byId.get(m.id)
        if (p) { p.active = false; p.model.visible = false; if (!p.respawn) g.pickups.remove(p, true) }
        if (m.by === this.id) g._grant(m.kind, m.value)
        return
      }
      case 'ms': if (!this.isHost) g.mission.applyState(m.s); return
      case 'end': if (!this.isHost) g._showResults(m.r); return
      case 'wanted': { const before = g.player.wanted || 0; g.player.wanted = m.s; g.onWantedChanged(g.player, m.s, before); return }
    }
  }
}
