import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import sharp from 'sharp'
import { parseObj } from './obj.mjs'

export const CACHE = new URL('./.cache/', import.meta.url).pathname
const ZIPS = { full: 'rr-cars-full-pack.zip', traffic: 'rr-cars-traffic.zip', hyper: 'rr-cars-hypercars.zip', wrecked: 'rr-cars-wrecked-pack.zip' }

export function ensureExtracted(pack, files) {
  const dir = CACHE + pack
  fs.mkdirSync(dir, { recursive: true })
  const missing = files.filter(f => !fs.existsSync(path.join(dir, f)))
  if (missing.length && !ZIPS[pack]) throw new Error(`${pack}: run python3 ${pack}.py first`)
  if (missing.length) execFileSync('unzip', ['-qo', path.join(process.env.CAR_PACKS || path.join(os.homedir(), 'Downloads/assets-rr'), ZIPS[pack]), ...missing, '-d', dir])
}

const objs = new Map(), texs = new Map()
export function loadObj(pack, i) {
  const k = `${pack}/model_${i}.obj`
  if (!objs.has(k)) { ensureExtracted(pack, [`model_${i}.obj`]); objs.set(k, parseObj(CACHE + k)) }
  return objs.get(k)
}
export async function loadTexture(name) {
  if (!texs.has(name)) {
    const [pack, base] = name.split('/')
    ensureExtracted(pack, [base + '_diff.png'])
    const { data, info } = await sharp(CACHE + name + '_diff.png').removeAlpha().raw().toBuffer({ resolveWithObject: true })
    texs.set(name, (u, v) => {
      const x = Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width)), y = Math.min(info.height - 1, Math.floor((1 - (v - Math.floor(v))) * info.height)), k = 3 * (y * info.width + x)
      return [data[k], data[k + 1], data[k + 2]]
    })
  }
  return texs.get(name)
}
