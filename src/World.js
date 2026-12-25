import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh'

// Patch Three.js for BVH acceleration
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree
THREE.Mesh.prototype.raycast = acceleratedRaycast

// Always served from /maps/ — dev uses symlinks in public/maps/, prod uses Vercel rewrites
const mapUrl = (n) => `/maps/bolum${n}.glb`

// Vercel Hobby Edge Functions cap streaming at ~8 MB.
// Fetch the GLB in 6 MB slices via HTTP Range requests and assemble before parse.
const RANGE_SIZE = 6 * 1024 * 1024

async function fetchGLBWithRanges(url, onProgress) {
  const buffers = []
  let loaded = 0
  let total = 0

  // First slice: bytes=0–(RANGE_SIZE-1). Read Content-Range to discover total size.
  const firstRes = await fetch(url, { headers: { Range: `bytes=0-${RANGE_SIZE - 1}` } })

  if (firstRes.status === 206) {
    const cr = firstRes.headers.get('content-range') // "bytes 0-6291455/95594984"
    if (cr) total = parseInt(cr.split('/')[1]) || 0
  }

  if (!total || firstRes.status !== 206) {
    // No range support — fall back to a plain fetch (will stall at ~8 MB on Vercel Hobby)
    const res = firstRes.status === 206 ? firstRes : await fetch(url)
    const buf = await res.arrayBuffer()
    onProgress?.(buf.byteLength, buf.byteLength)
    return buf
  }

  const firstBuf = await firstRes.arrayBuffer()
  buffers.push(firstBuf)
  loaded += firstBuf.byteLength
  onProgress?.(loaded, total)

  // Fetch the remaining slices sequentially
  for (let start = RANGE_SIZE; start < total; start += RANGE_SIZE) {
    const end = Math.min(start + RANGE_SIZE - 1, total - 1)
    const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` } })
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status} range ${start}-${end}`)
    const buf = await res.arrayBuffer()
    buffers.push(buf)
    loaded += buf.byteLength
    onProgress?.(loaded, total)
  }

  // Merge all slices into one ArrayBuffer
  const merged = new Uint8Array(total)
  let off = 0
  for (const b of buffers) { merged.set(new Uint8Array(b), off); off += b.byteLength }
  return merged.buffer
}

const CHUNKS = [
  { id: 1, url: mapUrl(1), label: 'Viceport / Escobar' },
  { id: 2, url: mapUrl(2), label: 'Ocean Beach' },
  { id: 3, url: mapUrl(3), label: 'Leaf Links' },
  { id: 4, url: mapUrl(4), label: 'Washington Beach' },
  { id: 5, url: mapUrl(5), label: 'Little Haiti' },
  { id: 6, url: mapUrl(6), label: 'Little Havana' },
]

export class World {
  constructor(scene) {
    this.scene = scene
    this.chunks = []        // { id, root, meshes, loaded }
    this.collidables = []   // meshes used for ground raycasting
    this._loader = new GLTFLoader()
    this._downRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 200)
    this._onProgress = null // callback(loaded, total)
    this._onReady = null    // callback() — first chunk ready
    this._firstReady = false
  }

  load(onProgress, onReady) {
    this._onProgress = onProgress
    this._onReady = onReady
    let loaded = 0
    const dlBytes = {}   // chunkId → bytes downloaded
    const dlTotal = {}   // chunkId → total bytes

    const chunkProgress = (def, dlNow, totalNow) => {
      dlBytes[def.id] = dlNow
      if (totalNow > 0) dlTotal[def.id] = totalNow
      const sumDl = Object.values(dlBytes).reduce((a, b) => a + b, 0)
      const sumTot = Object.values(dlTotal).reduce((a, b) => a + b, 0)
      const mb = (sumDl / 1048576).toFixed(1)
      const totMb = sumTot > 0 ? (sumTot / 1048576).toFixed(1) : null
      const pct = sumTot > 0 ? Math.round((sumDl / sumTot) * 100) : null
      onProgress?.({ type: 'bytes', label: def.label, mb, totMb, pct })
    }

    // Load chunk 1 first (player start), then others in background
    this._loadChunk(CHUNKS[0], () => {
      loaded++
      onProgress?.({ type: 'chunk', loaded, total: CHUNKS.length })
      if (!this._firstReady) {
        this._firstReady = true
        onReady?.()
      }
      // kick off rest
      for (let i = 1; i < CHUNKS.length; i++) {
        this._loadChunk(CHUNKS[i], () => {
          loaded++
          onProgress?.({ type: 'chunk', loaded, total: CHUNKS.length })
        }, chunkProgress)
      }
    }, chunkProgress)
  }

  _loadChunk(def, onDone, onChunkProgress) {
    fetchGLBWithRanges(def.url, (loaded, total) => {
      onChunkProgress?.(def, loaded, total)
    }).then(arrayBuffer => {
      this._loader.parse(arrayBuffer, '', (gltf) => {
        const root = gltf.scene
        root.name = `chunk_${def.id}`

        const meshes = []
        root.traverse(node => {
          if (node.isMesh) {
            node.castShadow = false
            node.receiveShadow = true
            node.matrixAutoUpdate = false
            node.updateMatrix()
            if (node.geometry) {
              node.geometry.computeBoundsTree()
              meshes.push(node)
            }
          }
        })

        this.scene.add(root)
        this.chunks.push({ id: def.id, root, meshes, loaded: true })
        this.collidables.push(...meshes)
        onDone?.()
      }, err => {
        console.warn(`[World] Parse error ${def.id}:`, err)
        onDone?.()
      })
    }).catch(err => {
      console.warn(`[World] Failed to load chunk ${def.id}:`, err.message)
      onDone?.()
    })
  }

  // Returns ground Y at (x, z), or null if no ground found
  groundY(x, z) {
    this._downRay.ray.origin.set(x, 200, z)
    const hits = this._downRay.intersectObjects(this.collidables, false)
    if (hits.length > 0) return hits[0].point.y
    return null
  }

  // Returns true if moving to (x, y, z) would intersect geometry
  wouldCollide(origin, dir, dist = 0.6) {
    this._downRay.ray.origin.copy(origin)
    this._downRay.ray.direction.copy(dir)
    this._downRay.near = 0
    this._downRay.far = dist
    const hits = this._downRay.intersectObjects(this.collidables, false)
    return hits.length > 0
  }

  // Rough spawn search: find the first chunk that has geometry near (0,0)
  findSpawnY() {
    for (let x = 0; x <= 500; x += 50) {
      for (let z = 0; z <= 500; z += 50) {
        const y = this.groundY(x, z)
        if (y !== null) return { x, y: y + 1.2, z }
      }
    }
    return { x: 0, y: 5, z: 0 }
  }
}
