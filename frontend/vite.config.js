import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 8767,
    host: true,
    proxy: {
      '/upload': {
        target: 'http://localhost:8766',
        changeOrigin: true
      },
      '/generate': {
        target: 'http://localhost:8766',
        changeOrigin: true
      },
      '/download': {
        target: 'http://localhost:8766',
        changeOrigin: true
      },
      '/health': {
        target: 'http://localhost:8766',
        changeOrigin: true
      },
      '/mosaics': {
        target: 'http://localhost:8766',
        changeOrigin: true
      }
    }
  }
})
