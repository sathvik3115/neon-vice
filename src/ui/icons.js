import { WEAPON_ICONS } from '../chars/weaponIcons.js'
import { svg } from './dom.js'

const wrap = (vb, body, cls = 'ic') => `<svg class="nv-${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`
const line = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
const fill = (d) => `<path d="${d}" fill="currentColor"/>`

const solid = (d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`
const CLOUD = 'M7 19a5 5 0 0 1-.6-10A6.500 6.500 0 0 1 19 10.500a4.300 4.300 0 0 1-.8 8.500z'
const CLOUD_UP = 'M7 14.500a4.600 4.600 0 0 1-.6-9.200A6 6 0 0 1 18 6.600a4 4 0 0 1-.6 7.900z'

// Solid 24x24 shapes, used both as DOM icons and as map blips.
export const GLYPHS = {
  fuel: 'M4 2.500h10.500V21H4zM6.300 5v5h5.900V5zM15.500 9.500h1.300l.7.700v6.500a2.200 2.200 0 0 0 4.400 0V8L18.500 4.500 17 5.800l2.500 2.700v8a.4.4 0 0 1-.8 0V9.700l-1.400-1.500h-1.800z',
  story: 'M4 2h3v20H4zM8.500 3.500h12.500l-3.500 5 3.500 5H8.500z',
  shop: 'M4 8h16l1 14H3zM7 8a5 5 0 0 1 10 0h-2.200a2.800 2.800 0 0 0-5.600 0z',
  garage: 'M21.500 6.200a6 6 0 0 1-7.800 7.600L6.300 21.200a2.500 2.500 0 0 1-3.500-3.500L10.200 10.300A6 6 0 0 1 17.800 2.500L14.200 6.100l.7 3 3 .7z',
  safehouse: 'M12 2.500L1.500 11.500H5V21h5v-6h4v6h5v-9.500h3.500z',
  job: 'M7.500 7V3h9v4H22v13.500H2V7zM9.700 7h4.600V5.200H9.700zM2 12.500h8v2.500h4v-2.500h8V11h-20z',
  property: 'M8 5.500a5.500 5.500 0 1 0 5 7.800h2.500V17h3v-3.700H22V9.500h-8.800A5.500 5.500 0 0 0 8 5.500zM7.500 9.300a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z',
  hospital: 'M8.700 3h6.600v5.700H21v6.600h-5.700V21H8.700v-5.700H3V8.700h5.700z',
  policeStation: 'M12 1.500l8.500 3V11c0 5.500-3.700 9.500-8.500 11.500C7.200 20.500 3.500 16.500 3.500 11V4.500zM12 6l-1.700 3.500-3.800.5 2.800 2.600-.7 3.900 3.400-1.900 3.400 1.900-.7-3.900 2.800-2.600-3.800-.5z',
  ammo: 'M3.500 21V9.500Q3.500 4.500 6 2.500 8.500 4.500 8.500 9.500V21zM9.700 21V9.500q0-5 2.500-7 2.500 2 2.500 7V21zM16 21V9.500q0-5 2.500-7 2.500 2 2.500 7V21z',
  barber: 'M8.500 2h7v2.500H17V7h-1v10h1v2.500h-1.500V22h-7v-2.500H7V17h1V7H7V4.500h1.500zM10 8.500v2.800l4-2.800zM10 13.300v2.400l4-2.900v-2.400z', // chars
  tattoo: 'M19.500 1.500l3 3-8 9.500-4.500-4.500zM9 10.500l4.500 4.500-1.500 1.500-2.200-.4L4 22l-2-2 5.900-5.800-.4-2.200zM15 19.500h7V22h-9.500z', // chars
  clothes: 'M8 3L1.500 7.500 4.500 12l2-1.200V21h11V10.800l2 1.200 3-4.500L16 3a4 4 0 0 1-8 0z',
  food: 'M2.500 10.500c0-4.700 4-7 9.500-7s9.500 2.300 9.500 7zM2 12.500h20v3H2zM3 17.500h18c0 2.500-1.500 3.500-3.500 3.500h-11C4.500 21 3 20 3 17.500z',
  race: 'M3 2h2.400v20H3zM7 3h4.500v4.500H7zM16 3h4.500v4.500H16zM11.500 7.500H16V12h-4.500zM7 12h4.500v4.500H7zM16 12h4.500v4.500H16z',
  collectible: 'M6 3h12l4.500 6.500L12 22 1.500 9.500z',
  fireStation: 'M12.500 1.500c1 4-6 6.500-6 13a6.500 6.500 0 0 0 13 .3c0-3-1.500-5-2.700-6.200-.3 1.800-1 2.800-2 3.300.5-4-.3-8-2.300-10.400zM12.900 13.500c1.900 1.500 2.600 2.900 2.600 4.200a2.700 2.700 0 0 1-5.400 0c0-1.600 1.600-2.500 2.800-4.200z',
  mall: 'M3 2.500h18l1.500 6.500q-.5 2.500-2.500 2.700V21.500H4v-9.800Q2 11.500 1.500 9zM6.500 12.500v6.500h4v-6.500zM13 12.500v4h4.500v-4z',
  site: 'M5 21.500h8.500v-2.200h-2V8H18v3.500h-1.700V15H21v-3.500h-1.300V8H22V5.500H11.500V2H8.200v3.500H2V8h6.200v11.300H5z',
  roadworks: 'M10.300 2h3.400l1.300 4.500H9zM8.300 8.500h7.400l1.300 4.500H7zM6.400 15h11.200l1.200 4H22v2.500H2V19h3.200z',
  vendor: 'M12 1.500c5.500 0 9.500 3 10 7H2c.5-4 4.500-7 10-7zM11 10h2v3h7.500v4.500H18.700a2.400 2.400 0 1 1-4.400 0H9.700a2.400 2.400 0 1 1-4.400 0H3.500V13H11z',
  weather: 'M7 13.500a4.500 4.500 0 0 1-.4-9A5.800 5.800 0 0 1 17.800 5.600a4 4 0 0 1-.4 7.900zM13.500 14.500h-4L7.500 19H11l-1.500 4.200 6.500-5.700h-3.300z',
  event: 'M2 5.500h20v4.300a2.200 2.200 0 0 0 0 4.400v4.300H2v-4.300a2.200 2.200 0 0 0 0-4.400zM14.800 7v2.200h1.800V7zM14.800 10.900v2.200h1.800v-2.200zM14.800 14.800V17h1.800v-2.200z',
  // the kinds of rooms, grouped in src/ui/map/signs.js
  cafe: 'M3 9h14v1.500h1.500a3.800 3.800 0 0 1 0 7.600h-2A6.500 6.500 0 0 1 3 15.500zM17 12.700v3.200h1.500a1.600 1.600 0 0 0 0-3.200zM2 20.300h17v2.200H2zM6 2.500h2V7.200H6zM11 2.500h2V7.200h-2z',
  bar: 'M1.500 3h21l-9 10v6.200h4.300v2.600H6.200v-2.600h4.300V13zM7 5.600l2 2.200h6l2-2.200z',
  grocery: 'M1.500 9.500h4.900L9.700 2.500l2.200 1.100L9.200 9.500h5.600L12.100 3.600l2.200-1.100 3.300 7h4.900v2.800h-1.200L19.300 22H4.700L2.700 12.300H1.500zM7.500 13v6h2v-6zM11 13v6h2v-6zM14.500 13v6h2v-6z',
  jeweller: 'M8.300 1.200h7.400L18.500 5l-3.700 4.300a7 7 0 1 1-5.600 0L5.500 5zM12 11.400a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z',
  pharmacy: 'M13.400 3.300a5.200 5.200 0 0 1 7.300 7.300L10.600 20.700a5.200 5.200 0 0 1-7.300-7.300zM15.200 5.100l-5 5 3.700 3.700 5-5a2.600 2.600 0 0 0-3.700-3.700z',
  bank: 'M1.500 5h21v14h-21zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 7.500v2.300h2.300V7.500zM17.700 14.200v2.300H20v-2.300z',
  fun: 'M5.500 2h13A3.500 3.500 0 0 1 22 5.500v13a3.500 3.500 0 0 1-3.500 3.500h-13A3.500 3.500 0 0 1 2 18.500v-13A3.500 3.500 0 0 1 5.500 2zM5.500 5.500v3.300h3.300V5.500zM15.200 5.500v3.300h3.300V5.500zM10.350 10.350v3.300h3.300v-3.300zM5.500 15.200v3.300h3.300v-3.300zM15.200 15.200v3.300h3.300v-3.300z',
  gym: 'M1 10h1.700V7.200h2.600V4.800h3.800v5.500h5.800V4.800h3.800v2.400h2.600V10H23v4h-1.700v2.800h-2.600v2.400h-3.800v-5.500H9.100v5.500H5.300v-2.400H2.700V14H1z',
  dealer: 'M5.500 4.500h13L21.500 11.500v8.500H18v-2.200H6V20H2.500v-8.500zM7.200 6.700l-1.700 4.500h13l-1.700-4.500zM5 13.300v2.200h3.500v-2.200zM15.500 13.300v2.200H19v-2.200z',
  hotel: 'M1.500 4.500h2.700v9H22.500v7h-2.700v-2.800H4.200v2.800H1.500zM7.600 7.500a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600zM11 7h7.500a4 4 0 0 1 4 4v1.200H11z',
  flat: 'M5 1.500h14v21h-4.700v-5H9.700v5H5zM7.700 4.200v2.700h2.800V4.200zM13.500 4.200v2.700h2.800V4.200zM7.700 8.600v2.700h2.800V8.600zM13.500 8.600v2.700h2.800V8.600zM7.700 13v2.600h2.800V13zM13.500 13v2.600h2.800V13z',
  office: 'M1.500 3h21v13.500h-8.700V19H17.500v2.700h-11V19h3.700v-2.500H1.500zM4.200 5.700v8.100h15.600V5.700z',
  civic: 'M12 1.200L22.500 7v2.500h-21V7zM3.300 11h3.200v7H3.300zM8.100 11h3.200v7H8.100zM12.700 11h3.200v7h-3.200zM17.500 11h3.200v7h-3.200zM1.500 19.500h21v2.700h-21z',
  parking: 'M5.500 2h8a6.400 6.400 0 0 1 0 12.800H9.700V22H5.500zM9.700 5.700v5.400h3.500a2.700 2.700 0 0 0 0-5.400z',
}

const UI = {
  ...Object.fromEntries(['fireStation', 'mall', 'site', 'roadworks', 'vendor', 'weather', 'event', 'cafe', 'bar', 'grocery', 'jeweller', 'pharmacy', 'bank', 'fun', 'gym', 'dealer', 'hotel', 'flat', 'office', 'civic', 'parking'].map((k) => [k, solid(GLYPHS[k])])),
  calendar: solid('M7 1.500h2.500V4h5V1.500H17V4h4.500v18h-19V4H7zM5 9v10.500h14V9zM7 11h3v3H7zM12 11h3v3h-3zM7 15.500h3v3H7z'),
  news: solid('M2 3h16v15.500a1.500 1.500 0 0 0 3 0V8h1.500v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3zM4.700 5.700v4h10.600v-4zM4.700 11.700v1.800h4.600v-1.800zM10.700 11.700v1.800h4.600v-1.800zM4.700 15.500v1.800h4.600v-1.800zM10.700 15.500v1.800h4.600v-1.800z'),
  bag: solid('M8 6V5a4 4 0 0 1 8 0v1h2.500a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM10 6h4V5a2 2 0 0 0-4 0zM6 12v2.200h4.500v2h3v-2H18V12z'),
  drink: solid('M5 7h11.500l1-5 2.200.4L18.700 7H20v2.500h-1.200L17.500 22H7L5.700 9.500H4.500V7zM8 12l.7 7.500h7.100l.7-7.500z'),
  key: solid(GLYPHS.property),
  photo: solid('M2.500 2.500h19v19h-19zM5 5v11h14V5zM7 14.500l3.500-5 2.500 3 1.500-1.700 2.500 3.700z'),
  bin: solid('M9 1.500h6l1 2h5V6H3V3.500h5zM4.500 7.500h15L18.300 22.500H5.700zM8.500 10l.5 10h1.600l-.4-10zM13.800 10l-.4 10H15l.5-10z'),
  bell: solid('M12 1.500a1.700 1.700 0 0 1 1.700 1.700A6.700 6.700 0 0 1 18.700 9.700c0 5 1 6 2.300 7.500V19H3v-1.800c1.300-1.500 2.300-2.500 2.300-7.500a6.700 6.700 0 0 1 5-6.500A1.700 1.700 0 0 1 12 1.500zM9.300 20.300h5.400a2.700 2.700 0 0 1-5.400 0z'),
  wave: solid('M6.500 11.500L4.300 7.600a1.300 1.300 0 0 1 2.300-1.300L9 10.500 6.800 4.300a1.300 1.300 0 0 1 2.500-.9l2.300 6.300-.9-6.900a1.300 1.300 0 0 1 2.600-.3l1 7.300 1.500-4.900a1.300 1.300 0 0 1 2.500.8l-2 8.300c-1 4.500-3.200 7.500-6.500 7.500-2.800 0-4.500-1.800-5.800-4.200L1.800 13a1.300 1.300 0 0 1 2.100-1.400L7 14.700zM18.500 13.500c2 1 2.500 3.500 1 6l-1.500-1c.8-1.500.7-2.800-.5-3.500z'),
  insult: solid('M2 3h20v14h-8.500L8 22v-5H2zM7 6l1.400 4L7 14h2l1-4-1-4zM11.200 6l.4 5h1.800l.4-5zM11.500 12.200v1.900h2v-1.900zM15.500 6l.4 5h1.800l.4-5zM15.800 12.200v1.900h2v-1.900z'),
  warn: solid('M12 1.500L23 21.500H1zM10.800 8.500l.4 6.500h1.600l.4-6.500zM10.900 16.500v2.300h2.200v-2.300z'),
  shop: solid(GLYPHS.shop),
  garage: solid(GLYPHS.garage),
  safehouse: solid(GLYPHS.safehouse),
  job: solid(GLYPHS.job),
  property: solid(GLYPHS.property),
  hospital: solid(GLYPHS.hospital),
  policeStation: solid(GLYPHS.policeStation),
  ammo: solid(GLYPHS.ammo),
  clothes: solid(GLYPHS.clothes), barber: solid(GLYPHS.barber), tattoo: solid(GLYPHS.tattoo), // chars
  food: solid(GLYPHS.food),
  race: solid(GLYPHS.race),
  collectible: solid(GLYPHS.collectible),
  story: solid(GLYPHS.story),
  car: solid('M5.500 5h13L21.500 12v8H18v-2H6v2H2.500v-8zM7.200 7l-1.700 4.500h13L16.800 7zM5 13.500v2h3.500v-2zM15.500 13.500v2H19v-2z'),
  paint: solid('M3 2.500h14v6.500H3zM18 4.500h3.500V12H13v3h-2.200v-5h8.500V6.700H18zM9.700 16h4.500v6.500H9.700z'),
  engine: solid('M13.500 1.500L4 14h6l-1.500 8.500L19 9.500h-6.500z'),
  fuel: solid('M4 2.500h10.500V21H4zM6.300 5v5h5.900V5zM15.500 9.500h1.300l.7.700v6.500a2.200 2.200 0 0 0 4.400 0V8L18.500 4.500 17 5.800l2.500 2.700v8a.4.4 0 0 1-.8 0V9.700l-1.400-1.500h-1.800z'),
  lamp: solid('M10.500 4.500C5 4.500 2 7.700 2 12s3 7.500 8.500 7.500zM12.500 5.500H22v2.300h-9.500zM12.500 10.900H22v2.300h-9.500zM12.500 16.200H22v2.300h-9.500z'),
  siren: solid('M5.500 18v-5.500a6.500 6.500 0 0 1 13 0V18zM3 19.500h18V22H3zM10.900 1.500h2.200v3h-2.200zM3 5.300l1.600-1.600 2.100 2.100-1.600 1.600zM19.400 3.700L21 5.300l-2.100 2.100-1.600-1.600z'),
  bubbles: '<circle cx="9" cy="14.500" r="6" fill="none" stroke="currentColor" stroke-width="2.400"/><circle cx="17.500" cy="7" r="3.400" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="19" cy="16.500" r="1.800" fill="currentColor"/>',
  pin: solid('M12 22.500C7 16 4.500 12.700 4.500 9a7.500 7.500 0 0 1 15 0c0 3.700-2.500 7-7.500 13.500zM12 5.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z'),
  message: solid('M2 3.500h20v14.500H10.500L5 22.500V18H2zM5.500 7.300v2h13v-2zM5.500 11.700v2h8.500v-2z'),
  person: solid('M12 2a4.800 4.800 0 1 1 0 9.600A4.800 4.800 0 0 1 12 2zM2.500 21.500c0-5.200 4-8.200 9.500-8.200s9.500 3 9.500 8.200z'),
  camera: solid('M7.500 5.500L9 3h6l1.500 2.500H22V20H2V5.500zM12 8.200a4.300 4.300 0 1 0 0 8.600 4.300 4.300 0 0 0 0-8.600z'),
  music: solid('M8 4l13-2.500V17a3.500 3.500 0 1 1-2.500-3.300V7.500L10.500 9v10A3.500 3.500 0 1 1 8 15.700z'),
  map: solid('M2 5.500L8 3v16l-6 2.500zM9.500 3l5 2v16l-5-2zM16 5l6-2.500V18.500L16 21z'),
  cash: solid('M1.500 5.500h21v13h-21zM12 8.300a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400zM4 8v2h2V8zM18 14v2h2v-2z'),
  stats: solid('M3 13h4.500v8H3zM9.800 8h4.500v13H9.800zM16.500 3H21v18h-4.500z'),
  lock: solid('M6 10V7.500a6 6 0 0 1 12 0V10h2v12H4V10zM8.700 10h6.600V7.500a3.300 3.300 0 0 0-6.600 0z'),
  brick: solid('M7.500 1H10v5h7.500v17H6.500V6h1zM9 8.300v4.400h6V8.300zM9 14.700v1.700h1.700v-1.700zM13.300 14.700v1.700H15v-1.700zM9 18.300V20h1.700v-1.700zM13.300 18.300V20H15v-1.700z'),
  'wx-clear': '<circle cx="12" cy="12" r="4.800" fill="currentColor"/>' + line('M12 2v2.200M12 19.800V22M2 12h2.200M19.800 12H22M4.900 4.900l1.600 1.600M17.500 17.500l1.600 1.600M4.900 19.100l1.600-1.600M17.500 6.500l1.600-1.600'),
  'wx-night': fill('M20.500 14.500A8.700 8.700 0 1 1 9.500 3.500a7.200 7.200 0 0 0 11 11z'),
  'wx-cloudy': '<circle cx="16.500" cy="7" r="4" fill="var(--sun)"/>' + fill('M6.500 20.500a4.700 4.700 0 0 1-.6-9.300 6 6 0 0 1 11.500 1.300 4 4 0 0 1-.6 8z'),
  'wx-overcast': `<g opacity=".6" transform="translate(4 -4.500) scale(.88)">${fill(CLOUD)}</g>` + `<g transform="translate(-1.500 2)">${fill(CLOUD)}</g>`,
  'wx-rain': fill(CLOUD_UP) + line('M7.500 17.500L6 21.500M12.500 17.500L11 21.500M17.500 17.500L16 21.500'),
  'wx-storm': fill(CLOUD_UP) + '<path d="M13.500 12.500L8 18.500h3.200L9.500 23l6.500-6.500h-3.300l1.800-4z" fill="var(--sun)"/>',
  'wx-fog': line('M3 7h12M18.500 7H21M3 12h2.500M9 12h12M3 17h13M19.500 17H21'),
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
  // voice:
  mic: fill('M12 1.500a3.700 3.700 0 0 1 3.700 3.700v6.300a3.700 3.700 0 0 1-7.400 0V5.200A3.700 3.700 0 0 1 12 1.500z') + line('M5 10.500v1a7 7 0 0 0 14 0v-1M12 18.500V22M8 22h8'),
  micOff: fill('M12 1.500a3.700 3.700 0 0 1 3.700 3.700v6.300a3.700 3.700 0 0 1-7.400 0V5.200A3.700 3.700 0 0 1 12 1.500z') + line('M5 10.500v1a7 7 0 0 0 14 0v-1M12 18.500V22M8 22h8M3 3l18 18'),
  ear: fill('M2.500 8.500H7l6-5v17l-6-5H2.500z') + line('M16.500 8.500c1.700 2 1.700 5 0 7M19.500 5.500c3.300 3.700 3.300 9.300 0 13'),
  earOff: fill('M2.500 8.500H7l6-5v17l-6-5H2.500z') + line('M16.500 9l5.500 6M22 9l-5.500 6'),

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
  view: line('M1.800 12C4.500 7.500 8 5.300 12 5.300s7.500 2.200 10.200 6.700C19.500 16.500 16 18.700 12 18.700S4.500 16.500 1.800 12z') + '<circle cx="12" cy="12" r="3.200" fill="currentColor"/>',
  lookback: line('M20 19v-6.500a5.500 5.500 0 0 0-5.500-5.500H4.500M9 2.500L4.500 7 9 11.500'),
  kick: fill('M8.500 1.500h6l-.5 8.500 7.500 6.500c1.600 1.400.8 4-1.300 4H16l-1-2.500-3 .5-5.500-7z') + line('M2 13.500l2.500 1.500M2.500 20l3-1.500'),
  guard: fill('M12 1.800l8.500 3.200v6.500c0 5.200-3.600 9-8.500 11-4.900-2-8.500-5.800-8.500-11V5zM10.700 6v4.700H6v2.600h4.700V18h2.600v-4.700H18v-2.600h-4.700V6z').replace('fill="currentColor"', 'fill="currentColor" fill-rule="evenodd"'),
  cover: fill('M2.500 11h10.500v11H2.500z') + '<circle cx="17" cy="6" r="3.400" fill="currentColor"/>' + line('M17 12.500v9M17 13.500l-2.500 4'),
  throwing: '<circle cx="6.500" cy="17" r="4.800" fill="currentColor"/>' + line('M9.500 8.500C12 4.500 16.500 4.500 20 9.500M20.500 4.500v5h-5'),
  holster: line('M12 2.500v9M8.300 8l3.700 3.700L15.700 8M4.500 13.500v4.500a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-4.500'),
  left: solid('M11 4.500L2.500 12l8.500 7.500V15h10V9H11z'),
  right: solid('M13 4.500l8.500 7.500-8.500 7.500V15H3V9h10z'),
  up: line('M12 21V4M5 11l7-7 7 7'),
  down: line('M12 3v17M5 13l7 7 7-7'),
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
  molotov: fill('M56 13h8v7c6 2 9 6 9 11v13a3 3 0 0 1-3 3H50a3 3 0 0 1-3-3V31c0-5 3-9 9-11z') + '<path d="M60 11c-5-3-3-7 0-10 0 3 5 4 4 8-.5 1.500-2 2.500-4 2z" fill="#ffb03a"/><path d="M51 31h18v7H51z" fill="#0a0822" opacity=".55"/>',
  grenade: fill('M52 14h16v5h-16zM56 7h22l6 14-5 2-5-11H56z') + '<circle cx="60" cy="32" r="14" fill="currentColor"/>',
  car: fill('M4 28l3-9 20-3 14-10h32l18 11 21 4 4 8v5h-9a9 9 0 0 0-18 0H42a9 9 0 0 0-18 0H4z') + '<circle cx="33" cy="35" r="7" fill="currentColor"/><circle cx="98" cy="35" r="7" fill="currentColor"/>',
}

Object.assign(W, WEAPON_ICONS)

export function icon(name) {
  return svg(wrap('0 0 24 24', UI[name] || ''))
}

const RULES = [
  [/sniper|psg|barrett|dragunov/, 'sniper'],
  [/shotgun|spas|stubby|pump/, 'shotgun'],
  [/rocket|rpg|launcher|bazooka/, 'rocket'],
  [/molotov|petrol bomb|cocktail/, 'molotov'],
  [/grenade|bomb|explo/, 'grenade'],
  [/takedown/, 'fist'],
  [/knife|blade|machete|katana|chainsaw|cleaver/, 'knife'],
  [/smg|uzi|\bmac\b|mac-?1[01]|mp5|tec|ingram|submachine/, 'smg'],
  [/rifle|m4|m16|\bak|ruger|carbine|m60|minigun|assault|mg/, 'rifle'],
  [/pistol|colt|python|magnum|revolver|deagle|glock|beretta|handgun|1911/, 'pistol'],
  [/bat|club|baton|golf|stick|hammer/, 'bat'],
  [/car|vehicle|roadkill|ran over|run over/, 'car'],
  [/fist|unarmed|punch|melee|hand/, 'fist'],
]

// Accepts one of the names above, a weapon name, or an image address.
export function itemIcon(name) {
  const n = String(name)
  if (UI[n]) return icon(n)
  if (WEAPON_ICONS[n]) return weaponIcon(n)
  if (/^(https?:|data:|blob:|\.?\/)/.test(n)) {
    const img = new Image()
    img.src = n
    img.alt = ''
    return img
  }
  return RULES.some(([re]) => re.test(n.toLowerCase())) ? weaponIcon(n) : icon('shop')
}

export function weaponKind(...names) {
  for (const n of names) {
    if (!n) continue
    const s = String(n).toLowerCase()
    if (W[s]) return s
    for (const [re, k] of RULES) if (re.test(s)) return k
  }
  return 'pistol'
}

export function weaponIcon(...names) {
  return svg(wrap('0 0 120 48', W[weaponKind(...names)], 'wic'))
}
