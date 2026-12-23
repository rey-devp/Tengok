import { and, desc, eq, gte, isNotNull, lte, sql } from 'drizzle-orm'
import { db } from '@tengok/db'
import { events, trackedPages } from '@tengok/db/schema'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const eventTypes = ['click', 'scroll', 'mousemove']
const devices = ['desktop', 'tablet', 'mobile']

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

function rangeFilters(from, to) {
  const filters = []
  if (from) {
    const d = new Date(from)
    if (!Number.isNaN(d.getTime())) filters.push(gte(events.createdAt, d))
  }
  if (to) {
    const d = new Date(to)
    if (!Number.isNaN(d.getTime())) filters.push(lte(events.createdAt, d))
  }
  return filters
}

export async function listPages({ set }) {
  if (!db) return noDb(set)

  const rows = await db
    .select({
      id: trackedPages.id,
      path: trackedPages.path,
      firstSeen: trackedPages.firstSeen,
      lastSeen: trackedPages.lastSeen,
      events: sql`count(${events.id})`.mapWith(Number),
      sessions: sql`count(distinct ${events.sessionId})`.mapWith(Number),
    })
    .from(trackedPages)
    .leftJoin(events, eq(events.pageId, trackedPages.id))
    .groupBy(trackedPages.id)
    .orderBy(desc(trackedPages.lastSeen))

  return { pages: rows }
}

export async function pageEvents({ params, query, set }) {
  if (!db) return noDb(set)

  const { id } = params
  if (!uuidRe.test(id)) {
    set.status = 400
    return { error: 'invalid_page_id' }
  }

  const [page] = await db
    .select({ id: trackedPages.id, path: trackedPages.path })
    .from(trackedPages)
    .where(eq(trackedPages.id, id))
    .limit(1)

  if (!page) {
    set.status = 404
    return { error: 'page_not_found' }
  }

  const type = eventTypes.includes(query.type) ? query.type : 'click'
  const device = devices.includes(query.device) ? query.device : null
  const limit = Math.min(Math.max(Number(query.limit) || 2000, 1), 5000)

  const filters = [eq(events.pageId, id), ...rangeFilters(query.from, query.to)]
  if (device) filters.push(eq(events.device, device))

  const rows = await db
    .select({
      x: events.x,
      y: events.y,
      scrollDepth: events.scrollDepth,
      viewportW: events.viewportW,
      viewportH: events.viewportH,
      device: events.device,
      selector: events.selector,
      sessionId: events.sessionId,
      createdAt: events.createdAt,
    })
    .from(events)
    .where(and(...filters, eq(events.type, type)))
    .orderBy(desc(events.createdAt))
    .limit(limit)

  const [summary] = await db
    .select({
      total: sql`count(*)`.mapWith(Number),
      sessions: sql`count(distinct ${events.sessionId})`.mapWith(Number),
      clicks: sql`count(*) filter (where ${events.type} = 'click')`.mapWith(Number),
      avgScrollDepth: sql`coalesce(round(avg(${events.scrollDepth}) filter (where ${events.type} = 'scroll')), 0)`.mapWith(
        Number,
      ),
    })
    .from(events)
    .where(and(...filters))

  const topElements = await db
    .select({
      selector: events.selector,
      count: sql`count(*)`.mapWith(Number),
    })
    .from(events)
    .where(and(...filters, eq(events.type, 'click'), isNotNull(events.selector)))
    .groupBy(events.selector)
    .orderBy(desc(sql`count(*)`))
    .limit(5)

  return {
    page,
    events: rows,
    summary,
    topElements,
    meta: {
      type,
      device,
      limit,
      truncated: rows.length === limit,
    },
  }
}
