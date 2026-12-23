import './env.js'
import { app } from './app.js'

app.listen(process.env.API_PORT ?? 3001)

console.log(`Tengok API running at http://localhost:${app.server.port}`)
