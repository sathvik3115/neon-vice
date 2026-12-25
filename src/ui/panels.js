import { h, clear } from './dom.js'
import { LANGS } from './i18n.js'
import { QUALITIES, RANGES } from './settings.js'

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

  const group = (id, ...rows) => h('section.setgrp', null, h('h3', { t: 'settings.group.' + id }), rows)
  el.append(
    h('div.setcol', null,
      group('video',
        row('settings.quality', segmented(QUALITIES.map((q) => ({ id: q, key: 'settings.quality.' + q })), s.get('quality'), (v) => s.set('quality', v), 'settings.quality')),
        slider('fov', 'settings.fov', (v) => v + '°')),
      group('input',
        slider('sensitivity', 'settings.sensitivity', (v) => v.toFixed(2)),
        row('settings.invertY', segmented([{ id: false, key: 'common.off' }, { id: true, key: 'common.on' }], s.get('invertY'), (v) => s.set('invertY', v), 'settings.invertY')))),
    h('div.setcol', null,
      group('audio',
        slider('master', 'settings.master', pct),
        slider('sfx', 'settings.sfx', pct),
        slider('music', 'settings.music', pct)),
      group('general',
        row('settings.lang', segmented(LANGS, s.get('lang'), (v) => s.set('lang', v), 'settings.lang')))),
  )
  return { el }
}

// Keys shown here are the ones the game is expected to bind. '@x' is a translated key name.
export const KEYBOARD_HELP = [
  ['controls.onFoot', [
    ['controls.move', ['W', 'A', 'S', 'D']],
    ['controls.look', ['@mouse']],
    ['controls.fire', ['@lmb']],
    ['controls.aim', ['@rmb']],
    ['controls.jump', ['@space']],
    ['controls.sprint', ['@shift']],
    ['controls.crouch', ['C']],
    ['controls.reload', ['R']],
    ['controls.switchWeapon', ['@wheel', '1-9']],
  ]],
  ['controls.driving', [
    ['controls.accelerate', ['W']],
    ['controls.brake', ['S']],
    ['controls.steer', ['A', 'D']],
    ['controls.handbrake', ['@space']],
    ['controls.horn', ['H']],
    ['controls.enterExit', ['F']],
  ]],
  ['controls.general', [
    ['controls.interact', ['E']],
    ['controls.map', ['M']],
    ['controls.scoreboard', ['@tab']],
    ['controls.chat', ['T', '@enter']],
    ['controls.pause', ['@esc']],
  ]],
]

const TOUCH_HELP = [
  ['controls.onFoot', [
    ['controls.move', 'move'], ['controls.sprint', 'sprint'], ['controls.look', 'look'],
    ['controls.fire', 'fire'], ['controls.aim', 'aim'],
  ]],
  ['controls.driving', [
    ['controls.steer', 'steer'], ['controls.accelerate', 'pedals'], ['controls.enterExit', 'buttons'],
  ]],
  ['controls.general', [
    ['controls.map', 'map'], ['controls.reload', 'buttons'], ['controls.pause', 'buttons'],
  ]],
]

export function controlsPanel(ui) {
  const kb = h('div.ctlcols', null, KEYBOARD_HELP.map(([title, rows]) =>
    h('section.ctlgrp', null, h('h3', { t: title }), rows.map(([label, keys]) =>
      h('div.ctlrow', null, h('span', { t: label }), h('span.keys', null, keys.map((k) =>
        k[0] === '@' ? h('kbd', { t: 'controls.key.' + k.slice(1) }) : h('kbd', null, k))))))))
  const tc = h('div.ctlcols', null, TOUCH_HELP.map(([title, rows]) =>
    h('section.ctlgrp', null, h('h3', { t: title }), rows.map(([label, how]) =>
      h('div.ctltouch', null, h('b', { t: label }), h('span', { t: 'controls.touch.' + how }))))))
  const body = h('div.ctlbody')
  const tabs = segmented([{ id: 'kb', key: 'controls.keyboard' }, { id: 'touch', key: 'controls.touch' }],
    ui.touch.active ? 'touch' : 'kb', (id) => show(id), 'controls.title')
  const show = (id) => { clear(body); body.append(id === 'kb' ? kb : tc) }
  show(ui.touch.active ? 'touch' : 'kb')
  const el = h('div.controls', null, tabs, body)
  // Both variants stay translated even while one is detached.
  return { el, parts: [kb, tc] }
}

