import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { events, projects, trackedPages } from '@tengok/db/schema'

const eventSchema = z.object({
  type: z.enum(['click', 'scroll', 'mousemove']),
  path: z.string().min(1).max(2048),
  sessionId: z.uuid(),
  device: z.enum(['desktop', 'tablet', 'mobile']).catch('desktop'),
  viewportW: z.number().int().positive().max(10000),
  viewportH: z.number().int().positive().max(10000),
  x: z.number().int().min(0).max(10000).nullish(),
  y: z.number().int().min(0).max(10000).nullish(),
  scrollDepth: z.number().int().min(0).max(100).nullish(),
  selector: z.string().max(500).nullish(),
  ts: z.number().int().positive().optional(),
})

const payloadSchema = z.object({
  events: z.array(z.unknown()).min(1).max(200),
})

// sendBeacon sends the JSON as text/plain; Elysia then hands us a raw string.
export function parsePayload(body) {
  if (typeof body !== 'string') return body
  try {
    return JSON.parse(body)
  } catch {
    return null
  }
}

// Simple in-memory sliding window rate limit per API key.
const buckets = new Map()
function rateLimited(key, limit = 60, windowMs = 60_000) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

function safeDate(ts) {
  const now = Date.now()
  if (typeof ts !== 'number') return new Date()
  if (ts < now - 24 * 3600_000 || ts > now + 300_000) return new Date()
  return new Date(ts)
}

export async function collectHandler({ request, query, body, set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }

  const apiKey = request.headers.get('x-tengok-key') ?? query.key
  if (!apiKey) {
    set.status = 401
    return { error: 'missing_api_key' }
  }

  if (rateLimited(apiKey)) {
    set.status = 429
    return { error: 'rate_limited' }
  }

  const parsed = payloadSchema.safeParse(parsePayload(body))
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_payload', details: parsed.error.issues }
  }

  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.apiKey, apiKey))
    .limit(1)

  if (!project) {
    set.status = 401
    return { error: 'invalid_api_key' }
  }

  const valid = []
  let rejected = 0
  for (const raw of parsed.data.events) {
    const result = eventSchema.safeParse(raw)
    if (result.success) valid.push(result.data)
    else rejected += 1
  }

  if (!valid.length) {
    set.status = 422
    return { accepted: 0, rejected }
  }

  // Upsert each distinct page once, then map path -> page id.
  const paths = [...new Set(valid.map((e) => e.path))]
  const pageIds = new Map()
  for (const path of paths) {
    const [page] = await db
      .insert(trackedPages)
      .values({ projectId: project.id, path })
      .onConflictDoUpdate({
        target: [trackedPages.projectId, trackedPages.path],
        set: { lastSeen: new Date() },
      })
      .returning({ id: trackedPages.id })
    pageIds.set(path, page.id)
  }

  await db.insert(events).values(
    valid.map((e) => ({
      projectId: project.id,
      pageId: pageIds.get(e.path),
      sessionId: e.sessionId,
      type: e.type,
      x: e.x ?? null,
      y: e.y ?? null,
      scrollDepth: e.scrollDepth ?? null,
      viewportW: e.viewportW,
      viewportH: e.viewportH,
      device: e.device,
      selector: e.selector ?? null,
      createdAt: safeDate(e.ts),
    })),
  )

  return { accepted: valid.length, rejected }
}
