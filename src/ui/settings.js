import { detectLang, setLang } from './i18n.js'
import { clamp } from './dom.js'

const KEY = 'nv.settings'
export const QUALITIES = ['auto', 'low', 'medium', 'high']
export const RANGES = {
  sensitivity: [0.2, 3, 0.05],
  fov: [55, 100, 1],
  master: [0, 1, 0.05],
  sfx: [0, 1, 0.05],
  music: [0, 1, 0.05],
}

const defaults = () => ({
  quality: 'auto', sensitivity: 1, invertY: false, fov: 70,
  master: 0.8, sfx: 0.9, music: 0.6, lang: detectLang(), name: '',
})

function valid(key, v, fallback) {
  if (RANGES[key]) return Number.isFinite(v) ? clamp(v, RANGES[key][0], RANGES[key][1]) : fallback
  if (key === 'quality') return QUALITIES.includes(v) ? v : fallback
  if (key === 'lang') return v === 'en' || v === 'nl' ? v : fallback
  if (key === 'invertY') return !!v
  if (key === 'name') return typeof v === 'string' ? v.slice(0, 16) : fallback
  return v
}

export class Settings {
  constructor(onChange) {
    this._onChange = onChange
    this._v = defaults()
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      for (const k in this._v) if (k in saved) this._v[k] = valid(k, saved[k], this._v[k])
    } catch { /* storage blocked or corrupt: defaults stand */ }
    setLang(this._v.lang)
  }

  get(key) { return this._v[key] }

  all() { return { ...this._v } }

  set(key, value) {
    const v = valid(key, value, this._v[key])
    if (v === this._v[key]) return
    this._v[key] = v
    try { localStorage.setItem(KEY, JSON.stringify(this._v)) } catch { /* private mode */ }
    if (key === 'lang') setLang(v)
    this._onChange(key, v)
  }
}
