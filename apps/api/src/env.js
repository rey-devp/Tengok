import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Bun auto-loads .env from the current working directory only. In this
 * workspace scripts run from apps/api while the file may live at the repo
 * root - so walk up until an .env is found and parse it (never overriding
 * variables that are already set in the environment).
 */
function loadEnv() {
  let dir = process.cwd()
  for (let depth = 0; depth < 5; depth++) {
    const file = path.join(dir, '.env')
    if (existsSync(file)) {
      for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
        if (!match) continue
        const [, key, rawValue] = match
        if (process.env[key] !== undefined) continue
        process.env[key] = rawValue.trim().replace(/^(["'])(.*)\1$/, '$2')
      }
      return file
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

loadEnv()
