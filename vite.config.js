import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Cache the renderer independently of the room controls and catalogue.
  build: {
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
})
