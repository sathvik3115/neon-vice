// Group call of a room: every player holds one media connection to every other, next to the data star of Net.js.
// What leaves this machine is decided here, per listener: a player on the other side in a rivals match is sent no audio at all.
const LOUD = 0.012 // rms from which somebody counts as speaking
const HOLD = 350 // ms a name stays up between two words
const PATIENCE = 15000 // ms for one attempt at a connection
const LOST = 8000 // ms without a sign of life before a running call is set up again
const TRIES = 3 // then the pair is marked, and tried again now and then
const MIC = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }

const reason = (e) => ({ NotAllowedError: 'voice.denied', SecurityError: 'voice.denied', NotFoundError: 'voice.none', OverconstrainedError: 'voice.none', NotReadableError: 'voice.busy', AbortError: 'voice.busy' })[e?.name] || 'voice.failed'

export class Voice {
  // audio(): the sound system. onChange(view or null) feeds the interface, onNote(key) explains what went wrong.
  constructor({ net, audio, ptt = false, onChange, onNote }) {
    this.net = net
    this._audio = audio
    this.onChange = onChange
    this.onNote = onNote
    this.ptt = ptt
    this.want = false // the switch
    this.track = null // the microphone, only while it is on
    this.hear = true
    this.split = false // rivals match running: own team only
    this.people = new Map()
    this.early = new Map() // calls that came in before the room told us about the caller
    this.talking = false
    this.dead = false
    this._n = 0
  }

  get comms() { return this._comms ||= this._audio()?.openComms?.() || null }

  // ---- who is in the room
  // called by Net after every change of the player list or the teams
  sync() {
    if (this.dead || !this.net.id) return
    this._timer ||= setInterval(() => this._tick(), 100)
    const here = new Set()
    for (const p of this.net.lobby.players) {
      if (p.id === this.net.id || typeof p.id !== 'string') continue
      here.add(p.id)
      let one = this.people.get(p.id)
      if (!one) {
        one = { id: p.id, name: '', mic: false, muted: false, speaking: false, until: 0, link: 'wait', tries: 0, next: 0, born: performance.now(), call: null, sender: null, sent: undefined }
        this.people.set(p.id, one)
        if (this.track) this.net.send({ t: 'vc', on: true, to: p.id })
      }
      one.name = String(p.name || '?').slice(0, 16)
    }
    for (const one of [...this.people.values()]) if (!here.has(one.id)) { this.people.delete(one.id); this._hang(one) }
    this._links()
    this._route()
    this._changed()
  }

  match(rivals) { this.split = !!rivals; this.sync() }

  allowed(id) {
    if (!this.people.has(id)) return false
    if (!this.split) return true
    const r = this.net.roster, a = Object.hasOwn(r, this.net.id) && r[this.net.id], b = Object.hasOwn(r, id) && r[id]
    return !!a && !!b && a.team === b.team
  }

  // data channel: { t: 'vc', on }
  state(from, m) {
    const one = this.people.get(from)
    if (!one || typeof m.on !== 'boolean') return
    one.mic = m.on
    this._changed()
  }

  // ---- connections: of each pair the lower id calls
  incoming(call) {
    const id = call.peer
    if (this.dead || typeof id !== 'string' || !(id < this.net.id)) { call.close(); return }
    if (!this.people.has(id) && this.early.size >= 10 && !this.early.has(id)) { call.close(); return }
    this.early.get(id)?.call.close()
    this.early.set(id, { call, at: performance.now() })
    this._links()
  }

  _links() {
    const now = performance.now(), comms = this.comms
    for (const [id, e] of this.early) {
      const one = this.people.get(id)
      if (one && comms) { this.early.delete(id); this._hang(one); this._bind(one, e.call, () => e.call.answer(comms.silence())) } else if (now - e.at > PATIENCE) { this.early.delete(id); e.call.close() }
    }
    if (!comms) return
    for (const one of this.people.values()) {
      if (one.call) {
        const gone = one.up && one.call.peerConnection?.connectionState !== 'connected'
        one.lost = gone ? one.lost || now : 0
        if (gone ? now - one.lost > LOST : !one.up && now - one.at > PATIENCE) this._down(one, one.call)
        continue
      }
      if (this.net.id < one.id) {
        if (now >= one.next && !this.net.peer?.disconnected) { const call = this.net.peer?.call(one.id, comms.silence()); if (call) this._bind(one, call); else one.next = now + 2000 }
      } else if (one.link === 'wait' && now - one.born > PATIENCE * TRIES) one.link = 'fail'
    }
  }

  _bind(one, call, answer) {
    one.call = call
    one.up = false
    one.at = performance.now()
    const mine = () => !this.dead && one.call === call
    call.on('stream', (s) => { if (mine() && one.stream !== s) { one.stream = s; this.comms.add(one.id, s); this._route() } })
    call.on('close', () => this._down(one, call))
    call.on('error', () => this._down(one, call))
    try { answer?.() } catch { this._down(one, call); return }
    const pc = call.peerConnection
    one.sender = pc?.getSenders().find((s) => s.track?.kind === 'audio') || null
    pc?.addEventListener('connectionstatechange', () => {
      if (!mine() || pc.connectionState !== 'connected' || one.up) return
      one.up = true; one.link = 'ok'; one.tries = 0
      this._route()
      this._changed()
    })
  }

  _hang(one) {
    const call = one.call
    one.call = one.sender = one.stream = null; one.sent = undefined; one.up = one.speaking = false; one.lost = 0
    this._comms?.remove(one.id)
    if (call) try { call.close() } catch { /* gone already */ }
  }

  _down(one, call) {
    if (one.call !== call) return
    this._hang(one)
    if (this.dead || !this.people.has(one.id)) return
    one.tries++
    one.link = one.tries >= TRIES || one.link === 'fail' ? 'fail' : 'wait'
    one.born = performance.now()
    one.next = one.born + (one.link === 'fail' ? 30000 : 1000 * one.tries)
    this._changed()
  }

  // somebody we called is not there any more: no reason to close the room
  missed(id) {
    const one = this.people.get(id)
    if (one?.call && !one.up) this._down(one, one.call)
  }

  // ---- what is sent to whom, and what is let through
  _route() {
    for (const one of this.people.values()) {
      const ok = this.allowed(one.id), track = ok ? this.track : null
      if (one.up && one.sender && one.sent !== track) { one.sent = track; one.sender.replaceTrack(track).catch(() => { one.sent = undefined }) }
      one.other = !ok
      this._comms?.hear(one.id, ok && this.hear && !one.muted)
    }
  }

  // ---- microphone
  // the key or the button, down and up
  key(down) {
    if (this.ptt) this.setMic(down)
    else if (down) this.setMic(!this.want)
  }

  setPtt(on) { if (on === this.ptt) return; this.ptt = !!on; this.setMic(false); this._changed() }

  setHear(on) { this.hear = !!on; this._route(); this._changed() }

  mute(id, on) {
    const one = this.people.get(id)
    if (!one) return
    one.muted = on === undefined ? !one.muted : !!on
    this._route()
    this._changed()
  }

  async setMic(on) {
    on = !!on && !this.dead
    if (on === this.want) return
    this.want = on
    if (!on) { this._release(); this._changed(); return }
    if (this.opening) return
    if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) { this._refuse('voice.insecure'); return }
    this.opening = true
    this._changed()
    let stream = null, why = ''
    try { stream = await navigator.mediaDevices.getUserMedia(MIC) } catch (e) { why = reason(e) }
    this.opening = false
    const track = stream?.getAudioTracks()[0]
    if (!this.want || !track) {
      for (const t of stream?.getTracks() || []) t.stop()
      if (this.want) this._refuse(why || 'voice.none'); else this._changed()
      return
    }
    this.track = track
    track.onended = () => { if (this.track === track) this._refuse('voice.lost') } // unplugged, or permission taken back
    this.comms?.mic(stream)
    this._route()
    this.net.send({ t: 'vc', on: true })
    this._changed()
  }

  _refuse(key) {
    this.want = false
    this._release()
    this._changed()
    if (!this.dead) this.onNote?.(key)
  }

  _release() {
    const track = this.track
    if (!track) return
    this.track = null
    this.talking = false
    this._route()
    track.stop()
    this._comms?.mic(null)
    if (!this.dead) this.net.send({ t: 'vc', on: false })
  }

  // ---- ten times a second while in a room
  _tick() {
    const now = performance.now()
    if (++this._n % 10 === 0) this._links()
    const c = this._comms
    if (!c) return
    let any = false
    for (const one of this.people.values()) {
      const audible = one.up && !one.other && !one.muted && this.hear
      if (audible && c.level(one.id) > LOUD) one.until = now + HOLD
      one.speaking = audible && now < one.until
      any ||= one.speaking
    }
    if (this.track) { if (c.level() > LOUD) this._until = now + HOLD; this.talking = now < this._until }
    c.duck(any)
    this._changed()
  }

  // the interface hears about it only when something is different
  _changed() {
    if (this.dead || !this._timer) return
    const v = { mic: this.track ? 'on' : this.want ? 'wait' : 'off', hear: this.hear, ptt: this.ptt, talking: this.talking, me: this.net.id, players: [...this.people.values()].map((p) => ({ id: p.id, name: p.name, mic: p.mic || p.speaking, speaking: p.speaking, muted: p.muted, link: p.link, other: !!p.other })) }
    const s = JSON.stringify(v)
    if (s === this._seen) return
    this._seen = s
    this.onChange?.(v)
  }

  dispose() {
    if (this.dead) return
    this.dead = true
    this.want = false
    clearInterval(this._timer)
    this._release()
    for (const one of this.people.values()) this._hang(one)
    for (const e of this.early.values()) e.call.close()
    this.people.clear(); this.early.clear()
    if (this._comms) this._audio()?.closeComms?.()
    this._comms = null
    this.onChange?.(null)
  }
}
