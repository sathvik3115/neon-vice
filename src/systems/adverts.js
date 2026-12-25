// Adverts all over the city: the boards on the roofs, new ones on posts beside the main roads, bus shelters, and digital
// screens at busy crossings that change by themselves. All pictures share one sheet (adverts/sheet.js) and all faces
// are one mesh, so the whole city costs one draw call plus the posts in view.
// game.adverts: refresh(), sites. What hangs there follows game.seasons.adverts and game.story.done.
import * as THREE from 'three'
import { getLang } from '../ui/i18n.js'
import { fetchAsset } from '../core/assets.js'
import { WORLD_FX } from '../world/World.js'
import { Build } from './streetlife/build.js'
import './adverts/strings.js'
import { SHAPES, Sheet, cells } from './adverts/sheet.js'

const POST = { w: 10, h: 4.42, y: 6.6 }, SCREEN = { w: 4, h: 1.77, y: 3.55 }
const STOPS = 26          // bus shelters that can be near at once
const TURN = 7            // seconds between two pictures on a screen
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0)

export default class Adverts {
  static id = 'adverts'
  static order = 63

  constructor(game) { this.game = game; game.adverts = this; this.on = false; this.data = null; this.sites = [] }

  async init() {
    const g = this.game
    this.data = await fetchAsset(g.world.baseUrl + 'boards.json?v=' + (g.manifest?.v || ''), { as: 'json' })
    await Promise.allSettled(['400 40px Yellowtail', '700 40px Rajdhani'].map((f) => document.fonts.load(f)))
    if (this.wanted) this.start()   // a match that began before the list was here
  }

  start() {
    this.stop()
    this.wanted = true
    if (!this.data) return
    const g = this.game, low = g.quality.name === 'low'
    this.on = true; this.t = 0; this.stops = -1; this.key = ''
    this.sheet = new Sheet(low, g.renderer.three.capabilities.getMaxAnisotropy())
    this.sites = []
    const D = this.data, flip = (w, h) => (w / h > 2.8 ? 0 : 1)
    D.boards.forEach(([x, y, z, yaw, w, h], i) => { const s = flip(w, h); this.sites.push({ x, y, z, yaw, w, h, s, i: (i * 5 + 2) % cells(s), roof: true }) })
    D.posts.forEach(([x, y, z, yaw], i) => { for (const back of [0, 1]) this.sites.push({ ...off(x, y + POST.y, z, yaw + back * Math.PI, 0.2), w: POST.w, h: POST.h, s: 1, i: (i * 5 + back * 7) % 12, post: i }) })
    D.screens.forEach(([x, y, z, yaw], i) => { for (const back of [0, 1]) this.sites.push({ ...off(x, y + SCREEN.y, z, yaw + back * Math.PI, 0.19), w: SCREEN.w, h: SCREEN.h, s: 1, i: 0, live: 1 + (i * 3 + back * 5) % 12, screen: i }) })
    this._faces()
    this._stands()
    this._plan()
    while (!this.sheet.work(50));
  }

  stop() {
    this.wanted = false
    if (!this.on) return
    this.on = false
    const g = this.game
    g.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.sheet.dispose()
    for (const m of this.stands) { g.renderer.instances.remove(m); m.geometry.dispose(); m.dispose() }
    this.standMat.dispose()
    for (const c of this.solid) { g.world.removeCollider(c); c.geometry.dispose() }
    this.stands = this.solid = null; this.sites = []
  }

  // ---- the pictures ----
  _faces() {
    const g = this.game, max = this.sites.length + STOPS * 2, geo = this.geo = new THREE.BufferGeometry()
    this.pos = new Float32Array(max * 12); this.nrm = new Float32Array(max * 12); this.uv = new Float32Array(max * 8); this.cell = new Float32Array(max * 12)
    const ind = new Uint16Array(max * 6)
    for (let i = 0; i < max; i++) ind.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6)
    geo.setIndex(new THREE.BufferAttribute(ind, 1))
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); geo.setAttribute('cell', new THREE.BufferAttribute(this.cell, 3))
    this.sites.forEach((s, i) => this._face(i, s))
    geo.setDrawRange(0, this.sites.length * 6)
    const mat = new THREE.MeshLambertMaterial({ map: this.sheet.map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 })
    const S = SHAPES.map((o) => `vec4( ${(o.w / 2048).toFixed(6)}, ${(o.h / 2048).toFixed(6)}, ${(o.y / 2048).toFixed(6)}, ${o.n}.0 )`)
    this.far = { value: 300 }
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uNvTime: WORLD_FX.uNvTime, uNvNight: WORLD_FX.uNvNight, uNvDark: WORLD_FX.uNvDark, uFar: this.far })
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 cell; uniform float uNvTime, uFar; uniform vec4 uNvDark;
        varying vec2 vAt; varying float vPower; flat varying vec4 vA, vB; flat varying float vLive;
        vec4 place( float s, float i ) {
          vec4 f = s < 0.5 ? ${S[0]} : s < 1.5 ? ${S[1]} : ${S[2]};
          return vec4( mod( i, f.w ) * f.x, 1.0 - f.z - ( floor( i / f.w ) + 1.0 ) * f.y, f.x, f.y );
        }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = uv; vLive = cell.z;
        float beat = floor( uNvTime / ${TURN}.0 + cell.z * 0.37 );
        vA = place( cell.x, cell.z > 0.0 ? mod( beat * 5.0 + cell.z, 12.0 ) : cell.y );
        vB = place( cell.x, mod( beat * 5.0 + cell.z + 5.0, 12.0 ) );
        vPower = 1.0 - uNvDark.w * smoothstep( uNvDark.z, uNvDark.z * 0.86, distance( position.xz, uNvDark.xy ) );
        // the roofs they stand on are not there either beyond this distance
        if ( distance( cameraPosition.xz, position.xz ) > uFar ) transformed.y = -900.0;`)
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uNvTime, uNvNight;
        varying vec2 vAt; varying float vPower; flat varying vec4 vA, vB; flat varying float vLive;`)
        .replace('#include <map_fragment>', `
        vec2 q = clamp( vAt, 0.006, 0.994 ), dx = dFdx( vAt ), dy = dFdy( vAt );
        vec4 pic = textureGrad( map, vA.xy + q * vA.zw, dx * vA.zw, dy * vA.zw );
        float glow = 0.05 + uNvNight * vPower * ( 0.5 + 0.5 * smoothstep( 1.1, -0.1, vAt.y ) );
        if ( vLive > 0.0 ) {
          // the next picture wipes in, block by block
          float f = fract( uNvTime / ${TURN}.0 + vLive * 0.37 ), wipe = smoothstep( 0.9, 1.0, f ) * 1.35, h = fract( sin( dot( floor( vAt * vec2( 16.0, 7.0 ) ), vec2( 12.9, 78.2 ) ) ) * 43758.5 );
          pic = mix( pic, textureGrad( map, vB.xy + q * vB.zw, dx * vB.zw, dy * vB.zw ), step( vAt.x + h * 0.3, wipe ) * step( 0.9, f ) );
          vec2 led = abs( fract( vAt * vec2( 160.0, 70.8 ) ) - 0.5 );
          float close = smoothstep( 0.0024, 0.0013, length( dx ) );
          pic.rgb *= mix( 1.0, 1.45 * smoothstep( 0.52, 0.3, max( led.x, led.y ) ), close * 0.8 );
          // a band of light that runs across now and then
          pic.rgb += 0.35 * exp( -pow( ( vAt.x + vAt.y * 0.3 - fract( uNvTime * 0.21 + vLive * 0.13 ) * 2.2 + 0.4 ) * 9.0, 2.0 ) );
          glow = mix( 0.75, 1.15, uNvNight ) * vPower;
          diffuseColor.rgb *= pic.rgb * 0.25;
        } else diffuseColor.rgb *= pic.rgb;
        totalEmissiveRadiance += pic.rgb * glow;`)
    }
    mat.customProgramCacheKey = () => 'nv-adverts'
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.name = 'adverts'
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    g.scene.add(this.mesh)
  }

  _face(i, { x, y, z, yaw, w, h, s, i: n, live = 0 }) {
    const c = Math.cos(yaw) * w / 2, k = Math.sin(yaw) * w / 2, H = h / 2
    this.pos.set([x - c, y - H, z + k, x + c, y - H, z - k, x + c, y + H, z - k, x - c, y + H, z + k], i * 12)
    for (let v = 0; v < 4; v++) { this.nrm.set([Math.sin(yaw), 0, Math.cos(yaw)], i * 12 + v * 3); this.cell.set([s, n, live], i * 12 + v * 3) }
    this.uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8)
  }

  // the panels in the bus shelters near the player: one inside, one on the back
  _shelters() {
    const S = this.game.streetlife
    if (!S || this.stops === S.version) return
    this.stops = S.version
    let n = this.sites.length
    const first = n
    for (const c of S.chunks.values()) if (c.state === 2) for (const it of c.items) {
      if (it.type !== 'busstop' || it.off || n >= first + STOPS * 2) continue
      const s = Math.sin(it.yaw), k = Math.cos(it.yaw), pick = Math.abs(Math.round(it.x * 7 + it.z * 3))
      for (const back of [0, 1]) {
        const lz = back ? -0.65 : -0.545
        this._face(n++, { x: it.x + 1.1 * k + lz * s, y: it.y + 1.45, z: it.z - 1.1 * s + lz * k, yaw: it.yaw + back * Math.PI, w: 0.97, h: 1.38, s: 2, i: (pick + back * 9) % cells(2) })
      }
    }
    for (const a of ['position', 'normal', 'uv', 'cell']) { const b = this.geo.attributes[a]; b.clearUpdateRanges(); b.addUpdateRange(first * 4 * b.itemSize, (n - first) * 4 * b.itemSize); b.needsUpdate = n > first }
    this.geo.setDrawRange(0, n * 6)
    this.shelters = (n - first) / 2
  }

  // ---- posts and cabinets ----
  _stands() {
    const g = this.game, D = this.data
    this.standMat = new THREE.MeshLambertMaterial({ vertexColors: true })
    const P = new Build(), S = new Build(), STEEL = 0x59605f, H = POST.h / 2
    for (const x of [-3.2, 3.2]) P.box(0.32, POST.y + H, 0.26, STEEL, x, (POST.y + H) / 2 - 0.4, 0).box(0.7, 0.5, 0.7, 0x9a9a94, x, 0.05, 0)
    P.box(POST.w + 0.3, POST.h + 0.3, 0.36, 0x2c3034, 0, POST.y, 0)
    for (const s of [-1, 1]) { P.box(POST.w, 0.06, 0.5, STEEL, 0, POST.y - H - 0.3, s * 0.5); for (const x of [-3.4, 0, 3.4]) P.box(0.05, 0.05, 0.9, STEEL, x, POST.y - H - 0.24, s * 0.6).box(0.5, 0.16, 0.22, 0xe8e4d4, x, POST.y - H - 0.16, s * 1.05) }
    for (const x of [-1, 1]) S.box(0.16, SCREEN.y, 0.16, 0x23262d, x * 1.2, SCREEN.y / 2 - 0.2, 0)
    S.box(SCREEN.w + 0.24, SCREEN.h + 0.24, 0.34, 0x16181d, 0, SCREEN.y, 0).box(SCREEN.w + 0.3, 0.08, 0.44, 0xff4f9a, 0, SCREEN.y + SCREEN.h / 2 + 0.15, 0).box(3, 0.24, 0.5, 0x6f757a, 0, 0.1, 0)
    this.stands = []; this.solid = []
    for (const [name, b, l] of [['posts', P, D.posts], ['screens', S, D.screens]]) {
      const m = new THREE.InstancedMesh(b.done(), this.standMat, l.length)
      m.name = 'advert-' + name
      l.forEach(([x, y, z, yaw], i) => {
        m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s))
        const legs = name === 'posts' ? [[-3.2, 0.7], [3.2, 0.7]] : [[0, 3]]
        for (const [lx, w] of legs) { const box = new THREE.BoxGeometry(w, 4, 0.6); box.translate(lx, 2, 0); box.applyMatrix4(_m); this.solid.push(g.world.addCollider(box)) }
      })
      m.castShadow = g.quality.shadows > 0
      g.renderer.instances.add(g.scene, m, { far: Math.min(320, g.world.loadRadius) })
      this.stands.push(m)
    }
  }

  // ---- what hangs there today ----
  _plan() {
    const g = this.game, done = g.story?.done || {}, guests = g.seasons?.adverts || [], swap = {}
    if (done.starfish) swap.vane = 'tolet'
    if (done.closing) swap.club = 'clubnew'
    const key = getLang() + guests.join() + Object.keys(swap).join()
    if (key === this.key) return
    this.key = key
    this.sheet.plan(guests, swap, getLang())
  }
  refresh() { this.key = ''; this._plan() }

  update(dt) {
    if (!this.on) return
    const g = this.game
    this.far.value = g.world.loadRadius
    if (this.sheet.todo.length) { if (g.room('adverts')) this.sheet.work(1.5) } else if ((this.t -= dt) <= 0) { this.t = 1; this._plan(); this._shelters() }
  }
}

function off(x, y, z, yaw, d) { return { x: x + Math.sin(yaw) * d, y, z: z + Math.cos(yaw) * d, yaw } }
