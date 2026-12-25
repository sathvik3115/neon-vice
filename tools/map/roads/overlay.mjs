// draws the lane graph over the map: overlay(name, x0, z0, x1, z1, px per metre)
import sharp from 'sharp'
import { manifest } from './world.mjs'
const OUT = new URL('../../preview/out/', import.meta.url).pathname
export async function overlay(R, name, x0, z0, x1, z1, S) {
  const m = manifest.map, src = new URL('../../../public/world/map.webp', import.meta.url).pathname
  const meta = await sharp(src).metadata(), k = meta.width / (m.maxX - m.minX)
  const W = Math.round((x1 - x0) * S), H = Math.round((z1 - z0) * S)
  const X = (x) => ((x - x0) * S).toFixed(1), Z = (z) => ((z - z0) * S).toFixed(1)
  const inside = (p, pad = 60) => p[0] > x0 - pad && p[0] < x1 + pad && p[2] > z0 - pad && p[2] < z1 + pad
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><marker id="a" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" fill="#ff0"/></marker></defs>`
  for (const l of R.lanes) {
    if (!l.pts.some(p => inside(p))) continue
    const col = l.turn ? (l.bad ? '#f00' : l.turn === 'L' ? '#f6f' : l.turn === 'R' ? '#6f6' : '#6cf') : l.dead ? '#888' : l.k ? '#fa0' : '#ff0'
    svg += `<polyline points="${l.pts.map(p => X(p[0]) + ',' + Z(p[2])).join(' ')}" fill="none" stroke="${col}" stroke-width="${l.turn ? 1.1 : 1.8}" ${l.turn ? 'stroke-opacity=".85"' : 'marker-end="url(#a)"'}/>`
  }
  for (const c of R.crossings || []) if (inside([c.x, 0, c.z])) { const dx = Math.cos(c.yaw) * c.w / 2, dz = -Math.sin(c.yaw) * c.w / 2; svg += `<line x1="${X(c.x - dx)}" y1="${Z(c.z - dz)}" x2="${X(c.x + dx)}" y2="${Z(c.z + dz)}" stroke="#fff" stroke-width="${2 * S}" stroke-dasharray="${S} ${S}" stroke-opacity=".7"/>` }
  for (const [x, , z, yaw] of R.parking || []) if (inside([x, 0, z])) { const dx = Math.sin(yaw) * 2.6, dz = Math.cos(yaw) * 2.6; svg += `<line x1="${X(x - dx)}" y1="${Z(z - dz)}" x2="${X(x + dx)}" y2="${Z(z + dz)}" stroke="#4af" stroke-width="${2.3 * S}" stroke-opacity=".75"/>` }
  for (const j of R.J) if (inside([j.x, 0, j.z])) svg += `<circle cx="${X(j.x)}" cy="${Z(j.z)}" r="5" fill="${j.lit ? '#f33' : '#3f3'}"/><text x="${X(j.x)}" y="${Z(j.z)}" dx="7" dy="4" fill="#fff" stroke="#000" stroke-width=".4" font-size="13" font-family="monospace">${j.id}</text>`
  svg += '</svg>'
  const L = Math.max(0, Math.round((x0 - m.minX) * k)), T = Math.max(0, Math.round((z0 - m.minZ) * k))
  const w = Math.min(meta.width - L, Math.round((x1 - x0) * k)), h = Math.min(meta.height - T, Math.round((z1 - z0) * k))
  await sharp(src).extract({ left: L, top: T, width: w, height: h }).resize(W, H, { fit: 'fill' }).modulate({ brightness: 0.75 }).composite([{ input: Buffer.from(svg) }]).png().toFile(`${OUT}roads-${name}.png`)
}
