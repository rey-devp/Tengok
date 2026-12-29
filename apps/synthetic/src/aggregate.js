import { inArray } from 'drizzle-orm'
import {
  events,
  heatmapCells,
  pageDailySummaries,
  sessionSummaries,
} from '@tengok/db/schema'
import { layoutClassOf } from '@tengok/db/layout'

export const HEATMAP_GRID = 100
export const AGGREGATION_BUCKET_HOURS = 24

export function bucketStart(date) {
  const d = new Date(date)
  d.setMinutes(0, 0, 0)
  d.setHours(Math.floor(d.getHours() / AGGREGATION_BUCKET_HOURS) * AGGREGATION_BUCKET_HOURS)
  return d
}

export function cellOf(event) {
  const hasDocument =
    event.pageX != null &&
    event.pageY != null &&
    event.documentW > 0 &&
    event.documentH > 0 &&
    Number.isFinite(event.pageX) &&
    Number.isFinite(event.pageY)
  if (!hasDocument) return null
  return {
    x: Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((event.pageX / event.documentW) * HEATMAP_GRID))),
    y: Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((event.pageY / event.documentH) * HEATMAP_GRID))),
  }
}

export function modeOf(eventType) {
  return eventType === 'mousemove' ? 'move' : eventType
}

/**
 * Rebuild aggregate tables from raw events for the given projects.
 * Idempotent: existing rows for those projects are replaced.
 */
export async function rebuildAggregates(db, projectIds) {
  if (!projectIds?.length) return { projects: 0 }
  const rows = await db
    .select({
      id: events.id,
      projectId: events.projectId,
      pageId: events.pageId,
      sessionId: events.sessionId,
      visitorId: events.visitorId,
      type: events.type,
      pageX: events.pageX,
      pageY: events.pageY,
      documentW: events.documentW,
      documentH: events.documentH,
      scrollDepth: events.scrollDepth,
      viewportW: events.viewportW,
      device: events.device,
      platform: events.platform,
      browser: events.browser,
      createdAt: events.createdAt,
    })
    .from(events)
    .where(inArray(events.projectId, projectIds))
    .orderBy(events.createdAt)

  // Clear previous aggregates for these projects.
  await db.delete(heatmapCells).where(inArray(heatmapCells.projectId, projectIds))
  await db.delete(sessionSummaries).where(inArray(sessionSummaries.projectId, projectIds))
  await db.delete(pageDailySummaries).where(inArray(pageDailySummaries.projectId, projectIds))

  const cellMap = new Map()
  const sessionMap = new Map()
  const dailyMap = new Map()

  for (const e of rows) {
    const createdAt = new Date(e.createdAt)
    const layoutClass = layoutClassOf(e.viewportW) ?? 'unknown'
    const platform = (e.platform ?? 'web').toLowerCase()
    const mode = modeOf(e.type)

    // Heatmap cells (click/move from document coordinates; scroll as a band).
    if (mode === 'scroll') {
      if (e.scrollDepth != null && Number.isFinite(e.scrollDepth)) {
        const y = Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((e.scrollDepth / 100) * HEATMAP_GRID)))
        const bucket = bucketStart(createdAt)
        for (let cx = 10; cx < 90; cx += 20) {
          const key = `${e.projectId}|${e.pageId}|scroll|${layoutClass}|${platform}|${cx}|${y}|${bucket.toISOString()}`
          const cell = cellMap.get(key) ?? {
            projectId: e.projectId,
            pageId: e.pageId,
            mode,
            layoutClass,
            platform,
            cellX: cx,
            cellY: y,
            bucketStart: bucket,
            eventCount: 0,
          }
          cell.eventCount += 1
          cellMap.set(key, cell)
        }
      }
    } else {
      const cellPos = cellOf(e)
      if (cellPos) {
        const bucket = bucketStart(createdAt)
        const key = `${e.projectId}|${e.pageId}|${mode}|${layoutClass}|${platform}|${cellPos.x}|${cellPos.y}|${bucket.toISOString()}`
        const cell = cellMap.get(key) ?? {
          projectId: e.projectId,
          pageId: e.pageId,
          mode,
          layoutClass,
          platform,
          cellX: cellPos.x,
          cellY: cellPos.y,
          bucketStart: bucket,
          eventCount: 0,
        }
        cell.eventCount += 1
        cellMap.set(key, cell)
      }
    }

    // Session summaries.
    const sKey = `${e.projectId}|${e.sessionId}`
    const session = sessionMap.get(sKey) ?? {
      projectId: e.projectId,
      sessionId: e.sessionId,
      visitorId: e.visitorId ?? null,
      firstSeenAt: createdAt,
      lastSeenAt: createdAt,
      pages: new Set(),
      clicks: 0,
      scrolls: 0,
      moves: 0,
      maxScrollDepth: 0,
      platform: e.platform ?? 'web',
      device: e.device ?? 'desktop',
      browser: e.browser ?? null,
      layouts: new Map(),
    }
    session.pages.add(e.pageId)
    if (createdAt < session.firstSeenAt) session.firstSeenAt = createdAt
    if (createdAt > session.lastSeenAt) session.lastSeenAt = createdAt
    if (e.type === 'click') session.clicks += 1
    if (e.type === 'scroll') {
      session.scrolls += 1
      if (e.scrollDepth != null) session.maxScrollDepth = Math.max(session.maxScrollDepth, e.scrollDepth)
    }
    if (e.type === 'mousemove') session.moves += 1
    session.layouts.set(layoutClass, (session.layouts.get(layoutClass) ?? 0) + 1)
    sessionMap.set(sKey, session)

    // Daily page summaries.
    const day = new Date(createdAt)
    day.setHours(0, 0, 0, 0)
    const dKey = `${e.projectId}|${e.pageId}|${day.toISOString()}`
    const daily = dailyMap.get(dKey) ?? {
      projectId: e.projectId,
      pageId: e.pageId,
      day,
      sessions: new Set(),
      clicks: 0,
      scrollSum: 0,
      scrollCount: 0,
    }
    daily.sessions.add(e.sessionId)
    if (e.type === 'click') daily.clicks += 1
    if (e.type === 'scroll' && e.scrollDepth != null) {
      daily.scrollSum += e.scrollDepth
      daily.scrollCount += 1
    }
    dailyMap.set(dKey, daily)
  }

  const now = new Date()
  const cellRows = [...cellMap.values()]
  const sessionRows = [...sessionMap.values()].map((s) => {
    const primary = [...s.layouts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    return {
      projectId: s.projectId,
      sessionId: s.sessionId,
      visitorId: s.visitorId,
      firstSeenAt: s.firstSeenAt,
      lastSeenAt: s.lastSeenAt,
      pagesCount: s.pages.size,
      clicks: s.clicks,
      scrolls: s.scrolls,
      moves: s.moves,
      maxScrollDepth: s.maxScrollDepth,
      platform: s.platform,
      device: s.device,
      browser: s.browser,
      primaryLayoutClass: primary && primary !== 'unknown' ? primary : null,
      updatedAt: now,
    }
  })
  const dailyRows = [...dailyMap.values()].map((d) => ({
    projectId: d.projectId,
    pageId: d.pageId,
    day: d.day,
    sessions: d.sessions.size,
    clicks: d.clicks,
    scrollDepthAvg: d.scrollCount ? Math.round(d.scrollSum / d.scrollCount) : 0,
    updatedAt: now,
  }))

  for (let i = 0; i < cellRows.length; i += 500) {
    await db.insert(heatmapCells).values(cellRows.slice(i, i + 500))
  }
  for (let i = 0; i < sessionRows.length; i += 500) {
    await db.insert(sessionSummaries).values(sessionRows.slice(i, i + 500))
  }
  for (let i = 0; i < dailyRows.length; i += 500) {
    await db.insert(pageDailySummaries).values(dailyRows.slice(i, i + 500))
  }

  return { projects: projectIds.length, events: rows.length, cells: cellRows.length }
}
