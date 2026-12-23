/**
 * Seed the default project used by the dashboard & demo site.
 *
 *   bun run seed
 */
import '../env.js'
import { db } from '@tengok/db'
import { projects } from '@tengok/db/schema'

if (!db) {
  console.error('DATABASE_URL is not set - copy .env.example to .env first.')
  process.exit(1)
}

const API_KEY = 'tk_live_a1b2c3d4e5f6'

const [project] = await db
  .insert(projects)
  .values({ name: 'Tengok Demo Site', apiKey: API_KEY })
  .onConflictDoNothing({ target: projects.apiKey })
  .returning()

if (project) {
  console.log(`Seeded project "${project.name}" with api key ${API_KEY}`)
} else {
  console.log(`Project with api key ${API_KEY} already exists - nothing to do.`)
}

process.exit(0)
