// Writes the two lists the game reads: cars.json (everything, one vehicle a line, three decimals) and first.json (what the start
// needs: START and STAY of CarModels.js). build.mjs and install.py call it; by itself: node tools/cars/first.mjs [folder]
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

// driven wheels, gears and motor for the driving physics: by class, then by id. The radius of each axle is wheels.fl[1] and
// wheels.rl[1], its track twice wheels.fl[0] and wheels.rl[0].
const CLASS = { compact: ['front', 5, 'i4'], sedan: ['rear', 5, 'v6'], suv: ['all', 5, 'v8'], van: ['rear', 5, 'i4'], muscle: ['rear', 5, 'v8'], sport: ['rear', 6, 'flat6'], hyper: ['rear', 6, 'v12'], race: ['rear', 6, 'v12'], classic: ['rear', 3, 'i6'], service: ['rear', 5, 'diesel'], works: ['rear', 6, 'diesel'], truck: ['rear', 6, 'diesel'], bus: ['rear', 5, 'diesel'], bike: ['rear', 6, 'i4'] }
const ONE = {
  police: ['rear', 5, 'v8'], taxi: ['rear', 4, 'v8'], limo: ['rear', 4, 'v8'], stretch: ['rear', 4, 'v8'], hauler: ['all', 5, 'v8'], kestrel: ['all', 6, 'flat6'], belmonte: ['rear', 6, 'v8'], phantasma: ['all', 6, 'v12'],
  montara: ['all', 6, 'v12'], gaviota: ['rear', 6, 'v8'], bolita: ['all', 6, 'i4'], mosquito: ['rear', 6, 'v6'], alameda: ['all', 6, 'v8'], vortex: ['rear', 6, 'v8'], serenata: ['rear', 6, 'v8'], cometa: ['rear', 6, 'v6'], tramonto: ['rear', 6, 'v8'], norrsken: ['rear', 6, 'v8'],
  bahia: ['front', 6, 'i4'], kurfurst: ['rear', 6, 'v8'], silencio: ['rear', 1, 'electric'], baron: ['rear', 6, 'i4'], linden: ['all', 6, 'v6'], octavo: ['rear', 6, 'v10'], berkshire: ['rear', 6, 'v8'], zarzuela: ['rear', 6, 'v12'], torero: ['all', 6, 'v10'], cascabel: ['rear', 6, 'v10'], bolshoi: ['rear', 6, 'v6'],
  raijin: ['all', 6, 'v6'], velada: ['rear', 6, 'v8'], condor: ['rear', 6, 'v8'], bavaro: ['rear', 6, 'v12'], picador: ['all', 6, 'v10'], asteria: ['all', 6, 'v10'], capitan: ['all', 6, 'v10'], venado: ['all', 6, 'v12'], solista: ['rear', 6, 'v10'], banderilla: ['all', 6, 'v10'], estocada: ['all', 6, 'v10'],
  saphir: ['all', 6, 'v12'], furia: ['all', 6, 'v12'], maranta: ['rear', 6, 'v8'], amsel: ['all', 6, 'i4'], falke: ['all', 6, 'v8'], saeta: ['all', 1, 'electric'],
  lordcab: ['rear', 4, 'diesel'], familia: ['front', 5, 'i4'], avenida: ['front', 5, 'v6'], sendero: ['all', 5, 'i4'], bulwark: ['all', 4, 'diesel'], bastion: ['all', 5, 'diesel'], mule: ['all', 5, 'diesel'], mulebed: ['all', 5, 'diesel'], monteverde: ['all', 5, 'diesel'], micromar: ['rear', 4, 'i4'], caravela: ['front', 5, 'diesel'], estrella: ['rear', 5, 'v8'],
  siesta: ['rear', 3, 'v8'], mirage: ['rear', 3, 'v8'], corsair: ['rear', 3, 'i6'], cadenza: ['rear', 3, 'v8'], dowager: ['rear', 3, 'i8'], marlowe: ['rear', 3, 'i8'], packstone: ['rear', 3, 'v8'], oldpolice: ['rear', 3, 'v8'], fairhaven: ['rear', 3, 'v8'], postjeep: ['all', 3, 'i4'],
  razor: ['rear', 6, 'i4'], marrow: ['rear', 5, 'v2'], scooter: ['rear', 1, 'single'], classic: ['rear', 4, 'single'], quad: ['rear', 5, 'single'], bruiser: ['rear', 5, 'v2'], dusty: ['rear', 6, 'single'], brisa: ['rear', 5, 'single'], cinder: ['rear', 6, 'v2'], dartwing: ['rear', 6, 'single'], falchion: ['rear', 6, 'v2'], lumen: ['rear', 1, 'electric'],
  cavallo: ['rear', 5, 'single'], skimmer: ['rear', 6, 'single'], brigand: ['rear', 6, 'v2'], specter: ['rear', 1, 'electric'], courier: ['rear', 4, 'single'], paseo: ['rear', 4, 'single'], tuktuk: ['rear', 4, 'single'],
  // building machines, tractor and heavy lorries (nv-vehicles): slow gearboxes; on tracks and rollers everything drives
  burrow: ['all', 3, 'diesel'], mole: ['all', 2, 'diesel'], backhoe: ['all', 4, 'diesel'], shovel: ['all', 4, 'diesel'], terrier: ['all', 2, 'diesel'], ramhorn: ['all', 3, 'diesel'], flatfoot: ['all', 2, 'diesel'], barrel: ['all', 2, 'diesel'],
  grader: ['rear', 6, 'diesel'], scraper: ['all', 6, 'diesel'], camel: ['all', 6, 'diesel'], colossus: ['rear', 6, 'diesel'], tractor: ['rear', 5, 'diesel'],
}
const near = (x, k) => (typeof x === 'number' ? +x.toFixed(3) : Array.isArray(x) ? x.map(near) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([n, y]) => [n, near(y)])) : x)
export function complete(d) {
  const t = !d.pedal && ['car', 'truck', 'bus', 'bike'].includes(d.kind) && d.topSpeed > 3 && d.id !== 'hayrick' && (ONE[d.id] || CLASS[d.class] || CLASS[d.kind])
  return near(t ? { ...d, drive: t[0], gears: t[1], motor: t[2] } : d)
}

export function writeLists(folder, defs) {
  const put = (name, l) => { const tmp = folder + '.' + name + '.' + process.pid; fs.writeFileSync(tmp, '[\n' + l.map(d => JSON.stringify(d)).join(',\n') + '\n]\n'); fs.renameSync(tmp, folder + name) }
  const src = fs.readFileSync(new URL('../../src/vehicles/CarModels.js', import.meta.url), 'utf8'), ids = ['START', 'STAY'].flatMap(n => JSON.parse(src.match(new RegExp(`const ${n} = (\\[.*?\\])`))[1].replace(/'/g, '"')))
  defs = defs.map(complete); put('cars.json', defs); put('first.json', defs.filter(d => ids.includes(d.id)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const dir = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : new URL('../../public/cars/', import.meta.url).pathname; writeLists(dir, JSON.parse(fs.readFileSync(dir + 'cars.json'))) }
