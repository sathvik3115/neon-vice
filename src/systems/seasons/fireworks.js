// Fireworks as one cloud of points. A shell writes its sparks once, with their start and speed; the graphics card does
// the flying, so a full show costs one draw and hardly any script. Every machine plays its own show at the same hours.
import * as THREE from 'three'

const R = Math.random, TAU = Math.PI * 2
const HUES = [0xff3d7f, 0xffc23e, 0x38e8ff, 0x7dff8a, 0xb48cff, 0xffffff, 0xff7a2e]
const PULL = 1.1       // how fast the air stops a spark

export class Fireworks {
  constructor(game, spots) {
    this.game = game; this.spots = spots
    const n = this.n = game.quality.name === 'low' ? 1000 : 3800, geo = new THREE.BufferGeometry()
    const at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a.array }
    this.from = at('position', 3); this.vel = at('vel', 3); this.tone = at('tone', 3); this.when = at('when', 3)
    this.when.fill(-999)
    this.u = { uT: { value: 0 } }
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 vel, tone, when; uniform float uT; varying vec4 vC;
        void main() {
          // when: start, life, size (below zero: a rocket going up)
          float age = uT - when.x, k = age / when.y;
          vec3 p = position;
          if ( when.z < 0.0 ) p += vel * age - vec3( 0.0, 4.9 * age * age, 0.0 );
          else p += vel * ( 1.0 - exp( -${PULL.toFixed(2)} * age ) ) / ${PULL.toFixed(2)} - vec3( 0.0, 2.6 * age * age, 0.0 );
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          float on = step( 0.0, age ) * step( k, 1.0 ), flick = 0.7 + 0.3 * sin( uT * 40.0 + position.x * 91.0 + vel.y * 37.0 );
          vC = vec4( tone * ( 1.0 + 1.6 * exp( -age * 4.0 ) ), on * ( 1.0 - k * k ) * mix( 1.0, flick, step( 0.45, k ) ) );
          gl_PointSize = on < 0.5 ? 0.0 : clamp( abs( when.z ) * projectionMatrix[1][1] * 420.0 / length( mv.xyz ), 3.0, 26.0 );
          gl_Position = on < 0.5 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec4 vC;
        void main() {
          float r = length( gl_PointCoord - 0.5 ) * 2.0;
          if ( r > 1.0 ) discard;
          gl_FragColor = vec4( vC.rgb * ( pow( 1.0 - r, 1.6 ) + smoothstep( 0.45, 0.1, r ) ), vC.a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8
    game.scene.add(this.mesh)
    this.t = 0; this.next = 0; this.i = 0; this.up = []; this.shots = 0
    this._c = new THREE.Color(); this._p = new THREE.Vector3()
  }

  _spark(x, y, z, vx, vy, vz, life, size, delay = 0) {
    const i = this.i, c = this._c
    this.i = (i + 1) % this.n
    this.from[i * 3] = x; this.from[i * 3 + 1] = y; this.from[i * 3 + 2] = z
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz
    this.tone[i * 3] = c.r; this.tone[i * 3 + 1] = c.g; this.tone[i * 3 + 2] = c.b
    this.when[i * 3] = this.t + delay; this.when[i * 3 + 1] = life; this.when[i * 3 + 2] = size
  }
  _upload(a, n) {
    for (const k in this.mesh.geometry.attributes) {
      const b = this.mesh.geometry.attributes[k]
      b.clearUpdateRanges()
      if (a + n <= this.n) b.addUpdateRange(a * 3, n * 3)
      b.needsUpdate = true
    }
  }

  _launch(s) {
    const a = this.i, rise = 2.3 + R() * 0.5, high = 95 + R() * 75, vy = high / rise + 4.9 * rise, vx = (R() - 0.5) * 10, vz = (R() - 0.5) * 10, x = s.x + (R() - 0.5) * 12, z = s.z + (R() - 0.5) * 12
    this._c.setHex(0xffb45a)
    for (let k = 0; k < 7; k++) this._spark(x, s.y, z, vx, vy, vz, rise - 0.05, -1.6 + k * 0.18, k * 0.035)
    this._upload(a, 7)
    this.up.push({ t: this.t + rise, x: x + vx * rise, y: s.y + high, z: z + vz * rise })
    this._sound('fireworkLaunch', x, s.y, z, 0.7)
  }

  _burst(q) {
    const a = this.i, low = this.n < 1100, kind = Math.floor(R() * 5), c1 = HUES[Math.floor(R() * HUES.length)], c2 = HUES[Math.floor(R() * HUES.length)], n = low ? 70 : 230, v = 34 + R() * 20
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, f = i * 2.39996, r = Math.sqrt(1 - y * y)
      let x = Math.cos(f) * r, w = y, z = Math.sin(f) * r, s = v * (0.92 + R() * 0.16), life = 2 + R() * 0.7, size = 2.9
      if (kind === 1) { w *= 0.16; const l = Math.hypot(x, w, z); x /= l; w /= l; z /= l }                                       // a ring
      else if (kind === 2) { s = v * (i % 3 ? 1 : 0.45) }                                                                           // a heart of another colour
      else if (kind === 3) { life = 3.4 + R() * 0.6; s *= 0.72; size = 1.9 }                                                       // a willow that hangs on
      else if (kind === 4) { const arm = Math.floor(i / n * 14); const g = arm * 2.39996, h = 1 - 2 * (arm + 0.5) / 14, e = Math.sqrt(1 - h * h); x = Math.cos(g) * e; w = h; z = Math.sin(g) * e; s = v * (0.4 + (i % 11) / 14) } // a palm
      this._c.setHex(kind === 3 ? 0xffc870 : kind === 2 && !(i % 3) || kind === 0 && i % 2 ? c2 : c1)
      this._spark(q.x, q.y, q.z, x * s, w * s, z * s, life, size)
    }
    this._upload(a, n)
    this.shots++
    this._sound('firework', q.x, q.y, q.z, 1)
    this.game.events.emit('firework', { x: q.x, y: q.y, z: q.z, color: c1 })
  }

  // sound takes its time over the water
  _sound(name, x, y, z, volume) {
    const g = this.game, d = this._p.set(x, y, z).distanceTo(g.camera.position)
    ;(this.late ??= []).push({ t: this.t + d / 340, name, p: { x, y, z }, volume })
  }

  // on: shells go up; otherwise the last ones may still burn out
  update(dt, on, wild = 0) {
    this.t += dt; this.u.uT.value = this.t
    if (on && (this.next -= dt) <= 0) {
      const s = this.spots[Math.floor(R() * this.spots.length)], many = R() < 0.2 + wild ? 3 : 1
      for (let i = 0; i < many; i++) this._launch(s)
      this.next = (0.5 + R() * 1.6) * (1 - wild * 0.6)
    }
    for (let i = this.up.length - 1; i >= 0; i--) if (this.t >= this.up[i].t) this._burst(this.up.splice(i, 1)[0])
    if (this.late) for (let i = this.late.length - 1; i >= 0; i--) if (this.t >= this.late[i].t) {
      const l = this.late.splice(i, 1)[0], A = this.game.audio
      if (!A?.play(l.name, { pos: l.p, volume: l.volume }) && l.name === 'firework') A?.play('explosionSmall', { pos: l.p, volume: 0.5 })
    }
  }

  dispose() { this.game.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
