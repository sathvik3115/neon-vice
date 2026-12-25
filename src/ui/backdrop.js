import { svg } from './dom.js'

function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

const n = (v) => v.toFixed(1)

function palm(x, y, height, lean, size) {
  const cx = x + lean
  const cy = y - height
  const w = size * 0.075
  const mx = x + lean * 0.15
  const my = y - height * 0.55
  let trunk = `M${n(x - w)} ${n(y)}Q${n(mx - w * 0.7)} ${n(my)} ${n(cx - w * 0.4)} ${n(cy)}L${n(cx + w * 0.4)} ${n(cy)}Q${n(mx + w * 0.9)} ${n(my)} ${n(x + w * 1.3)} ${n(y)}Z`
  let leaf = ''
  const fronds = [-178, -158, -132, -108, -80, -54, -30, -6, 14, 166]
  for (const deg of fronds) {
    const a = (deg * Math.PI) / 180
    const len = size * (deg > 0 ? 0.72 : 1)
    const droop = size * (0.34 + Math.abs(Math.cos(a)) * 0.42)
    const qx = cx + Math.cos(a) * len * 0.6
    const qy = cy + Math.sin(a) * len * 0.75
    const ex = cx + Math.cos(a) * len * 1.08
    const ey = cy + Math.sin(a) * len * 0.45 + droop
    const at = (s) => [
      (1 - s) * (1 - s) * cx + 2 * s * (1 - s) * qx + s * s * ex,
      (1 - s) * (1 - s) * cy + 2 * s * (1 - s) * qy + s * s * ey,
    ]
    let up = `M${n(cx)} ${n(cy)}`
    let down = ''
    const N = 15
    for (let i = 1; i <= N; i++) {
      const s = i / N
      const [px, py] = at(s)
      const [bx, by] = at(s - 0.6 / N)
      const L = size * 0.3 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.1))
      const dir = Math.sign(ex - cx) || 1
      up += `L${n(px)} ${n(py)}`
      down = `L${n(px + dir * L * 0.35)} ${n(py + L)}L${n(bx)} ${n(by + size * 0.012)}` + down
    }
    leaf += up + down + 'Z'
  }
  return trunk + leaf
}

function skyline(seed, x0, x1, base, minH, maxH, lit, litColours) {
  const r = rng(seed)
  let d = ''
  let win = ''
  let x = x0
  while (x < x1) {
    const w = 26 + r() * 52
    const mid = 1 - Math.abs(((x + w / 2 - x0) / (x1 - x0)) * 2 - 1)
    const hgt = minH + (maxH - minH) * (0.25 + 0.75 * r()) * (0.45 + 0.55 * mid)
    const top = base - hgt
    d += `M${n(x)} ${base}V${n(top)}`
    if (r() > 0.6) d += `h${n(w * 0.2)}v${n(-hgt * 0.09)}h${n(w * 0.6)}v${n(hgt * 0.09)}h${n(w * 0.2)}`
    else if (r() > 0.6) d += `h${n(w * 0.45)}v-26h${n(w * 0.06)}v26h${n(w * 0.49)}`
    else d += `h${n(w)}`
    d += `V${base}Z`
    if (lit) {
      for (let wy = top + 9; wy < base - 10; wy += 11) {
        for (let wx = x + 5; wx < x + w - 6; wx += 9) {
          if (r() < lit) win += `<rect x="${n(wx)}" y="${n(wy)}" width="4" height="5" fill="${litColours[(r() * litColours.length) | 0]}" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`
        }
      }
    }
    x += w + (r() > 0.75 ? 8 : 0)
  }
  return { d, win }
}

export function makeBackdrop() {
  const H = 610
  const sx = 1010
  const sy = 470
  const R = 235
  let cuts = ''
  for (let i = 0; i < 9; i++) {
    const y = sy - 105 + i * 27
    cuts += `<rect x="${sx - R}" y="${y}" width="${R * 2}" height="${2.5 + i * 1.7}" fill="#000"/>`
  }
  const r = rng(77)
  let shimmer = ''
  for (let i = 0; i < 46; i++) {
    const y = H + 6 + Math.pow(i / 46, 1.5) * 280
    const k = (y - H) / 290
    const w = (60 + r() * 210) * (0.5 + k)
    const x = sx + (r() - 0.5) * (150 + k * 420) - w / 2
    shimmer += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(1.5 + k * 5)}" rx="2" fill="${r() > 0.5 ? '#ffd07a' : '#ff5fa8'}" opacity="${(0.75 - k * 0.45).toFixed(2)}"/>`
  }
  let stars = ''
  for (let i = 0; i < 90; i++) stars += `<circle cx="${n(r() * 1600)}" cy="${n(r() * 260)}" r="${n(0.5 + r() * 1.300)}" fill="#fff" opacity="${(0.15 + r() * 0.6).toFixed(2)}"/>`
  const far = skyline(11, -10, 1610, H, 50, 190, 0)
  const near = skyline(29, 1080, 1620, H, 60, 300, 0.32, ['#ffd98a', '#22e6ff', '#ff6fb8', '#fff3cf'])
  const left = skyline(53, -20, 820, H, 40, 210, 0.3, ['#ffd98a', '#22e6ff', '#ff6fb8'])
  const palms = palm(1420, 930, 560, -70, 190) + palm(1540, 940, 400, 36, 160) + palm(1210, 940, 330, 34, 120)

  return svg(`<svg class="nv-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="nvSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0a2c"/><stop offset=".3" stop-color="#3a1470"/><stop offset=".55" stop-color="#b01f86"/><stop offset=".8" stop-color="#ff5b7f"/><stop offset="1" stop-color="#ffb36b"/></linearGradient>
<linearGradient id="nvSun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".45" stop-color="#ffb14e"/><stop offset="1" stop-color="#ff2e93"/></linearGradient>
<linearGradient id="nvSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d13a86"/><stop offset=".18" stop-color="#6a1c86"/><stop offset=".6" stop-color="#1d1155"/><stop offset="1" stop-color="#0a0826"/></linearGradient>
<radialGradient id="nvGlow"><stop offset="0" stop-color="#ffc36b" stop-opacity=".75"/><stop offset=".5" stop-color="#ff4f97" stop-opacity=".35"/><stop offset="1" stop-color="#ff2e93" stop-opacity="0"/></radialGradient>
<mask id="nvCut"><rect width="1600" height="900" fill="#fff"/>${cuts}</mask>
</defs>
<rect width="1600" height="${H}" fill="url(#nvSky)"/>${stars}
<circle cx="${sx}" cy="${sy}" r="470" fill="url(#nvGlow)"/>
<circle cx="${sx}" cy="${sy}" r="${R}" fill="url(#nvSun)" mask="url(#nvCut)"/>
<path d="${far.d}" fill="#7a1f78" opacity=".75"/>
<path d="${left.d}" fill="#2a1056"/>${left.win}
<path d="${near.d}" fill="#1c0c44"/>${near.win}
<rect y="${H}" width="1600" height="${900 - H}" fill="url(#nvSea)"/>
<g class="nv-shimmer">${shimmer}</g>
<path d="M900 900Q1200 838 1600 852V900Z" fill="#08061c"/>
<path d="${palms}" fill="#08061c"/>
</svg>`)
}
