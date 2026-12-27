import { and, eq, gte, isNotNull, lte, sql } from 'drizzle-orm'
import { db } from '@tengok/db'
import { events } from '@tengok/db/schema'

const VALID_DEVICES = new Set(['desktop', 'tablet', 'mobile'])

export function computeSessionSharePct(uniqueSessions, totalSessions) {
  if (!totalSessions || totalSessions <= 0) return 0
  return Math.round((uniqueSessions / totalSessions) * 1000) / 10
}

export function computeUsageTier(sessionSharePct) {
  if (sessionSharePct >= 25) return 'high'
  if (sessionSharePct >= 5) return 'medium'
  return 'low'
}

export async function menuUsageReport({ query, set }) {
  if (!db) {
    set.status = 503
    return { error: 'database_not_configured' }
  }

  const conditions = []

  if (query.device && VALID_DEVICES.has(query.device)) {
    conditions.push(eq(events.device, query.device))
  }
  if (query.from) {
    const fromDate = new Date(query.from)
    if (!Number.isNaN(fromDate.getTime())) {
      conditions.push(gte(events.createdAt, fromDate))
    }
  }
  if (query.to) {
    const toDate = new Date(query.to)
    if (!Number.isNaN(toDate.getTime())) {
      conditions.push(lte(events.createdAt, toDate))
    }
  }

  const baseWhere = conditions.length ? and(...conditions) : undefined

  const [sessionRow] = await db
    .select({
      totalSessions: sql`count(distinct ${events.sessionId})::int`,
    })
    .from(events)
    .where(baseWhere)

  const totalSessions = Number(sessionRow?.totalSessions ?? 0)

  const menuConditions = [...conditions, eq(events.type, 'click'), isNotNull(events.menuKey)]

  const rows = await db
    .select({
      menuKey: events.menuKey,
      totalClicks: sql`count(*)::int`,
      uniqueSessions: sql`count(distinct ${events.sessionId})::int`,
      pagesCount: sql`count(distinct ${events.pageId})::int`,
      lastClickedAt: sql`max(${events.createdAt})`,
    })
    .from(events)
    .where(and(...menuConditions))
    .groupBy(events.menuKey)
    .orderBy(sql`count(distinct ${events.sessionId}) desc`, sql`count(*) desc`)

  const items = rows.map((row) => {
    const uniqueSessions = Number(row.uniqueSessions ?? 0)
    const sessionSharePct = computeSessionSharePct(uniqueSessions, totalSessions)
    return {
      menuKey: row.menuKey,
      totalClicks: Number(row.totalClicks ?? 0),
      uniqueSessions,
      sessionSharePct,
      pagesCount: Number(row.pagesCount ?? 0),
      lastClickedAt: row.lastClickedAt,
      usageTier: computeUsageTier(sessionSharePct),
    }
  })

  return {
    totalSessions,
    totalMenus: items.length,
    lowUsageCount: items.filter((i) => i.usageTier === 'low').length,
    items,
  }
}
