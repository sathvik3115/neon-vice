// Builds the interiors: node tools/interiors/build.mjs [type ...] [--rays 40] [--jobs 4]
// Every file in places/ exports default (the type) => Cell. Output: public/interiors/<type>.bin, <type>.webp, kit.json.
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { bake } from './bake.mjs'
const dir = new URL('../../public/interiors/', import.meta.url).pathname, here = new URL('./places/', import.meta.url)
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : +args.splice(i, 2)[1] }
const rays = opt('rays', 40), jobs = opt('jobs', 4), one = args[0] === '--one' ? args[1] : null
if (one) { const cell = (await import(new URL(one + '.mjs', here))).default(); await bake(cell, dir, { rays }) } else {
  const all = fs.readdirSync(here).filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4)), list = args.length ? args : all
  const next = () => { const t = list.shift(); if (!t) return; return new Promise(r => { const p = spawn(process.execPath, [new URL(import.meta.url).pathname, '--one', t, '--rays', String(rays)], { stdio: 'inherit' }); p.on('exit', (c) => { if (c) console.log(t, 'failed'); r() }) }).then(next) }
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, next))
  const kit = JSON.parse(fs.readFileSync(new URL('./kit.json', import.meta.url)))
  const types = all.filter(t => fs.existsSync(dir + t + '.bin'))
  fs.writeFileSync(dir + 'kit.json', JSON.stringify({ v: Date.now().toString(36), cols: kit.cols, rows: kit.rows, px: kit.px, day: kit.layers.citydays.i, night: kit.layers.citynight.i, types }))
}
