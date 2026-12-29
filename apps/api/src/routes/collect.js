import { and, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { events, projects, trackedPages } from '@tengok/db/schema'

const eventSchema = z.object({
  type: z.enum(['click', 'scroll', 'mousemove']),
  path: z.string().min(1).max(2048),
  sessionId: z.uuid(),
  device: z.enum(['desktop', 'tablet', 'mobile']).catch('desktop'),
  origin: z.string().max(2048).nullish(),
  platform: z.string().max(32).nullish(),
  appVersion: z.string().max(64).nullish(),
  screenName: z.string().max(2048).nullish(),
  screenW: z.number().int().positive().max(10000).nullish(),
  screenH: z.number().int().positive().max(10000).nullish(),
  locale: z.string().max(35).nullish(),
  elementKey: z.string().max(120).nullish(),
  visitorId: z.uuid().nullish(),
  referrerHost: z.string().max(253).nullish(),
  utmSource: z.string().max(100).nullish(),
  utmMedium: z.string().max(100).nullish(),
  utmCampaign: z.string().max(100).nullish(),
  viewportW: z.number().int().positive().max(10000),
  viewportH: z.number().int().positive().max(10000),
  x: z.number().int().min(0).max(10000).nullish(),
  y: z.number().int().min(0).max(10000).nullish(),
  pageX: z.number().int().min(0).max(100000).nullish(),
  pageY: z.number().int().min(0).max(100000).nullish(),
  documentW: z.number().int().positive().max(100000).nullish(),
  documentH: z.number().int().positive().max(200000).nullish(),
  scrollDepth: z.number().int().min(0).max(100).nullish(),
  selector: z.string().max(500).nullish(),
  menuKey: z.string().max(80).nullish(),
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

export function detectBrowser(ua = '') {
  const s = String(ua).toLowerCase()
  if (!s) return null
  if (s.includes('edg/') || s.includes('edge/')) return 'edge'
  if (s.includes('opr/') || s.includes('opera')) return 'opera'
  if (s.includes('fxios') || s.includes('firefox')) return 'firefox'
  if (s.includes('crios') || s.includes('chrome') || s.includes('chromium')) return 'chrome'
  if (s.includes('safari')) return 'safari'
  return 'other'
}

function cleanText(value, max) {
  if (typeof value !== 'string') return null
  const cleaned = value.trim().slice(0, max)
  return cleaned || null
}

/**
 * Classify each (visitor, session) in a batch as new/returning.
 * A session is returning when the same visitor already had a different
 * session before it (in the DB or earlier in this batch).
 * `existing` is Map<visitorId, Map<sessionId, Date>> of first-seen times.
 * Returns Map<`${visitorId}:${sessionId}`, 'new'|'returning'>.
 */
export function classifyVisitorSessions(sessions, existing) {
  const result = new Map()
  const byVisitor = new Map()
  for (const s of sessions) {
    if (!s.visitorId) continue
    const list = byVisitor.get(s.visitorId) ?? []
    list.push(s)
    byVisitor.set(s.visitorId, list)
  }

  for (const [visitorId, list] of byVisitor) {
    const prior = existing.get(visitorId) ?? new Map()
    const sorted = [...list].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime() || a.sessionId.localeCompare(b.sessionId),
    )
    const processed = []
    for (const session of sorted) {
      const hasPrior =
        [...prior.entries()].some(
          ([sid, firstSeen]) => sid !== session.sessionId && firstSeen < session.startedAt,
        ) || processed.some((p) => p.sessionId !== session.sessionId)
      result.set(
        `${visitorId}:${session.sessionId}`,
        hasPrior ? 'returning' : 'new',
      )
      processed.push(session)
    }
  }
  return result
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
    const origin =
      valid.find((e) => e.path === path && typeof e.origin === 'string' && e.origin)?.origin ??
      null
    const [page] = await db
      .insert(trackedPages)
      .values({ projectId: project.id, path, origin })
      .onConflictDoUpdate({
        target: [trackedPages.projectId, trackedPages.path],
        set: {
          lastSeen: new Date(),
          ...(origin ? { origin } : {}),
        },
      })
      .returning({ id: trackedPages.id })
    pageIds.set(path, page.id)
  }

  const browser = detectBrowser(request.headers.get('user-agent') ?? '')
  const records = valid.map((e) => ({
    projectId: project.id,
    pageId: pageIds.get(e.path),
    sessionId: e.sessionId,
    visitorId: e.visitorId ?? null,
    platform: cleanText(e.platform, 32)?.toLowerCase() ?? 'web',
    appVersion: cleanText(e.appVersion, 64),
    screenName: cleanText(e.screenName, 2048),
    screenW: e.screenW ?? null,
    screenH: e.screenH ?? null,
    locale: cleanText(e.locale, 35),
    elementKey: cleanText(e.elementKey, 120),
    visitorType: 'unknown',
    referrerHost: cleanText(e.referrerHost, 253)?.toLowerCase() ?? null,
    utmSource: cleanText(e.utmSource, 100)?.toLowerCase() ?? null,
    utmMedium: cleanText(e.utmMedium, 100)?.toLowerCase() ?? null,
    utmCampaign: cleanText(e.utmCampaign, 100),
    browser,
    type: e.type,
    x: e.x ?? null,
    y: e.y ?? null,
    pageX: e.pageX ?? null,
    pageY: e.pageY ?? null,
    documentW: e.documentW ?? null,
    documentH: e.documentH ?? null,
    scrollDepth: e.scrollDepth ?? null,
    viewportW: e.viewportW,
    viewportH: e.viewportH,
    device: e.device,
    selector: e.selector ?? null,
    menuKey: cleanText(e.menuKey, 80),
    createdAt: safeDate(e.ts),
  }))

  // Classify visitor sessions (new vs returning) before inserting.
  const sessionStarts = new Map()
  for (const r of records) {
    if (!r.visitorId) continue
    const key = `${r.visitorId}:${r.sessionId}`
    const existing = sessionStarts.get(key)
    if (!existing || r.createdAt < existing.startedAt) {
      sessionStarts.set(key, {
        visitorId: r.visitorId,
        sessionId: r.sessionId,
        startedAt: r.createdAt,
      })
    }
  }

  if (sessionStarts.size) {
    const visitorIds = [...new Set(records.map((r) => r.visitorId).filter(Boolean))]
    const existingRows = await db
      .select({
        visitorId: events.visitorId,
        sessionId: events.sessionId,
        firstSeenAt: sql`min(${events.createdAt})`,
      })
      .from(events)
      .where(and(eq(events.projectId, project.id), inArray(events.visitorId, visitorIds)))
      .groupBy(events.visitorId, events.sessionId)

    const existing = new Map()
    for (const row of existingRows) {
      const bySession = existing.get(row.visitorId) ?? new Map()
      bySession.set(row.sessionId, new Date(row.firstSeenAt))
      existing.set(row.visitorId, bySession)
    }

    const classification = classifyVisitorSessions([...sessionStarts.values()], existing)
    for (const r of records) {
      if (!r.visitorId) continue
      r.visitorType = classification.get(`${r.visitorId}:${r.sessionId}`) ?? 'unknown'
    }
  }

  await db.insert(events).values(records)

  return { accepted: valid.length, rejected }
}
