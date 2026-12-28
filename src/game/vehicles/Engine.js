// Temperature of the engine of a car or motorcycle a player drives: 0 cold, about 0.45 warm, 1 the water boils.
// Hard work, a crushed front, a worn engine and hot weather drive it up; the wind of driving, rain, rest, an open bonnet
// and a repair bring it down. The machine that simulates the vehicle decides, the others see the steam.
import * as THREE from 'three'
import { t } from '../../ui/i18n.js'
import { DARK } from '../../physics/injury.js'

export const HOT = 0.8, WEAK = 0.9, AGAIN = 0.7
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const R = Math.random, _p = new THREE.Vector3()

// where the temperature is heading
export function aim(v, wx) {
  const thr = Math.min(1, v.throttle / Math.max(0.4, strength(v))), rev = Math.min(1, Math.abs(v.speed) / v.def.topSpeed), air = Math.min(1, Math.abs(v.speed) / 25)
  // a torn radiator does little by itself; the water that has run out does
  // damage tells only once it smokes darkly: before that steam comes from hard work alone (peds: owner's wish)
  const worn = clamp(1 - v.hp / DARK), dry = 1 - v.dmg.coolant, front = worn ? v.dmg.inj.radiator : 0
  return 0.42 + thr * (0.2 + 0.14 * rev * rev) + v.burn * 0.46 + (v.pulls || 0) * 0.14 * thr + front * (0.04 + 0.1 * thr) + dry * (0.34 + 0.4 * thr) + worn * (0.04 + 0.08 * thr) + (wx?.heat || 0) * 0.22
    - air * 0.08 - (wx?.rain || 0) * 0.07 - (v.body.isOpen?.('bonnet') ? 0.2 : 0)
    + (thr > 0.8 ? (v.temp > WEAK ? 0.42 : v.temp > HOT ? 0.16 : 0) : 0) // water that steams away no longer cools
}

export function heat(v, dt) {
  const g = v.game, mine = v.driver?.isPlayer && v.kind !== 'boat' && v.kind !== 'heli' && v.kind !== 'plane'
  // a car that stood still was not simulated: it has cooled in the meantime
  const gap = g.time - (v.heatAt ?? g.time)
  v.heatAt = g.time
  if (gap > 1 && v.temp) v.temp *= Math.exp(-gap / 26)
  if (!mine || v.boiled || v.fuel <= 0 || v.hotwire) { if (v.temp) { v.temp *= Math.exp(-dt / (v.body.isOpen?.('bonnet') ? 15 : 24)); if (v.temp < 0.02) v.temp = 0 } } else {
    const to = aim(v, g.weather)
    v.temp += (to - v.temp) * Math.min(1, dt / (to > v.temp ? 16 : 13))
  }
  if (v.boiled) { if (v.temp < AGAIN && !v.dmg.dead) { v.boiled = false; if (v.driver === g.player) g.ui.hud.notify(t('veh.cooled'), 'ok') } } else if (v.temp >= 1 && !v.wrecked) {
    v.boiled = true; v.temp = 1
    if (v.hp > 560) v.hp = Math.max(560, v.hp - 30)      // never the reason that it smokes
    if (v.driver === g.player) g.ui.hud.notify(t('veh.boil'), 'warn')
    g.audio?.play('steam', { pos: v.pos, volume: 0.9 })
    g.events.emit('engineBoiled', { vehicle: v, by: v.driver })
  }
  if (v.driver === g.player) { if (!v.warned && v.temp > HOT) { v.warned = true; g.ui.hud.notify(t('veh.hot'), 'warn') } else if (v.temp < HOT - 0.12) v.warned = false }
}

// share of the engine's strength that is left
export const strength = (v) => (v.boiled ? 0 : v.temp > WEAK ? 1 - 0.55 * clamp((v.temp - WEAK) / (1 - WEAK)) : 1)

export function steam(v, dt) {
  if (!v.active) { v.temp *= Math.exp(-dt / 24); v.heatAt = v.game.time }   // parked: nothing else looks after it
  if (v.temp < HOT || !v.near || v.wrecked || v.sunk || (v.steamT = (v.steamT || 0) - dt) > 0) return
  const k = clamp((v.temp - HOT) / (1 - HOT)), full = v.boiled
  v.steamT = full ? 0.05 : 0.22 - 0.13 * k
  v.dmg.smokePoint(_p)
  v.game.fx.particle(_p.x + (R() - 0.5) * 0.8, _p.y, _p.z + (R() - 0.5) * 0.4, v.vel.x * 0.5 + (R() - 0.5) * 0.6, 1.1 + R() * (full ? 1.6 : 0.6), v.vel.z * 0.5 + (R() - 0.5) * 0.6, 1.3, full ? 0.5 : 0.32, 0xf2f4f4, full ? 0.34 : 0.12 + 0.12 * k, -0.4, 1.3)
  if (full && (v.hissT = (v.hissT || 0) - 0.05) <= 0) { v.hissT = 1.2; v.game.audio?.play('steam', { pos: v.pos, volume: 0.45 }) }
}
