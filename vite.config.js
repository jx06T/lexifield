import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pwa } from './scripts/pwa.js'

export default defineConfig(({ command }) => {
  const { PWA_HTTPS_CERT, PWA_HTTPS_KEY } = process.env
  let https
  if (command === 'serve' && (PWA_HTTPS_CERT || PWA_HTTPS_KEY)) {
    if (!PWA_HTTPS_CERT || !PWA_HTTPS_KEY) {
      throw new Error('Set both PWA_HTTPS_CERT and PWA_HTTPS_KEY to enable HTTPS.')
    }
    https = {
      cert: readFileSync(PWA_HTTPS_CERT),
      key: readFileSync(PWA_HTTPS_KEY),
    }
  }
  return {
    plugins: [react(), tailwindcss(), pwa()],
    server: { host: '0.0.0.0', port: 5174, strictPort: true, https },
    preview: { host: '0.0.0.0', https },
  }
})
