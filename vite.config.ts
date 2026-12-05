import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served from https://<user>.github.io/tennis-map/
export default defineConfig({
  base: '/tennis-map/',
  plugins: [react()],
})
