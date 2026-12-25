import * as THREE from 'three'

const MAX_P = 700
const MAX_T = 48
const _c = new THREE.Color(), PLAIN = {}

// Pooled particles, bullet tracers, muzzle flashes and world markers.
export class FX {
  constructor(scene) {
    this.scene = scene
    // particles
    this.pPos = new Float32Array(MAX_P * 3)
    this.pCol = new Float32Array(MAX_P * 4)
    this.pSize = new Float32Array(MAX_P)
    this.pVel = new Float32Array(MAX_P * 3)
    this.pLife = new Float32Array(MAX_P)
    this.pMax = new Float32Array(MAX_P)
    this.pGrav = new Float32Array(MAX_P)
    this.pGrow = new Float32Array(MAX_P)
    this.pNext = 0
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.pCol, 4))
    g.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uScale / max(0.1, -mv.z); }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard;
        gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.25, 0.02, r)); }`,
    })
    this.points = new THREE.Points(g, mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    scene.add(this.points)

    // tracers
    this.tPos = new Float32Array(MAX_T * 6)
    this.tLife = new Float32Array(MAX_T)
    this.tNext = 0
    const tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3))
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }))
    this.tracers.frustumCulled = false
    scene.add(this.tracers)

    // muzzle flashes
    this.flashes = []
    const fg = new THREE.SphereGeometry(0.12, 6, 4)
    const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, transparent: true, opacity: 0.95 })
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(fg, fm)
      m.visible = false
      scene.add(m)
      this.flashes.push({ m, t: 0 })
    }
    this.light = new THREE.PointLight(0xffc070, 0, 14, 2)
    scene.add(this.light)
    this.lightT = 0
    this.markers = new Set()
  }

  particle(x, y, z, vx, vy, vz, life, size, color, alpha = 1, gravity = 0, grow = 0) {
    const i = this.pNext
    this.pNext = (i + 1) % MAX_P
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z
    this.pVel[i * 3] = vx; this.pVel[i * 3 + 1] = vy; this.pVel[i * 3 + 2] = vz
    _c.setHex(color)
    this.pCol[i * 4] = _c.r; this.pCol[i * 4 + 1] = _c.g; this.pCol[i * 4 + 2] = _c.b; this.pCol[i * 4 + 3] = alpha
    this.pSize[i] = size; this.pLife[i] = life; this.pMax[i] = life; this.pGrav[i] = gravity; this.pGrow[i] = grow
  }

  burst(p, n, speed, life, size, color, o = PLAIN) { this._burst(p, n, speed, life, size, color, o.dir || null, o.up || 0, o.gravity || 0, o.alpha ?? 1, o.grow || 0, o.spread ?? 1) }
  _burst(p, n, speed, life, size, color, dir, up, gravity, alpha, grow, spread = 1) {
    // written straight into the arrays: numbers handed to another function would each be an object of their own
    const { pPos, pVel, pCol, pSize, pLife, pMax, pGrav, pGrow } = this
    _c.setHex(color)
    for (let j = 0; j < n; j++) {
      let vx = (Math.random() - 0.5) * 2, vy = (Math.random() - 0.5) * 2, vz = (Math.random() - 0.5) * 2
      const l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1
      const s = speed * (0.4 + Math.random() * 0.6) / l
      vx *= s * spread; vy *= s * spread; vz *= s * spread
      if (dir) { vx += dir.x * speed; vy += dir.y * speed; vz += dir.z * speed }
      const i = this.pNext, a = i * 3, c = i * 4
      this.pNext = (i + 1) % MAX_P
      pPos[a] = p.x; pPos[a + 1] = p.y; pPos[a + 2] = p.z
      pVel[a] = vx; pVel[a + 1] = vy + up; pVel[a + 2] = vz
      pCol[c] = _c.r; pCol[c + 1] = _c.g; pCol[c + 2] = _c.b; pCol[c + 3] = alpha
      pLife[i] = pMax[i] = life * (0.6 + Math.random() * 0.4); pSize[i] = size * (0.7 + Math.random() * 0.6); pGrav[i] = gravity; pGrow[i] = grow
    }
  }

  tracer(a, b) {
    const i = this.tNext
    this.tNext = (i + 1) % MAX_T
    const t = this.tPos, k = i * 6
    t[k] = a.x; t[k + 1] = a.y; t[k + 2] = a.z; t[k + 3] = b.x; t[k + 4] = b.y; t[k + 5] = b.z
    this.tLife[i] = 0.07
  }

  muzzle(p) {
    let f = this.flashes[0]
    for (let i = 0; i < this.flashes.length; i++) if (this.flashes[i].t <= 0) { f = this.flashes[i]; break }
    f.m.position.copy(p)
    f.m.scale.setScalar(0.7 + Math.random() * 0.8)
    f.m.visible = true
    f.t = 0.045
    this.light.position.copy(p)
    this.light.intensity = 14
    this.lightT = 0.06
  }

  impact(p, n, surf = 0) {
    const col = surf === 3 ? 0x6f8a3a : surf === 4 ? 0xd8cfae : surf === 5 ? 0x8a7458 : 0xb8b4aa
    this._burst(p, 6, 2.2, 0.45, 0.12, col, n, 0, 6, 0.9, 0)
    this._burst(p, 2, 4, 0.12, 0.07, 0xffe6a0, n, 0, 0, 1, 0)
  }

  blood(p, dir) { this._burst(p, 7, 2, 0.4, 0.1, 0xb01525, dir, 0, 9, 0.95, 0) }

  spark(p, n) { this._burst(p, 8, 5, 0.25, 0.06, 0xffd27a, n, 0, 9, 1, 0) }

  smoke(p, dark = false, size = 0.7) {
    this.particle(p.x + (Math.random() - 0.5) * 0.3, p.y, p.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), (Math.random() - 0.5) * 0.4, 1.6, size, dark ? 0x1c1c1c : 0x9a9a9a, dark ? 0.75 : 0.45, -0.3, 1.2)
  }

  dust(p, vx, vz, col = 0xcabf9f) { this.particle(p.x, p.y + 0.1, p.z, vx * 0.2, 0.6, vz * 0.2, 0.7, 0.45, col, 0.35, -0.2, 1.4) }

  splash(p) { this.burst(p, 14, 3.5, 0.7, 0.2, 0xcfefff, { up: 3, gravity: 9, alpha: 0.8 }) }

  explosion(p) {
    this.onBoom?.(p)
    this.burst(p, 40, 9, 0.7, 1.4, 0xffa23a, { up: 3, alpha: 0.95, grow: 2 })
    this.burst(p, 26, 5, 1.6, 2.2, 0x222222, { up: 4, alpha: 0.8, grow: 2.5, gravity: -1 })
    this.burst(p, 30, 16, 0.9, 0.12, 0xffe6a0, { up: 4, gravity: 12 })
    this.light.position.copy(p).y += 1.5
    this.light.intensity = 120
    this.lightT = 0.35
  }

  // glowing ground marker with a light beam: returns a handle { set(x, y, z), color(hex), remove() }
  marker(color = 0xffd23e, radius = 3, beam = true) {
    const grp = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.9, 40, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }),
    )
    ring.position.y = 0.45
    grp.add(ring)
    let pole = null
    if (beam) {
      pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 90, 8, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, fog: false }),
      )
      pole.position.y = 45
      grp.add(pole)
    }
    grp.renderOrder = 4
    this.scene.add(grp)
    const h = {
      grp, ring, t: Math.random() * 6,
      set: (x, y, z) => { grp.position.set(x, y, z); return h },
      color: (hex) => { ring.material.color.setHex(hex); pole?.material.color.setHex(hex); return h },
      remove: () => { this.scene.remove(grp); ring.geometry.dispose(); ring.material.dispose(); pole?.geometry.dispose(); pole?.material.dispose(); this.markers.delete(h) },
    }
    this.markers.add(h)
    return h
  }

  update(dt) {
    const pos = this.pPos, vel = this.pVel, col = this.pCol
    for (let i = 0; i < MAX_P; i++) {
      if (this.pLife[i] <= 0) continue
      this.pLife[i] -= dt
      if (this.pLife[i] <= 0) { this.pSize[i] = 0; col[i * 4 + 3] = 0; continue }
      vel[i * 3 + 1] -= this.pGrav[i] * dt
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt
      this.pSize[i] += this.pGrow[i] * dt
      const k = this.pLife[i] / this.pMax[i]
      if (k < 0.5) col[i * 4 + 3] *= 1 - Math.min(1, dt / Math.max(0.016, this.pLife[i]))
    }
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.color.needsUpdate = true
    g.attributes.size.needsUpdate = true

    let any = false
    for (let i = 0; i < MAX_T; i++) {
      if (this.tLife[i] <= 0) continue
      this.tLife[i] -= dt
      any = true
      if (this.tLife[i] <= 0) this.tPos.fill(0, i * 6, i * 6 + 6)
    }
    if (any) this.tracers.geometry.attributes.position.needsUpdate = true

    for (const f of this.flashes) if (f.t > 0) { f.t -= dt; if (f.t <= 0) f.m.visible = false }
    if (this.lightT > 0) { this.lightT -= dt; if (this.lightT <= 0) this.light.intensity = 0; else this.light.intensity *= 0.8 }
    for (const m of this.markers) {
      m.t += dt
      m.ring.material.opacity = 0.24 + 0.12 * Math.sin(m.t * 3)
      m.ring.scale.y = 1 + 0.25 * Math.sin(m.t * 2)
    }
  }
}
