import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { and, asc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { projects, replayChunks, replaySessions } from '@tengok/db/schema'
import { parsePayload } from './collect.js'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REPLAYS_DIR = path.join(import.meta.dir, '../../../data/replays')
const MAX_CHUNK_BYTES = 2_000_000
const MAX_SESSION_BYTES = 25_000_000
const MAX_SESSION_MS = 10 * 60_000

const chunkSchema = z.object({
  sessionId: z.uuid(),
  visitorId: z.uuid().nullish(),
  path: z.string().min(1).max(2048),
  seq: z.number().int().min(0).max(100000),
  recordedAt: z.number().int().positive().optional(),
  viewportW: z.number().int().positive().max(10000).optional(),
  viewportH: z.number().int().positive().max(10000).optional(),
  events: z
    .array(
      z.object({
        type: z.number(),
        timestamp: z.number().optional(),
        // Some rrweb event types carry no `data` payload.
        data: z.unknown().optional(),
      }),
    )
    .min(1)
    .max(5000),
})

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

const buckets = new Map()
function replayRateLimited(key, limit = 120, windowMs = 60_000) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

function safeDate(ms) {
  const now = Date.now()
  if (typeof ms !== 'number' || ms < now - MAX_SESSION_MS - 300_000 || ms > now + 300_000) {
    return new Date()
  }
  return new Date(ms)
}

export async function ingestReplayChunk({ request, query, body, set }) {
  if (!db) return noDb(set)
  const apiKey = request.headers.get('x-tengok-key') ?? query.key
  if (!apiKey) {
    set.status = 401
    return { error: 'missing_api_key' }
  }
  if (replayRateLimited(apiKey)) {
    set.status = 429
    return { error: 'rate_limited' }
  }

  const payload = parsePayload(body)
  const parsed = chunkSchema.safeParse(payload)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_chunk', details: parsed.error.issues }
  }
  const chunk = parsed.data

  const rawBytes = Buffer.byteLength(JSON.stringify(chunk.events), 'utf8')
  if (rawBytes > MAX_CHUNK_BYTES) {
    set.status = 413
    return { error: 'chunk_too_large' }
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

  const recordedAt = safeDate(chunk.recordedAt)
  const [session] = await db
    .insert(replaySessions)
    .values({
      projectId: project.id,
      sessionId: chunk.sessionId,
      visitorId: chunk.visitorId ?? null,
      startPath: chunk.path,
      startedAt: recordedAt,
      lastChunkAt: recordedAt,
    })
    .onConflictDoUpdate({
      target: [replaySessions.projectId, replaySessions.sessionId],
      set: {
        lastChunkAt: recordedAt,
        ...(chunk.visitorId ? { visitorId: chunk.visitorId } : {}),
      },
    })
    .returning()

  const tooLong = recordedAt.getTime() - new Date(session.startedAt).getTime() > MAX_SESSION_MS
  if (session.totalBytes >= MAX_SESSION_BYTES || tooLong) {
    await db
      .update(replaySessions)
      .set({ truncated: true })
      .where(eq(replaySessions.id, session.id))
    return { accepted: false, truncated: true }
  }

  const compressed = gzipSync(Buffer.from(JSON.stringify(chunk.events)))
  const relativePath = `${chunk.sessionId}/${chunk.seq}.json.gz`
  mkdirSync(path.join(REPLAYS_DIR, chunk.sessionId), { recursive: true })
  await Bun.write(path.join(REPLAYS_DIR, relativePath), compressed)

  const [inserted] = await db
    .insert(replayChunks)
    .values({
      replaySessionId: session.id,
      seq: chunk.seq,
      storagePath: relativePath,
      byteSize: compressed.length,
      eventCount: chunk.events.length,
    })
    .onConflictDoNothing()
    .returning({ id: replayChunks.id })

  if (!inserted) {
    return { accepted: true, duplicate: true }
  }

  await db
    .update(replaySessions)
    .set({
      totalBytes: sql`${replaySessions.totalBytes} + ${compressed.length}`,
      chunkCount: sql`${replaySessions.chunkCount} + 1`,
      lastChunkAt: recordedAt,
    })
    .where(eq(replaySessions.id, session.id))

  return { accepted: true, seq: chunk.seq }
}

export async function getSessionReplay({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.sessionId)) {
    set.status = 400
    return { error: 'invalid_session_id' }
  }

  const [project] = await db.select({ id: projects.id }).from(projects).limit(1)
  const conditions = [eq(replaySessions.sessionId, params.sessionId)]
  if (project) conditions.push(eq(replaySessions.projectId, project.id))

  const [session] = await db
    .select()
    .from(replaySessions)
    .where(and(...conditions))
    .limit(1)
  if (!session) {
    set.status = 404
    return { error: 'replay_not_found' }
  }

  const chunks = await db
    .select({
      id: replayChunks.id,
      seq: replayChunks.seq,
      byteSize: replayChunks.byteSize,
      eventCount: replayChunks.eventCount,
      createdAt: replayChunks.createdAt,
      storagePath: replayChunks.storagePath,
    })
    .from(replayChunks)
    .where(eq(replayChunks.replaySessionId, session.id))
    .orderBy(asc(replayChunks.seq))

  const events = []
  let missingChunks = 0
  for (const chunk of chunks) {
    const file = path.join(REPLAYS_DIR, path.basename(path.dirname(chunk.storagePath)), path.basename(chunk.storagePath))
    if (!existsSync(file)) {
      missingChunks += 1
      continue
    }
    try {
      const parsed = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
      if (Array.isArray(parsed)) events.push(...parsed)
    } catch {
      missingChunks += 1
    }
  }

  return {
    session: {
      id: session.id,
      sessionId: session.sessionId,
      visitorId: session.visitorId,
      startPath: session.startPath,
      startedAt: session.startedAt,
      lastChunkAt: session.lastChunkAt,
      totalBytes: session.totalBytes,
      chunkCount: session.chunkCount,
      truncated: session.truncated,
    },
    chunks: chunks.map(({ storagePath, ...rest }) => rest),
    events,
    meta: { missingChunks },
  }
}
