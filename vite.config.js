import { defineConfig } from 'vite'

// On Vercel the heavy generated assets (world tiles, textures, cars) are also reachable through jsDelivr,
// pinned to the commit being built. The client tries that first and falls back to the site itself.
const { VERCEL_GIT_COMMIT_SHA: sha, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: repo } = process.env
const cdn = sha && owner && repo ? `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${sha}/public/` : ''

// A new commit is cold on the mirror: its first visitors would wait while the mirror fetches the repository. Asking
// for the files every match starts with during the build fills it before the site goes live. Never fails the build.
const warmMirror = () => ({
  name: 'nv-warm-mirror',
  apply: 'build',
  async closeBundle() {
    if (!cdn || process.env.NV_CDN !== undefined) return
    const files = ['world/manifest.json', 'world/nav.png', 'world/roads.json', 'world/doors.json', 'world/places.json', 'world/atlas.json', 'cars/first.json', 'cars/cars.json', 'world/fixtures.json',
      'plants/plants.bin', 'plants/sheet_lo.webp', 'props/props.bin', 'props/sheet.webp', 'weapons/core.glb', 'people/13.nvp', 'people/crowd.nvp']
    const t0 = Date.now()
    const got = await Promise.all(files.map(async (f) => {
      for (let i = 0; i < 4; i++) {
        try { const r = await fetch(cdn + f, { signal: AbortSignal.timeout(45000) }); if (r.ok) { await r.arrayBuffer(); return true } if (r.status === 404) return false } catch { /* cold: again */ }
        await new Promise((r) => setTimeout(r, 2000))
      }
      return false
    }))
    console.log(`[mirror] warmed ${got.filter(Boolean).length} of ${files.length} files in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  },
})

export default defineConfig({
  plugins: [warmMirror()],
  server: { port: 3000, ...(process.env.NO_HMR ? { hmr: false } : {}) },   // NO_HMR=1: files saved by others do not reload a page under test
  define: { __NV_CDN__: JSON.stringify(process.env.NV_CDN ?? cdn) },
  worker: { format: 'es' },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
    // fonts travel inside the stylesheet: fewer late requests to the site's own host
    assetsInlineLimit: 24000,
    rollupOptions: { output: { manualChunks: { three: ['three'], peerjs: ['peerjs'] } } },
  },
  optimizeDeps: { exclude: ['three-mesh-bvh'] },
})
