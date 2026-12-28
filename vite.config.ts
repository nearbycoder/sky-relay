import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: { input: { home: resolve('index.html'), play: resolve('play/index.html') } },
  },
})
