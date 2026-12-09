import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // MapLibre 6 loads its rendering worker from a separate ESM file.
    // Keep it out of Vite's dependency prebundle so the worker URL resolves.
    exclude: ['maplibre-gl'],
  },
  // 개발 서버 프록시는 더 이상 사용하지 않습니다. 백엔드 API는
  // App.tsx의 API_BASE_URL로 직접 호출됩니다.
})
