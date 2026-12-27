// The signs on both maps: colours, shapes, and ready-made pictures of them.
import { GLYPHS } from '../icons.js'

const TAU = Math.PI * 2
export const COLOURS = {
  player: '#ffffff', mate: '#22e6ff', enemy: '#ff3b4e', objective: '#ffd02e', vehicle: '#c9c4ff',
  pickup: '#46f08a', shop: '#ff8a3d', police: '#4d8dff', waypoint: '#ff2e93', pin: '#ffffff',
  job: '#ffe14d', safehouse: '#7dffb0', garage: '#9cc4ff', property: '#cf9dff', ammo: '#ff9b52', clothes: '#ff8fc8', barber: '#ff6f7d', tattoo: '#b98cff', /* chars */
  food: '#ffc65c', race: '#ffffff', hospital: '#ff8791', policeStation: '#7fb0ff', collectible: '#5cf0ff', fuel: '#8ee6c9', story: '#ff7dbd',
  cafe: '#f0c08a', bar: '#ff86e0', grocery: '#b7ec6a', jeweller: '#8ff0ff', pharmacy: '#ffb0b6', bank: '#8ee6a0', fun: '#ff9ad2', gym: '#ffb27a', dealer: '#a9c0ff', hotel: '#d9b0ff', flat: '#b9b3e6', office: '#a9b8d8', civic: '#e2d3b0', parking: '#8fb4ff',
  mall: '#ffa05c', vendor: '#ffe08a', fireStation: '#ff7a5c', site: '#f0b34a', roadworks: '#ff9d2e', weather: '#9fdcff', event: '#f39bff',
}
export const KINDS = Object.keys(COLOURS)
// Fixed places: drawn as a badge with an icon, and left off the minimap rim when out of range.
const PLACES = ['parking', 'flat', 'office', 'civic', 'site', 'vendor', 'roadworks', 'collectible', 'fuel', 'hotel', 'gym', 'fun', 'dealer', 'jeweller', 'grocery', 'cafe', 'bar', 'pharmacy', 'bank', 'food', 'clothes', 'barber', 'tattoo', 'property', 'race', 'fireStation', 'hospital', 'policeStation', 'garage', 'ammo', 'mall', 'shop', 'safehouse', 'event', 'weather', 'job', 'story']
export const ORDER = ['vehicle', 'pickup', ...PLACES, 'pin', 'mate', 'police', 'enemy', 'waypoint', 'objective', 'player']
const RANK = Object.fromEntries(ORDER.map((k, i) => [k, i]))
export const rank = (k) => RANK[k] ?? -1
export const MINOR = new Set(['vehicle', 'pickup'])
export const PLACE = new Set(PLACES)
const RIM = new Set(['job', 'story', 'mate', 'police', 'enemy', 'waypoint', 'objective', 'pin'])
export const onRim = (b) => b.edge ?? RIM.has(b.kind)
// never merged with others and never switched off by kind
export const TOP = new Set(['pin', 'mate', 'enemy', 'police', 'waypoint', 'objective', 'player'])
// groups for setFilter(), older than the switch per kind
export const FILTERS = {
  shops: ['shop', 'mall', 'ammo', 'clothes', 'barber', 'tattoo', 'food', 'fuel', 'vendor', 'cafe', 'bar', 'grocery', 'jeweller', 'dealer', 'fun', 'gym'], services: ['garage', 'pharmacy', 'bank', 'parking', 'hospital', 'policeStation', 'fireStation'],
  races: ['race'], jobs: ['job'], property: ['property', 'safehouse', 'hotel', 'flat', 'office', 'civic'], story: ['story'], works: ['site', 'roadworks'], events: ['weather', 'event'],
}
export const PIN_COLOURS = ['#ff5a5f', '#ff9f2e', '#ffe14d', '#8ff04a', '#2fe0a0', '#3cc8ff', '#7d8bff', '#c77dff', '#ff7ad9', '#f2f2ff']

export const blipScale = (kind) => (MINOR.has(kind) ? 0.85 : PLACE.has(kind) ? 1.2 : 1)
const paths = {}

// Each kind has its own shape, so colour is never the only cue.
export function drawBlip(ctx, kind, x, y, r, colour, angle = 0, time = 0) {
  const col = colour || COLOURS[kind] || '#fff'
  ctx.save()
  ctx.translate(x, y)
  ctx.lineJoin = 'round'
  ctx.lineWidth = r * 0.42
  ctx.strokeStyle = 'rgba(8,6,28,.95)'
  ctx.fillStyle = col
  ctx.beginPath()
  if (PLACE.has(kind)) ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.4)
  else switch (kind) {
    case 'player':
      ctx.rotate(angle)
      ctx.moveTo(0, -r * 1.5)
      ctx.lineTo(r * 1.05, r * 1.1)
      ctx.lineTo(0, r * 0.55)
      ctx.lineTo(-r * 1.05, r * 1.1)
      ctx.closePath()
      break
    case 'enemy':
      ctx.moveTo(0, r * 1.15)
      ctx.lineTo(r * 1.1, -r * 0.8)
      ctx.lineTo(-r * 1.1, -r * 0.8)
      ctx.closePath()
      break
    case 'objective': {
      const p = r * (1.25 + Math.sin(time / 220) * 0.12)
      ctx.moveTo(0, -p)
      ctx.lineTo(p, 0)
      ctx.lineTo(0, p)
      ctx.lineTo(-p, 0)
      ctx.closePath()
      break
    }
    case 'vehicle':
      ctx.roundRect(-r * 0.6, -r, r * 1.2, r * 2, r * 0.4)
      break
    case 'police':
      ctx.fillStyle = colour || (((time / 260) | 0) % 2 ? '#ff3b4e' : COLOURS.police)
      ctx.arc(0, 0, r, 0, TAU)
      break
    case 'waypoint':
      ctx.moveTo(0, r * 1.5)
      ctx.bezierCurveTo(-r * 0.5, r * 0.6, -r * 1.15, r * 0.1, -r * 1.15, -r * 0.55)
      ctx.arc(0, -r * 0.55, r * 1.15, Math.PI, 0)
      ctx.bezierCurveTo(r * 1.15, r * 0.1, r * 0.5, r * 0.6, 0, r * 1.5)
      ctx.closePath()
      break
    case 'pin': // a flag on a pole; the foot is the spot
      ctx.moveTo(-r * 0.9, r * 1.5)
      ctx.lineTo(-r * 0.9, -r * 1.35)
      ctx.lineTo(r * 1.15, -r * 0.6)
      ctx.lineTo(-r * 0.5, r * 0.2)
      ctx.lineTo(-r * 0.5, r * 1.5)
      ctx.closePath()
      break
    case 'pickup':
      ctx.arc(0, 0, r * 0.75, 0, TAU)
      break
    default:
      ctx.arc(0, 0, r, 0, TAU)
  }
  ctx.stroke()
  ctx.fill()
  if (PLACE.has(kind)) {
    const g = (r * 1.62) / 24
    ctx.fillStyle = '#12092a'
    ctx.scale(g, g)
    ctx.translate(-12, -12)
    ctx.fill(paths[kind] || (paths[kind] = new Path2D(GLYPHS[kind])), 'evenodd')
  } else if (kind === 'waypoint' || kind === 'police') {
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(0, kind === 'waypoint' ? -r * 0.55 : 0, r * 0.4, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

// ---- ready-made pictures: one canvas for each kind, colour and size. mark: 'own' a golden edge, 'done' faded with a tick
const store = new Map()
export function sprite(kind, colour, r, mark = '') {
  r = Math.max(2, Math.round(r * 2) / 2)
  const key = kind + colour + '|' + r + mark
  let cv = store.get(key)
  if (cv) return cv
  if (store.size > 700) store.clear()
  cv = Object.assign(document.createElement('canvas'), { width: Math.ceil(r * 4) | 1, height: Math.ceil(r * 4) | 1 })
  const c = cv.getContext('2d'), m = cv.width / 2
  if (mark === 'done') c.globalAlpha = 0.6
  drawBlip(c, kind, m, m, r, colour)
  if (mark === 'own') { c.lineWidth = r * 0.24; c.strokeStyle = '#ffd02e'; c.beginPath(); c.roundRect(m - r * 1.22, m - r * 1.22, r * 2.44, r * 2.44, r * 0.55); c.stroke() }
  if (mark === 'done') { c.globalAlpha = 1; c.lineWidth = r * 0.4; c.strokeStyle = '#46f08a'; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(m + r * 0.1, m + r * 0.7); c.lineTo(m + r * 0.55, m + r * 1.15); c.lineTo(m + r * 1.3, m + r * 0.2); c.stroke() }
  store.set(key, cv)
  return cv
}

// Puts a sign on a canvas without any transform. x, y and r in points of the canvas; the sign stands on (x, y).
export function stamp(ctx, b, x, y, r, now = 0) {
  const k = b.kind
  r *= blipScale(k)
  if (k === 'police' && !b.color) return put(ctx, sprite(k, ((now / 260) | 0) % 2 ? '#ff3b4e' : COLOURS.police, r), x, y)
  if (k === 'objective') return put(ctx, sprite(k, b.color || '', r), x, y, 1 + Math.sin(now / 220) * 0.1)
  if (k === 'waypoint' || k === 'pin') y -= r * 1.5
  if (k === 'pin') x += r * 0.7
  put(ctx, sprite(k, b.color || '', r, b.own ? 'own' : b.done ? 'done' : ''), x, y)
}
const put = (ctx, cv, x, y, s = 1) => { const w = cv.width * s; ctx.drawImage(cv, x - w / 2, y - w / 2, w, w) }
