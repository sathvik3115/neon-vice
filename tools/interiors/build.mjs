// Builds the interiors: node tools/interiors/build.mjs [type ...] [--rays 40] [--jobs 4]
// Every file in places/ exports default (the type) => Cell. Output: public/interiors/<type>.bin, <type>.webp, kit.json.
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { bake } from './bake.mjs'
const dir = new URL('../../public/interiors/', import.meta.url).pathname, here = new URL('./places/', import.meta.url)
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : +args.splice(i, 2)[1] }
const rays = opt('rays', 40), jobs = opt('jobs', 4), one = args[0] === '--one' ? args[1] : null
// a key is a type, or type-n for another layout of it: the file's default export gets n
const split = (key) => { const [type, v] = key.split('-'); return [type, +v || 0] }
if (one) { const [type, v] = split(one), cell = (await import(new URL(type + '.mjs', here))).default(v); cell.type = one; await bake(cell, dir, { rays }) } else {
  const variants = {}, all = []
  for (const f of fs.readdirSync(here).filter(f => f.endsWith('.mjs'))) {
    const type = f.slice(0, -4), n = (await import(new URL(f, here))).variants || 1
    if (n > 1) variants[type] = n
    for (let i = 0; i < n; i++) all.push(i ? type + '-' + i : type)
  }
  const list = args.length ? args.flatMap(a => a.includes('-') ? [a] : all.filter(k => split(k)[0] === a)) : [...all]
  const next = () => { const t = list.shift(); if (!t) return; return new Promise(r => { const p = spawn(process.execPath, [new URL(import.meta.url).pathname, '--one', t, '--rays', String(rays)], { stdio: 'inherit' }); p.on('exit', (c) => { if (c) console.log(t, 'failed'); r() }) }).then(next) }
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, next))
  const kit = JSON.parse(fs.readFileSync(new URL('./kit.json', import.meta.url)))
  const types = all.filter(t => fs.existsSync(dir + t + '.bin'))
  const kinds = {}, kdir = new URL('./kinds/', import.meta.url)
  for (const f of fs.existsSync(kdir) ? fs.readdirSync(kdir).filter(f => f.endsWith('.json')).sort() : []) Object.assign(kinds, JSON.parse(fs.readFileSync(new URL(f, kdir))))
  for (const k of Object.values(kinds)) { delete k.names; delete k.blip; delete k.hours; delete k.fronts; delete k.count }   // those go into doors.json
  fs.writeFileSync(dir + 'kinds.json', JSON.stringify(kinds))
  fs.writeFileSync(dir + 'kit.json', JSON.stringify({ v: Date.now().toString(36), cols: kit.cols, rows: kit.rows, px: kit.px, day: kit.layers.citydays.i, night: kit.layers.citynight.i, types, variants }))
}
