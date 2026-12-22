import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Split the bundle so vendor code (React, Firebase, Stripe SDK helpers)
    // ships in its own chunk that's cached longer than app code.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-router')) return 'react';
          if (id.includes('node_modules/react-dom'))   return 'react';
          if (id.includes('node_modules/react/'))      return 'react';
          if (id.includes('node_modules/scheduler'))   return 'react';
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase';
        },
      },
    },
    // Vendor chunks are inherently large; raise the warning threshold so we
    // don't get noise on every build.
    chunkSizeWarningLimit: 700,
  },
})
