import Peer from 'peerjs'
import { MSG, TEAM } from './Protocol.js'

const STATE_INTERVAL = 50  // ms between position broadcasts
const MAX_PLAYERS    = 10

export class NetManager {
  constructor() {
    this._peer       = null
    this._hostConn   = null   // client→host connection
    this._clients    = {}     // host: id→DataConnection
    this.isHost      = false
    this.localId     = null
    this.players     = {}     // id→{team,state}
    this._stateTimer = 0
    this._onJoin     = null   // cb(id, team)
    this._onLeave    = null   // cb(id)
    this._onShoot    = null   // cb(shooterId, targetId, dmg)
    this._onHit      = null   // cb(targetId, dmg)
    this._onDead     = null   // cb(id)
    this._onMission  = null   // cb(missionState)
    this._onVehicle  = null   // cb(vehicles[])
    this._onChat     = null   // cb(id, text)
  }

  on(event, cb) {
    switch (event) {
      case 'join':    this._onJoin    = cb; break
      case 'leave':   this._onLeave   = cb; break
      case 'shoot':   this._onShoot   = cb; break
      case 'hit':     this._onHit     = cb; break
      case 'dead':    this._onDead    = cb; break
      case 'mission': this._onMission = cb; break
      case 'vehicle': this._onVehicle = cb; break
      case 'chat':    this._onChat    = cb; break
    }
    return this
  }

  // HOST: create lobby, resolve with room code
  host(playerName) {
    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, { debug: 1 })
      this._peer = peer
      this.isHost = true

      peer.on('open', id => {
        this.localId = id
        this.players[id] = { name: playerName, team: TEAM.A, state: null }
        resolve(id)
      })

      peer.on('connection', conn => {
        if (Object.keys(this._clients).length >= MAX_PLAYERS - 1) {
          conn.close(); return
        }
        conn.on('open', () => {
          this._clients[conn.peer] = conn
          const team = this._assignTeam()
          this.players[conn.peer] = { name: conn.peer.slice(0, 8), team, state: null }
          conn.send({ type: MSG.WELCOME, id: conn.peer, players: this._serializePlayers() })
          this._broadcast({ type: MSG.JOIN, id: conn.peer, team }, conn.peer)
          this._onJoin?.(conn.peer, team)
        })
        conn.on('data', d => this._hostReceive(conn.peer, d))
        conn.on('close', () => this._clientLeft(conn.peer))
        conn.on('error', () => this._clientLeft(conn.peer))
      })

      peer.on('error', reject)
    })
  }

  // CLIENT: join a room by host ID
  join(hostId, playerName) {
    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, { debug: 1 })
      this._peer = peer
      this.isHost = false

      peer.on('open', id => {
        this.localId = id
        const conn = peer.connect(hostId, { reliable: false })
        this._hostConn = conn

        conn.on('open', () => { conn.send({ type: MSG.JOIN, name: playerName }) })
        conn.on('data', d => this._clientReceive(d))
        conn.on('close', () => console.warn('[Net] Host disconnected'))
        conn.on('error', reject)
      })

      peer.on('error', reject)
      this._onJoinResolve = (id, players) => { resolve({ id, players }) }
    })
  }

  // Send local player state (called per-frame, rate-limited internally)
  flush(dt, playerState, vehicles) {
    this._stateTimer += dt * 1000
    if (this._stateTimer < STATE_INTERVAL) return
    this._stateTimer = 0

    const msg = { type: MSG.STATE, id: this.localId, state: playerState }
    if (this.isHost) {
      this._broadcast(msg)
      if (vehicles?.length) {
        this._broadcast({ type: MSG.V_STATE, vehicles: vehicles.map(v => v.toState()) })
      }
    } else {
      this._hostConn?.send(msg)
    }
  }

  sendShoot(dir, targetId, dmg) {
    const msg = { type: MSG.SHOOT, from: this.localId, dir: { x: dir.x, y: dir.y, z: dir.z }, targetId, dmg }
    if (this.isHost) this._hostHandleShoot(this.localId, msg)
    else this._hostConn?.send(msg)
  }

  sendEnterVehicle(vehicleId) {
    const msg = { type: MSG.ENTER_V, id: this.localId, vehicleId }
    if (this.isHost) this._broadcast(msg)
    else this._hostConn?.send(msg)
  }

  sendExitVehicle() {
    const msg = { type: MSG.EXIT_V, id: this.localId }
    if (this.isHost) this._broadcast(msg)
    else this._hostConn?.send(msg)
  }

  sendMissionUpdate(state) {
    if (!this.isHost) return
    this._broadcast({ type: MSG.MISSION, state })
  }

  sendChat(text) {
    const msg = { type: MSG.CHAT, id: this.localId, text }
    if (this.isHost) { this._broadcast(msg); this._onChat?.(this.localId, text) }
    else this._hostConn?.send(msg)
  }

  // HOST: receive from a client
  _hostReceive(peerId, data) {
    switch (data.type) {
      case MSG.STATE:
        if (this.players[peerId]) this.players[peerId].state = data.state
        this._broadcast(data, peerId) // relay to all others
        break
      case MSG.SHOOT:
        this._hostHandleShoot(peerId, data)
        break
      case MSG.ENTER_V:
      case MSG.EXIT_V:
        this._broadcast(data, peerId)
        break
      case MSG.CHAT:
        this._broadcast(data, peerId)
        this._onChat?.(peerId, data.text)
        break
    }
  }

  _hostHandleShoot(shooterId, data) {
    this._broadcast({ type: MSG.SHOOT, from: shooterId, dir: data.dir, targetId: data.targetId, dmg: data.dmg })
    if (data.targetId) {
      this._send(data.targetId, { type: MSG.HIT, from: shooterId, dmg: data.dmg })
      this._onShoot?.(shooterId, data.targetId, data.dmg)
    }
  }

  // CLIENT: receive from host
  _clientReceive(data) {
    switch (data.type) {
      case MSG.WELCOME:
        this.localId = data.id
        for (const [id, p] of Object.entries(data.players)) {
          this.players[id] = p
        }
        this._onJoinResolve?.(data.id, data.players)
        break
      case MSG.JOIN:
        this.players[data.id] = { team: data.team, state: null }
        this._onJoin?.(data.id, data.team)
        break
      case MSG.STATE:
        if (this.players[data.id]) this.players[data.id].state = data.state
        break
      case MSG.HIT:
        this._onHit?.(data.from, data.dmg)
        break
      case MSG.SHOOT:
        this._onShoot?.(data.from, data.targetId, data.dmg)
        break
      case MSG.DEAD:
        this._onDead?.(data.id)
        break
      case MSG.MISSION:
        this._onMission?.(data.state)
        break
      case MSG.V_STATE:
        this._onVehicle?.(data.vehicles)
        break
      case MSG.CHAT:
        this._onChat?.(data.id, data.text)
        break
    }
  }

  _clientLeft(id) {
    delete this._clients[id]
    delete this.players[id]
    this._onLeave?.(id)
  }

  _broadcast(msg, exceptId = null) {
    for (const [id, conn] of Object.entries(this._clients)) {
      if (id !== exceptId) conn.send(msg)
    }
  }

  _send(id, msg) {
    if (id === this.localId) {
      this._clientReceive(msg) // loopback
      return
    }
    if (this.isHost) this._clients[id]?.send(msg)
    else this._hostConn?.send(msg)
  }

  _assignTeam() {
    const counts = { [TEAM.A]: 0, [TEAM.B]: 0 }
    for (const p of Object.values(this.players)) counts[p.team] = (counts[p.team] ?? 0) + 1
    return counts[TEAM.A] <= counts[TEAM.B] ? TEAM.A : TEAM.B
  }

  _serializePlayers() {
    return Object.fromEntries(
      Object.entries(this.players).map(([id, p]) => [id, { team: p.team, name: p.name }])
    )
  }

  get playerCount() { return Object.keys(this.players).length }
  get isSolo()      { return this.playerCount === 1 }
}
