// Help page texts for the controller, the aeroplane, machines and righting a car. The buttons follow src/core/pad.js, ui/nav.js and ui/map/city.js.
import { addStrings } from './i18n.js'

const S = {
  'controls.pad': ['Controller', 'Controller'],
  'controls.pad.note': ['Works with any controller in the standard layout. Press a button to wake it.', 'Werkt met elke controller met de standaardindeling. Druk op een knop om hem te wekken.'],
  'controls.key.ls': ['Left stick', 'Linkerstick'], 'controls.key.rs': ['Right stick', 'Rechterstick'], 'controls.key.lsp': ['Press left stick', 'Druk linkerstick'], 'controls.key.rsp': ['Press right stick', 'Druk rechterstick'],
  'controls.key.pad': ['D-pad', 'D-pad'], 'controls.key.padU': ['D-pad up', 'D-pad omhoog'], 'controls.key.padD': ['D-pad down', 'D-pad omlaag'], 'controls.key.padR': ['D-pad right', 'D-pad rechts'],
  'controls.key.select': ['Select', 'Select'], 'controls.key.start': ['Start', 'Start'],
  'controls.menus': ['Menus and map', 'Menu\'s en kaart'], 'controls.tabs': ['Previous, next tab', 'Vorig, volgend tabblad'], 'controls.gas': ['Accelerate', 'Gas geven'], 'controls.brake': ['Brake, reverse', 'Remmen, achteruit'], 'controls.aimOnly': ['Aim', 'Richten'], 'controls.markHere': ['Marker on the map', 'Markering op de kaart'],
  'controls.plane': ['Aeroplane', 'Vliegtuig'], 'controls.planeGas': ['Throttle, less and brake', 'Gas, minder en remmen'], 'controls.noseUp': ['Nose up', 'Neus omhoog'], 'controls.noseDown': ['Nose down', 'Neus omlaag'], 'controls.bank': ['Bank left, right', 'Links, rechts hellen'],
  'controls.flying': ['Helicopter and aeroplane', 'Helikopter en vliegtuig'], 'controls.up': ['Climb, nose up', 'Stijgen, neus omhoog'], 'controls.down': ['Descend, nose down', 'Dalen, neus omlaag'],
  'controls.flip': ['Push a car back onto its wheels', 'Auto terug op de wielen duwen'], 'controls.arms': ['Work the arm or bucket', 'Arm of bak bedienen'],
}
for (const [lang, i] of [['en', 0], ['nl', 1]]) addStrings(lang, Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[i]])))

export const PAD_HELP = [
  ['controls.onFoot', [
    ['controls.move', ['@ls']], ['controls.look', ['@rs']], ['controls.sprint', ['@lsp']], ['controls.jumpClimb', ['A']], ['controls.crouch', ['B']],
    ['controls.use', ['@padU']], ['controls.enterExit', ['Y']], ['controls.flip', ['~hold', '@padU']],
  ]],
  ['controls.combat', [
    ['controls.attack', ['RT']], ['controls.aimGuard', ['LT']], ['controls.reload', ['X']], ['controls.switchWeapon', ['LB', 'RB']], ['controls.kick', ['@rsp']],
  ]],
  ['controls.driving', [
    ['controls.gas', ['RT']], ['controls.brake', ['LT']], ['controls.steer', ['@ls']], ['controls.look', ['@rs']], ['controls.handbrake', ['A']], ['controls.enterExit', ['Y']],
    ['controls.driveBy', ['LB', '~and', 'RB']], ['controls.horn', ['B']], ['controls.lookBack', ['~hold', 'X']], ['controls.radio', ['@rsp']], ['controls.camera', ['@padU']],
    ['controls.siren', ['@padD']], ['controls.hotwire', ['~hold', '@padR']], ['controls.arms', ['~hold', 'A']],
  ]],
  ['controls.flying', [
    ['controls.up', ['A']], ['controls.down', ['B']], ['controls.planeGas', ['RT', 'LT']], ['controls.bank', ['@ls']],
  ]],
  ['controls.menus', [
    ['controls.map', ['@select']], ['controls.pause', ['@start']], ['controls.choose', ['@pad', 'A']], ['controls.backKey', ['B']], ['controls.tabs', ['LB', 'RB']],
    ['controls.mapMove', ['@ls']], ['controls.mapZoom', ['LT', 'RT']], ['controls.markHere', ['X']],
  ]],
]
