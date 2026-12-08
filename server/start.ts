// Runs the server locally: npm start
import { server, STORAGE } from './index.ts'

const port = Number(process.env.PORT ?? 4310) // keep in step with vite.config.ts
server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is used by another app. Run with PORT=<free port> for both npm start and npm run dev.` : e)
  process.exit(1)
})
server.listen(port, () => console.log(`LifeOS on http://localhost:${port} (data in ${STORAGE})`))
