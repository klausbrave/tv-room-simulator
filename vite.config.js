import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Three.js and the GLB decoder are required on the first frame.
  build: { chunkSizeWarningLimit: 800 },
})
