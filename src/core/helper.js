// One worker for work that would cost the game a frame: bodies of people, dented cars. run() rejects when there is none.
let worker = null, broken = false, seq = 0
const jobs = new Map()

function start() {
  try {
    worker = new Worker(new URL('../world/worldWorker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => { const j = jobs.get(data.id); jobs.delete(data.id); if (data.ok) j?.[0](data.result); else j?.[1](new Error(data.error)) }
    worker.onerror = (e) => { console.warn('[helper]', e.message); broken = true; worker = null; for (const j of [...jobs.values()]) j[1](new Error('worker failed')); jobs.clear() }
  } catch { broken = true }
}

export const helper = {
  get pending() { return jobs.size },
  run(type, payload) {
    if (!worker && !broken) start()
    if (!worker) return Promise.reject(new Error('no worker'))
    return new Promise((ok, no) => { const id = ++seq; jobs.set(id, [ok, no]); worker.postMessage({ id, type, payload }) })
  },
}
