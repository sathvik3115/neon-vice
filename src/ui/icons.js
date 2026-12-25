import { svg } from './dom.js'

const wrap = (vb, body, cls = 'ic') => `<svg class="nv-${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`
const line = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
const fill = (d) => `<path d="${d}" fill="currentColor"/>`

const UI = {
  heart: fill('M12 21S3 14.6 3 8.7C3 5.6 5.3 3.5 8 3.5c1.7 0 3.1.8 4 2.1.9-1.3 2.3-2.1 4-2.1 2.700 0 5 2.100 5 5.200C21 14.600 12 21 12 21z'),
  armor: fill('M12 2l8 3v6.500c0 5-3.400 8.600-8 10.500-4.600-1.900-8-5.500-8-10.500V5z'),
  star: fill('M12 1.800l3.100 6.700 7.300.900-5.400 5 1.400 7.200L12 18l-6.400 3.600L7 14.400l-5.400-5 7.300-.900z'),
  copy: line('M9 9h11v12H9zM5 15H4V3h11v2'),
  check: line('M4 12.500l5.500 5.500L20 6.500'),
  back: line('M14.500 5L7.500 12l7 7'),
  close: line('M5 5l14 14M19 5L5 19'),
  plus: line('M12 5v14M5 12h14'),
  minus: line('M5 12h14'),
  locate: line('M12 2v4M12 18v4M2 12h4M18 12h4') + '<circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  pause: fill('M6 4h4.500v16H6zM13.500 4H18v16h-4.500z'),
  chat: line('M4 4h16v12H11l-5 4.500V16H4z'),
  crown: fill('M3 18.500L1.800 7l5.700 4L12 4l4.500 7 5.700-4L21 18.500z'),
  skull: fill('M12 2C6.800 2 3 5.600 3 10.400c0 2.900 1.400 5.200 3.500 6.600V21h3v-2h1.500v2h2v-2h1.500v2h3v-4c2.100-1.400 3.500-3.700 3.500-6.600C21 5.600 17.200 2 12 2zM8.300 13.300a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400zm7.400 0a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400z'),
  radio: line('M4 9h16v11H4zM7 9L16 3.500M15.500 14.500h.01') + '<circle cx="9" cy="14.500" r="2.600" fill="none" stroke="currentColor" stroke-width="2"/>',
  play: fill('M7 4l13 8-13 8z'),

  fire: fill('M3 9.500h9.500c4 0 7.500 1.200 9 2.500-1.500 1.300-5 2.500-9 2.500H3z') + fill('M3 6.500h2.500v11H3z'),
  aim: line('M12 1.500v6M12 16.500v6M1.500 12h6M16.500 12h6') + '<circle cx="12" cy="12" r="7.500" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/>',
  jump: line('M5 12.500l7-7 7 7M5 19.500l7-7 7 7'),
  crouch: line('M5 4.500l7 7 7-7M4 19.500h16M5 11l7 7'.replace('M5 11l7 7', '')),
  reload: line('M20 12a8 8 0 1 1-2.600-5.900M20.500 2.500v5h-5'),
  swap: line('M4 8h15l-4-4.500M20 16H5l4 4.500'),
  door: line('M5 21V6l6-3.500h8V21zM5 12.500h14M15.500 16h1'),
  hand: line('M8 12V5.500a1.500 1.500 0 0 1 3 0V11V3.800a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v9c0 4.500-2 7.500-6 7.500-3.500 0-4.800-2-6.500-5L3 13.500c1-1.500 2.700-1 3.500.3L8 15.500'),
  horn: line('M3 10v4h4l9 5V5l-9 5zM19.500 9.500c1 1.500 1 3.500 0 5'),
  gas: fill('M8 2h8l1.500 20h-11z'),
  brake: fill('M3.500 7h17v10h-17z'),
  handbrake: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.200"/>' + line('M3.500 5a11 11 0 0 0 0 14M20.500 5a11 11 0 0 1 0 14') + '<path d="M9.800 16V8h2.700a2.300 2.300 0 0 1 0 4.700H9.800" fill="none" stroke="currentColor" stroke-width="2"/>',
  sprint: line('M6 18l6-6 6 6M6 11l6-6 6 6'),
  phone: line('M7 2h10v20H7zM11 18.500h2'),
}

const W = {
  fist: fill('M22 14h9V8h9v5h2V6h9v7h2V7h9v7h2v-4h8v18c0 8-6 14-14 14H40c-10 0-18-7-18-16z') + '<path d="M22 25h25v8H34" fill="none" stroke="#0a0822" stroke-width="2.500"/>',
  bat: fill('M10 40l-4-5 40-19c20-9 46-15 56-15 7 0 9 7 4 11-9 7-34 15-54 22z'),
  knife: fill('M50 18h58c-8 9-22 14-40 14H50zM46 14h5v22h-5zM12 20h33v10H16c-5 0-7-6-4-10z'),
  pistol: fill('M24 8h68v14H56l-3 4H42l-7 18H18l7-22z') + '<path d="M44 24c0 9 14 9 15-1" fill="none" stroke="currentColor" stroke-width="3"/>',
  smg: fill('M30 11h12V7h6v4h34v4h14v5H82v6H66v20H54V26H44l-3 11h-9l2-11h-4zM8 13h22v4H14v12H8z'),
  rifle: fill('M2 16l26-4h12l2-5h12v5h24v2h16V8h4v6h20v4H98v5H76l-8 1c0 9 2 15 7 20l-11 3c-5-6-7-14-7-23h-9l-5 13h-9l4-13h-8L4 32z'),
  shotgun: fill('M2 20l26-10h16l4 2h68v5H48v2h62v4H86v6H60v-6H44l-6 4H28L4 36z'),
  sniper: fill('M2 18l24-5h16v-2h-4V5h34v6h-4v2h12l38 1v4H80v4H52l-2 9H40v-9h-6l-5 10h-9l4-10-20 9z'),
  rocket: fill('M4 12h78v14H50l-4 14H36l3-14h-9l-4 10h-9l3-10H4zM82 8l28 11-28 11zM0 8h6v22H0z'),
  grenade: fill('M52 14h16v5h-16zM56 7h22l6 14-5 2-5-11H56z') + '<circle cx="60" cy="32" r="14" fill="currentColor"/>',
  car: fill('M4 28l3-9 20-3 14-10h32l18 11 21 4 4 8v5h-9a9 9 0 0 0-18 0H42a9 9 0 0 0-18 0H4z') + '<circle cx="33" cy="35" r="7" fill="currentColor"/><circle cx="98" cy="35" r="7" fill="currentColor"/>',
}

export function icon(name) {
  return svg(wrap('0 0 24 24', UI[name] || ''))
}

export function iconMarkup(name) {
  return UI[name]
}

const RULES = [
  [/sniper|psg|barrett|dragunov/, 'sniper'],
  [/shotgun|spas|stubby|pump/, 'shotgun'],
  [/rocket|rpg|launcher|bazooka/, 'rocket'],
  [/grenade|molotov|bomb|explo/, 'grenade'],
  [/smg|uzi|mac|mp5|tec|ingram|submachine/, 'smg'],
  [/rifle|m4|m16|ak|ruger|carbine|m60|minigun|assault|mg/, 'rifle'],
  [/pistol|colt|python|magnum|revolver|deagle|glock|beretta|handgun|1911/, 'pistol'],
  [/bat|club|baton|golf|stick|hammer/, 'bat'],
  [/knife|blade|machete|katana|chainsaw|cleaver/, 'knife'],
  [/car|vehicle|roadkill|ran over|run over/, 'car'],
  [/fist|unarmed|punch|melee|hand/, 'fist'],
]

export function weaponKind(...names) {
  for (const n of names) {
    if (!n) continue
    const s = String(n).toLowerCase()
    for (const [re, k] of RULES) if (re.test(s)) return k
  }
  return 'pistol'
}

export function weaponIcon(...names) {
  return svg(wrap('0 0 120 48', W[weaponKind(...names)], 'wic'))
}
