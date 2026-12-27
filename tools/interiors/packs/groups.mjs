// Pack pieces that do something: chairs one can sit on, desks with a place to work.
// the hospital pack's sofas and seat rows face away from where they are turned
const TURN = { hos_sofa: Math.PI, hos_sofa_b: Math.PI, hos_armchair: Math.PI, hos_seats: Math.PI }

export const G = {
  // a chair from a pack with a seat on it
  chair(c, name, x, z, yaw, { kind = 'chair', sit = true, back = false, ...o } = {}) {
    c.item(name, x, z, yaw + (TURN[name] || 0), o)
    if (sit) c.at(x, z, yaw, () => c.seat(0, 0.03, 0, kind, { exit: [0, back ? -0.65 : 0.65] }))
  },
  // a bench or a row of seats: n places, pitch apart
  row(c, name, x, z, yaw, { n = 2, pitch = 0.6, kind = 'bench', ...o } = {}) {
    c.item(name, x, z, yaw + (TURN[name] || 0), o)
    c.at(x, z, yaw, () => { for (let i = 0; i < n; i++) c.seat((i - (n - 1) / 2) * pitch, 0.03, 0.02, kind, { exit: [(i - (n - 1) / 2) * pitch, 0.66] }) })
  },
  // a desk with its chair on the near side (+z); use: what its computer shows
  desk(c, x, z, yaw, { desk = 'pol_desk_c', chair = 'pol_swivel', use = null, gap = 0.3 } = {}) {
    const [, , d] = c.item(desk, x, z, yaw)
    c.at(x, z, yaw, () => {
      const cz = d / 2 + gap
      if (chair) { c.item(chair, 0, cz, Math.PI); c.seat(0, cz, Math.PI, 'chair', { exit: [0.75, cz] }) }
      if (use) c.use('terminal', 0, cz + 0.15, Math.PI, { sys: use })
    })
  },
}
