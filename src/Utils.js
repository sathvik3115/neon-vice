import * as THREE from 'three'

export function lerp(a, b, t) { return a + (b - a) * t }

export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)) }

export function lerpAngle(a, b, t) {
  let d = b - a
  while (d >  Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export function distXZ(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}

export function randomChoice(arr) { return arr[Math.floor(Math.random() * arr.length)] }

export function vec3(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z) }

// Reusable raycaster
export const _ray = new THREE.Raycaster()
_ray.firstHitOnly = true

export const CAR_COLORS = [
  0xe8192c, // vice red
  0x1a9fd8, // ocean blue
  0xf5c518, // neon yellow
  0x2ecc71, // tropical green
  0xf0f0f0, // pearl white
  0x9b59b6, // sunset purple
]
