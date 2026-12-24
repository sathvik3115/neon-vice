export const config = { runtime: 'edge' }

const ALLOWED = new Set(['bolum1.glb', 'bolum2.glb', 'bolum3.glb', 'bolum4.glb', 'bolum5.glb', 'bolum6.glb'])
const RELEASE_BASE = 'https://github.com/sathvik3115/neon-vice/releases/download/v0.1.0'

export default async function handler(req) {
  const chunk = new URL(req.url).pathname.split('/').pop()

  if (!ALLOWED.has(chunk)) {
    return new Response('Not found', { status: 404 })
  }

  const upstream = await fetch(`${RELEASE_BASE}/${chunk}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NeonVice/1.0)' },
  })

  if (!upstream.ok) {
    return new Response(`Upstream error ${upstream.status}`, { status: upstream.status })
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=604800, immutable',
      'Content-Length': upstream.headers.get('content-length') || '',
    },
  })
}
