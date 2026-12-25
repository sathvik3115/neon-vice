// Where generated assets come from: an optional CDN mirror first, then this site.
/* global __NV_CDN__ */
export const CDN = typeof __NV_CDN__ === 'string' ? __NV_CDN__ : ''
export const BASES = CDN ? [CDN, '/'] : ['/']

const bad = new Map()

// fetch `path` (relative to the public root) from the first base that answers in time
export async function fetchAsset(path, { headersMs = 9000, bodyMs = 30000, as = 'arrayBuffer', bases = BASES } = {}) {
  let lastErr = null
  // a base that has failed recently goes to the back of the queue
  const order = [...bases].sort((a, b) => (bad.get(a) || 0) - (bad.get(b) || 0))
  for (const base of order) {
    const ctl = new AbortController()
    let timer = setTimeout(() => ctl.abort(), headersMs)
    try {
      const res = await fetch(base + path, { signal: ctl.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      clearTimeout(timer)
      timer = setTimeout(() => ctl.abort(), bodyMs)
      const out = as === 'json' ? await res.json() : as === 'blob' ? await res.blob() : await res.arrayBuffer()
      clearTimeout(timer)
      return out
    } catch (e) {
      clearTimeout(timer)
      lastErr = e
      bad.set(base, (bad.get(base) || 0) + 1)
    }
  }
  throw lastErr || new Error('asset unavailable: ' + path)
}
