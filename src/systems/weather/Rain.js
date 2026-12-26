// Rain streaks, ground splashes and the lightning bolt. Everything moves in the vertex shader: the CPU only sets
// a few uniforms per frame. Drops wrap around the camera and vanish below the top-most surface of the city, so it
// stays dry indoors, under bridges and under canopies without casting a single ray. Close by every quad is one drop;
// further out one quad stands for a handful of them, which gives the rain its depth. The rings on wet ground belong to
// the street material; here only the small crowns of water that jump up, on the ground and on the cars close by.
import * as THREE from 'three'
import { WORLD_FX } from '../../world/World.js'

const DROPS = { low: 900, medium: 4200, high: 8000 }
const SPLASHES = { low: 0, medium: 760, high: 1520 }
const BOX = [34, 24, 34], FAR = [96, 42, 96]
const MOST = 8

// the cars close to the player, filled by core/particles/vehicles.js: x, height of the roof, z, turn | half width, half length
export const ROOFS = { list: Array.from({ length: MOST }, () => new THREE.Vector4()), size: Array.from({ length: MOST }, () => new THREE.Vector4()), n: 0 }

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
uniform highp sampler2D uNvCover; uniform vec4 uNvRect; uniform sampler2D uNvLamps; uniform float uNvNight;
float coverAt( vec2 p ) { return textureLod( uNvCover, ( p - uNvRect.xy ) * uNvRect.zw, 0.0 ).r; }
// street lamps light up what falls through their cone
vec3 lampAt( vec3 p ) {
  if ( uNvNight < 0.01 ) return vec3( 0.0 );
  vec4 L = textureLod( uNvLamps, ( p.xz - uNvRect.xy ) * uNvRect.zw, 0.0 ); float up = p.y - L.g * 64.0 + 8.0;
  return mix( vec3( 1.0, 0.6, 0.28 ), vec3( 0.86, 0.92, 1.0 ), L.b ) * L.r * uNvNight * smoothstep( - 3.5, - 1.0, up ) * ( 1.0 - smoothstep( 5.0, 11.0, up ) );
}`

export class Rain {
  constructor(scene, quality) {
    this.scene = scene
    this.u = {
      uNvCover: WORLD_FX.uNvCover, uNvRect: WORLD_FX.uNvRect, uNvLamps: WORLD_FX.uNvLamps, uNvNight: WORLD_FX.uNvNight,
      uT: { value: new THREE.Vector3() }, uTFar: { value: new THREE.Vector3() }, // how far the drops have moved, wrapped to the box
      uVel: { value: new THREE.Vector3(0, -21, 0) }, uBox: { value: new THREE.Vector3(...BOX) }, uFar: { value: new THREE.Vector3(...FAR) },
      uTime: WORLD_FX.uNvTime, uCol: { value: new THREE.Color(0.7, 0.78, 0.9) }, uAlpha: { value: 0.3 }, uPx: { value: 0.002 },
      uCars: { value: ROOFS.list }, uCarSize: { value: ROOFS.size }, uCarN: { value: 0 }, uMid: { value: new THREE.Vector2() },
    }
    this.drops = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      name: 'rain', uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `
        attribute vec4 seed; uniform vec3 uT, uTFar, uVel, uBox, uFar, uCol; uniform float uPx, uTime; varying float vA; varying vec2 vQ; varying float vMany; varying vec3 vC;
        ${COVER}
        void main() {
          bool far = seed.w > 0.62; vec3 box = far ? uFar : uBox;
          vec3 c = mod( seed.xyz * box + ( far ? uTFar : uT ) - cameraPosition, box ) - box * 0.5;
          vec3 p = cameraPosition + c + vec3( 0.0, far ? 7.0 : 3.0, 0.0 );
          float d = length( c );
          // gusts run through the rain and lean it over in places
          float gust = sin( p.x * 0.07 + uTime * 1.3 ) * sin( p.z * 0.06 - uTime * 0.9 );
          vec3 dir = normalize( uVel + vec3( uVel.x, 0.0, uVel.z ) * gust * 0.45 + vec3( seed.x - 0.5, 0.0, seed.z - 0.5 ) * 1.2 );
          vec3 side = normalize( cross( dir, normalize( p - cameraPosition ) + vec3( 0.0, 0.0, 1e-4 ) ) );
          float s = fract( seed.w * 13.7 ), w, len, thin;
          if ( far ) { w = thin = 0.7 + 0.6 * s; len = 1.6 + 1.4 * s; vA = smoothstep( 9.0, 17.0, d ) * ( 1.0 - smoothstep( 34.0, 48.0, d ) ) * ( 0.42 + 0.4 * gust ) * 0.4; }
          else {
            // never thinner than a pixel: fade instead of flickering
            w = 0.0036 + 0.0026 * s; thin = max( w, d * uPx * 0.55 ); len = 0.45 + 0.5 * s;
            vA = ( w / thin ) * smoothstep( 1.2, 4.0, d ) * ( 1.0 - smoothstep( 11.5, 17.0, d ) ) * ( 0.6 + 0.4 * s );
          }
          p += side * position.x * thin - dir * position.y * len;
          vMany = far ? 1.0 + s : 0.0;
          vQ = position.xy;
          vC = uCol + lampAt( p ) * 1.5;
          gl_Position = p.y < coverAt( p.xz ) ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        uniform float uAlpha; varying float vA, vMany; varying vec2 vQ; varying vec3 vC;
        void main() {
          float a = vA * uAlpha * smoothstep( 1.0, 0.5, vQ.y );
          if ( vMany > 0.0 ) {
            float x = ( vQ.x * 0.5 + 0.5 ) * 9.0, i = floor( x ), h = fract( sin( i * 12.98 + vMany * 78.2 ) * 437.58 ), y = fract( vQ.y * ( 1.0 + h ) + h * 7.0 );
            a *= step( 0.35, fract( h * 17.0 ) );
            a *= smoothstep( 0.26, 0.0, abs( fract( x ) - 0.3 - 0.4 * h ) ) * smoothstep( 0.0, 0.25, y ) * smoothstep( 1.0, 0.55, y ) * smoothstep( 0.0, 0.3, vQ.y );
          } else a *= 1.0 - vQ.x * vQ.x * 0.6;
          if ( a < 0.003 ) discard;
          gl_FragColor = vec4( vC, a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.splash = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      name: 'splash', uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 seed; uniform float uTime, uCarN; uniform vec2 uMid; uniform vec3 uCol; uniform vec4 uCars[ ${MOST} ], uCarSize[ ${MOST} ]; varying float vA; varying vec3 vQ, vC;
        ${COVER}
        void main() {
          float t = uTime * ( 3.4 + seed.w * 1.5 ) + seed.z * 9.0, k = floor( t ), a = fract( t ), n = floor( seed.w * 16.0 );
          vec2 r = fract( seed.xy * 7.13 + vec2( k * 0.618, k * 0.381 ) );
          vec3 p; float fade = 1.0, s = 0.022 + 0.026 * fract( seed.x * 31.0 );
          if ( n < uCarN ) {
            // on a car: the roof in the middle, bonnet and boot lower
            vec4 c = uCars[ int( n ) ], z = uCarSize[ int( n ) ]; vec2 q = ( r * 2.0 - 1.0 ) * z.xy; float cab = smoothstep( 0.5, 0.36, abs( q.y / z.y + z.w ) );
            q.x *= 1.0 - 0.22 * cab;
            float sn = sin( c.w ), cs = cos( c.w );
            p = vec3( c.x + q.x * cs + q.y * sn, c.y - z.z * ( 1.0 - cab ), c.z - q.x * sn + q.y * cs );
            if ( coverAt( p.xz ) > p.y + 0.6 ) fade = 0.0;
          } else {
            // a square that lies mostly before the camera
            vec2 q = mod( r * 24.0 - uMid, 24.0 ) - 12.0;
            p = vec3( uMid.x + q.x, 0.0, uMid.y + q.y );
            p.y = coverAt( p.xz ) + 0.07; // the map knows heights in steps of 12 cm
            if ( p.y < 0.1 || p.y > cameraPosition.y + 1.0 ) fade = 0.0;
          }
          float d = distance( p, cameraPosition );
          s *= 0.6 + 0.4 * a; fade *= 1.0 - smoothstep( 10.0, 16.0, d );
          vec3 to = normalize( vec3( cameraPosition.z - p.z, 0.0, p.x - cameraPosition.x ) + 1e-4 );
          p += to * position.x * s * 1.25 + vec3( 0.0, position.y * s * 1.6, 0.0 );
          vA = ( 1.0 - a * a ) * fade; vQ = vec3( position.xy, a );
          vC = uCol * 1.15 + lampAt( p + vec3( 0.0, 0.3, 0.0 ) ) * 1.8;
          gl_Position = vA < 0.01 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        uniform float uAlpha; varying float vA; varying vec3 vQ, vC;
        void main() {
          // thin arms of water that fall outwards, a bead at the end of each
          float x = abs( vQ.x ), r = 0.25 + 0.75 * vQ.z, top = 0.95 * ( 1.0 - 0.55 * vQ.z ), a = 0.0;
          for ( int i = 0; i < 3; i ++ ) {
            float w = r * ( 0.35 + 0.32 * float( i ) ), h = top * ( 1.0 - 0.26 * float( i ) ), u = x / w;
            a += smoothstep( 0.16, 0.0, abs( vQ.y - h * u * ( 2.0 - u ) ) ) * step( u, 1.05 ) * 0.35 + smoothstep( 0.1, 0.03, distance( vec2( x, vQ.y ), vec2( w, h ) ) );
          }
          a += smoothstep( 0.35, 0.0, length( vec2( x, vQ.y * 1.8 ) ) ) * ( 1.0 - vQ.z ) * 0.8;
          a = min( a, 1.0 ) * vA * min( 0.75, uAlpha * 1.7 );
          if ( a < 0.01 ) discard;
          gl_FragColor = vec4( vC, a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.fit(quality)
    for (const m of [this.drops, this.splash]) {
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

  // to the quality of the moment
  fit(quality) {
    for (const [m, n] of [[this.drops, DROPS], [this.splash, SPLASHES]]) {
      const count = n[quality.name] ?? n.medium
      if (m.geometry.userData.max === count) continue
      m.geometry.dispose()
      m.geometry = quads(count)
    }
  }

  update(dt, rain, wind, sky, camera, height) {
    const on = rain > 0.02
    this.drops.visible = on
    this.splash.visible = on && this.splash.geometry.userData.max > 0
    if (!on) return
    const u = this.u, v = u.uVel.value, t = u.uT.value
    v.set(wind.x * 0.8, -(17 + 7 * rain), wind.y * 0.8)
    t.addScaledVector(v, dt)
    t.set(t.x % BOX[0], t.y % BOX[1], t.z % BOX[2])
    const f = u.uTFar.value.addScaledVector(v, dt)
    f.set(f.x % FAR[0], f.y % FAR[1], f.z % FAR[2])
    u.uCarN.value = ROOFS.n
    this.drops.geometry.instanceCount = Math.ceil(this.drops.geometry.userData.max * Math.min(1, 0.15 + rain * 0.85))
    camera.getWorldDirection(_c); u.uMid.value.set(camera.position.x + _c.x * 9, camera.position.z + _c.z * 9)
    this.splash.geometry.instanceCount = Math.ceil(this.splash.geometry.userData.max * rain)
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
