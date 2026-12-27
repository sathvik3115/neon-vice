import { drawPad } from './matter.js'

onmessage = ({ data: [n, id, seed, rate] }) => { let x = null; try { x = drawPad(id, seed, rate) } catch (e) { postMessage([n, null, String(e.message)]); return } postMessage([n, x], [x.buffer]) }
