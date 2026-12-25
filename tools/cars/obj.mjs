import fs from 'node:fs'

export function parseObj(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  const v = [], vt = [], vn = [], idx = []
  let mapped = true
  for (const l of lines) {
    const c = l.charCodeAt(0)
    if (c === 118) {
      const a = l.trim().split(/\s+/)
      const t = a[0] === 'v' ? v : a[0] === 'vt' ? vt : vn
      const n = a[0] === 'vt' ? 2 : 3
      for (let i = 1; i <= n; i++) t.push(+a[i])
    } else if (c === 102) {
      const f = l.trim().split(/\s+/).slice(1).map(s => s.split('/').map(Number))
      for (const p of f) if ((p[1] && p[1] !== p[0]) || (p[2] && p[2] !== p[0])) mapped = false
      for (let i = 2; i < f.length; i++) idx.push(f[0][0] - 1, f[i - 1][0] - 1, f[i][0] - 1)
    }
  }
  if (!mapped) throw new Error('non 1:1 indices in ' + file)
  return { v: new Float64Array(v), vt: vt.length ? new Float64Array(vt) : null, vn: vn.length ? new Float64Array(vn) : null, idx: new Uint32Array(idx) }
}
