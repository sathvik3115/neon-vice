// Rain streaks, ground splashes and the lightning bolt. Everything moves in the vertex shader: the CPU only sets
// a few uniforms per frame. Drops wrap around the camera and vanish below the top-most surface of the city, so it
// stays dry indoors, under bridges and under canopies without casting a single ray.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'

const DROPS = { low: 900, medium: 2600, high: 5200 }
const SPLASHES = { low: 0, medium: 420, high: 900 }
const BOX = [34, 24, 34]

function quads(count) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
  g.instanceCount = 0
  g.userData.max = count
  return g
}

const COVER = `
uniform highp sampler2D uNvCover; uniform vec4 uNvRect;
float coverAt( vec2 p ) { return textureLod( uNvCover, ( p - uNvRect.xy ) * uNvRect.zw, 0.0 ).r; }`

export class Rain {
  constructor(scene, quality) {
    const q = quality.name
    this.scene = scene
    this.u = {
      uNvCover: WORLD_FX.uNvCover, uNvRect: WORLD_FX.uNvRect,
      uT: { value: new THREE.Vector3() }, // how far the drops have moved, wrapped to the box
      uVel: { value: new THREE.Vector3(0, -21, 0) }, uBox: { value: new THREE.Vector3(...BOX) },
      uTime: WORLD_FX.uNvTime, uCol: { value: new THREE.Color(0.7, 0.78, 0.9) }, uAlpha: { value: 0.3 }, uPx: { value: 0.002 },
    }
    this.drops = new THREE.Mesh(quads(DROPS[q] ?? DROPS.medium), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `
        attribute vec4 seed; uniform vec3 uT, uVel, uBox; uniform float uPx; varying float vA; varying vec2 vQ;
        ${COVER}
        void main() {
          vec3 c = mod( seed.xyz * uBox + uT - cameraPosition, uBox ) - uBox * 0.5;
          vec3 p = cameraPosition + c + vec3( 0.0, 3.0, 0.0 );
          float d = length( c );
          vec3 dir = normalize( uVel );
          vec3 side = normalize( cross( dir, normalize( p - cameraPosition ) ) );
          // never thinner than a pixel: fade instead of flickering
          float w = 0.0042 + 0.0028 * seed.w, thin = max( w, d * uPx * 0.55 );
          p += side * position.x * thin - dir * position.y * ( 0.5 + 0.55 * seed.w );
          vA = ( w / thin ) * smoothstep( 1.4, 4.5, d ) * ( 1.0 - smoothstep( uBox.x * 0.34, uBox.x * 0.5, d ) ) * ( 0.55 + 0.45 * seed.w );
          vQ = position.xy;
          gl_Position = p.y < coverAt( p.xz ) ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        uniform vec3 uCol; uniform float uAlpha; varying float vA; varying vec2 vQ;
        void main() { gl_FragColor = vec4( uCol, vA * uAlpha * ( 1.0 - vQ.x * vQ.x * 0.6 ) * smoothstep( 1.0, 0.5, vQ.y ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.splash = SPLASHES[q] ? new THREE.Mesh(quads(SPLASHES[q]), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `
        attribute vec4 seed; uniform float uTime; varying float vA; varying vec2 vQ;
        ${COVER}
        void main() {
          float t = uTime * ( 2.6 + seed.w ) + seed.z * 9.0, k = floor( t ), a = fract( t );
          vec2 r = fract( seed.xy * 7.13 + vec2( k * 0.618, k * 0.381 ) );
          vec2 q = mod( r * 30.0 - cameraPosition.xz, 30.0 ) - 15.0;
          vec3 p = vec3( cameraPosition.x + q.x, 0.0, cameraPosition.z + q.y );
          p.y = coverAt( p.xz ) + 0.03;
          float s = 0.02 + 0.11 * a;
          p += vec3( position.x * s, 0.0, ( position.y * 2.0 - 1.0 ) * s );
          vA = ( 1.0 - a ) * ( 1.0 - smoothstep( 9.0, 15.0, length( q ) ) );
          vQ = vec2( position.x, position.y * 2.0 - 1.0 );
          gl_Position = p.y > cameraPosition.y - 0.4 || p.y < 0.1 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        uniform vec3 uCol; uniform float uAlpha; varying float vA; varying vec2 vQ;
        void main() {
          // a ring spreading over the ground, and the bright speck of the hit itself
          float r = length( vQ ), a = smoothstep( 0.3, 0.05, abs( r - 0.7 ) ) + smoothstep( 0.4, 0.0, r ) * vA;
          gl_FragColor = vec4( uCol, a * vA * min( 0.8, uAlpha * 1.7 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })) : null
    for (const m of [this.drops, this.splash]) {
      if (!m) continue
      m.frustumCulled = false
      m.visible = false
      m.renderOrder = 6
      scene.add(m)
    }

    // lightning: a jagged ribbon rebuilt for every strike
    const g = new THREE.BufferGeometry()
    this.boltPos = new Float32Array(3 * 6 * 64)
    g.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3))
    this.bolt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.6, 5), transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
    this.bolt.frustumCulled = false
    this.bolt.visible = false
    this.bolt.renderOrder = -5
    scene.add(this.bolt)
  }

  update(dt, rain, wind, sky, camera, height) {
    const on = rain > 0.02
    this.drops.visible = on
    if (this.splash) this.splash.visible = on
    if (!on) return
    const u = this.u, v = u.uVel.value, t = u.uT.value
    v.set(wind.x * 0.8, -(17 + 7 * rain), wind.y * 0.8)
    t.addScaledVector(v, dt)
    t.set(t.x % BOX[0], t.y % BOX[1], t.z % BOX[2])
    this.drops.geometry.instanceCount = Math.ceil(this.drops.geometry.userData.max * Math.min(1, 0.15 + rain * 0.85))
    if (this.splash) this.splash.geometry.instanceCount = Math.ceil(this.splash.geometry.userData.max * rain)
    // the size of a pixel one metre away
    u.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(300, height)
    const c = u.uCol.value.copy(sky.horizon), l = Math.max(c.r, c.g, c.b, 0.05), want = Math.min(1.2, l * 1.5 + 0.12 + sky.lights * 0.12 + sky.wx.flash)
    c.multiplyScalar(want / l)
    u.uAlpha.value = 0.2 + 0.24 * rain
  }

  strike(x, y, z, seed) {
    let s = Math.floor(seed * 2147483646) + 1
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
    const cam = _c.set(x, 0, z).sub(this.eye || _z)
    const len = Math.hypot(cam.x, cam.z) || 1, sx = -cam.z / len, sz = cam.x / len
    const p = this.boltPos
    let i = 0
    const run = (px, py, pz, bottom, step, wander, w) => {
      while (py > bottom && i < p.length - 18) {
        const nx = px + rnd() * wander, ny = py - step * (0.6 + rnd() * 0.6), nz = pz + rnd() * wander
        const w1 = w * (0.5 + 0.5 * (py - bottom) / 300)
        p.set([px - sx * w1, py, pz - sz * w1, px + sx * w1, py, pz + sz * w1, nx + sx * w1, ny, nz + sz * w1, px - sx * w1, py, pz - sz * w1, nx + sx * w1, ny, nz + sz * w1, nx - sx * w1, ny, nz - sz * w1], i)
        i += 18
        if (w > 0.9 && rnd() > 0.32) run(nx, ny, nz, Math.max(bottom, ny - 90), step * 0.7, wander * 1.1, w * 0.4)
        px = nx; py = ny; pz = nz
      }
    }
    run(x, y, z, 0, 22, 26, 1.1 + len / 500)
    p.fill(0, i)
    this.bolt.geometry.attributes.position.needsUpdate = true
    this.bolt.geometry.setDrawRange(0, i / 3)
  }

  flash(k) { this.bolt.visible = k > 0.03; this.bolt.material.opacity = Math.min(1, k * 1.4) }

  dispose() {
    for (const m of [this.drops, this.splash, this.bolt]) if (m) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose() }
  }
}
const _c = new THREE.Vector3(), _z = new THREE.Vector3()
