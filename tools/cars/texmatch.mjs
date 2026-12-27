// Which texture belongs to which mesh: colours inside one triangle hardly change under the right one. texmatch.mjs
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { loadObj, loadTexture, CACHE } from './source.mjs'
import { RAW } from './rr.cars.mjs'
const known = [['full', 34], ['full', 70], ['full', 10], ['hyper', 13], ['full', 35, 1], ['full', 50, 1], ['full', 98, 1], ['hyper', 5, 1]]
const src = process.env.HOME + '/Downloads/neon-vice-wave2/src/rr-', T = {}
for (const p of ['full', 'hyper', 'wrecked']) { fs.mkdirSync(CACHE + p, { recursive: true }); T[p] = fs.readdirSync(src + p).filter(f => f.endsWith('_diff.png') && !/licen|number|Glass|tyre|tire/i.test(f)).map(f => { if (!fs.existsSync(CACHE + p + '/' + f)) fs.copyFileSync(src + p + '/' + f, CACHE + p + '/' + f); return f.slice(0, -9) }) }
const S = {}
const jobs = [...known.map(([p, m, d]) => [p, m, d ? 'detail*' : 'body*']), ...RAW.flatMap(c => [[c.pack, c.body, 'body'], [c.pack, c.detail, 'detail']])]
for (const [p, m, what] of jobs) {
  const o = loadObj(p, m); if (!o.vt) { console.log(p, m, what, 'no uv'); continue }
  const tri = []; for (let k = 0; k < o.idx.length; k += 3 * Math.max(1, Math.floor(o.idx.length / 3 / 2500))) { const a = [0, 1, 2].map(j => o.idx[k + j]), u = a.map(i => [o.vt[2 * i], o.vt[2 * i + 1]]), A = Math.abs((u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1])); if (A > 2e-6 && A < 0.2) tri.push(u) }
  const spread = tri.flat().reduce((b, q) => [Math.min(b[0], q[0]), Math.max(b[1], q[0]), Math.min(b[2], q[1]), Math.max(b[3], q[1])], [9, -9, 9, -9]).map(x => +x.toFixed(1))
  const R = []
  for (const t of T[p]) { const tex = await loadTexture(p + '/' + t); let s = 0, n = 0, L = 0; for (const u of tri) { const l = [[.33, .33], [.7, .15], [.15, .7], [.15, .15], [.45, .45]].map(([x, y]) => { const c = tex(u[0][0] + (u[1][0] - u[0][0]) * x + (u[2][0] - u[0][0]) * y, u[0][1] + (u[1][1] - u[0][1]) * x + (u[2][1] - u[0][1]) * y); return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] }), m = l.reduce((a, b) => a + b) / 5; s += Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / 5); L += m; n++ } R.push([s / n, t, L / n]) }
  for (const r of R) (S[p + '/' + r[1]] ??= []).push([r[0], m, what, r[2]])
}
for (const t in S) for (const kind of ['body', 'detail']) { const l = S[t].filter(r => r[2].startsWith(kind)).sort((a, b) => a[0] - b[0]), md = l[l.length >> 1][0]; console.log(t.padEnd(52), kind.padEnd(6), md.toFixed(1).padStart(5), l.slice(0, 3).map(r => `${r[1]}${r[2].endsWith('*') ? '*' : ''} ${(r[0] / md).toFixed(2)} l${r[3].toFixed(0)}`).join('   ')) }
