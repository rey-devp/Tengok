import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import * as schema from './schema.js'

const url = process.env.DATABASE_URL

// Null when DATABASE_URL is not configured (e.g. fresh clone without .env).
export const db = url ? drizzle({ client: new SQL(url), schema }) : null
