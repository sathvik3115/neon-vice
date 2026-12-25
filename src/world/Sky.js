import * as THREE from 'three'

// hour, zenith, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity, fog colour, exposure
const KEYS = [
  [0.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [5.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [6.2, 0x2b4a8c, 0xff9a6b, 0xffb37a, 1.3, 0x8fa8d8, 0x4a3a35, 1.1, 0xe6a184, 1.1],
  [8.0, 0x2f7fd6, 0xa9d8f5, 0xfff1d6, 2.4, 0xbfe0ff, 0x6b6250, 1.35, 0xb5daf2, 1.0],
  [12.5, 0x1f74d9, 0x9fd6f7, 0xfffaee, 2.9, 0xc9e6ff, 0x73695a, 1.45, 0xaedaf5, 1.0],
  [16.5, 0x2a6fcf, 0xb7d9ee, 0xffe9c2, 2.6, 0xc2dcf7, 0x73654f, 1.4, 0xbcd9ea, 1.0],
  [18.2, 0x3a4fa8, 0xff9e7a, 0xffb07a, 1.9, 0xb8a8d8, 0x6a4a40, 1.2, 0xf0a58c, 1.05],
  [19.2, 0x2a2a78, 0xff5f8f, 0xff7a8a, 0.9, 0x8a6ac0, 0x40283a, 1.05, 0xc0608f, 1.12],
  [20.3, 0x14164a, 0x6a3a86, 0x9fa8ff, 0.7, 0x6a66b8, 0x2a2440, 1.35, 0x3a2a66, 1.3],
  [21.5, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
  [24.0, 0x0a0f33, 0x2b2f6e, 0x9fb4ff, 0.85, 0x6f7fd6, 0x2c2c4a, 1.3, 0x1c2250, 1.35],
]

const _a = new THREE.Color(), _b = new THREE.Color()
function lerpKey(hour, idx, out) {
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++
  const k0 = KEYS[i], k1 = KEYS[i + 1]
  const t = THREE.MathUtils.clamp((hour - k0[0]) / (k1[0] - k0[0]), 0, 1)
  if (out) return out.copy(_a.setHex(k0[idx])).lerp(_b.setHex(k1[idx]), t)
  return k0[idx] + (k1[idx] - k0[idx]) * t
}

export class Sky {
  constructor(scene, renderer, { shadows = 2048 } = {}) {
    this.scene = scene
    this.renderer = renderer
    this.hour = 16.5
    this.rate = 1 / 60 // game hours per real second: one game minute per second
    this.zenith = new THREE.Color()
    this.horizon = new THREE.Color()
    this.sunColor = new THREE.Color()
    this.fogColor = new THREE.Color()
    this.sunDir = new THREE.Vector3(0.4, 0.8, 0.3)
    this.night = 0

    this.uniforms = {
      uZenith: { value: this.zenith }, uHorizon: { value: this.horizon },
      uSunDir: { value: this.sunDir }, uSunColor: { value: this.sunColor }, uNight: { value: 0 },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uSunDir, uSunColor; uniform float uNight; varying vec3 vDir;
        float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.55));
          col = mix(col, uHorizon * 0.82, smoothstep(0.0, -0.18, d.y));
          float s = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(s, 900.0) * 6.0 + pow(s, 60.0) * 0.35 + pow(s, 6.0) * 0.12) * (1.0 - uNight * 0.6);
          if (uNight > 0.01 && d.y > 0.0) {
            vec3 g = floor(d * 220.0);
            float st = step(0.9965, hash(g));
            col += vec3(st) * uNight * smoothstep(0.0, 0.25, d.y) * (0.6 + 0.4 * hash(g + 3.0));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), mat)
    this.dome.renderOrder = -10
    this.dome.frustumCulled = false
    scene.add(this.dome)

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.3)
    scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5)
    scene.add(this.sun)
    scene.add(this.sun.target)
    this.shadowRange = 85
    if (shadows) {
      this.sun.castShadow = true
      this.sun.shadow.mapSize.set(shadows, shadows)
      const c = this.sun.shadow.camera
      c.left = -this.shadowRange; c.right = this.shadowRange; c.top = this.shadowRange; c.bottom = -this.shadowRange
      c.near = 1; c.far = 600
      this.sun.shadow.bias = -0.0006
      this.sun.shadow.normalBias = 0.35
    }
    scene.fog = new THREE.Fog(0xffffff, 140, 520)
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this._envScene = new THREE.Scene()
    this._envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat)
    this._envScene.add(this._envDome)
    this._envHour = -99
    this.apply()
  }

  setFog(near, far) { this.scene.fog.near = near; this.scene.fog.far = far }

  apply() {
    const h = ((this.hour % 24) + 24) % 24
    lerpKey(h, 1, this.zenith); lerpKey(h, 2, this.horizon); lerpKey(h, 3, this.sunColor)
    this.sun.color.copy(this.sunColor)
    this.sun.intensity = lerpKey(h, 4)
    lerpKey(h, 5, this.hemi.color); lerpKey(h, 6, this.hemi.groundColor)
    this.hemi.intensity = lerpKey(h, 7)
    lerpKey(h, 8, this.fogColor)
    this.scene.fog.color.copy(this.fogColor)
    this.renderer.toneMappingExposure = lerpKey(h, 9)
    const day = h > 6 && h < 20
    // sun arc from east (+X) over south to west; at night the same light acts as the moon
    const t = day ? (h - 6) / 14 : ((h + 4) % 24) / 10
    const el = Math.sin(t * Math.PI) * (day ? 1.15 : 0.8) + 0.12
    const az = Math.PI * (1 - t)
    this.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), 0.45 * Math.cos(el)).normalize()
    this.night = day ? 0 : 1
    if (h > 19.2 && h < 20) this.night = (h - 19.2) / 0.8
    if (h > 5.6 && h <= 6) this.night = 1 - (h - 5.6) / 0.4
    this.uniforms.uNight.value = this.night
  }

  update(dt, focus) {
    this.hour = (this.hour + dt * this.rate) % 24
    this.apply()
    this.dome.position.copy(focus)
    // follow the focus with the shadow frustum, snapped to texels to stop shimmer
    const texel = (this.shadowRange * 2) / (this.sun.shadow.mapSize.x || 1024)
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel
    this.sun.target.position.set(fx, focus.y, fz)
    this.sun.position.set(fx, focus.y, fz).addScaledVector(this.sunDir, 300)
    if (Math.abs(this.hour - this._envHour) > 0.35) {
      this._envHour = this.hour
      const old = this._env
      this._env = this.pmrem.fromScene(this._envScene, 0, 1, 100)
      this.scene.environment = this._env.texture
      this.scene.environmentIntensity = 0.55
      old?.dispose()
    }
  }

  get clock() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
}

export class Water {
  constructor(scene, sky) {
    this.sky = sky
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color(0x06495e) }, uShallow: { value: new THREE.Color(0x19a7b8) },
    }])
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: true,
      vertexShader: `
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uSunDir, uSunColor, uSky, uHorizon, uDeep, uShallow; varying vec3 vWorld;
        #include <common>
        #include <fog_pars_fragment>
        vec2 wave(vec2 p, vec2 d, float f, float sp){ float ph = dot(p, d) * f + uTime * sp; return d * cos(ph) * f; }
        void main(){
          vec2 p = vWorld.xz;
          float dist = length(cameraPosition - vWorld);
          float fade = 1.0 / (1.0 + dist * 0.012);
          vec2 g = wave(p, vec2(0.8, 0.6), 0.35, 1.1) * 0.10 + wave(p, vec2(-0.5, 0.86), 0.9, 1.7) * 0.05
                 + wave(p, vec2(0.2, -0.98), 2.3, 2.6) * 0.022 * fade + wave(p, vec2(-0.93, -0.36), 4.7, 3.4) * 0.012 * fade;
          vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 v = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
          vec3 base = mix(uDeep, uShallow, 0.35 + 0.65 * clamp(n.x * 2.0 + 0.5, 0.0, 1.0) * 0.5);
          vec3 refl = mix(uHorizon, uSky, clamp(reflect(-v, n).y * 1.6, 0.0, 1.0));
          vec3 col = mix(base * (0.35 + 0.65 * dot(uSky, vec3(0.333))), refl, 0.25 + 0.6 * fres);
          vec3 hv = normalize(v + uSunDir);
          col += uSunColor * pow(max(dot(n, hv), 0.0), 220.0) * 1.6;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1), mat)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.y = -0.03
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1
    scene.add(this.mesh)
  }

  update(dt, focus) {
    const u = this.uniforms
    u.uTime.value += dt
    u.uSunDir.value.copy(this.sky.sunDir)
    u.uSunColor.value.copy(this.sky.sunColor).multiplyScalar(this.sky.sun.intensity * 0.4)
    u.uSky.value.copy(this.sky.zenith)
    u.uHorizon.value.copy(this.sky.horizon)
    this.mesh.position.x = Math.round(focus.x / 64) * 64
    this.mesh.position.z = Math.round(focus.z / 64) * 64
  }
}
