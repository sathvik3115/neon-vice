// Parts shared by the "town" rooms: a plain shell with a way in, lettering and posters, lights, pack beds.
import { glow, m } from '../kit.mjs'
import { F, wood } from '../furniture.mjs'

export const wall = (tint = 0xf2ecde, name = 'plaster') => m(name, tint, { paint: true })
// the colours one door or the next may have on its painted walls
export const PASTEL = [0xffffff, 0xe0f2ec, 0xffe4da, 0xe4e8ff, 0xfff0cc]
export const DEEP = [0xffffff, 0xc8e0d4, 0xf0d0c0, 0xd0d4f0]

// a room x -w/2..w/2, z 0..d with the street door in the middle of the near wall
export function shell(c, w, d, H, { floor, ceil = m('ceiltile'), walls = wall(), skirt = wood(0x6a4426), windows = [-1, 1], blinds = 0, win = 0xf4f0e6, sideWalls, door = {}, cornice = null, dado = null, holes = {} } = {}) {
  c.level(0, -w / 2, 0, w / 2, d)
  c.room(-w / 2, 0, w / 2, d, H, { floor, ceil, wall: walls, skirt, cornice, dado, walls: sideWalls || {}, holes: { ...holes, s: [{ at: w / 2, w: door.w || 1.6, h: 2.45, frame: null }, ...(holes.s || [])] } })
  F.entrance(c, { w: door.w || 1.6, h: 2.45, frame: door.frame ?? 0xc8ccd0, mat: door.mat || null }); c.anchor('entry', 0, 1.4)
  for (const s of windows) { const ww = Math.min(2.6, w / 2 - (door.w || 1.6) / 2 - 0.7); c.window(s * (w / 4 + (door.w || 1.6) / 4), 0, 0, ww, 1.55, 1.0, { frame: win, blinds, power: 7 }) }
}
// a lettering board on a wall: strip 0..3 of a town_sign picture; yaw = way it faces
// boards with a pale ground: the lamps light them enough, a glow of their own would wash the lettering out
const PALE = { town_sign1: [1], town_sign2: [0, 1, 2, 3], town_sign5: [1, 3], town_sign6: [2] }
export function board(c, tex, sub, x, y, z, yaw, w, { e = 0.5, frame = 0x2a2420, mat } = {}) {
  const pale = PALE[tex]?.includes(sub)
  c.at(x, z, yaw, () => {
    if (frame !== null) c.box(-w / 2 - 0.04, y - w / 8 - 0.04, 0, w / 2 + 0.04, y + w / 8 + 0.04, 0.025, m('wood', frame))
    c.quad([-w / 2, y - w / 8, 0.03], [w, 0, 0], [0, w / 4, 0], c.pm(tex, pale ? 0x8e8e8e : 0xffffff, { sub, ...mat, e: (mat?.e ?? e) * (pale ? 0.25 : 1) }), { dens: 0.4 })
  })
}
// one of the four pictures on a town_post sheet (0 top left, 1 top right, 2, 3), or the whole picture
export function poster(c, tex, i, x, y, z, yaw, w, h, { frame = 0x2a2420, e = 0 } = {}) {
  const fit = i === null ? true : [(i % 2) * 0.5, i < 2 ? 0.5 : 0, (i % 2) * 0.5 + 0.5, i < 2 ? 1 : 0.5]
  c.at(x, z, yaw, () => {
    if (frame !== null) c.box(-w / 2 - 0.035, y - h / 2 - 0.035, 0, w / 2 + 0.035, y + h / 2 + 0.035, 0.022, m('wood', frame))
    c.quad([-w / 2, y - h / 2, 0.027], [w, 0, 0], [0, h, 0], c.pm(tex, 0xffffff, { fit, e }), { dens: 0.5 })
  })
}
// ceiling panels on a grid
export function lights(c, H, xs, zs, o = {}) { for (const x of xs) for (const z of zs) c.panel(x, z, H, { w: 1.2, d: 0.6, power: 5, ...o }) }

// a home bed from the pack, head at its -z, with sleeping
export function bed(c, x, z, yaw, { s, use = true, side = 1, tint = 0xffffff, name = 't_bed' } = {}) {
  const [w, , d] = c.item(name, x, z, yaw, { s, tint })
  if (use) c.at(x, z, yaw, () => { const q = side * (w / 2 + 0.45); c.use('sleep', q, 0.15, -side * Math.PI / 2, { bed: c.p(-side * 0.1, 0.55, 0), bedYaw: c.yaw(0), exit: c.p(q, 0, 0.3) }); c.anchor('bed', q, 0.15, -side * Math.PI / 2) })
  return d
}
// pack seat: c.item and a place to sit, exit in front (or behind, for a chair drawn up to a table)
export function seat(c, name, x, z, yaw, { kind = 'chair', back = false, at = 0, o = {} } = {}) {
  c.item(name, x, z, yaw, o)
  c.at(x, z, yaw, () => c.seat(0, at, 0, kind, { exit: [0, back ? -0.62 : 0.65] }))
}
// a kit chair drawn up to something: exit behind
export function guestChair(c, x, z, yaw, o = {}) {
  F.chair(c, x, z, yaw, { ...o, sit: false })
  c.at(x, z, yaw, () => c.seat(0, 0, 0, 'chair', { exit: [0, -0.62] }))
}
// a counter across the room with the clerk behind it (towards +z), customers at -z
export function desk(c, x0, x1, z, { front = m('panel', 0x8a5a34), top = m('wood', 0x8a5a34, { gloss: 0.6 }), h = 1.05, d = 0.62 } = {}) {
  F.counter(c, x0, z, x1, z, { h, d, top, front })
}
export { glow, m, F, wood }

// a barber's chair: chrome foot, fat leather, head rest and foot rest; sit: a place to sit
export function barberChair(c, x, z, yaw, { col = 0x9a2a30, sit = true } = {}) {
  const chr = m('metal', 0xe4e8ec, { gloss: 0.9 }), v = m('vinyl', col)
  c.at(x, z, yaw, () => {
    c.lathe(0, 0, 0, [[0.3, 0], [0.3, 0.035], [0.09, 0.08], [0.07, 0.36]], chr, { seg: 14 })
    c.soft(-0.27, 0.36, -0.26, 0.27, 0.5, 0.28, v); c.soft(-0.25, 0.48, -0.34, 0.25, 1.08, -0.2, v); c.soft(-0.13, 1.14, -0.34, 0.13, 1.34, -0.24, v); c.bar([0, 1.05, -0.3], [0, 1.18, -0.29], 0.015, chr)
    for (const s of [-1, 1]) { c.soft(s * 0.31 - 0.05, 0.64, -0.24, s * 0.31 + 0.05, 0.71, 0.22, v); c.bar([s * 0.31, 0.45, 0], [s * 0.31, 0.65, 0], 0.018, chr) }
    c.bar([-0.14, 0.4, 0.27], [-0.14, 0.18, 0.55], 0.015, chr); c.bar([0.14, 0.4, 0.27], [0.14, 0.18, 0.55], 0.015, chr); c.box(-0.18, 0.15, 0.5, 0.18, 0.18, 0.64, chr, { bot: true })
    c.col(-0.34, 0, -0.34, 0.34, 0.55, 0.3)
    if (sit) c.seat(0, 0.02, 0, 'chair', { exit: [0.75, 0.2] })
  })
}
// a mirror with a frame and a ledge of bottles under it, on a wall facing yaw
export function mirrorStation(c, x, z, yaw, { frame = 0xc9a24e, bulbs = false, w = 0.9 } = {}) {
  c.at(x, z, yaw, () => {
    c.box(-w / 2 - 0.05, 0.95, 0, w / 2 + 0.05, 2.0, 0.02, m('metal', frame, { gloss: 0.7 }))
    c.quad([-w / 2, 1.0, 0.024], [w, 0, 0], [0, 0.95, 0], m('white', 0x7a929e, { gloss: 1 }))
    c.box(-w / 2 - 0.05, 0.86, 0, w / 2 + 0.05, 0.9, 0.24, m('white', 0xf4f0ea, { gloss: 0.5 }), { bot: true })
    for (let i = 0; i < 4; i++) c.lathe(-w / 2 + 0.12 + i * w * 0.2, 0.9, 0.12, [[0.03, 0], [0.03, 0.12], [0.012, 0.15], [0.012, 0.19]], m('white', [0x2a8a8f, 0xe0506a, 0xf0c050, 0xe8e8e8][i], { gloss: 0.8 }), { seg: 7 })
    if (bulbs) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) c.lathe(s * (w / 2 + 0.1), 1.02 + i * 0.18, 0.03, [[0.005, 0], [0.035, 0.035], [0.005, 0.07]], glow(0xfff0c8, 4), { seg: 6, dens: 0.3 })
    c.light(0, 2.05, 0.25, { size: [w, 0.1], color: 0xfff0dc, power: bulbs ? 1.1 : 1.4, dir: [0, -0.5, 1], range: 4 })
    c.col(-w / 2 - 0.05, 0.86, 0, w / 2 + 0.05, 0.9, 0.24)
  })
}

// a pool table along local x with its lamp over it, and a shot to take from the long side
export function poolTable(c, x, z, yaw, H, { felt = 0x1f7a58, use = true } = {}) {
  const dk = wood(0x4a2a18), br = m('metal', 0xc9a24e, { gloss: 0.8 })
  c.at(x, z, yaw, () => {
    c.box(-1.3, 0.62, -0.72, 1.3, 0.8, 0.72, dk)
    c.box(-1.16, 0.8, -0.58, 1.16, 0.81, 0.58, { top: m('fabric', felt) })
    for (const s of [-1, 1]) {
      c.box(-1.3, 0.8, s > 0 ? 0.58 : -0.72, 1.3, 0.87, s > 0 ? 0.72 : -0.58, dk); c.box(s > 0 ? 1.16 : -1.3, 0.8, -0.58, s > 0 ? 1.3 : -1.16, 0.87, 0.58, dk)
      for (const q of [-1, 1]) c.cb(s * 1.1, 0, q * 0.55, 0.16, 0.62, 0.16, dk)
    }
    ;[0xf4f0e0, 0xe8c030, 0x3050b0, 0xd03a30, 0x6a3a8a, 0xe07a30, 0x2a8a50, 0x222226].forEach((q, i) => c.lathe(-0.7 + (i * 0.41) % 1.5, 0.81, -0.4 + (i * 0.27) % 0.8, [[0.001, 0], [0.028, 0.012], [0.028, 0.045], [0.001, 0.056]], m('white', q, { gloss: 1 }), { seg: 8, dens: 0.3 }))
    c.bar([-1.0, 0.9, 0.3], [0.4, 0.9, 0.55], 0.012, wood(0xc89a5a), 4)
    c.col(-1.3, 0, -0.72, 1.3, 0.87, 0.72)
    c.box(-0.9, 2.0, -0.3, 0.9, 2.2, 0.3, { side: m('metal', 0x2a5a3a), top: m('metal', 0x2a5a3a), bot: glow(0xffe0a8, 2.2) })
    for (const s of [-0.7, 0.7]) c.bar([s, 2.2, 0], [s, H, 0], 0.01, br, 4)
    c.light(0, 1.97, 0, { size: [1.6, 0.6], color: 0xffe0a8, power: 9, range: 9 })
    if (use) c.use('pool', 0, -1.15, 0)
  })
}
// a wall dart board
export function darts(c, x, y, z, yaw) {
  c.at(x, z, yaw, () => {
    c.box(-0.4, y - 0.4, 0, 0.4, y + 0.4, 0.03, m('wood', 0x3a2a1c))
    for (const [r, col, d] of [[0.24, 0x1a1a1a, 0.035], [0.2, 0xe8e0c8, 0.038], [0.14, 0x2a7a40, 0.041], [0.1, 0xc02a30, 0.044], [0.05, 0xe8e0c8, 0.047], [0.02, 0xc02a30, 0.05]]) c.patch(14, 1, (s, t) => { const a = s * 6.2832, q = r * (1 - t); return [Math.sin(a) * q, y + Math.cos(a) * q, d] }, r * 2, r * 2, m('white', col), { wrap: true, two: true, dens: 0.4 })
  })
}
// a fruit machine: cabinet, glowing reels, a lever
export function slot(c, x, z, yaw, { col = 0x8a1a24 } = {}) {
  const chr = m('metal', 0xe4e8ec, { gloss: 0.9 }), gold = m('metal', 0xd8b050, { gloss: 0.9 })
  c.at(x, z, yaw, () => {
    const body = m('metal', col, { gloss: 0.7 })
    c.box(-0.32, 0, -0.3, 0.32, 0.9, 0.26, body); c.box(-0.3, 0.9, -0.28, 0.3, 1.55, 0.1, body); c.box(-0.34, 0.86, -0.3, 0.34, 0.93, 0.34, gold, { bot: true })
    c.quad([-0.24, 1.08, 0.105], [0.48, 0, 0], [0, 0.26, 0], m('white', 0xfff8e0, { e: 0.7 }))
    for (let i = 0; i < 3; i++) c.quad([-0.2 + i * 0.15, 1.12, 0.11], [0.11, 0, 0], [0, 0.18, 0], m('white', [0xd02030, 0xe8b030, 0x208050][i], { e: 0.6 }))
    c.cyl(0, 1.55, -0.09, 0.2, 0.14, glow(0xffc860, 0.9), { seg: 12 })
    c.bar([0.34, 0.95, 0], [0.42, 1.35, 0.02], 0.016, chr); c.lathe(0.42, 1.34, 0.02, [[0.01, 0], [0.045, 0.045], [0.01, 0.09]], m('white', 0xc02030, { gloss: 1 }), { seg: 8 })
    c.col(-0.34, 0, -0.3, 0.34, 1.7, 0.3)
  })
}

// a desk with its chair on the near side (+z) and the seat on that chair; use: what its computer shows
export function officeDesk(c, x, z, yaw, { desk: piece = 'pol_desk_c', chair = 'pol_swivel', use = null, gap = 0.3 } = {}) {
  const [, , d] = c.item(piece, x, z, yaw)
  c.at(x, z, yaw, () => {
    const cz = d / 2 + gap
    if (chair) { c.item(chair, 0, cz, Math.PI); c.seat(0, cz, Math.PI, 'chair', { exit: [0.75, cz] }) }
    if (use) c.use('terminal', 0, cz + 0.15, Math.PI, { sys: use })
  })
}
