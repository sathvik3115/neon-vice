// Places made by tools/map/activities.mjs: burning windows, packages, ramps, the docks and the tip.
let data = null, asked = null
export const loadActivities = () => asked ??= fetch(`${import.meta.env?.BASE_URL || '/'}world/activities.json`).then(r => (r.ok ? r.json() : null)).then(d => (data = d), () => null)
export const activities = () => data
