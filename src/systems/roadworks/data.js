// Where the building sites are. x, y, z is the middle of the lot; yaw is the heading of the traffic lane beside it, the
// site lies to its right. w runs along the road, d away from it. gate: how far the opening is from the middle, towards
// where the traffic comes from. Lots were found with tools/map/sites.mjs.
export const SITES = [
  { id: 'harbourtower', kind: 'tower', firm: 0, x: -25.18, z: -1074.93, yaw: 2.7437, w: 40, d: 30, gate: 9 },
  { id: 'calleocho', kind: 'block', firm: 1, x: -434.47, z: 521.51, yaw: 0.0643, w: 40, d: 30, gate: -9 },
  { id: 'dockhall', kind: 'hall', firm: 2, x: -488.94, z: 1028.55, yaw: -1.9505, w: 40, d: 30, gate: 14.6 },
  { id: 'surfvilla', kind: 'villa', firm: 3, x: 873.46, z: -62.23, yaw: -0.0143, w: 28, d: 22, gate: 8 },
  { id: 'beachshops', kind: 'shops', firm: 4, x: 272.61, z: 650.88, yaw: -1.2333, w: 34, d: 26, gate: -12.6 },
  { id: 'pointpit', kind: 'pit', firm: 5, x: 833.88, z: -779.3, yaw: 1.5708, w: 24, d: 18, gate: 6 },
]
// painted on the fence boards: builder, what is being built, colours
export const FIRMS = [
  { name: 'TIDEWATER', sub: 'BUILDERS', job: 'Harbour Exchange, 14 floors', a: '#0f5d73', b: '#f4efe2' },
  { name: 'SOL Y PIEDRA', sub: 'CONSTRUCCIONES', job: 'Homes and shops', a: '#c4532d', b: '#fff3dc' },
  { name: 'HALCYON', sub: 'STEEL & CONCRETE', job: 'Cold store no. 4', a: '#2c3f52', b: '#f2b51c' },
  { name: 'MARLOWE & DAUGHTERS', sub: 'FINE HOUSES', job: 'Private residence', a: '#e9e2d0', b: '#3b6b52' },
  { name: 'PASTEL BAY', sub: 'DEVELOPMENTS', job: 'Shops to let, spring', a: '#e8709a', b: '#fff7ea' },
  { name: 'DEEP SIX', sub: 'FOUNDATIONS', job: 'Point Residences', a: '#f2b51c', b: '#1d1f24' },
]
export const SHIFT = [7, 17.5]        // working day on sites and road works
export const LIGHTS = 0.35            // sky.night above which lamps burn
