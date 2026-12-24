import * as THREE from 'three'
import { distXZ } from './Utils.js'

// Objective types
const OBJ = { REACH: 'reach', ELIMINATE: 'eliminate', COLLECT: 'collect', SURVIVE: 'survive' }

export const MISSIONS = [
  {
    id: 'intro',
    name: 'First Job',
    desc: 'Get to the warehouse, clear it out, and retrieve the package.',
    objectives: [
      { id: 'go_warehouse', type: OBJ.REACH,     label: 'Drive to the warehouse',  radius: 10,  pos: { x: 150,  z: -80  } },
      { id: 'clear_guards', type: OBJ.ELIMINATE,  label: 'Eliminate 3 guards',      count: 3,    spawnPos: [
        { x: 155, z: -85 }, { x: 160, z: -90 }, { x: 148, z: -88 }
      ]},
      { id: 'get_package',  type: OBJ.COLLECT,    label: 'Collect the package',     radius: 3,   pos: { x: 158,  z: -92  } },
      { id: 'return_base',  type: OBJ.REACH,      label: 'Return to base',          radius: 8,   pos: { x:  10,  z:  10  } },
    ],
  },
  {
    id: 'street_war',
    name: 'Street War',
    desc: 'Two teams battle for control of three checkpoints.',
    objectives: [
      { id: 'capture_a', type: OBJ.REACH, label: 'Capture point A', radius: 8, pos: { x:  80, z: -60 }, team: true },
      { id: 'capture_b', type: OBJ.REACH, label: 'Capture point B', radius: 8, pos: { x: -60, z:  80 }, team: true },
      { id: 'survive',   type: OBJ.SURVIVE, label: 'Last team standing', count: 60 },
    ],
  },
]

export class MissionManager {
  constructor(scene) {
    this.scene = scene
    this.mission      = null
    this.objIndex     = 0
    this.state        = 'idle'   // idle | active | done | failed
    this.killCount    = 0
    this._markers     = []
    this._npcList     = []       // {pos, alive, mesh}
    this._onComplete  = null
    this._onObjective = null
    this._surviveSec  = 0
  }

  start(missionId, scene) {
    const def = MISSIONS.find(m => m.id === missionId)
    if (!def) return
    this.mission   = def
    this.objIndex  = 0
    this.state     = 'active'
    this.killCount = 0
    this._clearMarkers()
    this._activateObjective(0, scene)
  }

  update(dt, player) {
    if (this.state !== 'active' || !this.mission) return
    const obj = this.mission.objectives[this.objIndex]
    if (!obj) return

    switch (obj.type) {
      case OBJ.REACH:
        if (distXZ(player.pos, { x: obj.pos.x, z: obj.pos.z }) < obj.radius) {
          this._nextObjective()
        }
        break
      case OBJ.ELIMINATE:
        // killCount incremented from outside via recordKill()
        if (this.killCount >= obj.count) this._nextObjective()
        break
      case OBJ.COLLECT:
        if (this._collectibles.length === 0) {
          if (distXZ(player.pos, { x: obj.pos.x, z: obj.pos.z }) < obj.radius) {
            this._nextObjective()
          }
        }
        break
      case OBJ.SURVIVE:
        this._surviveSec += dt
        if (this._surviveSec >= obj.count) this._nextObjective()
        break
    }
  }

  recordKill() {
    this.killCount++
  }

  get currentObjective() {
    if (!this.mission || this.state !== 'active') return null
    return this.mission.objectives[this.objIndex] ?? null
  }

  get objectiveLabel() {
    const obj = this.currentObjective
    if (!obj) return this.state === 'done' ? 'Mission complete!' : ''
    if (obj.type === OBJ.ELIMINATE) return `${obj.label} (${this.killCount}/${obj.count})`
    if (obj.type === OBJ.SURVIVE)   return `${obj.label} ${Math.ceil(obj.count - this._surviveSec)}s`
    return obj.label
  }

  get markerPos() {
    const obj = this.currentObjective
    if (!obj?.pos) return null
    return new THREE.Vector3(obj.pos.x, 0, obj.pos.z)
  }

  onComplete(cb) { this._onComplete = cb }
  onObjective(cb) { this._onObjective = cb }

  _activateObjective(idx, scene) {
    const obj = this.mission.objectives[idx]
    if (!obj) return
    this._killCount = 0
    this._surviveSec = 0
    this._collectibles = []

    if (obj.type === OBJ.REACH || obj.type === OBJ.COLLECT) {
      this._spawnMarker(obj.pos.x, obj.pos.z)
    }
    if (obj.type === OBJ.ELIMINATE && obj.spawnPos) {
      this._spawnNPCs(obj.spawnPos, scene ?? this.scene)
    }
    if (obj.type === OBJ.COLLECT) {
      this._spawnCollectible(obj.pos.x, obj.pos.z)
    }

    this._onObjective?.(obj)
  }

  _nextObjective() {
    this._clearMarkers()
    this.objIndex++
    if (this.objIndex >= this.mission.objectives.length) {
      this.state = 'done'
      this._onComplete?.(this.mission)
      return
    }
    this._activateObjective(this.objIndex, this.scene)
  }

  _spawnMarker(x, z) {
    const geo = new THREE.CylinderGeometry(0.1, 0.1, 50, 8)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffee00 })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, 25, z)
    this.scene.add(mesh)
    this._markers.push(mesh)
  }

  _spawnCollectible(x, z) {
    const geo  = new THREE.TorusGeometry(0.5, 0.15, 8, 20)
    const mat  = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 0.6 })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, 1, z)
    this.scene.add(mesh)
    this._collectibles = [mesh]
    this._markers.push(mesh)
  }

  _spawnNPCs(positions, scene) {
    for (const pos of positions) {
      const geo  = new THREE.CapsuleGeometry(0.4, 1.2, 4, 8)
      const mat  = new THREE.MeshStandardMaterial({ color: 0xcc4400 })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(pos.x, pos.y ?? 1, pos.z)
      scene.add(mesh)
      this._npcList.push({ pos: new THREE.Vector3(pos.x, pos.y ?? 1, pos.z), alive: true, mesh })
      this._markers.push(mesh)
    }
  }

  _clearMarkers() {
    for (const m of this._markers) {
      this.scene.remove(m)
      m.geometry?.dispose()
    }
    this._markers = []
    this._collectibles = []
    this._npcList = []
  }
}
