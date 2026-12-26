import { addStrings, detectLang, setLang } from './i18n.js'
import { clamp } from './dom.js'

const KEY = 'nv.settings'
export const QUALITIES = ['auto', 'low', 'medium', 'high']
export const DIFFICULTIES = ['relaxed', 'normal', 'hard']
export const DENSITIES = ['low', 'normal', 'high']
// gfx: extra light and air effects. auto: fewer when the machine cannot keep up
export const EFFECTS = ['auto', 'full', 'light', 'off']
addStrings('en', { 'settings.gfxEffects': 'Visual effects', 'settings.gfxEffects.auto': 'Auto', 'settings.gfxEffects.full': 'All', 'settings.gfxEffects.light': 'Few', 'settings.gfxEffects.off': 'Off', 'settings.gfxBloom': 'Glow', 'settings.gfxFilm': 'Film look', 'settings.gfxMotion': 'Blur at speed' })
addStrings('nl', { 'settings.gfxEffects': 'Beeldeffecten', 'settings.gfxEffects.auto': 'Auto', 'settings.gfxEffects.full': 'Alle', 'settings.gfxEffects.light': 'Weinig', 'settings.gfxEffects.off': 'Uit', 'settings.gfxBloom': 'Gloed', 'settings.gfxFilm': 'Filmlook', 'settings.gfxMotion': 'Onscherpte bij snelheid' })
const CHOICES = { quality: QUALITIES, gfxEffects: EFFECTS /* gfx: */, difficulty: DIFFICULTIES, traffic: DENSITIES, pedestrians: DENSITIES, lang: ['en', 'nl'],
  mapStyle: ['atlas', 'aerial'], mapShape: ['round', 'square'], mapSize: ['small', 'normal', 'large'] }
const FLAGS = ['mapNorth', 'mapFog', 'mapPanel', 'invertY', 'cameraShake', 'subtitles', 'dynamicMusic', 'voicePtt' /* voice: */]
export const RANGES = {
  sensitivity: [0.2, 3, 0.05],
  fov: [55, 100, 1],
  master: [0, 1, 0.05],
  sfx: [0, 1, 0.05],
  music: [0, 1, 0.05],
  voice: [0, 1, 0.05], // voice:
  gfxBloom: [0, 2, 0.1], gfxFilm: [0, 1.5, 0.1], gfxMotion: [0, 1, 0.1], // gfx:
}

const defaults = () => ({
  gfxEffects: 'auto', gfxBloom: 1, gfxFilm: 1, gfxMotion: 0.6, // gfx:
  quality: 'auto', sensitivity: 1, invertY: false, fov: 70,
  master: 0.8, sfx: 0.9, music: 0.6, lang: detectLang(), name: '',
  difficulty: 'normal', traffic: 'normal', pedestrians: 'normal', cameraShake: true, subtitles: true, dynamicMusic: true, character: '',
  voice: 0.8, voicePtt: false, // voice: whether the microphone is on is never kept
  mapStyle: 'atlas', mapShape: 'round', mapSize: 'normal', mapNorth: false, mapFog: true, mapPanel: true,
  mapHide: [], // kinds and layers that are switched off on the map
  looks: {}, // chars: character id -> code of the customised character
})

function valid(key, v, fallback) {
  if (RANGES[key]) return Number.isFinite(v) ? clamp(v, RANGES[key][0], RANGES[key][1]) : fallback
  if (CHOICES[key]) return CHOICES[key].includes(v) ? v : fallback
  if (FLAGS.includes(key)) return !!v
  if (key === 'character') return typeof v === 'string' ? v.slice(0, 40) : fallback
  if (key === 'looks') return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, c]) => typeof c === 'string' && c.length <= 24 && c.startsWith(k + '~')).slice(0, 40)) : fallback
  if (key === 'mapHide') return Array.isArray(v) ? v.filter((k) => typeof k === 'string' && k.length < 24).slice(0, 60) : fallback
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
