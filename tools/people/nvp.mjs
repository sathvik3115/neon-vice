// Writer of .nvp, the container of public/people. Layout: u32 length of the packed part, packed part (deflate-raw), then
// pictures as they are. Unpacked: u32 length of the header, header (JSON), number streams. Reader: src/chars/people/pack.js
import zlib from 'node:zlib'

// kind: 'f16' floats as 16 bit over their range, 'u16', 'i16', 'u8', 'i8', 'u32'. comps: numbers per item. Every component is stored as
// the difference to the item before it, low bytes and high bytes apart: that is what deflate likes.
function stream(data, comps, kind) {
  const n = data.length / comps, o = { n, c: comps, k: kind }
  let v = data
  if (kind === 'f16') {
    o.lo = []; o.hi = []
    v = new Uint16Array(data.length)
    for (let c = 0; c < comps; c++) {
      let a = Infinity, b = -Infinity
      for (let i = c; i < data.length; i += comps) { a = Math.min(a, data[i]); b = Math.max(b, data[i]) }
      o.lo.push(+a.toFixed(6)); o.hi.push(+b.toFixed(6))
      for (let i = c; i < data.length; i += comps) v[i] = b > a ? Math.round((data[i] - a) / (b - a) * 65535) : 0
    }
  }
  const wide = kind === 'u32' ? 3 : /16/.test(kind) ? 2 : 1, mask = wide === 3 ? 0xffffff : wide === 2 ? 0xffff : 0xff, half = (mask + 1) / 2
  const out = new Uint8Array(data.length * wide)
  for (let c = 0; c < comps; c++) {
    let last = 0
    for (let i = 0; i < n; i++) {
      const x = v[i * comps + c] & mask
      let d = (x - last) & mask; last = x
      d = d < half ? d * 2 : (mask + 1 - d) * 2 - 1 // small steps either way become small numbers
      for (let b = 0; b < wide; b++) out[(b * comps + c) * n + i] = (d >> (8 * b)) & 0xff
    }
  }
  return [o, out]
}

// arrays: { name: [data, comps, kind] }, blobs: { name: Buffer }
export function pack(meta, arrays, blobs = {}) {
  const head = { ...meta, a: {}, b: {} }, parts = []
  let at = 0
  for (const [k, [d, c, t]] of Object.entries(arrays)) { const [o, bytes] = stream(d, c, t); head.a[k] = { ...o, at }; at += bytes.length; parts.push(bytes) }
  let to = 0
  for (const [k, b] of Object.entries(blobs)) { head.b[k] = [to, b.length]; to += b.length }
  const js = Buffer.from(JSON.stringify(head)), l = Buffer.alloc(4); l.writeUInt32LE(js.length)
  const z = zlib.deflateRawSync(Buffer.concat([l, js, ...parts]), { level: 9, memLevel: 9 }), l2 = Buffer.alloc(4); l2.writeUInt32LE(z.length)
  return Buffer.concat([l2, z, ...Object.values(blobs)])
}
