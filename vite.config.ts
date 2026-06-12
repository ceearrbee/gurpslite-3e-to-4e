import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// On GitHub Pages the app is served from /<repo>/, so production builds use that
// base path. The pdf.js worker and Paged.js polyfill resolve through BASE_URL,
// so they follow this automatically. Dev stays at '/'.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/gurpslite-3e-to-4e/' : '/',
  plugins: [react()],
}))
