// Preview harness: /tools/preview/ui.html?screen=menu|lobby|loading|game|pause|results|death|bigmap|scoreboard
// Also: char, charlobby, panel, panelgrid, dialogue, phone, messages, phonepanel, cinema, fade.
// HUD extras: rich=1 (all optional fields), water=1, checklist=1, wx=<weather id>, subtitle=1, sms=1, cont=1 (Continue entry), nochars=1.
// Extras: touch=1, lang=en|nl, sub=settings|controls|solo|quit|join, guest=1, car=1, solo=1, kind=<banner kind>,
// sit=melee|gun|cover|thrown|hands|car|police|heli|boat (touch buttons by situation), wheel=1 (open wheel), areas=1, weapon=grenade, up=1 (timer counts up),
// old=1 (previous save), sub=stats, screens panelfield and panellong.
// spectate=1, live=1, still=1 (freeze motion), quiet=1 (no transient HUD events), nomap=1.
import { UI } from '../../src/ui/UI.js'
import { addStrings, missingKeys } from '../../src/ui/i18n.js'

// Copies: the systems that own these are too heavy to load here.
addStrings('en', { 'combat.w.fist': 'Fists', 'combat.w.knife': 'Knife', 'combat.w.bat': 'Baseball bat', 'combat.w.pistol': 'Pistol', 'combat.w.smg': 'SMG', 'combat.w.shotgun': 'Shotgun', 'combat.w.rifle': 'Assault rifle', 'combat.w.grenade': 'Grenades', 'combat.w.molotov': 'Molotovs' })
addStrings('nl', { 'combat.w.fist': 'Vuisten', 'combat.w.knife': 'Mes', 'combat.w.bat': 'Honkbalknuppel', 'combat.w.pistol': 'Pistool', 'combat.w.smg': 'Machinepistool', 'combat.w.shotgun': 'Jachtgeweer', 'combat.w.rifle': 'Aanvalsgeweer', 'combat.w.grenade': 'Granaten', 'combat.w.molotov': 'Molotovcocktails' })

const q = new URLSearchParams(location.search)
const on = (k) => q.get(k) === '1'
const screenName = q.get('screen') || 'menu'

const stage = document.getElementById('stage')
paintScene(stage.querySelector('canvas'))

const ui = new UI(stage)
window.ui = ui
window.events = []
for (const e of ['solo', 'host', 'join', 'lobbyStart', 'lobbySetTeam', 'lobbySetOptions', 'lobbyLeave', 'resume', 'quitToMenu', 'respawn', 'chat', 'setting', 'mapWaypoint', 'returnToLobby', 'mapToggle', 'lobbySetCharacter', 'continue']) {
  ui.on(e, (d) => { window.events.push([e, d]); console.log('[event]', e, JSON.stringify(d ?? null)) })
}
if (q.get('lang')) ui.settings.set('lang', q.get('lang'))
if (on('touch')) ui.touch.setActive(true)
if (on('live')) ui.setBackdrop('scene')

// Enough of a game for the wheel, the touch buttons and the statistics page.
const sit = q.get('sit') || 'gun'
const inCar = ['car', 'police', 'heli', 'boat'].includes(sit)
const held = { melee: 'bat', thrown: 'grenade', hands: 'pistol', cover: 'rifle', gun: 'smg' }[sit] || 'pistol'
const num = (o) => ({ ids: Object.keys(o), get: (id) => o[id] })
const fake = window.fake = {
  state: 'playing', net: null, input: { down: new Set(), pressed: new Set() }, timeScale: 1, picks: [],
  player: { alive: true, seat: 0, aiming: false, pos: { x: 0, y: 0, z: 0, clone() { return { ...this, set() { return this } } } }, vehicle: inCar ? { kind: sit === 'police' ? 'car' : sit, beacon: sit === 'police', sirenOn: true, signal: 1, carId: sit } : null },
  local: {
    cash: 12450, handsFull: sit === 'hands', frozen: false, gun: { away: false, quietT: 9 }, cover: { on: sit === 'cover' },
    inv: {
      current: held, items: { fist: { clip: 0 }, bat: { clip: 0 }, pistol: { clip: 9, reserve: 120 }, smg: { clip: 24, reserve: 180 }, rifle: { clip: 30, reserve: 90 }, grenade: { clip: 3 }, molotov: { clip: 1 } },
      has(id) { return id in this.items }, canReload: () => true, select(id) { this.current = id; fake.picks.push(id); return true },
    },
  },
  cam: { viewYaw: 0 }, world: { raycast: () => ({}) }, jobs: { kindFor: () => 'taxi', guide: {}, toggle() { fake.picks.push('job') } }, audio: { radio: {} }, economy: { day: 4, bank: { n: 81200 } },
  skills: num({ stamina: 0.62, strength: 0.31, shooting: 0.48, driving: 0.87, flying: 0.05, stealth: 0.2 }),
  stats: num({ time: 15120, walked: 14200, driven: 96400, sailed: 2100, flown: 0, earned: 128400, spent: 64250, shots: 900, hits: 371, wasted: 6, busted: 2 }),
}
ui.connect(fake)
if (on('old')) localStorage.setItem('nv.save.1.old', JSON.stringify({ world: { day: 2, clock: '09:15' }, economy: { cash: 3120 } }))

const miss = missingKeys()
if (miss.en.length || miss.nl.length) console.error('Missing translations', JSON.stringify(miss))

const modes = [
  { id: 'coop', name: 'Co-op', desc: 'Everyone against the city. Finish the job together.' },
  { id: 'rivals', name: 'Rivals', desc: 'Two crews race for the same score. Expect gunfire.' },
  { id: 'last', name: 'Last team standing', desc: 'No respawns. The last crew alive takes the round.' },
]
const missions = [
  { id: 'heist', name: 'Ocean Drive heist', desc: 'Empty the vault and reach the marina before the police do.', modes: ['coop', 'rivals', 'solo'] },
  { id: 'cargo', name: 'Midnight cargo', desc: 'Steal the truck from the docks and keep it in one piece.', modes: ['coop', 'rivals', 'solo'] },
  { id: 'courier', name: 'The courier', desc: 'Three drops, one fast car, eight minutes.', modes: ['coop', 'solo'] },
  { id: 'turf', name: 'Palm Links turf war', desc: 'Hold the golf course until the clock runs out.', modes: ['rivals', 'last'] },
  { id: 'rooftop', name: 'Rooftop showdown', desc: 'Close range, high up, nowhere to run.', modes: ['last'] },
]
const names = ['Rico', 'Carmen', 'Dex', 'Lola Vandermeersch', 'Sonny', 'Vega', 'Marlo', 'Nico']
const lobby = {
  code: 'VX4K9P', isHost: !on('guest'), localId: on('guest') ? 'p2' : 'p1', mode: 'rivals', missionId: 'heist', modes, missions,
  players: names.slice(0, 7).map((name, i) => ({ id: 'p' + (i + 1), name, team: (i % 2) + 1, isHost: i === 0 })),
}
ui.setMissions(missions)
const cast = [
  ['rico', 'Rico Valdez', 'Smooth talker, fast driver'], ['carmen', 'Carmen Duarte', 'Ran the docks at nineteen'],
  ['dex', 'Dex Malone', 'Never pays for petrol'], ['lola', 'Lola Reyes', 'Sings on Friday, collects on Monday'],
  ['sonny', 'Sonny Brandt', 'Ex-boxer, soft heart'], ['vega', 'Vega', 'Nobody knows the first name'],
  ['marlo', 'Marlo Finch', 'Wrote the insurance policy'], ['nico', 'Nico Amaral', 'Speedboats and bad ideas'],
  ['tess', 'Tess Kowalski', 'Fixes engines and arguments'], ['juno', 'Juno Park', 'Arcade champion of 1985'],
  ['hector', 'Hector Cruz', 'Retired twice already'], ['ivy', 'Ivy Laurent', 'Old money, new trouble'],
].map(([id, name, tagline]) => ({ id, name, tagline }))
window.previews = []
if (!on('nochars')) ui.setCharacters(cast, fakePreview)
lobby.players = lobby.players.map((p, i) => ({ ...p, character: p.id === lobby.localId ? undefined : cast[(i * 5 + 1) % 12].id }))
ui.on('lobbySetCharacter', ({ character }) => {
  lobby.players = lobby.players.map((p) => (p.id === lobby.localId ? { ...p, character } : p))
  if (ui.lobby) ui.setLobby({ ...lobby })
})
if (on('cont')) ui.setContinue({ available: true, label: 'Day 4, Ocean Beach, $12,450' })
ui.on('lobbySetOptions', (o) => { Object.assign(lobby, o); ui.setLobby({ ...lobby }) })
ui.on('lobbySetTeam', ({ team }) => {
  lobby.players = lobby.players.map((p) => (p.id === lobby.localId ? { ...p, team } : p))
  ui.setLobby({ ...lobby })
})
ui.on('resume', () => ui.showScreen('game'))
ui.on('quitToMenu', () => ui.showScreen('menu'))
ui.on('respawn', () => ui.hideDeath())
ui.on('chat', ({ text }) => ui.hud.chat('Rico', text, 1))

const rows = names.map((name, i) => ({
  id: 'p' + (i + 1), name, team: (i % 2) + 1, kills: [14, 11, 9, 9, 6, 4, 2, 1][i], deaths: [5, 7, 4, 9, 6, 8, 7, 10][i],
  alive: i !== 3 && i !== 6, ping: [22, 41, 38, 96, 54, 61, 180, 47][i], isLocal: i === 0,
}))

const bounds = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }
if (!on('nomap')) ui.minimap.setMap(fakeMap(), bounds)
let waypoint = { x: 330, z: -260, kind: 'waypoint', label: 'Waypoint' }
ui.on('mapWaypoint', ({ x, z }) => { waypoint = { ...waypoint, x, z } })

const car = on('car')
const solo = on('solo')
const state = {
  hp: 82, armor: 45, cash: 12450, wanted: 3,
  weapon: { id: 'uzi', name: 'Uzi 9mm', clip: 24, reserve: 180 },
  inVehicle: car, speedKmh: 0, vehicleName: car ? 'Cheetah Spider' : '', radio: car ? 'Flash FM' : null,
  prompt: car ? null : '[F] Get in the Cheetah Spider',
  objective: { title: 'Ocean Drive heist', text: 'Take the bag to the marina and lose the police.', progress: 0.4, timer: 222 },
  zone: 'Ocean Beach', clock: '18:42', aiming: false, spread: 0.2,
  teams: solo ? null : { a: { alive: 4, score: 3 }, b: { alive: 2, score: 2 }, mine: 1 },
}
ui.touch.setContext({ onFoot: !car, inVehicle: car, canEnter: !car, canInteract: !car && on('interact'), phone: on('rich') })
if (on('rich')) {
  Object.assign(state, { stamina: 0.55, wanted: 6, weather: q.get('wx') || 'storm', gps: 1240, hint: car ? '[H]  Horn' : 'Space  Vault' })
  if (car) state.vehicle = { health: 0.72, fuel: 0.12, gear: 3, lights: true, siren: true }
}
if (on('water')) Object.assign(state, { breath: 0.42, prompt: null })
if (on('checklist')) {
  state.objective = { title: 'Midnight cargo', text: 'Get the crew ready before the boat leaves.', timer: 222, checklist: [
    { text: 'Pick up Dex at the hotel', done: true }, { text: 'Steal a van from Little Havana', done: true },
    { text: 'Buy two boxes of ammunition', done: false }, { text: 'Reach the docks without a tail', done: false },
  ] }
}
const goods = [
  { id: 'pistol', label: 'Pistol', detail: 'Reliable, twelve rounds', price: 450, icon: 'pistol', owned: true },
  { id: 'smg', label: 'SMG', detail: 'Sprays fast, wanders a lot', price: 3200, icon: 'smg' },
  { id: 'shotgun', label: 'Shotgun', detail: 'Ends arguments at close range', price: 4800, icon: 'shotgun' },
  { id: 'rifle', label: 'Assault rifle', detail: 'Thirty rounds, long reach', price: 14500, icon: 'rifle' },
  { id: 'armor', label: 'Body armour', detail: 'Takes the hit before you do', price: 900, icon: 'armor' },
  { id: 'ammo', label: 'Ammunition', detail: 'Fills every weapon you carry', price: 250, icon: 'ammo' },
  { id: 'rocket', label: 'Rocket launcher', detail: 'Finish Midnight cargo to unlock', price: 38000, icon: 'rocket', disabled: true },
]
const garage = [['paint', 'Respray', 300, 'paint'], ['repair', 'Full repair', 650, 'garage'], ['engine', 'Tuned engine', 5200, 'engine'], ['tank', 'Fuel up', 80, 'fuel'],
  ['armour', 'Armour plates', 16000, 'armor'], ['lamps', 'Halogen lamps', 420, 'lamp'], ['siren', 'Siren kit', 2100, 'siren'], ['radio', 'Better stereo', 700, 'music']]
  .map(([id, label, price, ic], i) => ({ id, label, price, icon: ic, detail: ['Any colour you like', 'Good as new', 'Top speed up', 'Fill the tank', 'Twice the metal', 'See further', 'Clear the road', 'Louder is better'][i], owned: id === 'lamps', disabled: id === 'siren' }))
function openPanel(kind) {
  const buy = (list) => (id) => {
    window.events.push(['pick', id])
    const it = list.find((x) => x.id === id)
    if (it.owned) return
    it.owned = true
    state.cash -= it.price
    ui.menuPanel.update(list)
  }
  const onClose = () => window.events.push(['panelClosed'])
  if (kind === 'panel') ui.menuPanel.open({ title: 'Ammu-Vice', subtitle: 'Ocean Drive, open all night', cash: state.cash, items: goods, onPick: buy(goods), onClose })
  if (kind === 'panelgrid') ui.menuPanel.open({ title: 'Palm Garage', subtitle: 'Cheetah Spider', cash: state.cash, items: garage, columns: 4, onPick: buy(garage), onClose })
  if (kind === 'panelfield') ui.menuPanel.open({ title: 'Number plate', subtitle: 'Cheetah Spider', cash: state.cash, onPick: (id) => window.events.push(['pick', id]), onClose, items: [
    { id: 'own', label: 'Your own plate', detail: 'Up to eight letters and digits', price: 500, icon: 'car', input: { value: 'VICE 86', max: 8, upper: true, onSubmit: (text) => window.events.push(['plate', text]) } },
    ...goods.slice(0, 3)] })
  if (kind === 'panellong') ui.menuPanel.open({ title: 'Ammu-Vice', cash: state.cash, columns: 1, items: [...goods, ...garage].map((g, i) => ({ ...g, id: 'l' + i })), onPick: (id) => window.events.push(['pick', id]), onClose })
  if (kind === 'dialogue') {
    ui.menuPanel.open({ title: 'Carmen', subtitle: 'You are late. Did you bring the money?', onPick: (id) => { window.events.push(['pick', id]); ui.menuPanel.close() }, onClose, items: [
      { id: 'yes', label: 'All of it, count it yourself.' }, { id: 'half', label: 'Half now, half when the boat is loaded.', detail: 'She will remember this' }, { id: 'no', label: 'There was a problem at the marina.' },
    ] })
  }
}
function openPhone() {
  ui.phone.open({
    apps: [
      { id: 'contacts', label: 'Contacts', icon: 'person', badge: 0 }, { id: 'jobs', label: 'Jobs', icon: 'job', badge: 2 }, { id: 'map', label: 'Map', icon: 'map' },
      { id: 'bank', label: 'Bank', icon: 'cash' }, { id: 'cars', label: 'Valet', icon: 'car' }, { id: 'camera', label: 'Camera', icon: 'camera' }, { id: 'stats', label: 'Stats', icon: 'stats' }, { id: 'property', label: 'Property', icon: 'property', badge: 1 },
    ],
    onApp: (id) => window.events.push(['app', id]), onClose: () => window.events.push(['phoneClosed']),
  })
}
function texts() {
  ui.phone.message({ from: 'Dex', text: 'Boat is fuelled. Do not be late this time.' })
  ui.phone.message({ from: 'Palm Garage', text: 'Your Cheetah is ready. Bring $650.' })
  ui.phone.message({ from: 'Carmen', text: 'Heard about the bank. Call me before you do anything stupid.' })
}

const places = [
  ['garage', 'Palm Garage', 205, 100], ['safehouse', 'Ocean View', 300, 160], ['job', 'Carmen', 160, 205], ['property', 'Malibu Club', -160, -260], ['hospital', 'Ocean General', -80, 260],
  ['policeStation', 'Police HQ', 470, -90], ['ammo', 'Ammu-Vice', 420, 330], ['clothes', 'Gash', -300, -20], ['food', 'Well Stacked', 60, -160], ['race', 'Beach sprint', 560, 120], ['collectible', '', 20, 60], ['collectible', '', -480, -420],
].map(([kind, label, x, z]) => ({ kind, label, x, z }))
const route = [[240, 160], [240, 200], [104, 200], [104, 330], [362, 330], [362, 443], [620, 443], [620, 560]].map(([x, z]) => ({ x, z }))
if (on('rich') || screenName === 'bigmap') ui.bigMap.setRoute(route)

function blips() {
  return [
    { x: 300, z: 210, kind: 'mate', label: 'Dex' },
    { x: 180, z: 150, kind: 'mate', label: 'Sonny' },
    { x: 262, z: 118, kind: 'enemy' },
    { x: 200, z: 235, kind: 'police' },
    { x: 620, z: 560, kind: 'objective', label: 'Marina' },
    { x: 270, z: 172, kind: 'vehicle' },
    { x: 215, z: 205, kind: 'pickup' },
    { x: 290, z: 95, kind: 'shop', label: 'Ammunation' },
    { x: -420, z: 330, kind: 'shop', label: 'Hardware' },
    ...places,
    waypoint,
  ]
}

if (q.get('weapon')) state.weapon = { id: q.get('weapon'), name: q.get('weapon'), clip: 3, reserve: null }
if (on('areas')) {
  ui.minimap.addArea({ x: 260, z: 180, r: 140, colour: ['#ff3b4e', '#4d8dff'] })
  ui.minimap.addArea({ polygon: [{ x: -700, z: -500 }, { x: -200, z: -500 }, { x: -100, z: 100 }, { x: -700, z: 60 }], colour: '#c07bff', land: true, label: 'Sharks' })
}
let t0 = performance.now()
let frames = 0
let cost = 0
function frame(now) {
  const t = on('still') ? 3 : (now - t0) / 1000
  state.speedKmh = car ? 96 + Math.sin(t / 2) * 60 : 0
  state.spread = 0.25 + Math.sin(t * 3) * 0.15
  state.objective.timer = on('up') ? 4 : Math.max(0, 222 - t)
  state.objective.timerUp = on('up')
  const a = performance.now()
  ui.hud.update(state)
  ui.minimap.update({ x: 240 + Math.sin(t / 6) * 20, z: 160, heading: 0.7 + Math.sin(t / 4) * 0.5, blips: blips() })
  cost += performance.now() - a
  frames++
  window.frameCost = cost / frames
  requestAnimationFrame(frame)
}
window.state = state
window.openTop = () => openPanel('dialogue')

const inRoom = !solo
const later = (fn) => setTimeout(fn, 60)
switch (screenName) {
  case 'char':
    ui.showScreen('menu')
    ui._screens.menu.items.solo.click()
    break
  case 'charlobby':
    ui.setLobby(lobby)
    ui.showScreen('lobby')
    ui._screens.lobby.picker.el.querySelector('.nv-btn').click()
    break
  case 'menu':
    ui.showScreen('menu')
    if (q.get('status')) ui.setStatus('Could not reach that room. Check the code and try again.', q.get('status'))
    break
  case 'lobby':
    ui.setLobby(lobby)
    ui.showScreen('lobby')
    ui.setStatus('Vega joined the room', 'ok')
    break
  case 'loading':
    ui.showScreen('loading')
    ui.setLoading(0.62, 'Building Ocean Beach')
    break
  case 'results':
    if (inRoom) ui.setLobby(lobby)
    ui.showResults({
      title: solo ? 'Mission passed' : 'Victory', subtitle: 'Ocean Drive heist', winnerTeam: solo ? null : 1, rows: solo ? [] : rows,
      stats: [{ label: 'Time', value: '7:42' }, { label: 'Cash taken', value: '$48,200' }, { label: 'Accuracy', value: '41%' }, { label: 'Best driver', value: 'Carmen' }],
    })
    break
  default: {
    if (inRoom) ui.setLobby(lobby)
    ui.showScreen('game')
    requestAnimationFrame(frame)
    if (screenName === 'pause') ui.showScreen('pause')
    else if (screenName === 'death') ui.showDeath(on('spectate') ? { killer: 'Vega', respawnIn: null } : { killer: 'Vega', respawnIn: q.has('in') ? +q.get('in') : 5 })
    else if (screenName === 'bigmap') setTimeout(() => ui.bigMap.toggle(), 80)
    else if (screenName === 'scoreboard') { ui.scoreboard.set(rows); ui.scoreboard.show() }
    if (screenName.startsWith('panel') || screenName === 'dialogue') later(() => openPanel(screenName))
    if (['phone', 'messages', 'phonepanel'].includes(screenName)) later(() => {
      if (screenName !== 'phone') texts()
      openPhone()
      if (screenName === 'messages') ui.phone.cells[0].click()
      if (screenName === 'phonepanel') openPanel('dialogue')
    })
    if (on('wheel')) later(() => ui.wheel.open())
    if (screenName === 'cinema') { ui.hud.letterbox(true); ui.hud.subtitle('Carmen', 'This city runs on neon and favours. You owe me both, and I am collecting tonight.', 60) }
    if (screenName === 'fade') { ui.hud.fade(true, 0); ui.hud.subtitle('Sonny', 'Give me a second, the lights are out.', 60) }
    if (on('subtitle')) ui.hud.subtitle('Dex', 'Take the next left. No, the other left. There is a blockade on the bridge and they have a helicopter.', 60)
    if (on('sms')) later(texts)
    if (screenName === 'game' && !on('quiet')) {
      ui.hud.notify('Mission checkpoint saved', 'ok')
      ui.hud.notify('Police are searching Ocean Beach', 'warn')
      if (!solo) {
        ui.hud.killfeed({ killer: 'Rico', victim: 'Marlo', weapon: 'uzi', killerTeam: 1, victimTeam: 2 })
        ui.hud.killfeed({ killer: 'Carmen', victim: 'Sonny', weapon: 'sniper rifle', killerTeam: 2, victimTeam: 1 })
        ui.hud.chat('Dex', 'Meet at the marina, I have a boat', 1)
        ui.hud.chat('Sonny', 'Two of them behind the hotel', 1)
      }
      ui.hud.zoneChanged('Ocean Beach')
      ui.hud.damageFrom(2.2)
      ui.hud.hitmarker(true)
      setTimeout(() => { state.cash += 500 }, 200)
      if (q.get('kind')) ui.hud.banner(q.get('title') || 'Mission passed', q.get('text') || 'Respect and $5,000', q.get('kind'))
    }
  }
}
const sub = q.get('sub')
if (sub) {
  const s = ui._screens[screenName]
  if (sub === 'join') s.items.join.click()
  else s.items[sub].click()
}
window.ready = true

// Stand-in for the 3D preview: a flat figure turning on the spot.
function fakePreview(canvas) {
  const log = { looks: [], running: false, disposed: false, size: null }
  window.previews.push(log)
  const x = canvas.getContext('2d')
  let raf = 0
  let look = 0
  const draw = (now) => {
    raf = requestAnimationFrame(draw)
    const W = canvas.width
    const H = canvas.height
    x.clearRect(0, 0, W, H)
    const a = on('still') ? 0.5 : now / 1400
    const u = Math.min(H / 8.4, W / 4)
    const turn = 0.55 + 0.45 * Math.abs(Math.cos(a))
    const hue = look * 30
    const box = (cx, y, w, h, c, rad = 0.2) => { x.fillStyle = c; x.beginPath(); x.roundRect(W / 2 + (cx - w / 2) * u * turn, H - (y + h) * u, w * u * turn, h * u, rad * u); x.fill() }
    x.save()
    box(-0.42, 0.25, 0.62, 3.4, `hsl(${hue + 200} 30% 82%)`); box(0.42, 0.25, 0.62, 3.4, `hsl(${hue + 200} 30% 74%)`)
    box(-0.46, 0.1, 0.8, 0.35, '#2a2230', 0.12); box(0.46, 0.1, 0.8, 0.35, '#2a2230', 0.12)
    box(-1.12, 3.3, 0.46, 2.4, `hsl(${hue + 320} 80% 58%)`); box(1.12, 3.3, 0.46, 2.4, `hsl(${hue + 320} 80% 50%)`)
    box(-1.12, 3, 0.4, 0.5, '#c98a62'); box(1.12, 3, 0.4, 0.5, '#b87a54')
    box(0, 3.4, 1.86, 2.5, `hsl(${hue + 320} 80% 62%)`, 0.35); box(0, 3.4, 0.62, 2.45, '#fff6e8', 0.05)
    box(0, 5.7, 0.5, 0.5, '#b87a54', 0.1); box(0, 6, 1.05, 1.35, '#d99a70', 0.42); box(0, 6.95, 1.16, 0.62, `hsl(${hue + 20} 50% 22%)`, 0.3)
    box(0, 6.55, 0.98, 0.2, '#14101f', 0.08)
    x.restore()
  }
  return {
    setLook(id) { look = Math.max(0, cast.findIndex((c) => c.id === id)); log.looks.push(id) },
    setSize(w, h) { const d = Math.min(2, devicePixelRatio); canvas.width = w * d; canvas.height = h * d; log.size = [w, h] },
    start() { if (!raf) raf = requestAnimationFrame(draw); log.running = true },
    stop() { cancelAnimationFrame(raf); raf = 0; log.running = false },
    dispose() { this.stop(); log.disposed = true },
  }
}

function paintScene(c) {
  const draw = () => {
    c.width = innerWidth
    c.height = innerHeight
    const x = c.getContext('2d')
    const W = c.width
    const H = c.height
    const sky = x.createLinearGradient(0, 0, 0, H * 0.55)
    sky.addColorStop(0, '#4fb4ee')
    sky.addColorStop(1, '#fbe6c4')
    x.fillStyle = sky
    x.fillRect(0, 0, W, H)
    const cols = ['#ffd9e4', '#fff6e0', '#c9f1ea', '#ffe3b5', '#f7f7f7', '#d6e6ff']
    let px = 0
    for (let i = 0; px < W; i++) {
      const w = W * (0.07 + ((i * 37) % 11) / 140)
      const h = H * (0.18 + ((i * 53) % 13) / 48)
      x.fillStyle = cols[i % cols.length]
      x.fillRect(px, H * 0.56 - h, w, h)
      x.fillStyle = 'rgba(70,110,150,.35)'
      for (let wy = H * 0.56 - h + 14; wy < H * 0.54; wy += 26) for (let wx = px + 10; wx < px + w - 14; wx += 24) x.fillRect(wx, wy, 12, 13)
      px += w
    }
    const road = x.createLinearGradient(0, H * 0.56, 0, H)
    road.addColorStop(0, '#d9cdb4')
    road.addColorStop(0.2, '#a7a4a5')
    road.addColorStop(1, '#8d8b90')
    x.fillStyle = road
    x.fillRect(0, H * 0.56, W, H * 0.44)
    x.fillStyle = '#fff'
    for (let i = 0; i < 8; i++) x.fillRect(W / 2 - (2 + i * 3), H * (0.6 + i * 0.055), 4 + i * 6, H * 0.03)
  }
  draw()
  addEventListener('resize', draw)
}

function fakeMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d')
  x.fillStyle = '#2b7fb0'
  x.fillRect(0, 0, 1024, 1024)
  x.fillStyle = '#e8d6a4'
  x.beginPath()
  x.roundRect(120, 70, 800, 880, 120)
  x.fill()
  x.fillStyle = '#7fae72'
  x.beginPath()
  x.roundRect(150, 100, 710, 820, 100)
  x.fill()
  x.fillStyle = '#9a94a8'
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let gx = 170; gx < 830; gx += 66) for (let gz = 120; gz < 890; gz += 58) {
    if (r() > 0.86) continue
    x.fillStyle = ['#b9b2c4', '#a59db4', '#c8bfb4', '#d2c6c9'][(r() * 4) | 0]
    x.fillRect(gx + 8, gz + 8, 22 + r() * 26, 18 + r() * 24)
  }
  x.strokeStyle = '#4a4658'
  x.lineWidth = 11
  for (let g = 170; g <= 850; g += 132) { x.beginPath(); x.moveTo(g, 110); x.lineTo(g, 910); x.stroke() }
  for (let g = 120; g <= 910; g += 116) { x.beginPath(); x.moveTo(160, g); x.lineTo(850, g); x.stroke() }
  return c.toDataURL()
}
