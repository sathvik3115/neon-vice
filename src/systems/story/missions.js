import { addStrings } from '../../ui/i18n.js'
import { regMission } from './text.js'
import { ACT1 } from './act1.js'
import { ACT2 } from './act2.js'
import { ACT3 } from './act3.js'
import { SIDE } from './side.js'

addStrings('en', { 'story.who.brother': 'Mateo Caldera' }); addStrings('nl', { 'story.who.brother': 'Mateo Caldera' })
export const MAIN = [...ACT1, ...ACT2, ...ACT3].map(regMission)
export const MISSIONS = [...MAIN, ...SIDE.map(regMission)]
const MAP = new Map(MISSIONS.map((m) => [m.id, m]))
export const byId = (id) => MAP.get(id) || null
