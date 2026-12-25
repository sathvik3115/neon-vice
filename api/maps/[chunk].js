export const config = { runtime: 'edge' }

const ALLOWED = new Set([
  'bolum1.glb','bolum2.glb','bolum3.glb',
  'bolum4.glb','bolum5.glb','bolum6.glb',
])
const RELEASE_BASE = 'https://github.com/sathvik3115/neon-vice/releases/download/v0.1.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  'Cache-Control': 'public, max-age=604800, immutable',
  'Vary': 'Range',
}

export default async function handler(req) {
  const chunk = new URL(req.url).pathname.split('/').pop()
  if (!ALLOWED.has(chunk)) return new Response('Not found', { status: 404 })

  const fetchHeaders = { 'User-Agent': 'Mozilla/5.0 (compatible; NeonVice/1.0)' }
  const range = req.headers.get('range')
  if (range) fetchHeaders['Range'] = range

  const method = req.method === 'HEAD' ? 'HEAD' : 'GET'
  const upstream = await fetch(`${RELEASE_BASE}/${chunk}`, {
    method,
    redirect: 'follow',
    headers: fetchHeaders,
  })

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`Upstream error ${upstream.status}`, {
      status: upstream.status,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }

  const resHeaders = {
    ...CORS,
    'Content-Type': 'application/octet-stream',
    'Accept-Ranges': 'bytes',
  }
  const cr = upstream.headers.get('content-range')
  const cl = upstream.headers.get('content-length')
  if (cr) resHeaders['Content-Range'] = cr
  if (cl) resHeaders['Content-Length'] = cl

  return new Response(upstream.body, {
    status: range ? 206 : 200,
    headers: resHeaders,
  })
}
