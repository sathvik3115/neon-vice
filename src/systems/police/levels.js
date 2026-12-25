// Everything that tunes the police, in one place. Index = stars.
export const STAR_AT = [0, 1, 4, 9, 16, 26, 40]
export const HEAT_MAX = 50

// cars: pursuit cars at once, crew per car, foot: officers on the ground wanted near a player without a car
// guns: what officers carry when they may shoot; lethal: shoot without being shot at first
// ram: 0 tail only, 1 hits hard; block: roadblocks at once; radius: search area; hide: seconds out of it per star
export const LEVELS = [
  null,
  { cars: 1, crew: 2, foot: 2, guns: ['pistol'], lethal: false, hp: 110, armor: 0, acc: 0.7, ram: 0, block: 0, heli: 0, radius: 65, hide: 8, fine: 100 },
  { cars: 2, crew: 2, foot: 4, guns: ['pistol'], lethal: true, hp: 115, armor: 0, acc: 0.8, ram: 0.45, block: 0, heli: 0, radius: 95, hide: 9, fine: 250 },
  { cars: 3, crew: 2, foot: 5, guns: ['pistol', 'pistol', 'shotgun'], lethal: true, hp: 120, armor: 15, acc: 0.88, ram: 0.7, block: 1, heli: 1, radius: 130, hide: 10, fine: 500 },
  { cars: 3, crew: 2, foot: 6, guns: ['smg', 'pistol', 'shotgun'], lethal: true, hp: 125, armor: 30, acc: 0.95, ram: 0.85, block: 1, heli: 1, heliGun: true, vans: 1, radius: 160, hide: 11, fine: 900 },
  { cars: 4, crew: 2, foot: 7, guns: ['smg', 'smg', 'rifle'], lethal: true, hp: 130, armor: 45, acc: 1, ram: 1, block: 2, heli: 1, heliGun: true, vans: 1, unmarked: 2, radius: 190, hide: 12, fine: 1500 },
  { cars: 4, crew: 2, foot: 8, guns: ['rifle', 'smg', 'rifle'], lethal: true, hp: 140, armor: 60, acc: 1.05, ram: 1, block: 2, heli: 1, heliGun: true, vans: 1, unmarked: 1, army: 2, radius: 220, hide: 13, fine: 2500 },
]

// what kind of car a unit drives and who is in it
export const FLEET = {
  patrol: { car: 'police', look: 'cop', crew: 2, speed: 31 },
  unmarked: { car: ['stallion', 'kestrel', 'riptide'], color: '#15171c', look: 'agent', crew: 2, speed: 38, guns: ['smg', 'rifle'] },
  swat: { car: 'swat', look: 'swat', crew: 4, speed: 27, guns: ['smg', 'rifle', 'shotgun', 'smg'], armor: 90, hp: 150 },
  army: { car: 'packhorse', color: '#4b5531' /* OLIVE in army.js */, look: 'soldier', crew: 2, extra: 2, speed: 24, guns: ['rifle'], armor: 90, hp: 160 },
}

export const DIFFICULTY = {
  relaxed: { acc: 0.6, dmg: 0.65, units: 0.7, hide: 0.7, ram: 0.6 },
  normal: { acc: 1, dmg: 1, units: 1, hide: 1, ram: 1 },
  hard: { acc: 1.25, dmg: 1.25, units: 1.25, hide: 1.35, ram: 1.25 },
}

// heat for crimes the core does not count itself
export const CRIME = { shots: 1, blast: 4, ram: 1, armed: 1, assault: 1, murder: 3, theft: 1 }

export const difficulty = (game) => DIFFICULTY[game.ui?.settings?.get?.('difficulty')] || DIFFICULTY.normal
export const crowdScale = (game) => ({ low: 0.6, medium: 0.85, high: 1 }[game.quality?.name] ?? 0.85)
