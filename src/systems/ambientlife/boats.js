// Pleasure boats in the bays, sails off the beach and a ship on the horizon. Where a boat is follows from the
// game clock alone, so every player sees the same traffic without a single message.
import * as THREE from 'three'
import { build, box, cyl, hull, farMaterial } from './shared.js'

const WHITE = 0xf2f1ea, GLASS = 0x18303c, LAMP = 0xffd9a0, RED = 0xff2a1a, GREEN = 0x28ff70

const MODELS = {
  // low, fast and pink, as the decade asked for
  speed: () => build([
    [hull([[-4.4, 1.15, -0.3, 0.75, 0.8], [0, 1.25, -0.3, 0.85, 0.8], [3, 0.8, -0.1, 0.95, 0.35], [5.2, 0.05, 0.55, 1.05, 0.03]]), WHITE],
    [hull([[-4.42, 1.18, 0.28, 0.5, 1.17], [0, 1.28, 0.36, 0.6, 1.26], [3, 0.83, 0.5, 0.72, 0.8], [5.22, 0.06, 0.8, 0.95, 0.05]]), 0xff4f9a],
    [box(1.7, 0.4, 0.08), GLASS, 0, 0, 1.05, 0.7, -0.6], [box(1.5, 0.35, 1.8), 0xd8c7a0, 0, 0, 0.8, -1.6],
    [box(0.36, 0.7, 0.3), 0x2b2a2a, 0, 0, 1.1, -0.5], [box(0.2, 0.16, 0.2), RED, 6, -0.6, 1.1, 2.6], [box(0.2, 0.16, 0.2), GREEN, 6, 0.6, 1.1, 2.6], [box(0.2, 0.2, 0.2), 0xffffff, 6, 0, 1.5, -3.8],
  ]),
  yacht: () => build([
    [hull([[-9, 2.3, -0.5, 1.8, 1.9], [0, 2.6, -0.5, 2, 2], [6, 1.8, -0.2, 2.5, 0.9], [10.5, 0.08, 1.2, 3, 0.05]]), WHITE],
    [hull([[-9.02, 2.33, 0.5, 0.8, 2.3], [0, 2.63, 0.6, 0.9, 2.55], [6, 1.83, 0.9, 1.25, 1.6], [10.52, 0.09, 1.9, 2.2, 0.06]]), 0x1c4f86],
    [hull([[-5.5, 1.8, 1.8, 3.7, 1.95], [2, 1.8, 1.9, 3.8, 1.95], [4.4, 1.2, 2.1, 2.5, 1.5]]), WHITE],
    [hull([[-5, 1.86, 2.5, 3.2, 1.96], [2, 1.86, 2.5, 3.3, 1.96], [3.5, 1.5, 2.6, 2.95, 1.7]]), LAMP, 1.1],
    [box(3, 0.12, 4), WHITE, 0, 0, 4.7, -2.4], [box(0.1, 1, 0.1), WHITE, 0, 1.3, 4.2, -4.2], [box(0.1, 1, 0.1), WHITE, 0, -1.3, 4.2, -4.2], [box(0.1, 1, 0.1), WHITE, 0, 1.3, 4.2, -0.6], [box(0.1, 1, 0.1), WHITE, 0, -1.3, 4.2, -0.6],
    [box(0.3, 0.3, 0.3), 0xffffff, 6, 0, 5, -2.4], [box(0.2, 0.2, 0.2), RED, 3, -1.9, 2.7, 5.4], [box(0.2, 0.2, 0.2), GREEN, 3, 1.9, 2.7, 5.4],
  ]),
  sail: () => {
    const sail = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.map(() => 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pts.length / 3 * 2).fill(0), 2)); return g }
    return build([
      [hull([[-4.2, 1, -0.4, 0.8, 0.5], [0, 1.35, -0.5, 0.75, 0.6], [3, 0.8, -0.2, 0.95, 0.2], [4.8, 0.04, 0.5, 1.1, 0.02]]), 0x2c5c8c],
      [box(1.4, 0.5, 2.4), WHITE, 0, 0, 0.95, 0.4], [cyl(0.05, 0.07, 11, 5), 0xd6d2c4, 0, 0, 6, 0.9], [box(0.09, 0.09, 4.4), 0xd6d2c4, 0, 0.3, 1.8, -1.3],
      [sail([0, 11, 0.8, 0, 2, 0.8, 0.75, 1.95, -3.4, 0, 11, 0.8, 0.75, 1.95, -3.4, 0.55, 5.4, -1.5]), 0xf7f3e6, 0.12],
      [sail([0, 9.6, 1, 0, 1.3, 4.6, 0.6, 1.6, 1.3]), 0xff8f5c, 0.12], [box(0.28, 0.28, 0.28), 0xffffff, 6, 0, 11.6, 0.9],
    ])
  },
  ship: () => {
    const p = [
      [hull([[-62, 9, -2, 9, 7], [-40, 11, -3, 8, 10], [40, 11, -3, 8, 10], [58, 6, -2, 9.5, 3], [68, 0.3, 3, 11, 0.2]]), 0x23303c],
      [hull([[-62.2, 9.05, 8, 9.2, 9], [-40, 11.1, 7, 8.3, 11], [40, 11.1, 7, 8.3, 11], [58, 6.1, 8.4, 9.8, 6], [68.2, 0.35, 10, 11.3, 0.3]]), WHITE],
      [box(17, 11, 12), WHITE, 0, 0, 14, -49], [box(20, 3, 7), WHITE, 0, 0, 21, -48], [cyl(2, 2.4, 8), 0xe0582a, 0, 0, 24, -54], [box(0.5, 9, 0.5), WHITE, 0, 0, 27, -47],
      [box(20.2, 1.1, 7.2), LAMP, 1.4, 0, 21.4, -48], [box(0.9, 0.9, 0.9), 0xffffff, 4, 0, 32, -47], [box(0.9, 0.9, 0.9), 0xffffff, 4, 0, 20, 60],
    ]
    for (let r = 0; r < 3; r++) p.push([box(17.1, 0.7, 12.1), LAMP, 1, 0, 10.8 + r * 2.8, -49])
    const cols = [0xb5432e, 0x2c6f8f, 0xd6a236, 0x5a7a46, 0xc9c5ba, 0x8f3b5a]
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) p.push([box(6.4, 2.6 * (1 + ((i * 7 + j * 5) % 3)), 13), cols[(i * 5 + j * 3) % 6], 0, (j - 1) * 6.7, 8.2 + 1.3 * (1 + ((i * 7 + j * 5) % 3)), -31 + i * 14.5])
    return build(p)
  },
}

// closed loops in metres (x, z); tested against the city map when they were drawn
const ROUTES = [
  { kind: 'speed', speed: 14, n: 3, pts: [[-200, -520], [-60, -640], [60, -560], [70, -420], [-20, -340], [-180, -380]] },
  { kind: 'yacht', speed: 5, n: 2, pts: [[-240, -150], [20, -180], [250, -190], [260, -80], [60, -40], [-200, -60]] },
  { kind: 'yacht', speed: 5.5, n: 2, pts: [[-250, 800], [-60, 790], [40, 850], [-30, 960], [-60, 1180], [-100, 1330], [-150, 1200], [-190, 960]] },
  { kind: 'speed', speed: 17, n: 2, pts: [[-120, 1440], [100, 1500], [420, 1540], [640, 1640], [500, 1780], [100, 1760], [-160, 1600]] },
  { kind: 'sail', speed: 3.2, n: 4, pts: [[1450, -900], [1470, -300], [1430, 200], [1350, 620], [1320, 860], [1390, 900], [1480, 660], [1570, 200], [1600, -400], [1560, -920]] },
  { kind: 'speed', speed: 16, n: 2, pts: [[1430, -1100], [1450, -500], [1420, 100], [1330, 660], [1300, 880], [1420, 930], [1540, 700], [1640, -200], [1580, -1100]] },
  { kind: 'ship', speed: 7, n: 1, pts: [[1950, -2300], [1900, -600], [1850, 900], [1700, 2100], [600, 2350], [-900, 2300], [-1000, 2600], [900, 2800], [2300, 2300], [2500, 0], [2400, -2200]] },
]
export const BOAT_ROUTES = ROUTES
const RATE = 60 // seconds of real time in an hour of game time
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _t = new THREE.Vector3()

export class Boats {
  constructor(game) {
    this.game = game
    const low = game.quality.name === 'low'
    this.mat = farMaterial()
    this.group = new THREE.Group()
    this.list = []
    for (const kind of Object.keys(MODELS)) {
      let n = 0
      for (const r of ROUTES) if (r.kind === kind) n += low ? Math.ceil(r.n / 2) : r.n
      const mesh = new THREE.InstancedMesh(MODELS[kind](), this.mat, n)
      mesh.frustumCulled = false
      mesh.count = 0
      this.group.add(mesh)
      this[kind] = { mesh, wake: { speed: 1, yacht: 1.5, sail: 0.7, ship: 7 }[kind] }
    }
    for (const r of ROUTES) {
      const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
      curve.arcLengthDivisions = 400
      const pts = curve.getSpacedPoints(256), len = curve.getLength()
      // a whole number of laps a day, or the boats would jump at midnight
      const laps = Math.max(1, Math.round((r.speed * 24 * RATE) / len)), n = low ? Math.ceil(r.n / 2) : r.n
      for (let i = 0; i < n; i++) this.list.push({ kind: r.kind, pts, laps, speed: (laps * len) / (24 * RATE), off: (i + 0.37 * ROUTES.indexOf(r)) / n, seed: i * 1.7 + ROUTES.indexOf(r) })
    }
    // wakes: a fan of foam behind the stern
    const w = new THREE.PlaneGeometry(1, 1, 1, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.5)
    this.wakeU = { uNoise: { value: game.sky.noise }, uTime: { value: 0 }, uTone: { value: new THREE.Color() }, uFade: { value: 700 } }
    this.wakes = new THREE.InstancedMesh(w, new THREE.ShaderMaterial({
      uniforms: this.wakeU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `varying vec2 vU; varying vec3 vW; varying float vD;
        void main() { float a = -position.z; vU = vec2( position.x * 2.0, a ); vec4 w = modelMatrix * instanceMatrix * vec4( position.x * ( 0.35 + a * 1.1 ), 0.0, position.z, 1.0 ); vW = w.xyz; vec4 mv = viewMatrix * w; vD = length( mv.xyz ); gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0002 * gl_Position.w; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uFade; uniform vec3 uTone; varying vec2 vU; varying vec3 vW; varying float vD;
        void main() { float n = texture2D( uNoise, vW.xz * 0.11 + uTime * 0.01 ).r * 0.6 + texture2D( uNoise, vW.xz * 0.33 ).g * 0.5;
          float x = abs( vU.x ), edge = smoothstep( 0.55, 0.85, x ) * smoothstep( 1.0, 0.88, x ), mid = smoothstep( 0.5, 0.0, x ) * ( 1.0 - vU.y ) * 1.2;
          float a = max( edge * ( 1.0 - vU.y ), mid ) * smoothstep( 0.25, 0.7, n + ( 1.0 - vU.y ) * 0.35 ) * smoothstep( 1.0, 0.7, vU.y );
          gl_FragColor = vec4( uTone, a * 0.8 * ( 1.0 - smoothstep( uFade * 0.4, uFade, vD ) ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), this.list.length)
    this.wakes.frustumCulled = false
    this.wakes.renderOrder = 1
    this.group.add(this.wakes)
    game.scene.add(this.group)
  }

  update() {
    const g = this.game, hour = g.sky.hour, eye = g.camera.position, reach = g.sky.fogFar * 3.4 * g.sky.wx.vis, blow = g.sky.wx.wind.length(), time = g.sky.time
    for (const k in MODELS) this[k].mesh.count = 0
    let w = 0
    for (const b of this.list) {
      const f = ((((hour / 24) * b.laps + b.off) % 1) + 1) % 1 * 256, i = Math.floor(f)
      _p.lerpVectors(b.pts[i], b.pts[i + 1], f - i)
      const far = b.kind === 'ship' ? 2300 : reach
      const d2 = (_p.x - eye.x) ** 2 + (_p.z - eye.z) ** 2
      if (d2 > far * far) continue
      const j = (i + 3) % 256
      _t.subVectors(b.pts[j + 1], b.pts[j]).lerp(_s.subVectors(b.pts[i + 1], b.pts[i]), 0.5)
      const yaw = Math.atan2(_t.x, _t.z), set = this[b.kind], ship = b.kind === 'ship', sea = (0.05 + blow * 0.02) * (ship ? 0.25 : 1)
      const s = time * 1.1 + b.seed
      _p.y = Math.sin(s) * sea * 1.4
      _e.set((b.kind === 'speed' ? -0.07 : 0) + Math.sin(s * 1.3 + 1) * sea * 0.35, yaw, Math.sin(s * 0.8) * sea * 0.6 + (b.kind === 'sail' ? 0.05 + blow * 0.012 : 0))
      set.mesh.setMatrixAt(set.mesh.count++, _m.compose(_p, _q.setFromEuler(_e), _s.setScalar(1)))
      // the ship is too far away for its wake to be worth drawing
      if (ship) continue
      _p.y = 0.03
      _e.set(0, yaw, 0)
      this.wakes.setMatrixAt(w++, _m.compose(_p, _q.setFromEuler(_e), _s.set(set.wake * (2 + b.speed * 0.35), 1, 5 + b.speed * 2.6)))
    }
    for (const k in MODELS) this[k].mesh.instanceMatrix.needsUpdate = true
    this.wakes.count = w
    this.wakes.instanceMatrix.needsUpdate = true
    this.wakeU.uTime.value = time
    this.wakeU.uFade.value = g.scene.fog.far * 1.1
    this.wakeU.uTone.value.copy(g.sky.horizon).multiplyScalar(0.55).addScalar(0.4 * (1 - 0.92 * g.sky.night))
  }

  dispose() {
    this.game.scene.remove(this.group)
    this.group.traverse(o => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose() } })
    this.mat.dispose()
    this.wakes.material.dispose()
  }
}
