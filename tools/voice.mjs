// Group voice check with a beeping fake microphone: node tools/voice.mjs [url] [parts, e.g. lobby,rivals,deny]
// Levels are measured in the receiving browser: rms after the player's own gain, and the audio packets of the received track.
import { chromium } from 'playwright-core'
const url = process.argv[2] || 'http://localhost:3141/'
const parts = (process.argv[3] || 'lobby,late,mute,rivals,coop,crash,deny').split(',')
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome'
const GL = ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist']
const logs = [], fails = []
let n = 0
const check = (name, ok, info = '') => { n++; if (!ok) fails.push(name); console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`) }

async function player(browser, tag, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts })
  const page = await ctx.newPage()
  page.tag = tag
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${tag} ${m.type()}] ${m.text().slice(0, 300)}`) })
  page.on('pageerror', (e) => logs.push(`[${tag} pageerror] ${e.message}`))
  await page.addInitScript(() => {
    if (location.protocol === 'about:') return
    // no live reload: somebody else may be editing the project
    const W = window.WebSocket
    window.WebSocket = new Proxy(W, { construct(T, a) { if (String(a[1]).includes('vite')) { const e = new EventTarget(); e.send = e.close = () => {}; e.readyState = 0; return e } return new T(...a) } })
    localStorage.setItem('nv.settings', JSON.stringify({ quality: 'low', lang: 'en' }))
    window.__mics = []
    const md = navigator.mediaDevices, g = md?.getUserMedia.bind(md)
    if (md) md.getUserMedia = async (c) => { const s = await g(c); window.__mics.push(...s.getAudioTracks()); return s }
    // what each other player's voice amounts to over `ms`
    window.__hear = async (ms = 2500) => {
      const v = window.__nv.net.voice, c = v.comms, out = {}, taps = []
      const tap = (node) => { const a = c.ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); const t = { a, node, max: 0, b: new Float32Array(2048) }; taps.push(t); return t }
      const packets = async (p) => { const st = await p.call?.peerConnection?.getReceivers()[0]?.getStats(); let r = null; st?.forEach((x) => { if (x.type === 'inbound-rtp') r = { n: x.packetsReceived, b: x.bytesReceived } }); return r || { n: 0, b: 0 } }
      const bus = tap(c.out)
      for (const p of v.people.values()) { const at = c.people.get(p.id); out[p.name] = { t: at ? tap(at.amp) : null, before: await packets(p), p } }
      const end = performance.now() + ms
      while (performance.now() < end) { for (const t of taps) { t.a.getFloatTimeDomainData(t.b); t.max = Math.max(t.max, Math.sqrt(t.b.reduce((s, x) => s + x * x, 0) / 2048)) } await new Promise((r) => setTimeout(r, 25)) }
      const res = { bus: +bus.max.toFixed(4) }
      for (const k in out) { const o = out[k], a = await packets(o.p); res[k] = { rms: +(o.t?.max || 0).toFixed(4), packets: a.n - o.before.n, bytes: a.b - o.before.b, link: o.p.link } }
      for (const t of taps) t.node.disconnect(t.a)
      return res
    }
    window.__ui = () => { const v = window.__nv.ui.voice.view; return v && { mic: v.mic, hear: v.hear, talking: v.talking, players: Object.fromEntries(v.players.map((p) => [p.name, p])) } }
  })
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__nv?.game.audio && document.getElementById('boot') === null, null, { timeout: 90000 })
  await page.mouse.click(640, 5) // the gesture that opens the sound
  await page.waitForTimeout(300)
  return page
}
const host = async (p, name) => { await p.evaluate((n) => window.__nv.ui.emit('host', { name: n }), name); await p.waitForFunction(() => window.__nv.net?.lobby.code && window.__nv.ui.screen === 'lobby', null, { timeout: 30000 }); return p.evaluate(() => window.__nv.net.lobby.code) }
const join = async (p, name, code) => { await p.evaluate(([n, c]) => window.__nv.ui.emit('join', { name: n, code: c }), [name, code]); await p.waitForFunction(() => window.__nv.net?.lobby.players.length > 1, null, { timeout: 30000 }) }
const linked = (p, k) => p.waitForFunction((k) => { const l = [...window.__nv.net.voice.people.values()]; return l.length === k && l.every((x) => x.up) }, k, { timeout: 30000 }).then(() => true, () => false)
const mic = async (p, on) => { await p.keyboard.press('y'); await p.waitForFunction((on) => window.__ui()?.mic === (on ? 'on' : 'off'), on, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(700) }
const micState = (p) => p.evaluate(() => ({ asked: window.__mics.length, live: window.__mics.filter((t) => t.readyState === 'live').length, ui: window.__ui()?.mic }))
const J = JSON.stringify
const loud = (r) => r && r.rms > 0.01 && r.packets > 20
const none = (r) => r && r.rms < 0.0005 && r.packets === 0 && r.bytes === 0
const playing = (p) => p.waitForFunction(() => window.__nv.game.state === 'playing', null, { timeout: 120000 }).then(() => true, () => false)
const broken = (p) => p.evaluate(() => [...(window.__nv.game.systems.broken || [])].map(String))
const shot = (p, name) => p.screenshot({ path: `tools/preview/out/voice-${name}.png` })

const browser = await chromium.launch({ executablePath: exe, headless: true, args: [...GL, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
try {
  const H = await player(browser, 'host'), A = await player(browser, 'A'), B = await player(browser, 'B')
  check('no call and no timer outside a room', await H.evaluate(() => window.__nv.net === null && window.__nv.ui.voice.view === null && !window.__nv.game.audio.system.comms))
  const code = await host(H, 'Host')
  await join(A, 'Anna', code); await join(B, 'Bram', code)
  const all = [H, A, B]
  check('full mesh: everybody is connected to everybody', (await Promise.all(all.map((p) => linked(p, 2)))).every(Boolean))
  await H.waitForTimeout(1500)

  if (parts.includes('lobby')) {
    const quiet = await Promise.all(all.map((p) => p.evaluate(() => window.__hear())))
    check('1 all mics off: nobody receives audio', quiet.every((r) => Object.values(r).every((x) => typeof x === 'number' ? x < 0.0005 : none(x))), J(quiet))
    check('1 no microphone was opened', (await Promise.all(all.map(micState))).every((m) => m.asked === 0))
    await mic(A, true)
    const [h, b] = await Promise.all([H, B].map((p) => p.evaluate(() => window.__hear())))
    check('1 A talks: the host hears A', loud(h.Anna), J(h)); check('1 A talks: guest B hears A', loud(b.Anna), J(b))
    let seen = false
    for (let i = 0; i < 30 && !seen; i++) { seen = await B.evaluate(() => window.__ui().players.Anna.speaking && window.__ui().players.Anna.mic); await B.waitForTimeout(100) }
    check('1 B sees that A has the mic on and speaks', seen)
    check('1 music gives way', await B.evaluate(async () => { for (let i = 0; i < 40; i++) { if (window.__nv.game.audio.system.comms.low) return true; await new Promise((r) => setTimeout(r, 50)) } return false }))
    check('1 the lobby list shows the microphones', await B.evaluate(() => { const m = [...document.querySelectorAll('.nv-slot .nv-vcm')]; return m.length === 3 && m.every((x) => !x.hidden) && m.filter((x) => x.classList.contains('nv-vcon')).length === 1 && document.querySelectorAll('.nv-slot .nv-vcmute').length === 2 }))
    await shot(B, 'lobby')
    const on = await micState(A)
    await mic(A, false)
    const off = await micState(A), [h2, b2] = await Promise.all([H, B].map((p) => p.evaluate(() => window.__hear())))
    check('1 A off: silence at the host and at B', none(h2.Anna) && none(b2.Anna), J([h2, b2]))
    check('1 A off: the capture track is stopped', on.live === 1 && off.live === 0 && off.asked === 1, J([on, off]))
    // hold to talk
    await A.evaluate(() => window.__nv.ui.settings.set('voicePtt', true))
    await A.keyboard.down('y'); await A.waitForTimeout(1500)
    const held = await B.evaluate(() => window.__hear(1500)), hm = await micState(A)
    await A.keyboard.up('y'); await A.waitForTimeout(600)
    const free = await B.evaluate(() => window.__hear(1500)), fm = await micState(A)
    check('hold to talk: heard while held, closed when let go', loud(held.Anna) && hm.live === 1 && none(free.Anna) && fm.live === 0, J([held.Anna, free.Anna]))
    for (let i = 0; i < 6; i++) { await A.keyboard.down('y'); await A.waitForTimeout(20); await A.keyboard.up('y'); await A.waitForTimeout(20) }
    await A.waitForTimeout(800)
    check('hold to talk: quick taps leave nothing open', (await micState(A)).live === 0)
    await A.evaluate(() => window.__nv.ui.settings.set('voicePtt', false))
    // forged messages from a guest
    await A.evaluate(() => { const n = window.__nv.net; n.send({ t: 'vc', on: 'yes' }); n.send({ t: 'vc' }); n.broadcast({ t: 'lobby', s: { players: [] } }); n.broadcast({ t: 'end', r: {} }) })
    await A.waitForTimeout(500)
    check('forged messages change nothing', await B.evaluate(() => window.__ui().players.Anna.mic === false && window.__nv.net.lobby.players.length === 3))
  }

  let C = null
  if (parts.includes('late')) {
    await mic(A, true)
    C = await player(browser, 'C'); await join(C, 'Coen', code)
    check('3 late: connected to all three', await linked(C, 3))
    await C.waitForTimeout(800)
    const c = await C.evaluate(() => window.__hear())
    check('3 late: hears A, who was already talking', loud(c.Anna), J(c)); check('3 late: sees the mic of A as on', await C.evaluate(() => window.__ui().players.Anna.mic))
    await C.goto('about:blank'); await C.context().close(); C = null // as closing the tab does
    await H.waitForFunction(() => window.__nv.net.lobby.players.length === 3, null, { timeout: 40000 }).catch(() => {})
    await H.waitForTimeout(1000)
    const [h, b] = await Promise.all([H, B].map((p) => p.evaluate(() => window.__hear())))
    check('3 a guest leaves: the others still hear A, the room stays', loud(h.Anna) && loud(b.Anna) && !h.Coen && !b.Coen && await H.evaluate(() => window.__nv.net.open), J([h, b]))
    await mic(A, false)
  }

  if (parts.includes('mute')) {
    await mic(A, true); await mic(H, true)
    await B.locator('.nv-slot:has-text("Anna") .nv-vcmute').click()
    await B.waitForTimeout(400)
    const [b, h] = await Promise.all([B, H].map((p) => p.evaluate(() => window.__hear())))
    check('4 B mutes A: silent for B only, the host still sounds', b.Anna.rms < 0.0005 && loud(b.Host) && loud(h.Anna), J([b, h]))
    await shot(B, 'muted')
    await B.keyboard.press('u'); await B.waitForTimeout(400)
    const b2 = await B.evaluate(() => window.__hear())
    check('4 speaker off: nothing at all for B', b2.bus < 0.0005 && b2.Host.rms < 0.0005, J(b2))
    await B.keyboard.press('u'); await B.locator('.nv-slot:has-text("Anna") .nv-vcmute').click(); await B.waitForTimeout(400)
    const b3 = await B.evaluate(() => window.__hear())
    check('4 speaker on and unmuted: both sound again', loud(b3.Anna) && loud(b3.Host), J(b3))
    await B.evaluate(() => window.__nv.ui.settings.set('voice', 0)); await B.waitForTimeout(500)
    const v = await B.evaluate(() => window.__nv.game.audio.system.mix.voice.gain.value)
    check('volume slider reaches the voice bus', v < 0.01, String(v))
    await B.evaluate(() => window.__nv.ui.settings.set('voice', 0.8))
    await mic(A, false); await mic(H, false)
  }

  if (parts.includes('rivals')) {
    await Promise.all(all.map((p) => p.evaluate((r) => window.__nv.ui.emit('lobbySetTeam', { team: r }), p === B ? 2 : 1)))
    await H.waitForTimeout(600)
    await mic(A, true) // on before the start: the other side must lose the sound when the match begins
    const id = await H.evaluate(() => window.__nv.ui.lobby.missions.find((m) => m.modes?.includes('rivals'))?.id)
    await H.evaluate((id) => window.__nv.ui.emit('lobbyStart', { mode: 'rivals', missionId: id }), id)
    check('2 rivals match runs', (await Promise.all(all.map(playing))).every(Boolean), id)
    await mic(B, true)
    await H.waitForTimeout(1000)
    const [h, a, b] = await Promise.all(all.map((p) => p.evaluate(() => window.__hear())))
    check('2 team mates: the host hears A', loud(h.Anna), J(h))
    check('2 other team: B receives no packet and no byte from A or the host', none(b.Anna) && none(b.Host) && b.Anna.bytes === 0, J(b))
    check('2 other team: A and the host receive nothing from B', none(a.Bram) && none(h.Bram), J(a))
    check('2 no track is attached towards the other team', await A.evaluate(() => { const v = window.__nv.net.voice, p = [...v.people.values()].find((x) => x.name === 'Bram'); return p.sender.track === null && !!v.track }))
    // somebody joins while the match runs: placed on the smaller side, next to B
    const D = await player(browser, 'D'); await join(D, 'Dora', code)
    check('3 late in a rivals match: plays', await playing(D)); await linked(D, 3); await D.waitForTimeout(800)
    const d = await D.evaluate(() => window.__hear())
    check('3 late in a rivals match: hears the own team only', loud(d.Bram) && none(d.Anna), J(d))
    await D.goto('about:blank'); await D.context().close(); await H.waitForTimeout(800)
    // a client that cheats: B claims to be on the other side and asks for everything
    await B.evaluate(() => { const n = window.__nv.net, me = n.id; for (const id in n.roster) n.roster[id].team = 1; n.broadcast({ t: 'joined', id: me, r: { name: 'Bram', team: 1 } }); n.broadcast({ t: 'start', mode: 'coop', roster: n.roster }); n.broadcast({ t: 'end', r: {} }); n.setTeam(1); n.voice.match(false) })
    await B.waitForTimeout(800)
    const b2 = await B.evaluate(() => window.__hear()), a2 = await A.evaluate(() => window.__hear())
    check('2 a tampered client on the other team still receives nothing', none(b2.Anna) && none(b2.Host), J(b2))
    check('2 and what it sends is not played', a2.Bram.rms < 0.0005, J(a2))
    await H.keyboard.down('Tab'); await H.waitForTimeout(500); await shot(H, 'score')
    check('scoreboard: marks for the team mate, none for the other team', await H.evaluate(() => { const m = [...document.querySelectorAll('.nv-board .nv-srow .nv-vcm')]; return m.length === 3 && m.filter((x) => !x.hidden).length === 2 }))
    await H.keyboard.press('1'); await H.waitForTimeout(200)
    check('4 scoreboard: digit 1 mutes the first player', await H.evaluate(() => window.__ui().players.Anna.muted)); await H.keyboard.press('1'); await H.keyboard.up('Tab')
    for (let i = 0; i < 30; i++) { if (await H.evaluate(() => window.__ui().players.Anna.speaking)) break; await H.waitForTimeout(100) }
    await shot(H, 'game')
    await H.evaluate(() => window.__nv.game.endMatch({ winnerTeam: 1, title: 'Test', subtitle: '' }))
    await H.waitForTimeout(4500)
    const b3 = await B.evaluate(() => window.__hear())
    check('2 results screen: everybody hears everybody again', loud(b3.Anna), J(b3))
    await shot(H, 'results')
    for (const p of all) check(`${p.tag}: no broken systems`, (await broken(p)).length === 0, J(await broken(p)))
    await mic(A, false); await mic(B, false)
    await H.evaluate(() => window.__nv.ui.emit('returnToLobby')); await H.waitForTimeout(1500)
  }

  if (parts.includes('coop')) {
    await H.evaluate(() => window.__nv.ui.emit('lobbyStart', { mode: 'coop', missionId: 'freeroam' }))
    check('coop match runs', (await Promise.all(all.map(playing))).every(Boolean))
    await mic(B, true)
    const [h, a] = await Promise.all([H, A].map((p) => p.evaluate(() => window.__hear())))
    check('coop: everybody hears B, whatever the lobby team was', loud(h.Bram) && loud(a.Bram), J([h, a]))
    const cost = await H.evaluate(() => { const v = window.__nv.net.voice, t = performance.now(); for (let i = 0; i < 200; i++) v._tick(); return (performance.now() - t) / 200 })
    check('cost of one pass, ten a second', cost < 0.5, cost.toFixed(3) + ' ms')
    await mic(B, false)
  }
  if (parts.includes('crash')) {
    // a player whose machine falls away without a word
    await mic(A, true)
    const X = await player(browser, 'X'); await join(X, 'Xena', code); await linked(X, 3); await X.context().close()
    await H.waitForFunction(() => window.__ui()?.players.Xena?.link !== 'ok', null, { timeout: 60000 }).catch(() => {})
    await H.waitForTimeout(8000)
    const [h, b] = await Promise.all([H, B].map((p) => p.evaluate(() => window.__hear())))
    check('3 a guest crashes: marked as without a link (or gone), the others go on', loud(h.Anna) && loud(b.Anna) && h.Xena?.link !== 'ok' && await H.evaluate(() => window.__nv.net.open), J(h))
    await mic(A, false)
  }
  for (const p of all) await p.evaluate(() => window.__nv.ui.emit('lobbyLeave')).catch(() => {})
  await H.waitForTimeout(400)
  check('leaving closes the call', await H.evaluate(() => window.__nv.ui.voice.view === null && !window.__nv.game.audio.system.comms && window.__mics.every((t) => t.readyState === 'ended')))
} catch (e) { check('script', false, e.stack) } finally { await browser.close() }

if (parts.includes('deny')) {
  // permission refused, no device, insecure page: each its own message, and listening works
  const b2 = await chromium.launch({ executablePath: exe, headless: true, args: [...GL, '--use-fake-device-for-media-stream', '--deny-permission-prompts'] })
  try {
    const T = await player(b2, 'talker', { permissions: ['microphone'] }), D = await player(b2, 'denied')
    const code = await host(T, 'Tess'); await join(D, 'Dirk', code)
    await linked(D, 1)
    await D.keyboard.press('y'); await D.waitForTimeout(1200)
    const st = await D.evaluate(() => ({ ui: window.__ui().mic, text: [...document.querySelectorAll('.nv-lobby .nv-vcnote')].map((x) => x.hidden ? '' : x.textContent).join('') }))
    check('5 refused: message, mic stays off', st.ui === 'off' && /does not allow/.test(st.text), J(st))
    await shot(D, 'denied')
    await mic(T, true)
    const d = await D.evaluate(() => window.__hear())
    check('5 refused: listening still works', loud(d.Tess), J(d))
    for (const [name, want] of [['NotFoundError', /No microphone found/], ['NotReadableError', /Another program/]]) {
      await D.evaluate((n) => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', n)) }, name)
      await D.keyboard.press('y'); await D.waitForTimeout(500)
      const s = await D.evaluate(() => document.querySelector('.nv-lobby .nv-vcnote').textContent)
      check(`5 ${name}: its own message`, want.test(s), s)
    }
    await D.evaluate(() => Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true }))
    await D.keyboard.press('y'); await D.waitForTimeout(300)
    const s = await D.evaluate(() => document.querySelector('.nv-lobby .nv-vcnote').textContent)
    check('5 no secure page: its own message', /secure connection/.test(s), s)
  } catch (e) { check('script, refused', false, e.stack) } finally { await b2.close() }
}
check('console clean', logs.length === 0, [...new Set(logs)].join('\n'))
console.log(`\n${n} checks, ${fails.length ? fails.length + ' FAILED: ' + fails.join('; ') : 'all passed'}`)
process.exitCode = fails.length ? 1 : 0
