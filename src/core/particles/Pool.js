// One draw of many particles. A slot is written once, when its particle is let go; until it dies only the shader touches
// it. New ones take low slots, so what lives stays together at the front and nothing beyond it is drawn.
//
// No loop over what lives, ever. Which slots are free stands in bits, 32 to a word, with the words in bits again. When a
// slot comes free stands in a wheel of short lists, one for every eighth of a second: a frame opens only the lists whose
// time has come, so the work follows what is let go and not what is in the air.
import * as THREE from 'three'

export const STRIDE = 20
const JOIN = 24 // slots between two changed stretches that are cheaper sent along than sent apart
const PARTS = 48 // stretches sent apart in one picture; more than that go as one
const SPOKES = 512, TICK = 8 // lists in the wheel, lists a second
const ROOM = 8 // a word with this many free slots is taken before one with fewer: what is let go together lies together

const lowest = (w) => 31 - Math.clz32(w & -w)

export class Pool {
  constructor(cap, material, order) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material || undefined)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = order
    this.mesh.raycast = () => {}
    this.sent = 0
    this.fit(cap)
  }

  dress(material) { this.mesh.material.dispose(); this.mesh.material = material }

  // another size: everything in the air is gone, the old buffer goes back
  fit(cap) {
    cap = Math.ceil(cap / 32) * 32
    if (cap === this.cap) return
    this.cap = cap
    this.data = new Float32Array(cap * STRIDE)
    this.death = new Float32Array(cap)
    this.rank = new Uint8Array(cap)
    this.next = new Int32Array(cap)
    this.wheel = new Int32Array(SPOKES)
    const W = this.words = cap / 32
    this.free = new Uint32Array(W); this.count = new Uint8Array(W)
    this.some = new Uint32Array(Math.ceil(W / 32)); this.many = new Uint32Array(this.some.length); this.used = new Uint32Array(this.some.length)
    const g = new THREE.InstancedBufferGeometry()
    // a square without its corners: they are empty in every picture and cost a sixth of the pixels
    const c = 0.42
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-c, -1, 0, c, -1, 0, 1, -c, 0, 1, c, 0, c, 1, 0, -c, 1, 0, -1, c, 0, -1, -c, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7])
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < 5; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
    this.clear()
  }

  clear() {
    this.death.fill(0); this.free.fill(0xffffffff); this.count.fill(32); this.used.fill(0); this.wheel.fill(-1)
    this.some.fill(0)
    for (let w = 0; w < this.words; w++) this.some[w >> 5] |= 1 << (w & 31)
    this.many.set(this.some)
    this.top = this.live = this.robbed = 0
    this.tick = -1
    this.a = this.b = -1 // stretch being written
    this.mesh.visible = false; this.mesh.geometry.instanceCount = 0
  }

  // rank 0 surroundings, 1 vehicles and weather, 2 what matters to the player; the lower ones never fill the pool
  _slot(rank) {
    const { cap, some, many } = this
    if (rank < 2 && this.live > cap * (rank ? 0.82 : 0.55)) return -1
    for (let pass = 0; pass < 2; pass++) {
      const l = pass ? some : many
      for (let k = 0; k < l.length; k++) if (l[k]) {
        const w = k * 32 + lowest(l[k]), f = this.free[w], i = w * 32 + lowest(f)
        this.free[w] = f & (f - 1)
        const n = --this.count[w], bit = 1 << (w & 31)
        if (n < ROOM) many[k] &= ~bit
        if (!n) some[k] &= ~bit
        this.used[k] |= bit
        this.live++
        if (i >= this.top) this.top = i + 1
        this.fresh = true
        return i
      }
    }
    if (rank < 2) return -1
    this.fresh = false
    for (let n = 0; n < 60; n++) { const j = this.robbed = (this.robbed + 1) % cap; if (this.rank[j] < rank || n > 50) return j }
    return -1
  }

  _drop(i) {
    const w = i >> 5, k = w >> 5, bit = 1 << (w & 31)
    this.free[w] |= 1 << (i & 31)
    const n = ++this.count[w]
    this.some[k] |= bit
    if (n >= ROOM) this.many[k] |= bit
    if (n === 32) this.used[k] &= ~bit
    this.live--
  }

  // on the list of the moment it ends; what lasts longer than the wheel turns is looked at again when its spoke comes by
  _book(i, now) {
    const s = (Math.max(Math.ceil(this.death[i] * TICK), Math.floor(now * TICK) + 1)) & (SPOKES - 1)
    this.next[i] = this.wheel[s]; this.wheel[s] = i
  }

  push(src, now, delay, rank) {
    const i = this._slot(rank)
    if (i < 0) return -1
    const d = this.data, o = i * STRIDE
    for (let k = 0; k < STRIDE; k++) d[o + k] = src[k]
    d[o + 3] = now + delay
    this.death[i] = now + delay + src[7]
    this.rank[i] = rank
    if (this.fresh) this._book(i, now) // a robbed slot stands on its old list, which looks again
    if (this.a < 0) this.a = this.b = i
    else if (i >= this.a - JOIN && i <= this.b + JOIN) { if (i < this.a) this.a = i; if (i > this.b) this.b = i } else { this._send(); this.a = this.b = i }
    return i
  }
  _send() { if (this.a < 0) return; this.buf.addUpdateRange(this.a * STRIDE, (this.b - this.a + 1) * STRIDE); this.sent += this.b - this.a + 1; this.a = this.b = -1; this.buf.needsUpdate = true }

  // before the picture is drawn: what has ended, what has to be sent
  update(now, on) {
    const t = Math.floor(now * TICK)
    if (this.tick < 0) this.tick = t - 1
    for (let s = Math.max(this.tick + 1, t - SPOKES + 1); s <= t; s++) {
      const q = s & (SPOKES - 1)
      let i = this.wheel[q]
      this.wheel[q] = -1
      while (i >= 0) { const n = this.next[i]; if (this.death[i] > now) this._book(i, now); else this._drop(i); i = n }
    }
    this.tick = t
    let k = this.used.length - 1
    while (k >= 0 && !this.used[k]) k--
    if (k < 0) this.top = 0
    else { const w = k * 32 + 31 - Math.clz32(this.used[k]); this.top = w * 32 + 32 - Math.clz32(~this.free[w]) }
    const r = this.buf.updateRanges
    if (r.length > PARTS) {
      let a = this.a < 0 ? Infinity : this.a * STRIDE, b = this.a < 0 ? 0 : (this.b + 1) * STRIDE
      for (const q of r) { if (q.start < a) a = q.start; if (q.start + q.count > b) b = q.start + q.count }
      this.buf.clearUpdateRanges(); this.a = a / STRIDE; this.b = b / STRIDE - 1
    }
    this._send()
    this.mesh.geometry.instanceCount = this.top
    this.mesh.visible = on && this.top > 0
  }

  // the clock starts again, once in half an hour: births and deaths move along
  shift(by, now) {
    this.wheel.fill(-1)
    for (let i = 0; i < this.top; i++) {
      this.data[i * STRIDE + 3] -= by; this.death[i] -= by
      if (!(this.free[i >> 5] >>> (i & 31) & 1)) this._book(i, now)
    }
    this.tick = Math.floor(now * TICK) - 1
    if (this.top) { this.buf.clearUpdateRanges(); this.a = 0; this.b = this.top - 1 }
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
