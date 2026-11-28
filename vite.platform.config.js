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
  },
  build: {
    outDir: 'dist-platform',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(root, 'platform.html'),
    },
  },
})
