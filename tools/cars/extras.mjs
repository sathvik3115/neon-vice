import * as G from './geo.mjs'
const fixed = o => ({ fixed: true, ext: 1, inn: 1, role: 'fixed', ...o })
const mirror = poly => poly.map(([a, b]) => [-a, b])

export function pickup(tris, { H }) {
  for (const t of tris) if (t.role === 'body') { t.group = 'trim' }
  const body = ['trim']
  const reg = (view, poly, test, set, z) => { tris = G.carve(tris, { view, poly, test, z, set: fixed(set), from: body }) }
  reg('side', [[-0.42, 1.36], [0.88, 1.36], [0.45, 1.70], [-0.42, 1.72]], n => Math.abs(n[0]) > 0.5, { group: 'glass', tone: null })
  reg('front', [[-0.76, 1.37], [0.76, 1.37], [0.64, 1.70], [-0.64, 1.70]], (n, c) => n[2] > 0.2 && c[2] > 0.2, { group: 'glass', tone: null })
  reg('front', [[-0.62, 1.38], [0.62, 1.38], [0.56, 1.66], [-0.56, 1.66]], (n, c) => n[2] < -0.5 && c[2] < -0.3 && c[2] > -1, { group: 'glass', tone: null })
  const lampF = [[0.64, 0.80], [1.0, 0.80], [1.0, 1.06], [0.64, 1.06]]
  for (const p of [lampF, mirror(lampF)]) reg('front', p, n => n[1] < 0.8, { group: 'lights_front', tone: 'headlamp' }, [2.02, 3])
  const ring = (cx, cy, r) => Array.from({ length: 14 }, (_, k) => [cx + r * Math.cos(k * Math.PI / 7), cy + r * Math.sin(k * Math.PI / 7)])
  for (const t of tris) if (t.group === 'lights_front') t.tone = 'lampglass'
  for (const s of [1, -1]) {
    tris = G.carve(tris, { view: 'front', poly: ring(s * 0.76, 0.93, 0.095), z: [2, 3], set: { tone: 'headlamp' }, from: ['lights_front'] })
    tris = G.carve(tris, { view: 'side', poly: [[2, 0.8], [2.2, 0.8], [2.2, 1.06], [2, 1.06]], test: (n, c) => c[0] * s > 0, set: { tone: 'amber' }, from: ['lights_front'] })
  }
  const lampR = [[0.80, 0.80], [1.05, 0.80], [1.05, 1.16], [0.80, 1.16]]
  for (const p of [lampR, mirror(lampR)]) reg('front', p, n => n[1] < 0.8, { group: 'lights_rear', tone: 'taillamp' }, [-3, -2.4])
  const front = (n, c) => n[2] > 0.3 && c[2] > 2.1
  for (const y of [0.84, 0.92, 1.0]) reg('front', [[-0.6, y - 0.018], [0.6, y - 0.018], [0.6, y + 0.018], [-0.6, y + 0.018]], front, { group: 'trim', tone: 'chrome' })
  reg('front', [[-0.61, 0.78], [0.61, 0.78], [0.61, 1.06], [-0.61, 1.06]], front, { group: 'trim', tone: 'plastic' })
  reg('side', [[2.05, 0.2], [2.8, 0.2], [2.8, 0.69], [2.05, 0.69]], null, { group: 'trim', tone: 'chrome' })
  reg('side', [[-2.8, 0.2], [-2.33, 0.2], [-2.33, 0.70], [-2.8, 0.70]], null, { group: 'trim', tone: 'chrome' })
  reg('side', [[-2.3, 0.2], [2.05, 0.2], [2.05, 0.46], [-2.3, 0.46]], n => Math.abs(n[0]) > 0.5, { group: 'trim', tone: 'plastic' })
  reg('side', [[-2.5, 0.4], [-0.62, 0.4], [-0.62, 1.26], [-2.5, 1.26]], (n, c) => Math.abs(c[0]) < 0.8 && (n[1] > 0.5 || c[0] * n[0] < 0), { group: 'trim', tone: 'dark' })
  for (const t of tris) if (t.comp && t.compTris < 60 && !t.fixed) Object.assign(t, fixed({ group: 'trim', tone: 'chrome' }))
  tris.push(
    ...G.box([0, 0.62, -0.12], [1.5, 0.16, 0.5], fixed({ group: 'trim', tone: 'seat' })),
    ...G.box([0, 1.0, -0.42], [1.5, 0.72, 0.14], fixed({ group: 'trim', tone: 'seat' })),
    ...G.box([0, 1.12, 0.95], [1.6, 0.34, 0.3], fixed({ group: 'trim', tone: 'cabin' })),
    ...G.box([0, 0.5, 0.2], [1.6, 0.06, 1.4], fixed({ group: 'trim', tone: 'cabin' })),
  )
  return tris
}

export function police(res) {
  const { roofZ, doors, belt, rearBelt } = res.cfg.livery
  const L = res.cfg.length
  const black = { color: [0.012, 0.012, 0.015] }
  const box = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]
  for (const [a, b, top] of [[doors[1], 4, belt], [-4, doors[0], belt], [-4, -L * 0.36, rearBelt]]) res.tris = G.carve(res.tris, { view: 'side', poly: box(a, b, 0, top), set: black, from: ['paint'] })
  for (const t of res.tris) if (t.group === 'paint') t.color ??= [1, 1, 1]
  const y = res.roofY(roofZ)
  res.tris.push(
    ...G.box([0, y + 0.025, roofZ], [1.12, 0.05, 0.26], fixed({ group: 'trim', tone: 'plastic' })),
    ...G.box([0, y + 0.1, roofZ], [0.14, 0.1, 0.22], fixed({ group: 'trim', tone: 'silver' })),
    ...G.box([0.315, y + 0.105, roofZ], [0.48, 0.11, 0.24], fixed({ group: 'beacon_red', tone: 'red' })),
    ...G.box([-0.315, y + 0.105, roofZ], [0.48, 0.11, 0.24], fixed({ group: 'beacon_blue', tone: 'blue' })),
  )
}

export function taxi(res) {
  const { roofZ, stripe, doors } = res.cfg.livery
  const y = res.roofY(roofZ)
  const s = 0.075
  for (let i = 0; doors[0] + (i + 1) * s <= doors[1]; i++) for (let j = 0; j < 2; j++) {
    const z = doors[0] + i * s, yy = stripe + j * s
    res.tris = G.carve(res.tris, { view: 'side', poly: [[z, yy], [z + s, yy], [z + s, yy + s], [z, yy + s]], test: n => Math.abs(n[0]) > 0.6, set: fixed({ group: 'trim', mark: 1, tone: (i + j) % 2 ? 'plastic' : 'checker' }), from: ['paint'] })
  }
  res.tris.push(
    ...G.box([0, y + 0.02, roofZ], [0.62, 0.04, 0.2], fixed({ group: 'trim', tone: 'plastic' })),
    ...G.box([0, y + 0.115, roofZ], [0.56, 0.15, 0.15], fixed({ group: 'beacon_taxi', tone: 'sign' })),
  )
}

export function limo(res) {
  const F = o => fixed({ group: 'trim', ...o })
  for (const [a, b] of [[0.42, 0.5], [-0.34, -0.26], [-1.1, -1.02]]) res.tris = G.carve(res.tris, { view: 'side', poly: [[a, 0.9], [b, 0.9], [b, 1.6], [a, 1.6]], from: ['glass'], test: n => Math.abs(n[0]) > 0.5, set: F({ tone: 'plastic' }) })
  const y = res.roofY(-1.5)
  for (const s of [1, -1]) res.tris.push(...G.box([s * 0.62, 0.62, -0.35], [0.42, 0.2, 1.5], F({ tone: 'leather' })), ...G.box([s * 0.76, 0.8, -0.35], [0.1, 0.34, 1.5], F({ tone: 'leather' })))
  res.tris.push(...G.box([0, 0.44, -0.3], [1.5, 0.05, 2.2], F({ tone: 'hull' })), ...G.box([0, 0.8, 0.5], [1.4, 0.75, 0.08], F({ tone: 'wood' })), ...G.box([0, y + 0.05, -1.5], [0.02, 0.1, 0.02], F({ tone: 'chrome' })), ...G.box([0, y + 0.1, -1.55], [0.6, 0.015, 0.05], F({ tone: 'chrome' })))
}
