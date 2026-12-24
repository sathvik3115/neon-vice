import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    port: 3000,
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          peerjs: ['peerjs'],
        },
      },
    },
  },
  assetsInclude: ['**/*.glb', '**/*.obj', '**/*.png'],
  optimizeDeps: {
    exclude: ['three-mesh-bvh'],
  },
})
