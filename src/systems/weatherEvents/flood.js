// A low street under water. The surface is a sheet laid over the real ground: it shows only where the ground is lower
// than the water, so kerbs and slopes shape the edge by themselves.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'
import { Happening, R, flat, smooth } from './base.js'

const RAD = 34, STEP = 2, DEEP = 0.24, RISE = 26, FALL = 40
const _h = {}, _p = new THREE.Vector3()
let material = null

function look() {
  if (material) return material
  material = new THREE.MeshPhongMaterial({ color: 0x5a5a4e, specular: 0x9fb0c0, shininess: 70, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  material.onBeforeCompile = (s) => {
    s.uniforms.uNvTime = WORLD_FX.uNvTime
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 bed; varying vec3 vPool;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = vec3( ( modelMatrix * vec4( position, 1.0 ) ).xz, 0.0 ); vPool.z = ( modelMatrix[3].y - bed.x ) * bed.y - ( 1.0 - bed.y ) * 0.3;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNvTime; varying vec3 vPool;')
      .replace('#include <normal_fragment_maps>', `
        vec2 q = vPool.xy; float w = uNvTime;
        vec3 tilt = vec3( sin( q.x * 2.1 + w * 1.3 ) + sin( q.y * 3.7 - w * 1.9 + q.x ), 0.0, sin( q.y * 2.4 + w * 1.1 ) + sin( q.x * 4.1 + w * 2.2 - q.y ) ) * 0.035;
        // rings of falling drops
        for ( int i = 0; i < 2; i ++ ) { vec2 g = q * ( 0.9 + float( i ) * 0.5 ) + float( i ) * 7.3, c = floor( g ); float r = fract( sin( dot( c, vec2( 41.3, 289.1 ) ) ) * 43758.5 ), a = fract( w * 0.9 + r ); vec2 d = fract( g ) - 0.3 - 0.4 * vec2( r, fract( r * 57.0 ) ); float l = length( d ); tilt.xz += d / max( l, 0.02 ) * sin( ( l - a * 0.5 ) * 60.0 ) * smoothstep( 0.06, 0.0, abs( l - a * 0.5 ) ) * ( 1.0 - a ) * 0.35; }
        normal = normalize( normal + ( viewMatrix * vec4( tilt, 0.0 ) ).xyz );`)
      .replace('#include <opaque_fragment>', `
        float deep = smoothstep( 0.0, 0.1, vPool.z );
        // looking along it one sees the sky, looking down one sees the street
        float skim = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 );
        outgoingLight = mix( outgoingLight, fogColor * 0.72 + 0.02, 0.2 + 0.65 * skim );
        diffuseColor.a = deep * mix( 0.62, 0.94, skim );
        // a pale rim where it touches the ground
        outgoingLight += 0.05 * smoothstep( 0.0, 0.02, vPool.z ) * smoothstep( 0.06, 0.02, vPool.z );
        #include <opaque_fragment>`)
  }
  return material
}

export class Flood extends Happening {
  static plan(sys, near, given) {
    const l = sys.data?.pools || [], used = sys.list.filter((e) => e.kind === 'flood').map((e) => e.data.at)
    let best = null, bd = given ? 1e9 : 420
    for (const [x, y, z] of l) { const d = Math.hypot(x - near.x, z - near.z); if (d < bd && (given || d > 25) && !used.some((u) => Math.hypot(u.x - x, u.z - z) < 60)) { bd = d; best = { x, y, z } } }
    return best && { at: best }
  }

  show() { this.level = 0; this.wake = 0; this.lots = []; this.seen = new WeakSet() }

  // the ground is only there when the city around it is loaded; one row at a time
  _lay() {
    const g = this.game, { x, y, z } = this.data.at, n = RAD * 2 / STEP + 1
    if (this.mesh || !g.world.ready(x, z, 40)) return
    const J = this.job ??= { i: 0, bed: new Float32Array(n * n * 2), y0: y }
    if (J.i < n) {
      if (!g.room('weather', 6)) return
      for (let k = 0; k < n; k++) {
        const px = x - RAD + k * STEP, pz = z - RAD + J.i * STEP, r = Math.hypot(px - x, pz - z), h = r > RAD ? null : g.world.ground(px, pz, y + 2.2, 5, _h)
        J.bed[(J.i * n + k) * 2] = h ? h.y : y + 9
        J.bed[(J.i * n + k) * 2 + 1] = 1 - smooth(RAD * 0.72, RAD * 0.99, r)
      }
      J.i++
      return
    }
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = []
    for (let i = 0; i < n * n; i++) { pos[i * 3] = (i % n) * STEP - RAD; pos[i * 3 + 2] = Math.floor(i / n) * STEP - RAD; nor[i * 3 + 1] = 1 }
    const wet = (i) => J.bed[i * 2] < y + DEEP + 0.05 && J.bed[i * 2 + 1] > 0
    for (let a = 0; a < n - 1; a++) for (let b = 0; b < n - 1; b++) { const i = a * n + b; if (wet(i) || wet(i + 1) || wet(i + n) || wet(i + n + 1)) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1) }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('bed', new THREE.BufferAttribute(J.bed, 2)); geo.setIndex(idx)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), RAD)
    this.mesh = new THREE.Mesh(geo, look())
    this.mesh.name = 'flood'; this.mesh.renderOrder = 2
    this.mesh.position.set(x, y - 0.2, z)
    g.scene.add(this.mesh)
  }

  // metres of water at a point near the ground there
  depth(p) {
    const a = this.data.at, d = Math.hypot(p.x - a.x, p.z - a.z)
    return d < RAD * 0.95 && Math.abs(p.y - a.y) < 2.5 ? Math.max(0, a.y + this.level - p.y) * (1 - smooth(RAD * 0.72, RAD * 0.99, d)) : 0
  }

  frame(dt) {
    const g = this.game
    this._lay()
    this.level = this.phase === 'fall' ? (this.top ?? DEEP) * (1 - smooth(0, FALL, this.pt)) : DEEP * smooth(0, RISE, this.t)
    if (this.phase !== 'fall') this.top = this.level
    if (this.mesh) { this.mesh.position.y = this.data.at.y + this.level - 0.03 * (1 - this.level / DEEP); this.mesh.visible = this.level > 0.02 && flat(g.camera.position, this.data.at) < g.world.loadRadius }
    if (this.level < 0.05) return
    const c = g.camera.position, few = g.quality.name === 'low'
    if (!(flat(c, this.data.at) < 150)) return
    this.wake += dt
    const spray = this.wake > (few ? 0.09 : 0.045)
    if (spray) this.wake = 0
    for (const v of g.vehicles.list) {
      if (v.kind === 'boat' || v.kind === 'heli' || v.kind === 'plane') continue
      const deep = this.depth(v.pos), sp = Math.abs(v.speed)
      if (!(deep > 0.05)) continue
      // whoever drives here feels it
      if (v === g.player.vehicle && v.driver === g.player && sp > 2.5) { const k = Math.max(0.2, 1 - dt * deep * (0.9 + sp * 0.16)); v.vel.x *= k; v.vel.z *= k }
      if (!this.seen.has(v)) { if (sp > 5) { this.seen.add(v); /* nv-audio */ g.audio?.play('deepWater', { pos: v.pos, volume: Math.min(1, sp / 14) }); g.events.emit('floodDrive', { vehicle: v, depth: deep, speed: sp }) } } else if (sp < 1) this.seen.delete(v)
      if (!spray || !(sp > 3)) continue
      const s = Math.sin(v.yaw), k = Math.cos(v.yaw), f = Math.min(1, sp / 15)
      for (const side of [-1, 1]) for (const l of [v.halfLen * 0.6, -v.halfLen * 0.6]) {
        const w = side * v.def.width * 0.5, y = v.pos.y + deep
        g.fx.particle(v.pos.x + s * l + k * w, y, v.pos.z + k * l - s * w, side * k * (1.5 + 3 * f) + s * sp * 0.25, 1 + 3 * f * R(), -side * s * (1.5 + 3 * f) + k * sp * 0.25, 0.45 + 0.2 * f, 0.22 + 0.35 * f, 0xb9c6cc, 0.5, 9, 0.6)
      }
    }
    // feet
    const me = g.player
    const step = me ? Math.hypot(me.pos.x - (this.mx ?? me.pos.x), me.pos.z - (this.mz ?? me.pos.z)) : 0
    if (spray && me) { this.mx = me.pos.x; this.mz = me.pos.z }
    if (spray && me && !me.vehicle && step > 0.06 && step < 2 && this.depth(me.pos) > 0.04 && R() < 0.35) g.fx.burst(_p.set(me.pos.x, me.pos.y + this.depth(me.pos), me.pos.z), 3, 1.2, 0.35, 0.08, 0xcfdfe6, { up: 1.4, gravity: 9, alpha: 0.7 })
  }

  host(dt) {
    const g = this.game, W = g.weather
    if (!this.paced) {
      this.paced = true; this.stalls = 0; this.ask = new WeakSet(); this.stT = 0
      this.sys.pace.set(this.id, (a) => (this.depth(a.v.pos) > 0.05 ? 0.42 : 1))
    }
    if (this.phase !== 'fall' && this.t > 60 && !(W.rain > 0.35) && !this.data.hold) this.sys.turn(this, 'fall')
    if (this.phase === 'fall' && this.pt > FALL) { this.over = true; return }
    if (this.level > 0.15 && (this.stT -= dt) <= 0) {
      this.stT = 0.5
      for (const a of g.traffic?.agents || []) {
        if (this.ask.has(a) || !(this.depth(a.v.pos) > 0.12) || a.state !== 'drive') continue
        this.ask.add(a)
        if (this.lots.length < 2 && R() < 0.22 && a.v.kind !== 'bus') this.sys.stalls.add(a, 'water', 22 + R() * 14)
      }
    }
  }

  end() { this.sys.pace.set(this.id, null); if (this.mesh) { this.game.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null } this.job = null }
}
