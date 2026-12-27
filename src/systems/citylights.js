// The city after dark: street lamps with pools of light, lit windows, neon, the lighthouse and the runway lights.
// Windows, signs and pools are drawn by the world shader from data prepared here; sky.lights (0 to 1) is the switch.
import * as THREE from 'three'
import { fetchAsset } from '../core/assets.js'
import { WORLD_FX } from '../world/World.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { applyLayers, bakeLamps, LAMP } from './citylights/data.js'

const WARM = new THREE.Color(1, 0.62, 0.28), COLD = new THREE.Color(0.86, 0.93, 1)
const POSTS = 96
// runway centre lines on the map: x, first z, last z, half width
const RUNWAYS = [[-1326, 520, 1500, 15], [-1228, 520, 1300, 13]]
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0)

export default class CityLights {
  static id = 'citylights'
  static order = 60

  constructor(game) { this.game = game; game.citylights = this; this.lamps = [] }

  async init() {
    const { world, nav, quality, manifest } = this.game, v = '?v=' + (manifest?.v || '')
    const load = (f) => fetchAsset(world.baseUrl + f + v, { as: 'json' })
    const [layers, lamps] = await Promise.allSettled([load('layers.json'), load('lamps.json')])
    if (layers.value) applyLayers(world, layers.value)
    if (!lamps.value) return
    this.beacon = lamps.value.beacon[0] || null
    this.lamps = lamps.value.lamps.map(([t, x, y, z, foot, yaw]) => {
      const type = lamps.value.types[t]
      return { type, x, y, z, foot: foot ?? this._floor(x, y, z, type), yaw }
    })
    WORLD_FX.uNvLamps.value = bakeLamps(nav, this.lamps, quality.name === 'low' ? 4 : 3)
    this.game.water.uniforms.uLamps.value = WORLD_FX.uNvLamps.value
    await this.game.surfaces.lights(this.lamps, LAMP)
    this._build()
    // things (nv-peds): a post that was run down gives no light until it stands again
    this.game.events.on('lampBroken', ({ x, y, z, off }) => this.lamps.forEach((l, i) => {
      if (Math.hypot(l.x - x, l.z - z) > 3.2 || Math.abs(l.y - y) > 2.5) return
      const a = this.glow.geometry.attributes.info
      l.off = off; a.setX(i, off ? 0 : LAMP[l.type][3]); a.needsUpdate = true
    }))
  }

  // ground under a lamp without a post of its own
  _floor(x, y, z, type) {
    const h = this.game.nav.heightAt(x, z)
    return h !== null && h < y - 1.5 ? h : y - (type === 'wall' || type === 'spot' ? 3 : 6)
  }

  // glows and posts stay in the scene for good: the menu shows the city too
  _build() {
    const g = this.game, scene = g.scene
    const extra = []
    for (const [x, z0, z1, w] of RUNWAYS) for (let z = z0; z <= z1; z += 40) for (const s of [-1, 1]) extra.push([x + w * s, (g.nav.heightAt(x + w * s, z) ?? 9) + 0.35, z, 0.42, 2])
    const n = this.lamps.length + extra.length + (this.beacon ? 1 : 0)
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), info = new Float32Array(n * 4)
    const c = new THREE.Color()
    let i = 0
    const put = (x, y, z, size, tint, mode) => {
      pos.set([x, y, z], i * 3)
      c.copy(WARM).lerp(COLD, Math.min(1, tint)).toArray(col, i * 3)
      info.set([size, Math.random(), mode, 0], i * 4)
      i++
    }
    for (const l of this.lamps) {
      const [, , tint, size] = LAMP[l.type]
      put(l.x, l.y - (l.type === 'globe' ? 0 : 0.05), l.z, size, tint, l.type === 'pole' && Math.random() < 0.12 ? 1 : 0)
    }
    for (const [x, y, z, size] of extra) put(x, y, z, size, 0.55, 0)
    if (this.beacon) put(this.beacon.x, this.beacon.y, this.beacon.z, 6, 0.8, 2)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('tone', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('info', new THREE.BufferAttribute(info, 4))
    this.glowU = { uOn: { value: 0 }, uTime: WORLD_FX.uNvTime, uDark: WORLD_FX.uNvDark, uScale: { value: 600 }, uHaze: { value: 0 }, uFar: { value: 500 }, uSpin: { value: 0 }, uReal: { value: 0 } } // uReal: the picture chain makes the glow, so here only the bright lamp itself
    this.glow = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.glowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `
        attribute vec3 tone; attribute vec4 info; uniform float uOn, uTime, uScale, uHaze, uFar, uSpin, uReal; uniform vec4 uDark;
        varying vec3 vC; varying float vCore;
        void main() {
          vec4 mv = viewMatrix * vec4( position, 1.0 );
          float d = length( mv.xyz );
          float on = smoothstep( info.y * 0.8, info.y * 0.8 + 0.2, uOn );
          if ( info.z == 1.0 ) on *= step( 0.3, fract( sin( floor( uTime * 9.0 ) * 12.9 + info.y * 78.0 ) * 43758.5 ) ) * 0.8 + 0.2 * step( 0.4, fract( uTime * 0.13 + info.y ) );
          if ( info.z == 2.0 ) on *= 0.35 + 2.5 * pow( max( dot( normalize( cameraPosition.xz - position.xz ), vec2( cos( uSpin ), sin( uSpin ) ) ), 0.0 ), 60.0 );
          on *= 1.0 - uDark.w * step( distance( position.xz, uDark.xy ), uDark.z * 0.93 );
          // the lighthouse carries through the haze, street lamps fade with the fog
          float far = info.z == 2.0 ? 1900.0 : uFar;
          on *= 1.0 - smoothstep( far * 0.55, far, d );
          // pulled towards the eye so the lamp head does not cut the glow in half
          mv.xyz *= 1.0 - min( 0.5, 0.7 / d );
          float size = info.x * ( 1.5 + uHaze * 2.4 );
          vC = tone * on * ( 1.0 - 0.35 * uHaze );
          gl_PointSize = on < 0.01 ? 0.0 : clamp( size * uScale / d, 7.0, 420.0 );
          vCore = clamp( size * uScale / d / 14.0, 0.5, 1.0 );
          gl_Position = on < 0.01 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uReal;
        varying vec3 vC; varying float vCore;
        void main() {
          float r = length( gl_PointCoord - 0.5 ) * 2.0;
          if ( r > 1.0 ) discard;
          float halo = pow( 1.0 - r, 2.6 ) * mix( 0.5, 0.2, uReal ), core = smoothstep( 0.24, 0.05, r );
          gl_FragColor = vec4( vC * halo + ( vC * 0.6 + 0.4 ) * core * mix( 1.7, 3.6, uReal ) * vCore * step( 0.01, vC.r ), 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.glow.frustumCulled = false
    this.glow.renderOrder = 7
    scene.add(this.glow)

    // posts for the kerbs the map left dark
    const tube = (r0, r1, h, x, y, z, rx = 0) => { const t = new THREE.CylinderGeometry(r0, r1, h, 6, 1, false); if (rx) t.rotateX(rx); return t.translate(x, y, z) }
    const head = new THREE.BoxGeometry(0.34, 0.14, 0.8).translate(0, 7.1, 0)
    const parts = [tube(0.07, 0.11, 7, 0, 3.5, -1.7), tube(0.17, 0.2, 0.6, 0, 0.3, -1.7), tube(0.045, 0.055, 1.75, 0, 7.12, -0.9, Math.PI / 2 - 0.09), head]
    const post = mergeGeometries(parts)
    parts.forEach(p => p.dispose())
    this.postList = this.lamps.filter(l => l.type === 'post')
    this.posts = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: 0x59605f }), POSTS)
    this.posts.count = 0
    this.posts.frustumCulled = false
    this.posts.castShadow = g.quality.shadows > 0
    g.renderer.instances.add(scene, this.posts, { far: 400, reach: 60 })
    this._postAt = new THREE.Vector3(1e9, 0, 0)

    if (this.beacon) {
      // two opposite beams, soft at the edges (a NaN here would spread over the whole picture through the bloom) and gone after a few hundred metres
      const beam = new THREE.CylinderGeometry(1.2, 26, 420, 20, 1, true).rotateZ(Math.PI / 2).translate(210, 0, 0)
      const both = mergeGeometries([beam, beam.clone().rotateY(Math.PI)])
      this.beam = new THREE.Mesh(both, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uOn: { value: 0 } },
        vertexShader: 'varying float vX, vE; void main() { vX = abs( position.x ) / 420.0; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vec3 n = normalize( normalMatrix * normal ); vE = abs( dot( n, normalize( mv.xyz ) ) ); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `uniform float uOn; varying float vX, vE;
          void main() { gl_FragColor = vec4( vec3( 1.0, 0.95, 0.82 ) * uOn * pow( max( 1.0 - vX, 0.0 ), 2.0 ) * pow( clamp( vE, 0.0, 1.0 ), 2.2 ) * 0.3, 1.0 );
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }))
      this.beam.position.set(this.beacon.x, this.beacon.y, this.beacon.z)
      this.beam.rotation.order = 'YXZ'
      this.beam.frustumCulled = false
      this.beam.renderOrder = 7
      this.beam.visible = false
      scene.add(this.beam)
    }

    // the glow must follow the clock in the menu as well, where update() does not run
    this.glow.onBeforeRender = () => this._uniforms()
  }

  _uniforms() {
    const g = this.game, u = this.glowU, w = g.sky.wx, cam = g.camera
    u.uOn.value = g.sky.lights
    u.uReal.value = g.renderer.effects.has('bloom') ? Math.min(1, g.renderer.post.glow) : 0
    u.uScale.value = g.renderer.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))
    u.uHaze.value = Math.min(1, w.mist + w.rain * 0.45)
    u.uFar.value = g.scene.fog.far * 1.15
    u.uSpin.value = -g.sky.time * 0.55
  }

  start() {
    // real lights only where there is power to spare; the pools on the ground come from the baked map everywhere
    this.real = []
    if (this.game.quality.name === 'high') for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa860, 0, 17, 1.7)
      this.game.scene.add(l)
      this.real.push({ light: l, lamp: null, k: 0 })
    }
    this._pickT = 0
    this._near = []
  }

  stop() {
    for (const r of this.real || []) { this.game.scene.remove(r.light); r.light.dispose() }
    this.real = []
    this.game.lamp.color.setHex(0xffc890)
  }

  // how much lamplight falls on a spot, 0 to about 1
  lightAt(x, z) {
    let s = 0
    for (const l of this._near || []) { const [r, p] = LAMP[l.type], q = ((l.x - x) ** 2 + (l.z - z) ** 2) / (r * r); if (q < 1) s += p * (1 - q) ** 2 }
    return Math.min(1, s)
  }

  update(dt) {
    if (!this.glow) return
    const g = this.game, f = g._focus, on = g.sky.lights
    this._pickT -= dt
    if (this._pickT <= 0) {
      this._pickT = 0.5
      const near = this._near
      near.length = 0
      for (const l of this.lamps) if (Math.abs(l.x - f.x) < 45 && Math.abs(l.z - f.z) < 45 && Math.abs(l.foot - f.y) < 7) near.push(l)
      if (this.real.length && near.length) {
        near.sort((a, b) => (a.x - f.x) ** 2 + (a.z - f.z) ** 2 - (b.x - f.x) ** 2 - (b.z - f.z) ** 2)
        const best = near.slice(0, this.real.length)
        for (const r of this.real) if (r.k <= 0.01 || !r.lamp) { const l = best.find(b => !this.real.some(o => o.lamp === b)); if (l) { r.lamp = l; r.k = 0; r.light.position.set(l.x, l.y - 0.4, l.z); r.light.color.copy(WARM).lerp(COLD, LAMP[l.type][2]) } }
        for (const r of this.real) r.keep = best.includes(r.lamp)
      }
      if (this._postAt.distanceToSquared(f) > 35 * 35) this._placePosts(f)
    }
    for (const r of this.real) {
      r.k = THREE.MathUtils.clamp(r.k + (r.keep ? dt : -dt) * 2, 0, 1)
      r.light.intensity = r.lamp ? r.k * on * 30 * LAMP[r.lamp.type][1] : 0
    }
    // the soft light that follows the player stands in for the lamps nearby: dim in dark alleys
    const want = 0.16 + 0.5 * this.lightAt(f.x, f.z)
    this._soft = (this._soft ?? want) + (want - (this._soft ?? want)) * Math.min(1, dt * 3)
    g.lamp.color.setRGB(1, 0.58, 0.28).multiplyScalar(this._soft)

    if (this.beam) {
      this.beam.visible = on > 0.05 && Math.hypot(this.beacon.x - f.x, this.beacon.z - f.z) < 1500
      this.beam.rotation.y = g.sky.time * 0.55
      this.beam.material.uniforms.uOn.value = on * (0.55 + 0.9 * Math.min(1, g.sky.wx.mist + g.sky.wx.rain * 0.4)) * (1 - 0.4 * g.sky.wx.mist)
    }
  }

  _placePosts(f) {
    this._postAt.copy(f)
    const reach = Math.min(300, this.game.world.loadRadius) ** 2
    let n = 0
    for (const l of this.postList) {
      if (n >= POSTS) break
      if ((l.x - f.x) ** 2 + (l.z - f.z) ** 2 > reach) continue
      this.posts.setMatrixAt(n++, _m.compose(_p.set(l.x, l.foot, l.z), _q.setFromAxisAngle(_up, l.yaw), _s))
    }
    this.posts.count = n
    this.posts.instanceMatrix.needsUpdate = true
  }
}
