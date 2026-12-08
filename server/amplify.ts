/// <reference types="vite/client" />
// Entry for the Amplify compute bundle, built by `vite build --ssr` (see npm run build:amplify); never run directly.
// Amplify serves the built files itself; this answers /api/* and the page at "/".
import { fileURLToPath } from 'node:url'
import html from '../dist/index.html?raw'

// Amplify environment variables reach the bundle as a .env file written during the build (amplify.yml).
try { process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url))) } catch { /* not there: use the runtime's env */ }
if (!process.env.LIFEOS_BUCKET) throw new Error('Set LIFEOS_BUCKET in the Amplify environment variables, then redeploy.')

const { server, setPage } = await import('./index.ts') // imported after the .env: index.ts reads its settings on import
setPage(html)
server.listen(3000) // the port Amplify requires
