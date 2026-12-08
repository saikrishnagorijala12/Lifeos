/// <reference types="vite/client" />
// Entry for the Amplify compute bundle, built by `vite build --ssr` (see npm run build:amplify); never run directly.
// Amplify serves the built files itself; this answers /api/* and the page at "/".
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import html from '../dist/index.html?raw'

const PORT = 3000 // the port Amplify requires
// Amplify environment variables reach the bundle through this file, written during the build (amplify.yml).
// Not named .env: dotfiles may be left out of the deployed artifacts.
try { process.loadEnvFile(fileURLToPath(new URL('lifeos.env', import.meta.url))) } catch { /* not there: use the runtime's env */ }

if (process.env.LIFEOS_BUCKET) {
  const { server, setPage } = await import('./index.ts') // imported after the settings: index.ts reads them on import
  setPage(html)
  server.listen(PORT)
} else {
  // Answer with the reason rather than crash: a crashed server only shows a blank 500.
  const error = 'LIFEOS_BUCKET is not set. Add it in Amplify > Hosting > Environment variables, then redeploy.'
  console.error(error)
  createServer((_req, res) => res.writeHead(500, { 'content-type': 'application/json', 'x-lifeos': '1' }).end(JSON.stringify({ error }))).listen(PORT)
}
