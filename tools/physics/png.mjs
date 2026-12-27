// A small PNG writer and a canvas of plain pixels, for pictures of sounds without a browser.
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const FONT = {}
// 3 x 5 letters
for (const [c, b] of Object.entries({ a: '757575', b: '656560', c: '344430', d: '655560', e: '746470', f: '746440', g: '345530', h: '557550', i: '722270', j: '111530', k: '556550', l: '444470', m: '577550', n: '655550', o: '255520', p: '656440', q: '255630', r: '656550', s: '342160', t: '722220', u: '555570', v: '555520', w: '557750', x: '552550', y: '552220', z: '712470', 0: '755570', 1: '262270', 2: '612470', 3: '612160', 4: '557110', 5: '746160', 6: '346520', 7: '712220', 8: '252520', 9: '253160', '/': '112440', '.': '000020', ',': '000240', '-': '007000', ':': '020200', ' ': '000000', '%': '512450', '+': '027200', '(': '244420', ')': '211120' })) FONT[c] = [...b.slice(0, 5)].map(Number)
FONT.a = [2, 5, 7, 5, 5]
export class Pic {
  constructor(w, h, bg = [14, 12, 30]) { this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) this.d.set(bg, i * 3) }
  put(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d.set(c, (y * this.w + x) * 3) }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c) }
  text(s, x, y, c = [255, 255, 255], k = 2) { for (const ch of String(s).toLowerCase()) { const g = FONT[ch] || FONT['-']; g.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row & (4 >> i)) this.rect(x + i * k, y + j * k, k, k, c) }); x += 4 * k } }
  save(path) {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h)
    for (let y = 0; y < this.h; y++) this.d.copy(raw, y * (this.w * 3 + 1) + 1, y * this.w * 3, (y + 1) * this.w * 3)
    const chunk = (t, b) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length); o.write(t, 4, 'latin1'); b.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o }
    const head = Buffer.alloc(13); head.writeUInt32BE(this.w); head.writeUInt32BE(this.h, 4); head[8] = 8; head[9] = 2
    writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
  }
}
// dark to bright, readable in grey as well
export const heat = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; const S = [[14, 12, 30], [70, 20, 110], [190, 40, 110], [250, 130, 60], [255, 245, 180]], i = Math.min(3, Math.floor(v * 4)), k = v * 4 - i; return S[i].map((a, j) => Math.round(a + (S[i + 1][j] - a) * k)) }
