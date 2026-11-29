import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 8767,
    // NIET op 'true'/0.0.0.0 zetten: een Vite dev-server op alle interfaces
    // is vanaf het internet exploiteerbaar (CVE-2025-31125/32395/31486 ->
    // RCE). Alleen lokaal + via de Apache-proxy bereikbaar.
    host: '127.0.0.1',
    allowedHosts: [],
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
