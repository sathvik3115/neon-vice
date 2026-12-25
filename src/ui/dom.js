import { t, getLang } from './i18n.js'

const ATTR = { ph: 'placeholder', aria: 'aria-label', title: 'title' }

// h('div.a.b', { t: 'key', vars, ph: 'key', aria: 'key', on: { click }, ...attrs }, ...children)
// Strings always become text nodes, so names and chat from the network cannot inject markup.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.')
  const el = document.createElement(name || 'div')
  if (cls.length) el.className = cls.map((c) => 'nv-' + c).join(' ')
  if (props) {
    for (const k in props) {
      const v = props[k]
      if (v === undefined || v === null) continue
      if (k === 'on') for (const e in v) el.addEventListener(e, v[e])
      else if (k === 't') tx(el, v, props.vars)
      else if (k === 'vars') continue
      else if (ATTR[k]) {
        el.setAttribute('data-nv-' + k, v)
        el.setAttribute(ATTR[k], t(v))
      } else if (k === 'style') el.style.cssText = v
      else if (typeof v === 'boolean') { if (v) el.setAttribute(k, '') } else el.setAttribute(k, v)
    }
  }
  add(el, kids)
  return el
}

function add(el, kids) {
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue
    if (Array.isArray(c)) add(el, c)
    else el.append(c.nodeType ? c : document.createTextNode(String(c)))
  }
}

const varsOf = new WeakMap()

export function tx(el, key, vars) {
  el.setAttribute('data-nv-t', key)
  if (vars) varsOf.set(el, vars)
  else varsOf.delete(el)
  el.textContent = t(key, vars)
}

export function retranslate(root) {
  for (const el of root.querySelectorAll('[data-nv-t]')) el.textContent = t(el.getAttribute('data-nv-t'), varsOf.get(el))
  for (const k in ATTR) {
    for (const el of root.querySelectorAll(`[data-nv-${k}]`)) el.setAttribute(ATTR[k], t(el.getAttribute('data-nv-' + k)))
  }
}

// Static, trusted markup only.
export function svg(markup) {
  const tpl = document.createElement('template')
  tpl.innerHTML = markup.trim()
  return tpl.content.firstElementChild
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild)
}

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v
}

export function btn(cls, key, onClick, ...extra) {
  return h('button.btn' + (cls ? '.' + cls : ''), { type: 'button', on: { click: onClick } }, ...extra, h('span', { t: key }))
}

export function fmtTime(v) {
  if (typeof v !== 'number') return String(v)
  const s = Math.max(0, Math.ceil(v))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function money(v) {
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString(getLang() === 'nl' ? 'nl-NL' : 'en-GB')
}

// Scrolls only the list itself; scrollIntoView would also move the clipped UI root.
export function reveal(el, box) {
  const a = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  if (a.top < b.top) box.scrollTop -= b.top - a.top
  else if (a.bottom > b.bottom) box.scrollTop += a.bottom - b.bottom
}
