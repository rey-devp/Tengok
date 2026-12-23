import { and, asc, desc, eq, gte, sql } from 'drizzle-orm'
import { db } from '@tengok/db'
import { events, syntheticMonitors, syntheticRuns, trackedPages } from '@tengok/db/schema'

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
}

export async function overview({ set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }

  const dayAgo = new Date(Date.now() - 86_400_000)
  const weekAgo = new Date(Date.now() - 7 * 86_400_000)

  const monitors = await db
    .select()
    .from(syntheticMonitors)
    .orderBy(desc(syntheticMonitors.createdAt))

  const [runs24, lastRuns, sessionRows, topPages, recentRuns] = await Promise.all([
    db
      .select({
        monitorId: syntheticRuns.monitorId,
        status: syntheticRuns.status,
        latencyMs: syntheticRuns.latencyMs,
        lcpMs: syntheticRuns.lcpMs,
        startedAt: syntheticRuns.startedAt,
      })
      .from(syntheticRuns)
      .where(gte(syntheticRuns.startedAt, dayAgo))
      .orderBy(asc(syntheticRuns.startedAt)),
    db
      .select({
        monitorId: syntheticRuns.monitorId,
        status: syntheticRuns.status,
        latencyMs: syntheticRuns.latencyMs,
        startedAt: syntheticRuns.startedAt,
      })
      .from(syntheticRuns)
      .orderBy(desc(syntheticRuns.startedAt))
      .limit(50),
    db
      .select({ sessions: sql`count(distinct ${events.sessionId})`.mapWith(Number) })
      .from(events)
      .where(gte(events.createdAt, weekAgo)),
    db
      .select({
        id: trackedPages.id,
        path: trackedPages.path,
        events: sql`count(${events.id})`.mapWith(Number),
        clicks: sql`count(*) filter (where ${events.type} = 'click')`.mapWith(Number),
      })
      .from(trackedPages)
      .leftJoin(
        events,
        and(eq(events.pageId, trackedPages.id), gte(events.createdAt, weekAgo)),
      )
      .groupBy(trackedPages.id)
      .orderBy(desc(sql`count(*) filter (where ${events.type} = 'click')`))
      .limit(5),
    db
      .select({
        id: syntheticRuns.id,
        monitorName: syntheticMonitors.name,
        status: syntheticRuns.status,
        latencyMs: syntheticRuns.latencyMs,
        lcpMs: syntheticRuns.lcpMs,
        startedAt: syntheticRuns.startedAt,
      })
      .from(syntheticRuns)
      .innerJoin(syntheticMonitors, eq(syntheticRuns.monitorId, syntheticMonitors.id))
      .orderBy(desc(syntheticRuns.startedAt))
      .limit(5),
  ])

  const buckets = new Map()
  for (const run of runs24) {
    if (run.latencyMs == null) continue
    const hour = new Date(run.startedAt)
    hour.setMinutes(0, 0, 0)
    const key = hour.toISOString()
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(run.latencyMs)
  }
  const latency = [...buckets.entries()].map(([key, values]) => ({
    t: new Date(key).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
  }))

  const lcps = runs24.map((r) => r.lcpMs).filter((v) => v != null)
  const lastByMonitor = new Map()
  for (const run of lastRuns) {
    if (!lastByMonitor.has(run.monitorId)) lastByMonitor.set(run.monitorId, run)
  }

  return {
    stats: {
      activeMonitors: monitors.filter((m) => m.enabled).length,
      totalMonitors: monitors.length,
      uptime24h: runs24.length
        ? Math.round((runs24.filter((r) => r.status !== 'down').length / runs24.length) * 1000) / 10
        : null,
      avgLcpMs: lcps.length ? Math.round(lcps.reduce((a, b) => a + b, 0) / lcps.length) : null,
      sessions7d: sessionRows[0]?.sessions ?? 0,
    },
    latency,
    monitors: monitors.map((m) => ({
      id: m.id,
      name: m.name,
      url: m.url,
      enabled: m.enabled,
      status: !m.enabled ? 'paused' : (lastByMonitor.get(m.id)?.status ?? null),
    })),
    topPages,
    recentRuns,
  }
}
