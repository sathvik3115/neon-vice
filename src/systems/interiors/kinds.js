// What a kind of room says and sells (public/interiors/kinds.json, written by tools/interiors/build.mjs from
// tools/interiors/kinds/*.json). Fetched with the first room, so the start of the game does not grow.
import { fetchAsset } from '../../core/assets.js'
import { addStrings } from '../../ui/i18n.js'

export const KINDS = {}, MENUS = {}
let loading = null
export function loadKinds() {
  return loading ||= fetchAsset('interiors/kinds.json', { as: 'json', cache: 'no-cache' }).then((all) => {
    const en = {}, nl = {}
    for (const [type, k] of Object.entries(all)) {
      KINDS[type] = k
      Object.assign(MENUS, k.menu)
      for (const [key, [e, n]] of Object.entries(k.strings || {})) { en[key] = e; nl[key] = n }
    }
    addStrings('en', en); addStrings('nl', nl)
  }).catch((e) => { loading = null; console.warn('[interiors] no kinds', e) })
}
