import { PAD_HELP } from './help.js'
import { h, clear } from './dom.js'
import { LANGS } from './i18n.js'
import { icon } from './icons.js'
import { EFFECTS /* gfx: */, QUALITIES, DIFFICULTIES, DENSITIES, RANGES } from './settings.js'

function segmented(options, value, onPick, label) {
  const el = h('div.seg', { role: 'radiogroup', aria: label })
  const btns = options.map((o) =>
    h('button.segb', {
      type: 'button', role: 'radio', t: o.key,
      on: { click: () => { onPick(o.id); mark(o.id) } },
    }, o.key ? null : o.name))
  const mark = (id) => options.forEach((o, i) => {
    btns[i].classList.toggle('nv-on', o.id === id)
    btns[i].setAttribute('aria-checked', o.id === id)
  })
  mark(value)
  el.append(...btns)
  return el
}

const row = (key, control) => h('div.setrow', null, h('label.setlab', { t: key }), control)
const pct = (v) => Math.round(v * 100) + '%'

export function settingsPanel(ui) {
  const s = ui.settings
  const el = h('div.settings')

  const slider = (key, labelKey, fmt) => {
    const [min, max, step] = RANGES[key]
    const out = h('output.setval')
    const input = h('input.range', { type: 'range', min, max, step, aria: labelKey })
    const paint = () => {
      const v = s.get(key)
      out.textContent = fmt(v)
      input.style.setProperty('--p', ((v - min) / (max - min)) * 100 + '%')
    }
    input.value = s.get(key)
    input.addEventListener('input', () => { s.set(key, Math.round(parseFloat(input.value) * 100) / 100); paint() })
    paint()
    return row(labelKey, h('div.sl', null, input, out))
  }

  const pick = (key, options) => row('settings.' + key, segmented(options, s.get(key), (v) => s.set(key, v), 'settings.' + key))
  const choice = (key, ids, prefix) => pick(key, ids.map((id) => ({ id, key: prefix + id })))
  const flag = (key) => pick(key, [{ id: false, key: 'common.off' }, { id: true, key: 'common.on' }])
  const group = (id, ...rows) => h('section.setgrp', null, h('h3', { t: 'settings.group.' + id }), rows)
  el.append(
    h('div.setcol', null,
      group('video',
        choice('quality', QUALITIES, 'settings.quality.'),
        choice('gfxEffects', EFFECTS, 'settings.gfxEffects.'), slider('gfxBloom', 'settings.gfxBloom', pct), slider('gfxFilm', 'settings.gfxFilm', pct), slider('gfxMotion', 'settings.gfxMotion', pct), // gfx:
        slider('fov', 'settings.fov', (v) => v + '°')),
      group('input',
        slider('sensitivity', 'settings.sensitivity', (v) => v.toFixed(2)),
        flag('invertY'), flag('cameraShake'))),
    h('div.setcol', null,
      group('audio',
        slider('master', 'settings.master', pct),
        slider('sfx', 'settings.sfx', pct),
        slider('music', 'settings.music', pct), flag('dynamicMusic'),
        slider('voice', 'settings.voice', pct), flag('voicePtt')), // voice:
      group('general',
        pick('lang', LANGS), flag('subtitles'))),
    h('div.setwide', null,
      group('map',
        h('div.settrio', null,
          choice('mapStyle', ['atlas', 'aerial'], 'map.style.'),
          choice('mapShape', ['round', 'square'], 'settings.mapShape.'),
          choice('mapSize', ['small', 'normal', 'large'], 'settings.mapSize.'),
          flag('mapNorth'), flag('mapFog'))),
      group('game',
        h('div.settrio', null,
          choice('difficulty', DIFFICULTIES, 'settings.difficulty.'),
          choice('traffic', DENSITIES, 'settings.density.'),
          choice('pedestrians', DENSITIES, 'settings.density.')))),
  )
  return { el }
}

// What the code really binds (src/core/Input.js and the systems with a key of their own).
// '@x' is a translated key name, '~x' a word between keys, anything else is the cap itself.
export const KEYBOARD_HELP = [
  ['controls.onFoot', [
    ['controls.move', ['W', 'A', 'S', 'D']],
    ['controls.look', ['@mouse']],
    ['controls.sprint', ['@shift']],
    ['controls.walk', ['~hold', '@alt']],
    ['controls.jumpClimb', ['@space']],
    ['controls.crouch', ['C', '@ctrl']],
    ['controls.slide', ['@shift', '~then', 'C']],
    ['controls.swim', ['@space', 'C']],
    ['controls.use', ['E']],
    ['controls.talk', ['E']],
    ['controls.doorbell', ['E']],
    ['controls.camera', ['V']],
  ]],
  ['controls.combat', [
    ['controls.attack', ['@lmb']],
    ['controls.aimGuard', ['@rmb']],
    ['controls.dodge', ['@rmb', '~and', '@space']],
    ['controls.kick', ['B']],
    ['controls.takedown', ['E']],
    ['controls.cover', ['X']],
    ['controls.throw', ['~hold', 'G']],
    ['controls.reload', ['R']],
    ['controls.wheel', ['~hold', 'Q']],
    ['controls.switchWeapon', ['Q', '@wheel', '1-5']],
    ['controls.holster', ['H']],
    ['controls.holdUp', ['@rmb']],
  ]],
  ['controls.driving', [
    ['controls.enterExit', ['F']],
    ['controls.pedals', ['W', 'S']],
    ['controls.steer', ['A', 'D']],
    ['controls.handbrake', ['@space']],
    ['controls.driveBy', ['@rmb', '~and', '@lmb']],
    ['controls.horn', ['H']],
    ['controls.radio', ['X', ']']],
    ['controls.radioBack', ['[']],
    ['controls.camera', ['V']],
    ['controls.lookBack', ['~hold', 'B']],
    ['controls.blinkers', [',', '.']],
    ['controls.hazards', ['/']],
    ['controls.siren', ['G']],
    ['controls.hotwire', ['~hold', 'E']],
    ['controls.lids', ['E']],
    ['controls.cannon', ['~hold', '@lmb']],
    ['controls.arms', ['~hold', '@space']],
    ['controls.flip', ['~hold', 'E']],
  ]],
  ['controls.heli', [
    ['controls.climb', ['@space']],
    ['controls.descend', ['C', '@ctrl']],
    ['controls.tilt', ['W', 'S']],
    ['controls.turn', ['A', 'D']],
    ['controls.hover', ['~release']],
  ]],
  ['controls.plane', [
    ['controls.planeGas', ['W', 'S']],
    ['controls.noseUp', ['@space']],
    ['controls.noseDown', ['C', '@ctrl']],
    ['controls.bank', ['A', 'D']],
  ]],
  ['controls.boat', [
    ['controls.throttle', ['W', 'S']],
    ['controls.steer', ['A', 'D']],
    ['controls.slow', ['@space']],
    ['controls.board', ['E']],
  ]],
  ['controls.phoneMap', [
    ['controls.phone', ['N']],
    ['controls.bag', ['I']],
    ['controls.bagDrop', ['X']],
    ['controls.choose', ['@arrows', '@enter']],
    ['controls.backKey', ['@esc']],
    ['controls.map', ['M']],
    ['controls.mapBig', ['~hold', 'Z']],
    ['controls.mapMove', ['W', 'A', 'S', 'D']],
    ['controls.mapZoom', ['@wheel', '+', '-']],
    ['controls.mapRoute', ['@rmb', 'R']],
    ['controls.mapNear', ['1-6']],
    ['controls.mapFind', ['F']],
  ]],
  ['controls.jobs', [
    ['controls.job', ['J']],
    ['controls.jobStart', ['~hold', 'E']],
    ['controls.raceStart', ['E']],
    ['controls.raceQuit', ['J']],
  ]],
  ['controls.general', [
    ['controls.scoreboard', ['~hold', '@tab']],
    ['controls.chat', ['T', '@enter']],
    ['voice.micKey', ['Y']], ['voice.hearKey', ['U']], ['voice.muteKey', ['@tab', '~and', '1-9']], // voice:
    ['controls.skip', ['@space', '@enter']],
    ['controls.pause', ['@esc', 'P']],
  ]],
]

const TOUCH_HELP = [
  ['controls.onFoot', [
    ['controls.move', null, 'move'], ['controls.sprint', 'sprint', 'sprint'], ['controls.look', null, 'look'],
    ['controls.jumpClimb', 'jump', 'tap'], ['controls.crouch', 'crouch', 'toggle'], ['controls.use', 'hand', 'use'], ['controls.doorbell', 'bell', 'tap'], ['controls.talk', 'wave', 'talk'], ['controls.camera', 'view', 'tap'],
  ]],
  ['controls.combat', [
    ['controls.attack', 'fire', 'fire'], ['controls.aim', 'aim', 'toggle'], ['controls.guard', 'guard', 'guard'], ['controls.kick', 'kick', 'tap'],
    ['controls.cover', 'cover', 'cover'], ['controls.throw', 'throwing', 'throw'], ['controls.reload', 'reload', 'tap'],
    ['controls.wheel', 'swap', 'wheel'], ['controls.holster', 'holster', 'tap'],
  ]],
  ['controls.driving', [
    ['controls.enterExit', 'door', 'tap'], ['controls.steer', null, 'steer'], ['controls.pedals', 'gas', 'pedals'], ['controls.handbrake', 'handbrake', 'hold'],
    ['controls.horn', 'horn', 'tap'], ['controls.radio', 'radio', 'dial'], ['controls.lookBack', 'lookback', 'hold'], ['controls.blinkers', 'left', 'blink'],
    ['controls.siren', 'siren', 'tap'], ['controls.hotwire', 'hand', 'hold'],
    ['controls.arms', 'handbrake', 'hold'], ['controls.flip', 'hand', 'hold'],
  ]],
  ['controls.heli', [['controls.climb', 'up', 'hold'], ['controls.descend', 'down', 'hold'], ['controls.tilt', 'gas', 'pedals']]],
  ['controls.plane', [['controls.planeGas', 'gas', 'pedals'], ['controls.noseUp', 'up', 'hold'], ['controls.noseDown', 'down', 'hold'], ['controls.bank', null, 'steer']]],
  ['controls.phoneMap', [['controls.phone', 'brick', 'tap'], ['controls.bag', 'bag', 'tap'], ['controls.map', 'map', 'map'], ['controls.waypoint', 'pin', 'waypoint']]],
  ['controls.jobs', [['controls.job', 'job', 'tap']]],
  ['controls.general', [['controls.chat', 'chat', 'tap'], ['voice.micKey', 'mic', 'tap'], ['voice.hearKey', 'ear', 'tap'], ['voice.muteKey', 'earOff', 'scoreMute'], /* voice: */ ['controls.pause', 'pause', 'tap']]],
]

const cap = (k) => (k[0] === '@' ? h('kbd', { t: 'controls.key.' + k.slice(1) }) : k[0] === '~' ? h('em', { t: 'controls.word.' + k.slice(1) }) : h('kbd', null, k))

export function controlsPanel(ui) {
  const list = (rows) => h('div.ctlcols', null, rows.map(([title, rows]) =>
    h('section.ctlgrp', null, h('h3', { t: title }), rows.map(([label, keys]) =>
      h('div.ctlrow', null, h('span', { t: label }), h('span.keys', null, keys.map(cap)))))))
  const kb = list(KEYBOARD_HELP), pd = h('div', null, h('p.ctlnote', { t: 'controls.pad.note' }), list(PAD_HELP))
  const tc = h('div.ctlcols', null, TOUCH_HELP.map(([title, rows]) =>
    h('section.ctlgrp', null, h('h3', { t: title }), rows.map(([label, ic, how]) =>
      h('div.ctltouch', null, h('i', null, ic && icon(ic)), h('div', null, h('b', { t: label }), h('span', { t: 'controls.touch.' + how })))))))
  const body = h('div.ctlbody'), first = ui.touch.active ? 'touch' : ui.link?.game?.input?.pad?.used ? 'pad' : 'kb'
  const tabs = segmented([{ id: 'kb', key: 'controls.keyboard' }, { id: 'pad', key: 'controls.pad' }, { id: 'touch', key: 'controls.touch' }],
    first, (id) => show(id), 'controls.title')
  const show = (id) => { clear(body); body.append({ kb, pad: pd, touch: tc }[id]) }
  show(first)
  const el = h('div.controls', null, tabs, body)
  // All of them stay translated even while detached.
  return { el, parts: [kb, pd, tc] }
}

// s comes from Link.stats().
export function statsPanel(ui, s) {
  const word = (key, id) => (key ? h('span', { t: key }) : h('span', null, id))
  const top = [['stats.day', s.day], ['stats.cash', s.cash === null ? null : '$' + ui.number(s.cash)], ['stats.bank', s.bank === null ? null : '$' + ui.number(s.bank)]].filter(([, v]) => v !== null)
  return h('div.stats', null,
    top.length ? h('div.sttop', null, top.map(([k, v]) => h('div', null, h('b', null, v), h('span', { t: k })))) : null,
    h('h3', { t: 'stats.skills' }),
    h('div.stskills', null, s.skills.map((k) => {
      const p = Math.round(k.v * 100)
      return h('div.stskill', null, h('div', null, h('b', null, word(k.key, k.id)), h('em', null, p + '%')), h('div.track', null, h('i', { style: `transform:scaleX(${p / 100})` })), k.detail && h('small', { t: k.detail }))
    })),
    h('h3', { t: 'stats.record' }),
    h('div.stlist', null, s.stats.map((k) => h('div', null, word(k.key, k.id), h('b', null, k.value)))))
}
