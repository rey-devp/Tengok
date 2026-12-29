import { randomUUID } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import { db } from '@tengok/db'
import { events, projects, replaySessions, screenshots } from '@tengok/db/schema'

const REPLAYS_DIR = path.join(import.meta.dir, '../../../data/replays')

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

async function firstProject() {
  const [project] = await db.select().from(projects).limit(1)
  return project ?? null
}

export async function getProject({ set }) {
  if (!db) return noDb(set)
  const project = await firstProject()
  if (!project) {
    set.status = 404
    return { error: 'no_project', hint: 'Run "bun run seed" first.' }
  }
  return { project }
}

export async function updateProject({ body, set }) {
  if (!db) return noDb(set)
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : ''
  if (!name) {
    set.status = 422
    return { error: 'invalid_name' }
  }
  const project = await firstProject()
  if (!project) {
    set.status = 404
    return { error: 'no_project' }
  }
  const [updated] = await db
    .update(projects)
    .set({ name })
    .where(eq(projects.id, project.id))
    .returning()
  return { project: updated }
}

export async function rotateKey({ set }) {
  if (!db) return noDb(set)
  const project = await firstProject()
  if (!project) {
    set.status = 404
    return { error: 'no_project' }
  }
  const apiKey = `tk_live_${randomUUID().replaceAll('-', '').slice(0, 16)}`
  const [updated] = await db
    .update(projects)
    .set({ apiKey })
    .where(eq(projects.id, project.id))
    .returning()
  return { project: updated }
}

export async function updateScreenshotRetention({ body, set }) {
  if (!db) return noDb(set)
  const days = Number(body?.days)
  if (![7, 30].includes(days)) {
    set.status = 422
    return { error: 'invalid_retention_days', hint: 'Use 7 or 30.' }
  }
  const project = await firstProject()
  if (!project) {
    set.status = 404
    return { error: 'no_project' }
  }
  const [updated] = await db
    .update(projects)
    .set({ screenshotRetentionDays: days })
    .where(eq(projects.id, project.id))
    .returning()
  return { project: updated }
}

const SCREENSHOTS_DIR = path.join(import.meta.dir, '../../../data/screenshots')

export async function deleteAllEvents({ set }) {
  if (!db) return noDb(set)
  await db.delete(events)
  await db.delete(replaySessions)
  await db.delete(screenshots)
  try {
    if (existsSync(REPLAYS_DIR)) rmSync(REPLAYS_DIR, { recursive: true, force: true })
    if (existsSync(SCREENSHOTS_DIR)) rmSync(SCREENSHOTS_DIR, { recursive: true, force: true })
  } catch {
    /* files may already be gone */
  }
  return { deleted: true }
}
