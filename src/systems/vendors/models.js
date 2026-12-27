// Carts and stands of street vendors, in metres, standing on the ground, front along +Z. White parts take the tint.
// They are ordinary props (props/kinds.js): a car knocks them over, a hard blow breaks them and the goods fly.
const WOOD = 0xa9793f, DARK = 0x23262d, STEEL = 0xb4bcc3, WHITE = 0xffffff, CREAM = 0xf6efdd, LEAF = 0x3f8f4a

function wheels(b, x = 0.62, z = 0.36, r = 0.2) { for (const s of [1, -1]) b.cyl(r, r, 0.05, DARK, s * x, r, z - 0.36, 12, 0, 0, Math.PI / 2).cyl(r * 0.45, r * 0.45, 0.06, STEEL, s * x, r, z - 0.36, 8, 0, 0, Math.PI / 2) }
function legs(b, w, d, h, c) { for (const x of [-w, w]) for (const z of [-d, d]) b.box(0.05, h, 0.05, c, x, h / 2, z) }
function umbrella(b, x, z, r, y) {
  b.cyl(0.025, 0.025, y - 0.7, CREAM, x, (y + 0.7) / 2, z, 6)
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.2832, c = (i + 1) / 8 * 6.2832, p = [x + Math.sin(a) * r, y - 0.3, z + Math.cos(a) * r], q = [x + Math.sin(c) * r, y - 0.3, z + Math.cos(c) * r], k = i % 2 ? 0xfdfaf0 : WHITE
    b.tri([x, y + 0.12, z], p, q, k).tri(p, [p[0], p[1] - 0.13, p[2]], [q[0], q[1] - 0.13, q[2]], k).tri(p, [q[0], q[1] - 0.13, q[2]], q, k)
  }
}
function awning(b, w, y, d) { for (let i = 0; i < 8; i++) b.box(w / 8, 0.03, d, i % 2 ? 0xfdfaf0 : WHITE, -w / 2 + (i + 0.5) * w / 8, y, 0.12, 0.2); for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-0.3, 0.42]) b.box(0.035, y - (z > 0 ? 0.1 : 0), 0.035, CREAM, x, (y - (z > 0 ? 0.1 : 0)) / 2, z) }
const paint = (l) => (t) => l[t % l.length]

const M = {
  cart_hotdog(b) {
    b.box(1.5, 0.55, 0.7, WHITE, 0, 0.6, 0).box(1.6, 0.05, 0.8, STEEL, 0, 0.9, 0).box(1.4, 0.18, 0.02, 0xffd23f, 0, 0.62, 0.36)
    for (let i = 0; i < 5; i++) b.cyl(0.03, 0.03, 0.2, 0xb5532a, -0.5 + i * 0.11, 0.96, 0.1, 6, Math.PI / 2)
    b.box(0.5, 0.16, 0.45, STEEL, 0.38, 1, -0.05).cyl(0.035, 0.045, 0.16, 0xe02f22, -0.62, 1, 0.26, 7).cyl(0.035, 0.045, 0.16, 0xffc21f, -0.5, 1, 0.26, 7)
    // a sausage in a bun on the side, so that it is clear from across the street
    b.ball(0.13, 0xe0a458, 0, 0.62, 0.38, 2.6, 0.9, 0.5, 8).ball(0.08, 0xc4512a, 0, 0.66, 0.44, 4.7, 0.9, 0.7, 8)
    wheels(b); b.box(0.05, 0.3, 0.05, DARK, 0, 0.16, 0.3).box(0.04, 0.04, 0.4, DARK, -0.74, 0.8, -0.5).box(0.04, 0.04, 0.4, DARK, 0.74, 0.8, -0.5).box(1.5, 0.04, 0.04, DARK, 0, 0.8, -0.7)
    umbrella(b, -0.25, 0, 1.05, 2.45)
  },
  cart_ice(b) {
    b.box(1.35, 0.62, 0.7, CREAM, 0, 0.62, 0).box(1.4, 0.12, 0.74, WHITE, 0, 0.4, 0).box(1.4, 0.05, 0.76, WHITE, 0, 0.94, 0)
    const c = [0xffb3cf, 0xfff3c4, 0xb8f0d8, 0x8a5a3a]
    for (let i = 0; i < 4; i++) b.cyl(0.12, 0.12, 0.06, STEEL, -0.45 + i * 0.3, 0.98, 0.04, 9).ball(0.11, c[i], -0.45 + i * 0.3, 1, 0.04, 1, 0.55, 1, 7)
    b.cyl(0.1, 0.005, 0.36, 0xd99a4e, 0, 0.55, 0.39, 8).ball(0.11, 0xffb3cf, 0, 0.76, 0.39, 1, 1, 0.8, 8).ball(0.05, 0xe02f22, 0, 0.88, 0.4, 1, 1, 1, 6)
    wheels(b, 0.68, 0.36, 0.24); umbrella(b, 0, -0.1, 1.05, 2.4)
  },
  cart_coffee(b) {
    b.box(1.5, 0.9, 0.62, 0x5a3a28, 0, 0.47, 0).box(1.6, 0.05, 0.75, WOOD, 0, 0.94, 0).box(1.2, 0.34, 0.02, WHITE, 0, 0.55, 0.32)
    b.box(0.55, 0.36, 0.4, STEEL, -0.4, 1.15, -0.06).box(0.5, 0.05, 0.42, DARK, -0.4, 1.35, -0.06).cyl(0.02, 0.02, 0.12, DARK, -0.5, 1.06, 0.18, 6).cyl(0.02, 0.02, 0.12, DARK, -0.3, 1.06, 0.18, 6)
    for (let i = 0; i < 3; i++) b.cyl(0.045, 0.035, 0.3, CREAM, 0.15 + i * 0.12, 1.12, -0.12, 8)
    b.box(0.34, 0.14, 0.26, 0xd8eef2, 0.55, 1.04, 0.14).ball(0.05, 0xc98a4a, 0.48, 1.02, 0.14, 1.4, 0.7, 1, 6).ball(0.05, 0xc98a4a, 0.62, 1.02, 0.14, 1.4, 0.7, 1, 6)
    b.cyl(0.13, 0.1, 0.2, CREAM, 0, 0.56, 0.36, 10).cyl(0.115, 0.115, 0.01, 0x3a2418, 0, 0.665, 0.36, 10)
    awning(b, 1.7, 2.2, 1.15)
  },
  cart_fruit(b) {
    legs(b, 0.72, 0.36, 0.7, WOOD); b.box(1.6, 0.06, 0.85, WOOD, 0, 0.72, 0).box(1.6, 0.16, 0.03, WOOD, 0, 0.78, 0.42, -0.2)
    const c = [0xff8a1f, 0xe23b2e, 0xffd23f, 0x7ac143]
    for (let i = 0; i < 4; i++) { b.box(0.36, 0.14, 0.7, 0x8d6233, -0.58 + i * 0.385, 0.85, 0, 0.18); for (let k = 0; k < 10; k++) b.ball(0.065, c[i], -0.69 + i * 0.385 + (k % 3) * 0.11, 0.97 - Math.floor(k / 3) * 0.035, -0.24 + Math.floor(k / 3) * 0.17, 1, 1, 1, 5) }
    b.ball(0.17, 0x3f8f4a, -0.5, 0.2, 0.1, 1.3, 1, 1, 8).ball(0.17, 0x2f7a3d, 0.1, 0.18, 0, 1.3, 1, 1, 8).ball(0.15, 0x3f8f4a, 0.55, 0.17, 0.15, 1.3, 1, 1, 8)
    awning(b, 1.8, 2.15, 1.2)
  },
  cart_news(b) {
    b.box(1.5, 0.85, 0.5, 0x2a6fdb, 0, 0.43, -0.05).box(1.56, 0.05, 0.62, WHITE, 0, 0.88, 0)
    for (let i = 0; i < 5; i++) b.box(0.26, 0.12 + (i % 2) * 0.05, 0.36, 0xf1efe6, -0.6 + i * 0.3, 0.96, 0).box(0.2, 0.004, 0.06, DARK, -0.6 + i * 0.3, 1.025 + (i % 2) * 0.05, 0.1)
    const c = [0xff5e7e, 0xffd23f, 0x3bceac, 0x9b5de5, 0xff8c42, 0x2ec4b6]
    b.box(1.5, 0.75, 0.04, DARK, 0, 1.45, -0.28); for (let i = 0; i < 12; i++) b.box(0.2, 0.28, 0.02, c[i % 6], -0.6 + (i % 6) * 0.24, 1.62 - Math.floor(i / 6) * 0.34, -0.25)
    for (let i = 0; i < 4; i++) b.box(0.28, 0.36, 0.012, i % 2 ? 0xfdfaf0 : 0xe9e4d4, -0.54 + i * 0.36, 0.5, 0.21).box(0.22, 0.06, 0.014, DARK, -0.54 + i * 0.36, 0.6, 0.212)
    b.box(1.5, 0.2, 0.05, WHITE, 0, 1.95, -0.28)
  },
  cart_gift(b) {
    legs(b, 0.7, 0.3, 0.8, STEEL); b.box(1.55, 0.05, 0.75, WHITE, 0, 0.82, 0).box(1.5, 0.7, 0.03, 0x12b5b0, 0, 0.45, 0.33).box(1.5, 1.05, 0.04, 0xfde7f0, 0, 1.35, -0.33)
    const c = [0xff3d7f, 0x12b5b0, 0xffc21f, 0x7a4dff, 0xff7a2f]
    for (let i = 0; i < 5; i++) b.box(0.22, 0.3, 0.03, c[i], -0.56 + i * 0.28, 1.5, -0.3).box(0.1, 0.05, 0.035, c[i], -0.56 + i * 0.28, 1.67, -0.3)
    for (let i = 0; i < 5; i++) b.box(0.13, 0.04, 0.02, DARK, -0.56 + i * 0.28, 1.12, -0.3)
    // flamingos on a stick and snow globes
    for (let i = 0; i < 4; i++) { const x = -0.6 + i * 0.22; b.box(0.012, 0.2, 0.012, DARK, x, 0.95, 0.12).ball(0.055, 0xff6fa5, x, 1.07, 0.12, 1, 0.8, 1.4, 6).box(0.02, 0.12, 0.02, 0xff6fa5, x, 1.14, 0.18) }
    for (let i = 0; i < 3; i++) b.cyl(0.05, 0.06, 0.03, WOOD, 0.35 + i * 0.16, 0.86, 0.12, 8).ball(0.055, 0xcfeaf4, 0.35 + i * 0.16, 0.92, 0.12, 1, 1, 1, 7)
    umbrella(b, 0, -0.42, 1, 2.45)
  },
  cart_flower(b) {
    const c = [0xff3d7f, 0xffd23f, 0xffffff, 0x9b5de5, 0xff7a2f, 0xe23b2e]
    b.box(1.6, 0.28, 0.35, WOOD, 0, 0.14, 0.28).box(1.6, 0.56, 0.35, 0x8d6233, 0, 0.28, -0.06).box(1.6, 0.84, 0.32, WOOD, 0, 0.42, -0.38)
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const x = -0.62 + i * 0.31, y = 0.28 + r * 0.28, z = 0.28 - r * 0.33, k = c[(i + r * 2) % 6]
      b.cyl(0.09, 0.065, 0.2, r % 2 ? STEEL : 0x6fa8b8, x, y + 0.1, z, 7).ball(0.11, LEAF, x, y + 0.25, z, 1, 0.8, 1, 5).ball(0.1, paint([k, k, 0xfff3c4]), x, y + 0.36, z, 1.15, 0.75, 1.15, 6)
    }
    umbrella(b, -0.55, -0.5, 1, 2.35)
  },
}
export const CARTS = {}
const LOOT = { cart_hotdog: ['can', 'can', 'bottle', 'carton'], cart_ice: ['carton', 'carton', 'can'], cart_coffee: ['can', 'can', 'bottle', 'carton'], cart_fruit: ['fruit', 'fruit', 'fruit', 'fruit'], cart_news: ['flat', 'flat', 'carton', 'flat'], cart_gift: ['ball', 'carton', 'carton'], cart_flower: ['can', 'can', 'sack'] }
for (const k in M) CARTS[k] = { h: [0.78, 0.48, 0.4], mass: 95, mat: 'wood', root: 240, ns: 900, at: [0, 0.49, 0], max: 4, bits: 14, loot: LOOT[k], make: M[k] }

// what stays ours on the pack's hot dog cart (tools/props): the parasol in the vendor's colour, and the goods
CARTS.cart_hotdog.more = (b) => {
  // the sign hangs above heads, so that one sees who is selling
  b.box(1.16, 0.3, 0.02, CREAM, 0.02, 2.1, 0.486); for (const x of [-0.5, 0.54]) b.box(0.03, 0.95, 0.03, CREAM, x, 1.66, 0.47)
  umbrella(b, 0.1, -0.05, 1.05, 2.62); b.cyl(0.025, 0.025, 1, CREAM, 0.1, 1.95, -0.05, 6)
  for (let i = 0; i < 4; i++) b.cyl(0.03, 0.03, 0.2, 0xb5532a, -0.42 + i * 0.09, 0.99, 0.36, 6, Math.PI / 2)
  b.cyl(0.035, 0.045, 0.16, 0xe02f22, -0.02, 1.04, 0.38, 7).cyl(0.035, 0.045, 0.16, 0xffc21f, 0.08, 1.04, 0.38, 7)
}

// the body of the ice cream van, on the bed of a pickup
export function vanBody(b) {
  b.box(1.94, 1.5, 2.1, CREAM, 0, 1.5, -1.5).box(1.96, 0.22, 2.12, 0xff8fb8, 0, 0.95, -1.5).box(1.98, 0.08, 2.2, 0xff8fb8, 0, 2.28, -1.5)
  for (const s of [1, -1]) {
    b.box(0.03, 0.62, 1.3, DARK, s * 0.965, 1.72, -1.45).box(0.3, 0.05, 1.4, WHITE, s * 1.08, 1.38, -1.45)
    for (let i = 0; i < 7; i++) b.box(0.5, 0.03, 0.2, i % 2 ? WHITE : 0xff5c93, s * 1.18, 2.08, -2.05 + i * 0.2, 0, 0, -s * 0.35)
    for (let i = 0; i < 4; i++) b.box(0.02, 0.18, 0.14, [0xffb3cf, 0xfff3c4, 0xb8f0d8, 0x8a5a3a][i], s * 0.98, 1.16, -2.1 + i * 0.4)
  }
  b.cyl(0.42, 0.02, 1.1, 0xd99a4e, 0, 2.86, -1.4, 12).ball(0.46, 0xffb3cf, 0, 3.5, -1.4, 1, 0.8, 1, 10).ball(0.36, 0xfff8ea, 0, 3.86, -1.4, 1, 0.8, 1, 9).ball(0.1, 0xe02f22, 0, 4.2, -1.4, 1, 1, 1, 7)
}
