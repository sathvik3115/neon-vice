import { defineConfig } from 'vite'

// On Vercel the heavy generated assets (world tiles, textures, cars) are also reachable through jsDelivr,
// pinned to the commit being built. The client tries that first and falls back to the site itself.
const { VERCEL_GIT_COMMIT_SHA: sha, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: repo } = process.env
const cdn = sha && owner && repo ? `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${sha}/public/` : ''

export default defineConfig({
  server: { port: 3000 },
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
