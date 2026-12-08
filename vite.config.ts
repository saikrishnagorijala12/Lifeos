import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The LifeOS server (npm start). Same PORT as server/start.ts.
const proxy = { '/api': `http://localhost:${process.env.PORT ?? 4310}` }

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
  // `vite build --ssr server/amplify.ts` bundles the server for Amplify: dependencies included,
  // .mjs because the compute folder has no package.json saying "type": "module".
  ...(isSsrBuild && {
    ssr: { noExternal: true },
    build: {
      outDir: '.amplify-hosting/compute/default',
      copyPublicDir: false,
      rolldownOptions: { output: { entryFileNames: 'index.mjs', chunkFileNames: '[name]-[hash].mjs' } },
    },
  }),
}))
