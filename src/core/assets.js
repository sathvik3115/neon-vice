// Where generated assets come from: an optional CDN mirror first, then this site.
/* global __NV_CDN__ */
export const CDN = typeof __NV_CDN__ === 'string' ? __NV_CDN__ : ''
export const BASES = CDN ? [CDN, '/'] : ['/']

const bad = new Map()

// Told when a download has to be tried again (a mirror that is still filling, a slow line); the loading screen says so.
export const slow = { on: null }
// each further round waits longer for an answer: a cold mirror or a throttled host often needs more than nine seconds
const ROUNDS = [1, 2.2, 4]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// fetch `path` (relative to the public root) from the first base that answers in time
export async function fetchAsset(path, { headersMs = 9000, bodyMs = 30000, as = 'arrayBuffer', bases = BASES, rounds = ROUNDS.length } = {}) {
  let lastErr = null
  for (let round = 0; round < rounds; round++) {
    const k = ROUNDS[Math.min(round, ROUNDS.length - 1)]
    let missing = 0
    // a base that has failed recently goes to the back of the queue
    const order = [...bases].sort((a, b) => (bad.get(a) || 0) - (bad.get(b) || 0))
    for (const base of order) {
      const ctl = new AbortController()
      let timer = setTimeout(() => ctl.abort(), headersMs * k)
      try {
        const res = await fetch(base + path, { signal: ctl.signal })
        if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e }
        clearTimeout(timer)
        timer = setTimeout(() => ctl.abort(), bodyMs * k)
        const out = as === 'json' ? await res.json() : as === 'blob' ? await res.blob() : await res.arrayBuffer()
        clearTimeout(timer)
        if (bad.get(base)) bad.set(base, Math.max(0, bad.get(base) - 1))
        return out
      } catch (e) {
        clearTimeout(timer)
        lastErr = e
        bad.set(base, (bad.get(base) || 0) + 1)
        // the file is not there (and never will be): another round cannot help
        if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) missing++
      }
    }
    if (missing === order.length || round + 1 >= rounds) break
    try { slow.on?.(path, round + 1) } catch { /* a listener must not break a download */ }
    await wait(800 + 1200 * round)
  }
  throw lastErr || new Error('asset unavailable: ' + path)
}
