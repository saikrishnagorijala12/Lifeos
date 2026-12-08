import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The LifeOS server (npm start). Same PORT as server/index.ts.
const proxy = { '/api': `http://localhost:${process.env.PORT ?? 4310}` }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
})
