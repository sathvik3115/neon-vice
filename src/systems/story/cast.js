// Who is who. The looks are in src/chars/cast.js. `voice` tells writers how somebody talks and gives the audio side a
// pitch and a pace; `role` is shown in the phone.
import { reg } from './text.js'
import { t } from '../../ui/i18n.js'

const PEOPLE = {
  odette: { name: 'Odette Marchand', voice: 'dry, short sentences, counts everything', pitch: 0.95, pace: 0.9, role: ['The fixer', 'De regelaar'] },
  lionel: { name: 'Lionel Pruitt', voice: 'calm, polite, talks in clauses', pitch: 1.05, pace: 0.95, role: ['The lawyer', 'De advocaat'] },
  vane: { name: 'Augustin Vane', voice: 'soft, slow, always about gardens', pitch: 0.85, pace: 0.8, role: ['Owner of half the coast', 'Bezit de halve kust'] },
  huckaby: { name: 'Sergeant Dale Huckaby', voice: 'loud, sweaty, laughs at his own jokes', pitch: 0.9, pace: 1.1, role: ['The bent cop', 'De corrupte agent'] },
  tess: { name: 'Tess Okafor', voice: 'fast, everything is an engine', pitch: 1.15, pace: 1.25, role: ['The mechanic', 'De monteur'] },
  coco: { name: 'Coco Belmar', voice: 'big gestures, never early', pitch: 1.2, pace: 1.05, role: ['Owner of Club Neon', 'Eigenaar van Club Neon'] },
  ines: { name: 'Captain Ines Caldera', voice: 'weather reports and warnings', pitch: 1, pace: 0.95, role: ['Boats and helicopters', 'Boten en helikopters'] },
  junior: { name: 'Junior Baptiste', voice: 'eager, out of breath', pitch: 1.3, pace: 1.3, role: ['The runner', 'De loopjongen'] },
  benny: { name: 'Benny Sorrel', voice: 'warm, gruff, boxing words', pitch: 0.75, pace: 0.85, role: ['Barkeeper of the Rusty Anchor', 'Barman van de Rusty Anchor'] },
  volk: { name: 'Dragan Volk', voice: 'three words at most', pitch: 0.7, pace: 0.75, role: ['Muscle of Augustin Vane', 'Spierbundel van Augustin Vane'] },
}
export const CAST = Object.fromEntries(Object.entries(PEOPLE).map(([id, p]) => [id, { id, ...p, roleKey: reg(`story.role.${id}`, p.role) }]))
export const nameOf = (id) => CAST[id]?.name || (id ? t('story.who.' + id) : '')
