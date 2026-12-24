export const MSG = {
  JOIN:    'join',    // client → host
  WELCOME: 'welcome', // host → client: {id, players, missionState}
  STATE:   'state',   // bidirectional: player pos/rot/anim/health
  SHOOT:   'shoot',   // client → host: {from, dir}
  HIT:     'hit',     // host → all: {shooter, target, damage}
  DEAD:    'dead',    // host → all: {id}
  ENTER_V: 'enter_v', // client → host: {vehicleId}
  EXIT_V:  'exit_v',  // client → host
  V_STATE: 'v_state', // host → all: vehicle positions
  MISSION: 'mission', // host → all: mission state update
  CHAT:    'chat',    // bidirectional: {text}
}

export const ANIM = {
  IDLE:  0,
  WALK:  1,
  RUN:   2,
  SHOOT: 3,
  DRIVE: 4,
  DEAD:  5,
}

export const TEAM = {
  NONE: 0,
  A: 1,
  B: 2,
}
