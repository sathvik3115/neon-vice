// Body meshes for people. In a match they are built in a worker, so nobody appearing costs a frame; elsewhere
// (menus, tools) on the spot. The last ones used are kept, because the crowd draws from a limited set of looks.
import * as THREE from 'three'
import { buildCharacterGeometry } from '../chars/bodyMesh.js'
import { helper } from './helper.js'

const KEEP = 48
const cache = new Map() // look -> { key, look, refs, high, low, wait }

export const bodies = { background: false }

function unpack(a) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3, true))
  g.setAttribute('color', new THREE.BufferAttribute(a.color, 4, true))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(a.skinIndex, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(a.skinWeight, 4, true))
  g.setIndex(new THREE.BufferAttribute(a.index, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4)
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1))
  return g
}

const done = (e) => { const w = e.wait; e.wait = null; if (w) for (const f of w) f(e) }
const now = (e, d) => { e[d] ??= buildCharacterGeometry(e.look, d); return e }

// ready(entry) is called later when the mesh is not there yet
export function takeBody(look, ready) {
  const key = JSON.stringify(look)
  let e = cache.get(key)
  if (e) { cache.delete(key); cache.set(key, e) } else cache.set(key, (e = { key, look: { ...look }, refs: 0, high: null, low: null, wait: null }))
  e.refs++
  if (e.high && e.low) return e
  if (!bodies.background) { now(e, 'high'); return e }
  if (!e.wait) {
    e.wait = []
    helper.run('body', { look: e.look }).then((r) => { if (!e.dead) { e.high ??= unpack(r.high); e.low ??= unpack(r.low) } }, () => { if (!e.dead) { now(e, 'high'); now(e, 'low') } }).then(() => { if (!e.dead) done(e) })
  }
  e.wait.push(ready)
  return e
}

export const lowBody = (e) => e.low || (e.wait ? null : now(e, 'low').low)

export function dropBody(e, ready) {
  if (!e) return
  if (e.wait) { const i = e.wait.indexOf(ready); if (i >= 0) e.wait.splice(i, 1) }
  if (--e.refs > 0 || cache.size <= KEEP) return
  for (const [k, o] of cache) {
    if (cache.size <= KEEP) break
    if (o.refs > 0) continue
    o.dead = true
    o.high?.dispose(); o.low?.dispose()
    cache.delete(k)
  }
}
