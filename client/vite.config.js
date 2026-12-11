import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const apiTarget = mode === 'test'
    ? 'http://127.0.0.1:4001'
    : 'http://127.0.0.1:4000'
  const apiProxy = {
    '/api': {
      target: apiTarget,
      changeOrigin: true,
    },
  }

  return {
    plugins: [react()],
    server: {
      host: 'localhost',
      port: 3001,
      strictPort: true,
      proxy: apiProxy,
    },
    preview: {
      host: 'localhost',
      port: 3001,
      strictPort: true,
      proxy: apiProxy,
    },
  }
})
