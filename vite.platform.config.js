import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
export default defineConfig({
  configFile: false,
  root,
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5180,
    strictPort: false,
    open: '/platform.html',
    proxy: {
      '/api': 'http://127.0.0.1:3080',
      '/uploads': 'http://127.0.0.1:3080',
    },
  },
  build: {
    outDir: 'dist-platform',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(root, 'platform.html'),
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/vue') || id.includes('node_modules/@vue') || id.includes('node_modules/vue-router')) {
            return 'vendor-vue'
          }
          if (id.includes('/store/spec-kb.js') || id.includes('\\store\\spec-kb.js')) return 'chunk-spec-kb'
          if (id.includes('/store/growth.js') || id.includes('\\store\\growth.js')) return 'chunk-growth'
          if (id.includes('/store/xhs-canvas.js') || id.includes('\\store\\xhs-canvas.js') || id.includes('/store/compare-canvas.js') || id.includes('\\store\\compare-canvas.js')) {
            return 'chunk-canvas'
          }
          if (id.includes('/store/export-csv.js') || id.includes('\\store\\export-csv.js')) return 'chunk-export'
          return undefined
        },
      },
    },
  },
})
