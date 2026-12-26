// Crowd, step 1: reduces bodies to at most 256 triangles. node crowd_reduce.mjs dir   (dir/ID.raw -> dir/ID.idx)
// raw: u32 corners, u32 triangles, f32 places (welded), f32 how much a corner matters, u32 triangles
import fs from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer'
await S.ready
const dir = process.argv[2]
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.raw'))) {
  const b = fs.readFileSync(dir + f), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [n, t] = new Uint32Array(ab, 0, 2), P = new Float32Array(ab, 8, n * 3), I = new Uint32Array(ab, 8 + n * 12, t * 3)
  // heads and hands are blown up while reducing, so that they keep more
  const Q = P.slice(), H = P.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), 0)
  for (let i = 0; i < n; i++) { const o = i * 3; if (Q[o + 1] > H * 0.86 && Math.abs(Q[o]) < 0.2) { Q[o] *= 1.7; Q[o + 2] *= 1.7; Q[o + 1] = H * 0.86 + (Q[o + 1] - H * 0.86) * 1.7 } else if (Math.abs(Q[o]) > H * 0.2) { Q[o + 1] = H * 0.8 + (Q[o + 1] - H * 0.8) * 1.5; Q[o + 2] *= 1.5 } }
  const good = (o) => o.length <= 256 * 3 && o.length >= 200 * 3
  let out = [], how = ''
  // loose things (bags, laces) go only when there is no other way; the coarse method last, it eats feet
  for (const [name, f] of [['simplify', () => S.simplify(I, Q, 3, 256 * 3, 1, [])], ['prune', () => S.simplify(I, Q, 3, 256 * 3, 1, ['Prune'])], ['permissive', () => S.simplify(I, Q, 3, 256 * 3, 1, ['Prune', 'Permissive'])], ['fine then coarse', () => S.simplifySloppy(S.simplify(I, Q, 3, 700 * 3, 1, [])[0], Q, 3, null, 256 * 3, 1)], ['sloppy', () => S.simplifySloppy(I, Q, 3, null, 256 * 3, 1)]]) { [out] = f(); how = name; if (good(out)) break }
  fs.writeFileSync(dir + f.replace('.raw', '.idx'), Buffer.from(Uint32Array.from(out).buffer))
  if (how !== 'simplify') console.log(f, how, out.length / 3)
}
