// Reader of .nvp files (writer and layout: tools/people/nvp.mjs)
import { fetchAsset } from '../../core/assets.js'

const inflate = async (part) => new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())

function numbers(u8, at, { n, c, k, lo, hi }) {
  const wide = k === 'u32' ? 3 : k === 'u8' || k === 'i8' ? 1 : 2, half = wide === 3 ? 0xffffff : wide === 2 ? 0xffff : 0xff
  const out = new ({ f16: Float32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array }[k])(n * c)
  for (let j = 0; j < c; j++) {
    const a = at + j * n, b = a + c * n, d = b + c * n, k0 = lo ? lo[j] : 0, k1 = lo ? (hi[j] - k0) / 65535 : 1
    let v = 0
    for (let i = 0, o = j; i < n; i++, o += c) {
      const z = u8[a + i] | (wide > 1 ? u8[b + i] << 8 : 0) | (wide > 2 ? u8[d + i] << 16 : 0)
      v = (v + (z & 1 ? -((z + 1) >> 1) : z >> 1)) & half
      out[o] = lo ? k0 + v * k1 : v
    }
  }
  return out
}

// { ...header, a: { name: typed array }, b: { name: Blob } }
export async function readPack(path) {
  const buf = await fetchAsset(path), len = new DataView(buf).getUint32(0, true), u8 = await inflate(new Uint8Array(buf, 4, len))
  const hl = new DataView(u8.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl))), at = 4 + hl, a = {}, b = {}
  let t = performance.now()
  for (const k in head.a) {
    a[k] = numbers(u8, at + head.a[k].at, head.a[k])
    if (performance.now() - t > 5) { await new Promise((r) => setTimeout(r)); t = performance.now() } // never long in the way
  }
  for (const k in head.b) b[k] = new Blob([new Uint8Array(buf, 4 + len + head.b[k][0], head.b[k][1])], { type: 'image/webp' })
  return { ...head, a, b }
}
