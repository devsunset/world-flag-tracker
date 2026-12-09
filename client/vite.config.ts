import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // MapLibre 6 loads its rendering worker from a separate ESM file.
    // Keep it out of Vite's dependency prebundle so the worker URL resolves.
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:4001',
    },
  }
})
