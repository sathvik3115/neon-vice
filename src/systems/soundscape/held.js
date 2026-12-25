// Held sounds that follow a list: every pass names what should be heard, and whatever is not named again stops.
export class Held {
  constructor(S) { this.S = S; this.map = new Map(); this.pass = 0 }
  // `pos` must be the same live object every time, or is copied into the one kept here
  want(key, name, pos, volume = 1, pitch = 1) {
    let h = this.map.get(key)
    if (h && h.name !== name) { h.s?.stop?.(); this.map.delete(key); h = null }
    if (!h) { h = { name, pos: { x: pos.x, y: pos.y, z: pos.z } }; h.s = this.S.play(name, { loop: true, key: 'held:' + key, pos: h.pos, volume, pitch }); this.map.set(key, h) } else { h.pos.x = pos.x; h.pos.y = pos.y; h.pos.z = pos.z; h.s?.set?.({ volume, pitch }) }
    h.pass = this.pass
  }
  begin() { this.pass++ }
  end() { for (const [k, h] of this.map) if (h.pass !== this.pass) { h.s?.stop?.(); this.map.delete(k) } }
  clear() { for (const h of this.map.values()) h.s?.stop?.(); this.map.clear() }
}
