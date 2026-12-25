// Works the preview panel like a person would: every slider and tick box on one vehicle of each kind, and checks things that should move do.
import { withPage } from './shot.mjs'
const r = await withPage('http://localhost:3111/tools/preview/cars.html', async p => {
  const out = []
  for (const id of ['regent', 'razor', 'packhorse', 'bayline', 'squall', 'airone', 'ambulance']) out.push(await p.evaluate(async id => {
    const el = document.getElementById('panel'), wait = ms => new Promise(r => setTimeout(r, ms)), fire = (x, t) => x.dispatchEvent(new Event(t, { bubbles: true }))
    const pick = el.querySelector('select'); pick.value = id; fire(pick, 'change')
    const c = preview.cars.find(q => q.userData.def.id === id), U = c.userData, n = U.nodes
    const spinners = Object.entries({ ...U.wheels, rotor_main: n.rotor_main, rotor_tail: n.rotor_tail, propeller: n.propeller, fork: n.fork }).filter(([, o]) => o), before = spinners.map(([, o]) => o.rotation.toArray().join())
    await wait(300)
    const still = spinners.filter(([, o], i) => o.rotation.toArray().join() === before[i]).map(([k]) => k)
    let used = 0
    for (const x of [...el.querySelectorAll('input[type=range]')]) { for (const v of [x.max / 2, x.max, 0]) { x.value = v; fire(x, 'input') } used++ }
    for (const x of [...el.querySelectorAll('input[type=checkbox]')]) { const left = x.parentElement.textContent === 'left'; x.click(); used++; if (left) { const seen = new Set(), lamp = U.rt.mats.lights?.userData.lamp.value; for (let i = 0; i < 12; i++) { await wait(100); seen.add(lamp?.[7]) } if (seen.size < 2) still.push('left indicator') } x.click() }
    const throwButton = [...el.querySelectorAll('button')].find(b => /Throw/.test(b.textContent)); throwButton?.click()
    ;[...el.querySelectorAll('button')].find(b => b.textContent === 'Repair').click()
    return `${id}: ${used} controls, turning ${spinners.map(([k]) => k).join(' ')}, not moving: ${still.join(' ') || 'none'}`
  }, id))
  return out
})
console.log(r.join('\n'))
