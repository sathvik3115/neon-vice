// Which quality suits this machine: a short test of the graphics card and the processor (about a sixth of a second).
// Other programs can only make a machine look slower than it is, so the first three visits test again and the best counts.
// A machine that still struggles in the game is marked down for next time.
const KEY = 'nv.bench', ORDER = ['low', 'medium', 'high']
let known = null

export function benchmark(again = false) {
  if (known && !again) return known
  let old = null
  try { old = JSON.parse(localStorage.getItem(KEY)) } catch { /* none kept */ }
  const id = navigator.userAgent + '|' + (navigator.hardwareConcurrency || 0)
  if (old?.v !== 1 || old.id !== id || !ORDER.includes(old.pick)) old = null
  if (!again && old && (old.runs >= 3 || old.down)) return known = old
  const touch = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4
  let gpu = '', fill = 0
  try { [gpu, fill] = card() } catch { /* no WebGL here: the game will say so itself */ }
  let cpu = processor()
  if (old) { fill = Math.max(fill, old.fill || 0); cpu = Math.min(cpu, old.cpu || 1e9) }
  let n = fill > 5000 && cpu < 14 && cores >= 6 ? 2 : fill > 260 && cpu < 32 ? 1 : 0
  if (/swiftshader|llvmpipe|software/i.test(gpu)) n = 0
  if (touch) n = Math.min(n, mem >= 6 && fill > 1600 ? 1 : 0)
  if (mem < 4) n = Math.min(n, 1)
  known = { v: 1, id, pick: ORDER[n], fill: Math.round(fill), cpu: +cpu.toFixed(1), gpu, runs: (old?.runs || 0) + 1 }
  keep()
  return known
}

// too slow after all: one step lower the next time the game is opened
export function markDown() {
  if (!known) return
  known.pick = ORDER[Math.max(0, ORDER.indexOf(known.pick) - 1)]; known.down = 1
  keep()
}

function keep() { try { localStorage.setItem(KEY, JSON.stringify(known)) } catch { /* private window */ } }

// millions of shaded pixels a second; reading a pixel back is the only way to be sure the card has finished
function card() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const gl = c.getContext('webgl2', { powerPreference: 'high-performance', antialias: false })
  const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
  const p = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }'],
    [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float u; out vec4 o; void main(){ vec3 v = vec3(gl_FragCoord.xy * 0.01, u); for (int i = 0; i < 12; i++) v = fract(sin(v.yzx * 1.7 + v) * 43.7) + v * 0.3; o = vec4(v, 1.0); }']]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s)
  }
  gl.linkProgram(p); gl.useProgram(p)
  const u = gl.getUniformLocation(p, 'u'), px = new Uint8Array(4)
  const run = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(u, i); gl.drawArrays(gl.TRIANGLES, 0, 3) } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t }
  run(1)
  let n = 4, best = run(n)
  // enough work to be worth timing, never more than a few hundredths of a second at once
  while (best < 6 && n < 1024) { n *= 4; best = run(n) }
  const end = performance.now() + 90
  while (performance.now() < end) best = Math.min(best, run(n))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return [name, 0.262 * n / best * 1000]
}

// milliseconds for a fixed piece of the sort of arithmetic the game does
function processor() {
  let best = 1e9, s = 0
  const a = new Float32Array(4096)
  for (let k = 0; k < 3; k++) {
    const t = performance.now()
    for (let j = 0; j < 90; j++) for (let i = 0; i < 4096; i++) { a[i] = a[i] * 0.5 + Math.sqrt(i + j) * 0.01; s += a[i] > 0.2 ? a[i] : -a[i] }
    best = Math.min(best, performance.now() - t)
  }
  return s === 1 ? 0 : best * 4
}
