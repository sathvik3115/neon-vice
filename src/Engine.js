import * as THREE from 'three'
import { World }          from './World.js'
import { Player }         from './Player.js'
import { RemotePlayer }   from './RemotePlayer.js'
import { CameraController } from './Camera.js'
import { VehicleManager } from './Vehicle.js'
import { Combat }         from './Combat.js'
import { NetManager }     from './NetManager.js'
import { MissionManager, MISSIONS } from './MissionManager.js'
import { HUD }            from './HUD.js'
import { Minimap }        from './Minimap.js'
import { Input }          from './Input.js'
import { TouchControls }  from './TouchControls.js'
import { MSG, TEAM }      from './Protocol.js'

export class Engine {
  constructor(canvas) {
    this._canvas   = canvas
    this._clock    = new THREE.Clock()
    this._running  = false

    // --- Renderer ---
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(innerWidth, innerHeight)
    this.renderer.shadowMap.enabled  = true
    this.renderer.shadowMap.type     = THREE.PCFSoftShadowMap
    this.renderer.toneMapping        = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
    this.renderer.outputColorSpace   = THREE.SRGBColorSpace

    // --- Scene ---
    this.scene = new THREE.Scene()
    this._setupAtmosphere()

    // --- Camera ---
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 3000)
    this.camCtrl = new CameraController(this.camera)

    // --- Systems ---
    this.world    = new World(this.scene)
    this.player   = new Player(this.scene, this.world)
    this.vehicles = new VehicleManager(this.scene)
    this.combat   = new Combat(this.scene, this.world)
    this.net      = new NetManager()
    this.missions = new MissionManager(this.scene)
    this.hud      = new HUD()
    this.minimap  = new Minimap()
    this.input    = new Input()
    this.touch    = new TouchControls(this.input)

    this.remotePlayers = {}  // id → RemotePlayer
    this._spawnPos     = new THREE.Vector3()
    this._netTimer     = 0

    this._bindNetEvents()
    this._bindWindowEvents()
  }

  // --- Public API ---
  startGame(missionId = 'intro') {
    this._running = true
    this.hud.show()
    this.missions.start(missionId, this.scene)
    this.missions.onComplete(m => {
      this.hud.notify(`Mission complete: ${m.name}`, '#2ecc71')
    })
    // Spawn vehicles near player
    this._spawnVehicles()
    // Lock pointer on click
    this._canvas.addEventListener('click', () => {
      if (!this.input.mouse.locked) this.input.requestLock(this._canvas)
    })
    this._loop()
  }

  async loadWorld(onProgress) {
    return new Promise(resolve => {
      this.world.load(onProgress, () => {
        const sp = this.world.findSpawnY()
        this._spawnPos.set(sp.x, sp.y, sp.z)
        this.player.spawn(this._spawnPos)
        this.camCtrl.snapTo(this._spawnPos.clone().add(new THREE.Vector3(0, 10, 10)))
        resolve()
      })
    })
  }

  // --- Atmosphere ---
  _setupAtmosphere() {
    // Vice City sunset sky — warm orange/pink gradient
    this.scene.background = new THREE.Color(0xf4874b)
    this.scene.fog = new THREE.FogExp2(0xe8956b, 0.0008)

    // Sun (directional)
    const sun = new THREE.DirectionalLight(0xffddaa, 2.2)
    sun.position.set(300, 400, 200)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far  = 2000
    sun.shadow.camera.left   = -500
    sun.shadow.camera.right  =  500
    sun.shadow.camera.top    =  500
    sun.shadow.camera.bottom = -500
    this.scene.add(sun)

    // Warm sky ambient
    this.scene.add(new THREE.AmbientLight(0xff9966, 0.8))

    // Subtle hemisphere (sky/ground bounce)
    this.scene.add(new THREE.HemisphereLight(0xffa060, 0x206040, 0.5))
  }

  // --- Vehicle spawning ---
  _spawnVehicles() {
    const sp = this._spawnPos
    const positions = [
      new THREE.Vector3(sp.x + 10, sp.y, sp.z),
      new THREE.Vector3(sp.x - 10, sp.y, sp.z),
      new THREE.Vector3(sp.x + 20, sp.y, sp.z + 10),
      new THREE.Vector3(sp.x,      sp.y, sp.z - 15),
      new THREE.Vector3(sp.x + 15, sp.y, sp.z + 20),
      new THREE.Vector3(sp.x - 20, sp.y, sp.z + 10),
    ]
    this.vehicles.spawnAll(this.world, positions)
  }

  // --- Network bindings ---
  _bindNetEvents() {
    this.net
      .on('join', (id, team) => {
        if (this.remotePlayers[id]) return
        this.remotePlayers[id] = new RemotePlayer(this.scene, id, team)
        this.hud.notify(`${id.slice(0, 6)} joined`, '#1a9fd8')
      })
      .on('leave', id => {
        this.remotePlayers[id]?.destroy(this.scene)
        delete this.remotePlayers[id]
        this.hud.notify(`${id.slice(0, 6)} left`, '#888')
      })
      .on('shoot', (shooterId, targetId, dmg) => {
        if (targetId === this.net.localId && this.player.alive) {
          this.player.takeDamage(dmg, shooterId)
          if (!this.player.alive) {
            this.hud.notify('You were eliminated!', '#e74c3c')
            if (this.net.isHost) this.net.sendMissionUpdate({ type: 'dead', id: this.net.localId })
          }
          this.hud.notify(`-${dmg} HP`, '#e74c3c')
        }
      })
      .on('hit', (from, dmg) => {
        this.player.takeDamage(dmg, from)
        if (!this.player.alive) {
          this.hud.notify('You were eliminated!', '#e74c3c')
        } else {
          this.hud.notify(`Hit! -${dmg}`, '#e74c3c')
        }
        const killer = from.slice(0, 6)
        if (!this.player.alive) this.hud.pushKill(killer, 'You')
      })
      .on('dead', id => {
        const rp = this.remotePlayers[id]
        if (rp) { rp.alive = false; rp.applyState({ ...rp, hp: 0 }) }
        this.missions.recordKill()
        this.hud.pushKill('?', id.slice(0, 6))
      })
      .on('mission', state => {
        // Host broadcasts mission state to clients
        if (state.type === 'start') this.missions.start(state.missionId, this.scene)
      })
      .on('vehicle', vehicles => {
        for (const vs of vehicles) {
          const v = this.vehicles.byId(vs.id)
          if (v && v.driver !== this.player) {
            v.pos.set(vs.x, vs.y, vs.z)
            v.yaw   = vs.ry
            v.speed = vs.speed
          }
        }
      })
      .on('chat', (id, text) => { this.hud.pushChat(id, text) })
  }

  // --- Window events ---
  _bindWindowEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(innerWidth, innerHeight)
    })

    // E key: enter/exit vehicle
    window.addEventListener('keydown', e => {
      if (e.code !== 'KeyE') return
      if (this.player.inVehicle) {
        this.player.inVehicle.exit(this.player, this.camCtrl)
        this.net.sendExitVehicle()
      } else {
        const v = this.vehicles.nearest(this.player.pos)
        if (v && !v.driver) {
          v.enter(this.player, this.camCtrl)
          this.net.sendEnterVehicle(v.id)
        }
      }
    })

    // F key: fire
    window.addEventListener('keydown', e => {
      if (e.code !== 'KeyF' && e.code !== 'MouseLeft') return
    })

    // Chat (Enter key)
    window.addEventListener('keydown', e => {
      if (e.code === 'Enter') {
        const inp = document.getElementById('chat-input')
        if (!inp) return
        if (document.activeElement === inp) {
          const text = inp.value.trim()
          if (text) { this.net.sendChat(text); inp.value = '' }
          inp.blur()
        } else {
          inp.focus()
        }
      }
    })
  }

  // --- Main loop ---
  _loop() {
    if (!this._running) return
    requestAnimationFrame(() => this._loop())

    const dt = Math.min(this._clock.getDelta(), 0.05) // cap at 50ms

    // Update player (on-foot or driving)
    if (this.player.inVehicle) {
      this.vehicles.update(dt, this.input, this.player)
      this.camCtrl.applyMouseDelta(this.input.mouse.dx, this.input.mouse.dy)
      this.camCtrl.update(dt, this.player.pos, true)
      this.input.flush()
    } else {
      this.player.update(dt, this.input, this.camCtrl)
    }

    // Combat (shoot on mouse click or F key)
    if ((this.input.mouse.lmb || this.input.keys['KeyF']) && !this.player.inVehicle) {
      this.combat.shoot(this.player.pos, this.camCtrl, this.remotePlayers, this.net, this.player)
    }

    // Remote players
    for (const rp of Object.values(this.remotePlayers)) rp.update(dt)

    // Update remote player states from net
    for (const [id, p] of Object.entries(this.net.players)) {
      if (id === this.net.localId || !p.state) continue
      if (!this.remotePlayers[id]) {
        this.remotePlayers[id] = new RemotePlayer(this.scene, id, p.team ?? TEAM.NONE)
      }
      this.remotePlayers[id].applyState(p.state)
    }

    // Missions
    this.missions.update(dt, this.player)

    // HUD
    const nearV = !this.player.inVehicle ? this.vehicles.nearest(this.player.pos) : null
    this.hud.update(this.player, this.missions, nearV)
    this.minimap.update(this.player, this.remotePlayers, this.missions)

    // Network flush
    this.net.flush(dt, this.player.toState(), this.vehicles.vehicles)

    this.renderer.render(this.scene, this.camera)
  }
}
