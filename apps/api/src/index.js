import './env.js'
import { app } from './app.js'

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001)

app.listen(port)

console.log(`Tengok API running at http://localhost:${app.server.port}`)
