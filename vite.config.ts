import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// The engine lives in public/ so Vite does not fingerprint it automatically.
const engineVersion = createHash('sha256')
  .update(readFileSync('public/relay.wasm'))
  .digest('hex')
  .slice(0, 12)

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  define: { 'import.meta.env.RELAY_ENGINE': JSON.stringify(engineVersion) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: { input: { home: resolve('index.html'), play: resolve('play/index.html') } },
  },
})
