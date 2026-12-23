import { and, desc, eq, gte, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { projects, syntheticMonitors, syntheticRuns } from '@tengok/db/schema'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const monitorSchema = z.object({
  name: z.string().min(1).max(120),
  url: z.url(),
  intervalSec: z.number().int().min(60).max(86400).default(300),
  device: z.enum(['desktop', 'mobile']).default('desktop'),
  enabled: z.boolean().default(true),
})
const patchSchema = monitorSchema.partial()

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

export async function listMonitors({ set }) {
  if (!db) return noDb(set)

  const monitors = await db
    .select()
    .from(syntheticMonitors)
    .orderBy(desc(syntheticMonitors.createdAt))

  const ids = monitors.map((m) => m.id)
  const runs = ids.length
    ? await db
        .select({
          id: syntheticRuns.id,
          monitorId: syntheticRuns.monitorId,
          status: syntheticRuns.status,
          httpStatus: syntheticRuns.httpStatus,
          latencyMs: syntheticRuns.latencyMs,
          lcpMs: syntheticRuns.lcpMs,
          startedAt: syntheticRuns.startedAt,
        })
        .from(syntheticRuns)
        .where(inArray(syntheticRuns.monitorId, ids))
        .orderBy(desc(syntheticRuns.startedAt))
        .limit(400)
    : []

  const byMonitor = new Map()
  for (const run of runs) {
    const arr = byMonitor.get(run.monitorId) ?? []
    if (arr.length < 10) arr.push(run)
    byMonitor.set(run.monitorId, arr)
  }

  return {
    monitors: monitors.map((m) => {
      const recent = byMonitor.get(m.id) ?? []
      return {
        ...m,
        lastRun: recent[0] ?? null,
        spark: [...recent].reverse().map((r) => r.latencyMs ?? 0),
      }
    }),
  }
}

export async function createMonitor({ body, set }) {
  if (!db) return noDb(set)
  const parsed = monitorSchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_monitor', details: parsed.error.issues }
  }
  const [project] = await db.select({ id: projects.id }).from(projects).limit(1)
  if (!project) {
    set.status = 409
    return { error: 'no_project', hint: 'Run "bun run seed" first.' }
  }
  const [monitor] = await db
    .insert(syntheticMonitors)
    .values({ projectId: project.id, ...parsed.data })
    .returning()
  set.status = 201
  return { monitor }
}

export async function getMonitor({ params, query, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_monitor_id' }
  }

  const [monitor] = await db
    .select()
    .from(syntheticMonitors)
    .where(eq(syntheticMonitors.id, params.id))
    .limit(1)
  if (!monitor) {
    set.status = 404
    return { error: 'monitor_not_found' }
  }

  const filters = [eq(syntheticRuns.monitorId, monitor.id)]
  const hours = query.range === '24h' ? 24 : query.range === '7d' ? 24 * 7 : null
  if (hours) filters.push(gte(syntheticRuns.startedAt, new Date(Date.now() - hours * 3600_000)))

  const runs = await db
    .select()
    .from(syntheticRuns)
    .where(and(...filters))
    .orderBy(desc(syntheticRuns.startedAt))
    .limit(100)

  const latencies = runs
    .map((r) => r.latencyMs)
    .filter((v) => typeof v === 'number')
    .sort((a, b) => a - b)

  return {
    monitor,
    runs,
    stats: {
      totalRuns: runs.length,
      uptime: runs.length
        ? Math.round((runs.filter((r) => r.status !== 'down').length / runs.length) * 1000) / 10
        : null,
      avgLatency: latencies.length
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null,
      p95: latencies.length
        ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]
        : null,
    },
  }
}

export async function updateMonitor({ params, body, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_monitor_id' }
  }
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_monitor', details: parsed.error.issues }
  }
  const [monitor] = await db
    .update(syntheticMonitors)
    .set(parsed.data)
    .where(eq(syntheticMonitors.id, params.id))
    .returning()
  if (!monitor) {
    set.status = 404
    return { error: 'monitor_not_found' }
  }
  return { monitor }
}

export async function deleteMonitor({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_monitor_id' }
  }
  const [deleted] = await db
    .delete(syntheticMonitors)
    .where(eq(syntheticMonitors.id, params.id))
    .returning({ id: syntheticMonitors.id })
  if (!deleted) {
    set.status = 404
    return { error: 'monitor_not_found' }
  }
  return { deleted: true }
}

export async function runMonitorNow({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_monitor_id' }
  }
  const [monitor] = await db
    .update(syntheticMonitors)
    .set({ runRequested: true })
    .where(eq(syntheticMonitors.id, params.id))
    .returning({ id: syntheticMonitors.id })
  if (!monitor) {
    set.status = 404
    return { error: 'monitor_not_found' }
  }
  set.status = 202
  return { queued: true, hint: 'The synthetic worker picks this up on its next poll.' }
}
