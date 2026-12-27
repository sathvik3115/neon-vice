// grid.mjs <out.jpg> <rear|front|side> ids...: nearly flat view with a grid of 10 cm (heavy lines 50 cm, x = 0 in the middle, road at the bottom line)
import sharp from 'sharp'
import { withPage } from './shot.mjs'
const [out, view, ...ids] = process.argv.slice(2), side = view === 'side', W = side ? 1000 : 600, span = +(process.env.SPAN || (side ? 5.2 : 2.3)), px = W / span, H = Math.round(+(process.env.TALL || (side ? 1.75 : 1.46)) * px)
await withPage(`http://localhost:3111/tools/preview/cars.html?bare=1&only=${ids.join()}${process.env.TRIAL ? '&base=/tools/cars/.cache/out/' : ''}`, async p => {
  await p.evaluate(() => preview.freeze(true)); const tiles = []
  for (const id of ids) {
    await p.evaluate(([id, view, W, H, px]) => {
      const P = preview, c = P.find(id), D = 120, cam = P.camera; P.focus(id); P.setCarPaint(c, '#9fb4c8'); P.scene.fog = null
      cam.fov = 2 * Math.atan(H / px / 2 / D) * 180 / Math.PI; cam.near = 60; cam.far = 200; const y = H / px / 2 - 0.05, q = c.position, d = view === 'rear' ? [0, -1] : view === 'front' ? [0, 1] : [1, 0]
      cam.position.set(q.x + d[0] * D, y, q.z + d[1] * D); cam.lookAt(q.x, y, q.z); cam.updateProjectionMatrix(); P.renderer.render(P.scene, cam)
    }, [id, view, W, H, px])
    let g = ''; for (let i = -70; i <= 70; i++) { const x = W / 2 + i * 0.1 * px, y = H - 0.05 * px - i * 0.1 * px, k = i % 5 ? 'stroke="#000" stroke-opacity=".25"' : 'stroke="#d00" stroke-opacity=".8"'; g += `<line x1="${x}" x2="${x}" y1="0" y2="${H}" ${k}/>`; if (i >= 0) g += `<line y1="${y}" y2="${y}" x1="0" x2="${W}" ${k}/>` }
    tiles.push(await sharp(await p.screenshot()).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${g}<text x="6" y="16" font-size="15" fill="#c00">${id}</text></svg>`) }]).png().toBuffer())
  }
  const cols = side ? 2 : 3
  await sharp({ create: { width: cols * W, height: Math.ceil(tiles.length / cols) * H, channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * H }))).jpeg({ quality: 88 }).toFile(out)
}, { width: W, height: H })
