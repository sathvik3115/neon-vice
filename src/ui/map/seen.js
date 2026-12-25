// Which parts of the city the player has been to: squares of 48 metres, one bit each.
export const CELL = 48
const REACH = 140
const LOOSE = 'nv.map.seen'      // for matches that are not saved: what this browser has seen

export class Seen {
  constructor() { this.bits = null; this.version = 0; this.n = 0; this.of = 0 }

  // once the size of the map is known
  init(A, land) {
    this.x = A.minX; this.z = A.minZ
    this.w = Math.ceil((A.maxX - A.minX) / CELL); this.h = Math.ceil((A.maxZ - A.minZ) / CELL)
    this.bits = new Uint8Array(this.w * this.h)
    this.cv = Object.assign(document.createElement('canvas'), { width: this.w, height: this.h })
    // squares with ground in them are the ones that count
    const c = Object.assign(document.createElement('canvas'), { width: this.w, height: this.h }).getContext('2d', { willReadFrequently: true })
    c.setTransform(1 / CELL, 0, 0, 1 / CELL, -this.x / CELL, -this.z / CELL)
    c.fill(land, 'evenodd')
    const d = c.getImageData(0, 0, this.w, this.h).data
    this.land = new Uint8Array(this.w * this.h)
    this.of = 0
    for (let i = 0; i < this.land.length; i++) if (d[i * 4 + 3] > 100) { this.land[i] = 1; this.of++ }
    // the open sea is never dimmed: only what lies on or beside the land
    this.coast = this.land.map((_, i) => { const x = i % this.w, z = (i / this.w) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < this.w && z + b >= 0 && z + b < this.h && d[((z + b) * this.w + x + a) * 4 + 3] > 8) return 1; return 0 })
    if (this.wait !== undefined) { const s = this.wait; this.wait = undefined; this.unpack(s) } else this._count()
  }

  visit(x, z) {
    if (!this.bits || (Math.abs(x - this.lx) < 12 && Math.abs(z - this.lz) < 12)) return
    this.lx = x; this.lz = z
    const cx = (x - this.x) / CELL - 0.5, cz = (z - this.z) / CELL - 0.5, r = REACH / CELL
    let news = false
    for (let j = Math.max(0, Math.ceil(cz - r)); j <= Math.min(this.h - 1, cz + r); j++) for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(this.w - 1, cx + r); i++) {
      if ((i - cx) ** 2 + (j - cz) ** 2 > r * r || this.bits[j * this.w + i]) continue
      this.bits[j * this.w + i] = 1
      news = true
    }
    if (news) this._count()
  }

  at(x, z) { const i = Math.floor((x - this.x) / CELL), j = Math.floor((z - this.z) / CELL); return !this.bits || i < 0 || j < 0 || i >= this.w || j >= this.h || !!this.bits[j * this.w + i] }
  get share() { return this.of ? this.n / this.of : 0 }

  _count() {
    this.version++
    this.n = 0
    const c = this.cv.getContext('2d'), im = c.createImageData(this.w, this.h)
    for (let i = 0; i < this.bits.length; i++) { im.data[i * 4] = 9; im.data[i * 4 + 1] = 7; im.data[i * 4 + 2] = 32 }
    for (let i = 0; i < this.bits.length; i++) {
      if (this.bits[i]) { this.n += this.land[i]; continue }
      const q = i * 4
      if (!this.coast[i]) continue
      im.data[q + 3] = 128
    }
    c.putImageData(im, 0, 0)
  }

  // drawn soft: every square runs into the next
  draw(ctx) { if (this.bits) ctx.drawImage(this.cv, this.x, this.z, this.w * CELL, this.h * CELL) }

  pack() {
    if (!this.bits) return this.wait || ''
    let s = ''
    for (let i = 0; i < this.bits.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) if (this.bits[i + k]) b |= 1 << k; s += String.fromCharCode(b) }
    return btoa(s)
  }

  // adds to what is known already
  unpack(s) {
    if (typeof s !== 'string' || s.length > 4000) return
    if (!this.bits) { this.wait = s; return }
    try { const b = atob(s); for (let i = 0; i < this.bits.length; i++) if (b.charCodeAt(i >> 3) & (1 << (i & 7))) this.bits[i] = 1 } catch { return }
    this._count()
  }

  reset() { this.lx = this.lz = 1e9; this.wait = undefined; if (this.bits) { this.bits.fill(0); this._count() } }
  loadLoose() { try { this.unpack(localStorage.getItem(LOOSE) || '') } catch { /* storage blocked */ } }
  saveLoose() { if (this.bits) try { localStorage.setItem(LOOSE, this.pack()) } catch { /* storage blocked */ } }
}
