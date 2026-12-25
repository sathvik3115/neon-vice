// Texts of the story are written next to what they belong to, as pairs [English, Dutch], and registered under a key.
import { addStrings } from '../../ui/i18n.js'

export function reg(key, pair) {
  if (!pair) return null
  if (typeof pair === 'string') return pair
  addStrings('en', { [key]: pair[0] }); addStrings('nl', { [key]: pair[1] })
  return key
}

// scenes: { at, you, cast, shots: [[who, [en, nl], options], ...] } get a key for every line
export function regScene(key, c) {
  c.id = key
  c.shots = c.shots.map((s, i) => { const [who, pair, o] = s; return { who, key: pair ? reg(`${key}.${i}`, pair) : null, ...(o || {}) } })
  return c
}

export function regMission(m) {
  const k = 'story.m.' + m.id
  m.nameKey = reg(k + '.name', m.name); m.infoKey = reg(k + '.info', m.info)
  if (m.sms) m.smsKey = reg(k + '.sms', m.sms)
  if (m.after) m.afterKey = reg(k + '.after', m.after)
  for (const c in m.cuts || {}) regScene(`${k}.c.${c}`, m.cuts[c])
  m.stages.forEach((s, i) => {
    s.key = reg(`${k}.${i}`, s.text)
    if (s.note) s.noteKey = reg(`${k}.${i}n`, s.note)
    if (s.shout) s.shoutKey = reg(`${k}.${i}s`, s.shout)
    if (s.label) s.labelKey = reg(`${k}.${i}l`, s.label)
    s.spots?.forEach((q, j) => { if (q.label) q.labelKey = reg(`${k}.${i}l${j}`, q.label); if (q.name) q.nameKey = reg(`${k}.${i}s${j}`, q.name) })
    if (s.say) s.lines = s.say.map(([who, pair], j) => ({ who, key: reg(`${k}.${i}y${j}`, pair) }))
  })
  return m
}
