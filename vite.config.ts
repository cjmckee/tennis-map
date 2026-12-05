import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`          → GitHub Pages at /tennis-map/
// `npm run build:artifact` → one self-contained HTML file (claude.ai artifact preview)
export default defineConfig(({ mode }) =>
  mode === 'artifact'
    ? { base: './', plugins: [react(), viteSingleFile()], build: { outDir: 'dist-artifact' } }
    : { base: '/tennis-map/', plugins: [react()] },
)
