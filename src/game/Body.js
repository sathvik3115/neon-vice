import * as THREE from 'three'
import { resolveCapsule, groundProbe, capsuleFree } from '../world/Collision.js'

export const GRAVITY = 24
export const STEP = 0.46      // tallest kerb or stair taken without a jump
const SNAP = 0.46             // how far the feet follow a drop before the body is airborne
const PROBE_R = 0.2
const _prev = new THREE.Vector3(), _from = new THREE.Vector3(), _dir = new THREE.Vector3(), _start = new THREE.Vector3()
const _gr = {}, _hit = {}

// Kinematic capsule with its feet at pos. Its lower end floats above the ground by the step height and a small
// sphere feels for the floor, so kerbs and stairs pass underneath at any speed. The caller sets vel, step() moves.
export class Body {
  constructor(radius = 0.34, height = 1.78) {
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.radius = radius
    this.standHeight = height
    this.height = height
    this.grounded = false
    this.swimming = false
    this.airTime = 0
    this.landSpeed = 0
    this.surf = 0
    this.normal = new THREE.Vector3(0, 1, 0)
    this.wall = new THREE.Vector3()    // direction out of the wall touched last step
    this.wallHit = 0                   // speed lost into a wall last step
    this.sliding = false               // on a slope too steep to stand on
    this.thin = false                  // balancing on the edge of a fence or rail
    this.ceiling = false
    this.lift = 0                      // eases steps: add to pos.y when drawing
    this.extraGround = null            // (x, z, yTop, yBottom) => height of something solid that is not in the world
    this.fell = 0
  }

  // is there room to be this tall here?
  fits(world, height, x = this.pos.x, y = this.pos.y, z = this.pos.z) { return capsuleFree(world, x, y, z, this.radius, height, Math.min(STEP, height * 0.4)) }

  // feet position for drawing: steps are eased
  viewY() { return this.pos.y + this.lift }

  // Moves by vel for dt; returns the landing speed (m/s) on the step the body lands, else 0.
  // opts: gravity (m/s2), float (no ground handling, for swimming)
  step(world, dt, { gravity = GRAVITY, float = false } = {}) {
    const p = this.pos, v = this.vel, r = this.radius
    this.wallHit = 0
    this.ceiling = false
    let landed = 0
    this.lift *= Math.exp(-dt * 15)
    if (Math.abs(this.lift) < 0.002) this.lift = 0
    const n = Math.min(10, Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / (r * 0.5)), Math.ceil(Math.abs(v.y) * dt / 0.8)))
    const h = dt / n
    _start.copy(p)
    for (let i = 0; i < n; i++) {
      _prev.copy(p)
      const rising = v.y > 0.01
      if (!float && (!this.grounded || rising)) v.y = Math.max(v.y - gravity * h, -55)
      p.x += v.x * h
      p.z += v.z * h
      const dy = float || !this.grounded || rising ? v.y * h : 0
      if (dy > 0 || float) p.y += dy

      const onGround = this.grounded && !rising && !float
      const base = Math.max(0.04, Math.min(onGround ? STEP : float ? 0.04 : 0.28, this.height - 2 * r - 0.02))
      for (let k = 0; k < 3; k++) {
        const c = resolveCapsule(world, p, r, this.height, base)
        if (!c.hit) break
        const hl = Math.hypot(c.dx, c.dz)
        if (c.dy < -0.002 && c.ny < -0.5) {
          // head against a ceiling
          this.ceiling = true
          if (onGround) { p.x = _prev.x; p.z = _prev.z; const s = Math.min(1, hl / 0.01); v.x *= -0.1 * s; v.z *= -0.1 * s; break }
          p.y += c.dy
          if (v.y > 0) v.y = 0
          p.x += c.dx; p.z += c.dz
          continue
        }
        p.x += c.dx; p.z += c.dz
        if (!onGround && (float || c.dy > 0)) p.y += Math.min(c.dy, 0.3)
        if (hl > 1e-5) {
          const nx = c.dx / hl, nz = c.dz / hl
          const vn = v.x * nx + v.z * nz
          this.wall.set(nx, 0, nz)
          if (vn < 0) { this.wallHit = Math.max(this.wallHit, -vn); v.x -= nx * vn; v.z -= nz * vn }
        }
        if (float && c.dy > 0 && v.y < 0) v.y = 0
        if (hl + Math.abs(c.dy) < 0.004) break
      }
      if (float) continue

      // the floor
      if (!rising) {
        const top = Math.max(p.y, _prev.y) + (this.grounded ? STEP : 0.3)
        const bottom = this.grounded ? p.y - SNAP : Math.min(p.y + dy, p.y)
        const g = groundProbe(world, p.x, Math.min(top, p.y + this.height - 2 * PROBE_R - 0.05), p.z, PROBE_R, bottom, _gr)
        if (this.extraGround) {
          const e = this.extraGround(p.x, p.z, top, bottom)
          if (e !== null && (!g.hit || e > g.y)) { g.hit = g.walk = true; g.thin = false; g.y = e; g.nx = g.nz = g.cx = g.cz = 0; g.ny = g.cy = 1; g.surf = 0 }
        }
        const low = g.thin && g.y < p.y + STEP
        if (g.hit && (g.walk || low)) {
          const before = p.y
          p.y = g.y
          if (this.grounded) {
            // what the slope explains is not a step
            const slope = g.walk ? -(this.normal.x * (p.x - _prev.x) + this.normal.z * (p.z - _prev.z)) / this.normal.y : 0
            const jumpY = p.y - _prev.y - slope
            if (Math.abs(jumpY) > 0.015) this.lift = Math.max(-0.42, Math.min(0.42, this.lift - jumpY))
          } else {
            landed = Math.max(landed, -v.y)
            // caught the edge of something higher than the feet
            if (p.y > before + 0.02) this.lift = Math.max(-0.3, this.lift + before - p.y)
          }
          if (g.walk) this.normal.set(g.nx, g.ny, g.nz); else this.normal.set(0, 1, 0)
          this.surf = g.surf
          this.grounded = true
          this.sliding = false
          this.thin = g.thin && !g.walk
          v.y = 0
        } else if (g.hit) {
          // too steep: rest against it and slide down
          p.y = Math.max(g.y, p.y + dy)
          this.grounded = false
          this.sliding = true
          this.normal.set(g.cx, g.cy, g.cz)
          const vn = v.x * g.cx + v.y * g.cy + v.z * g.cz
          if (vn < 0) { v.x -= g.cx * vn; v.y -= g.cy * vn; v.z -= g.cz * vn }
        } else {
          if (this.grounded) { this.grounded = false; v.y = Math.min(0, v.y) } else p.y += dy
          this.sliding = false
          this.thin = false
        }
      } else { this.grounded = false; this.sliding = false }
    }

    // never through a wall: the line from the old to the new body axis must be clear
    _dir.set(p.x - _start.x, 0, p.z - _start.z)
    const moved = _dir.length()
    if (moved > 0.02) {
      _from.set(_start.x, _start.y + Math.min(1.1, this.height * 0.6), _start.z)
      if (world.raycast(_from, _dir.multiplyScalar(1 / moved), moved + 0.05, _hit) && Math.abs(_hit.normal.y) < 0.6) {
        p.x = _start.x; p.z = _start.z
        this.wall.set(_hit.normal.x, 0, _hit.normal.z).normalize()
        v.x = v.z = 0
      }
    }
    if (landed) this.landSpeed = landed
    if (float) this.grounded = false
    this.airTime = this.grounded || float ? 0 : this.airTime + dt
    if (this.grounded || float) this.fell = p.y; else this.fell = Math.max(this.fell, p.y)
    if (p.y < -70) { p.y = 40; v.set(0, 0, 0) }
    return landed
  }
}
