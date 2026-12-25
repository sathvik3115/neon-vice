// The floor plan of a building for the minimap: where one can walk, what stands there, and the way out.
const made = new WeakMap()

function picture(grid) {
  let cv = made.get(grid)
  if (cv) return cv
  const { nx, nz, g } = grid
  cv = Object.assign(document.createElement('canvas'), { width: nx + 4, height: nz + 4 })
  const c = cv.getContext('2d'), im = c.createImageData(nx + 4, nz + 4)
  const at = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !!g[j * nx + i]
  for (let j = -2; j < nz + 2; j++) for (let i = -2; i < nx + 2; i++) {
    const q = ((j + 2) * (nx + 4) + i + 2) * 4
    let near = false
    if (!at(i, j)) for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (at(i + a, j + b)) { near = true; break }
    const col = at(i, j) ? [92, 82, 158, 255] : near ? [178, 168, 236, 255] : null
    if (col) { im.data[q] = col[0]; im.data[q + 1] = col[1]; im.data[q + 2] = col[2]; im.data[q + 3] = col[3] }
  }
  c.putImageData(im, 0, 0)
  made.set(grid, cv)
  return cv
}

// ctx is in world metres
export function plan(ctx, { r, n }, k) {
  const g = r.grids[n]
  ctx.save()
  ctx.transform(r.c, -r.s, r.s, r.c, r.x, r.z)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(picture(g), g.x0 - 2 * g.cell, g.z0 - 2 * g.cell, (g.nx + 4) * g.cell, (g.nz + 4) * g.cell)
  // furniture and counters that reach the hip on this storey
  ctx.fillStyle = 'rgba(38,30,86,.92)'
  for (const [x, y, z, hx, hy, hz, yaw] of r.head.boxes) {
    if (y - hy > g.y + 1.1 || y + hy < g.y + 0.45 || hx * hz > 60 || y + hy > g.y + 2.4) continue
    ctx.save(); ctx.translate(x, z); ctx.rotate(-yaw); ctx.fillRect(-hx, -hz, hx * 2, hz * 2); ctx.restore()
  }
  if (Math.abs(g.y) < 0.5) { // the way out is where the room begins
    ctx.fillStyle = '#46f08a'
    ctx.beginPath(); ctx.moveTo(-0.9, 0.9); ctx.lineTo(0.9, 0.9); ctx.lineTo(0, -0.5); ctx.closePath(); ctx.fill()
  }
  for (const l of r.head.links || []) { // stairs
    ctx.strokeStyle = '#ffd02e'; ctx.lineWidth = Math.max(0.5, 2 / k); ctx.setLineDash([0.35, 0.3])
    ctx.beginPath(); ctx.moveTo(l.a[0], l.a[2]); ctx.lineTo(l.b[0], l.b[2]); ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()
}
