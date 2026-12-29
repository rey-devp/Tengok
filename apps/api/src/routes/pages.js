import { and, asc, desc, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm'
import { db } from '@tengok/db'
import {
  events,
  heatmapCells,
  replaySessions,
  screenshotJobs,
  screenshots,
  syntheticMonitors,
  trackedPages,
} from '@tengok/db/schema'
import { LAYOUT_CLASSES, layoutClassOf, layoutRange } from '@tengok/db/layout'

export { layoutClassOf }

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const eventTypes = ['click', 'scroll', 'mousemove']
const devices = ['desktop', 'tablet', 'mobile']
const visitorTypes = ['new', 'returning', 'unknown']
const browsers = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'other']

function layoutFilter(query) {
  if (!LAYOUT_CLASSES.includes(query.layoutClass)) return { filters: [], meta: null }
  const [range] = layoutRange(query.layoutClass)
  const filters = []
  if (range.min != null) filters.push(gte(events.viewportW, range.min))
  if (range.max != null) filters.push(lte(events.viewportW, range.max))
  return { filters, meta: query.layoutClass }
}

function segmentFilters(query) {
  const filters = []
  const meta = {
    platform: null,
    visitorType: null,
    referrerHost: null,
    utmSource: null,
    utmCampaign: null,
    browser: null,
  }
  if (typeof query.platform === 'string' && query.platform) {
    meta.platform = query.platform.toLowerCase()
    filters.push(eq(events.platform, meta.platform))
  }
  if (visitorTypes.includes(query.visitorType)) {
    meta.visitorType = query.visitorType
    filters.push(eq(events.visitorType, query.visitorType))
  }
  if (typeof query.referrerHost === 'string' && query.referrerHost) {
    meta.referrerHost = query.referrerHost.toLowerCase()
    filters.push(eq(events.referrerHost, meta.referrerHost))
  }
  if (typeof query.utmSource === 'string' && query.utmSource) {
    meta.utmSource = query.utmSource.toLowerCase()
    filters.push(eq(events.utmSource, meta.utmSource))
  }
  if (typeof query.utmCampaign === 'string' && query.utmCampaign) {
    meta.utmCampaign = query.utmCampaign
    filters.push(eq(events.utmCampaign, query.utmCampaign))
  }
  if (browsers.includes(query.browser)) {
    meta.browser = query.browser
    filters.push(eq(events.browser, query.browser))
  }
  return { filters, meta }
}

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

function pathnameOf(url) {
  try {
    return new URL(url).pathname || '/'
  } catch {
    return '/'
  }
}

function deviceOfScreenshot(shot) {
  if (['desktop', 'tablet', 'mobile'].includes(shot.device)) return shot.device
  if (shot.viewportW < 640) return 'mobile'
  if (shot.viewportW < 1024) return 'tablet'
  return 'desktop'
}



/**
 * Pick the best screenshot candidate for a heatmap viewer.
 * Candidates are assumed to already belong to the requested page.
 */
function isLegacyShot(shot) {
  // Screenshots captured before R1 have no separate document dimensions;
  // their viewportW/H may actually hold the full-page image size.
  return shot.documentW == null && shot.documentH == null
}

function shotLayoutClass(shot) {
  if (isLegacyShot(shot)) return null
  return layoutClassOf(shot.viewportW)
}

export function pickScreenshot(candidates, { device = 'all', viewportW, layoutClass, asOf } = {}) {
  if (!candidates?.length) return null
  const requestedWidth = Number(viewportW)
  const hasWidth = Number.isFinite(requestedWidth) && requestedWidth > 0
  const requestedLayout = layoutClass && LAYOUT_CLASSES.includes(layoutClass) ? layoutClass : null

  // A specific device must match exactly: a desktop layout is not a valid
  // backdrop for mobile coordinates (and vice versa).
  let pool =
    device !== 'all' ? candidates.filter((shot) => deviceOfScreenshot(shot) === device) : candidates
  if (!pool.length) return null

  // Prefer the requested layout class; screenshot candidates whose layout
  // is unknown (legacy captures) rank below known matches.
  if (requestedLayout) {
    const exact = pool.filter((shot) => shotLayoutClass(shot) === requestedLayout)
    const known = pool.filter((shot) => shotLayoutClass(shot) !== null)
    if (exact.length) pool = exact
    else if (known.length) pool = known
  }

  // Prefer captures from on/before the requested moment (period compare);
  // fall back to the latest capture when none existed back then.
  const asOfDate = asOf ? new Date(asOf) : null
  if (asOfDate && !Number.isNaN(asOfDate.getTime())) {
    const before = pool.filter((shot) => new Date(shot.capturedAt) <= asOfDate)
    if (before.length) pool = before
  }

  return [...pool].sort((a, b) => {
    const classRank = (shot) => {
      const cls = shotLayoutClass(shot)
      if (requestedLayout) return cls === requestedLayout ? 0 : cls ? 1 : 2
      if (!cls) return 1
      return cls === 'desktop' ? 0 : cls === 'tablet' ? 1 : 2
    }
    const rankDiff = classRank(a) - classRank(b)
    if (rankDiff !== 0) return rankDiff

    const completeDiff = Number(b.captureComplete ?? false) - Number(a.captureComplete ?? false)
    if (completeDiff !== 0) return completeDiff

    if (hasWidth) {
      const widthDiff = Math.abs(a.viewportW - requestedWidth) - Math.abs(b.viewportW - requestedWidth)
      if (widthDiff !== 0) return widthDiff
    }

    return new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime()
  })[0]
}

export async function findPageScreenshot(pageId, { device = 'all', viewportW, layoutClass, asOf } = {}) {
  if (!db || !uuidRe.test(pageId)) return null

  const [page] = await db
    .select({ id: trackedPages.id, path: trackedPages.path })
    .from(trackedPages)
    .where(eq(trackedPages.id, pageId))
    .limit(1)
  if (!page) return null

  const candidates = await db
    .select({
      id: screenshots.id,
      pageId: screenshots.pageId,
      storagePath: screenshots.storagePath,
      viewportW: screenshots.viewportW,
      viewportH: screenshots.viewportH,
      documentW: screenshots.documentW,
      documentH: screenshots.documentH,
      captureComplete: screenshots.captureComplete,
      device: screenshots.device,
      capturedAt: screenshots.capturedAt,
      monitorUrl: syntheticMonitors.url,
    })
    .from(screenshots)
    .leftJoin(syntheticMonitors, eq(screenshots.monitorId, syntheticMonitors.id))
    .orderBy(desc(screenshots.capturedAt))
    .limit(200)

  const matched = candidates.filter(
    (shot) => shot.pageId === page.id || (shot.monitorUrl && pathnameOf(shot.monitorUrl) === page.path),
  )

  return pickScreenshot(matched, { device, viewportW, layoutClass, asOf })
}

export function readyThreshold() {
  const parsed = Number.parseInt(process.env.HEATMAP_READY_SESSIONS ?? '', 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 100
}

/**
 * Data-quality status for a heatmap population (page + active filters).
 * `limited` below 10 sessions, `collecting` until the configured ready
 * threshold, then `ready`.
 */
export function getDataQuality(
  { sessions = 0, clicks = 0, truncated = false } = {},
  threshold = readyThreshold(),
) {
  const safeSessions = Math.max(0, Number(sessions) || 0)
  const safeThreshold = Number.isInteger(threshold) && threshold > 0 ? threshold : 100
  const status =
    safeSessions === 0
      ? 'no_data'
      : safeSessions < 10
        ? 'limited'
        : safeSessions < safeThreshold
          ? 'collecting'
          : 'ready'
  return {
    status,
    sessions: safeSessions,
    clicks: Math.max(0, Number(clicks) || 0),
    readyThreshold: safeThreshold,
    progress: Math.min(1, safeSessions / safeThreshold),
    truncated: Boolean(truncated),
  }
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

  const since30d = new Date(Date.now() - 30 * 86_400_000)
  const recentRows = await db
    .select({
      pageId: events.pageId,
      sessions: sql`count(distinct ${events.sessionId})`.mapWith(Number),
      clicks: sql`count(*) filter (where ${events.type} = 'click')`.mapWith(Number),
      medianViewportW: sql`percentile_cont(0.5) within group (order by ${events.viewportW})`.mapWith(
        Number,
      ),
      distinctWidths: sql`count(distinct ${events.viewportW})`.mapWith(Number),
    })
    .from(events)
    .where(gte(events.createdAt, since30d))
    .groupBy(events.pageId)

  const recentByPage = new Map(recentRows.map((r) => [r.pageId, r]))

  return {
    pages: rows.map((page) => {
      const recent = recentByPage.get(page.id) ?? { sessions: 0, clicks: 0 }
      return {
        ...page,
        dataQuality: getDataQuality({ sessions: recent.sessions, clicks: recent.clicks }),
        layoutClass: layoutClassOf(recent.medianViewportW),
      }
    }),
  }
}

const JOB_VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
}

export async function createScreenshotJob({ params, body, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_page_id' }
  }

  const [page] = await db
    .select({
      id: trackedPages.id,
      projectId: trackedPages.projectId,
      path: trackedPages.path,
      origin: trackedPages.origin,
    })
    .from(trackedPages)
    .where(eq(trackedPages.id, params.id))
    .limit(1)

  if (!page) {
    set.status = 404
    return { error: 'page_not_found' }
  }
  if (!page.origin) {
    set.status = 409
    return {
      error: 'origin_unknown',
      hint: 'Load the page once with the current SDK so its origin is recorded.',
    }
  }

  const device = body?.device === 'mobile' ? 'mobile' : 'desktop'
  const [active] = await db
    .select()
    .from(screenshotJobs)
    .where(
      and(
        eq(screenshotJobs.pageId, page.id),
        eq(screenshotJobs.device, device),
        inArray(screenshotJobs.status, ['pending', 'running']),
      ),
    )
    .orderBy(desc(screenshotJobs.createdAt))
    .limit(1)

  if (active) {
    set.status = 202
    return { job: active, deduplicated: true }
  }

  const viewport = JOB_VIEWPORTS[device]
  const [job] = await db
    .insert(screenshotJobs)
    .values({
      projectId: page.projectId,
      pageId: page.id,
      device,
      viewportW: viewport.width,
      viewportH: viewport.height,
      reason: body?.reason === 'refresh' ? 'refresh' : 'manual',
    })
    .returning()
  set.status = 202
  return { job }
}

export async function listScreenshotJobs({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_page_id' }
  }
  const jobs = await db
    .select()
    .from(screenshotJobs)
    .where(eq(screenshotJobs.pageId, params.id))
    .orderBy(desc(screenshotJobs.createdAt))
    .limit(5)
  return { jobs }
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

  return buildPageEvents(page, query)
}

export async function buildPageEvents(page, query = {}) {
  const id = page.id
  const type = eventTypes.includes(query.type) ? query.type : 'click'
  const device = devices.includes(query.device) ? query.device : null
  const limit = Math.min(Math.max(Number(query.limit) || 2000, 1), 5000)

  const seg = segmentFilters(query)
  const layout = layoutFilter(query)
  const filters = [eq(events.pageId, id), ...rangeFilters(query.from, query.to)]
  if (device) filters.push(eq(events.device, device))
  const populationFilters = [...filters]
  filters.push(...seg.filters, ...layout.filters)

  const rows = await db
    .select({
      x: events.x,
      y: events.y,
      pageX: events.pageX,
      pageY: events.pageY,
      documentW: events.documentW,
      documentH: events.documentH,
      scrollDepth: events.scrollDepth,
      viewportW: events.viewportW,
      viewportH: events.viewportH,
      device: events.device,
      selector: events.selector,
      visitorType: events.visitorType,
      referrerHost: events.referrerHost,
      utmSource: events.utmSource,
      utmCampaign: events.utmCampaign,
      browser: events.browser,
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

  const truncated = rows.length === limit

  async function distinctValues(column) {
    const result = await db
      .select({ value: column })
      .from(events)
      .where(and(...populationFilters, isNotNull(column)))
      .groupBy(column)
      .orderBy(desc(sql`count(*)`))
      .limit(20)
    return result.map((r) => r.value).filter(Boolean)
  }

  const [referrerHosts, utmSources, browserValues, layoutRows] = await Promise.all([
    distinctValues(events.referrerHost),
    distinctValues(events.utmSource),
    distinctValues(events.browser),
    db
      .select({ viewportW: events.viewportW })
      .from(events)
      .where(and(...populationFilters, eq(events.type, type), isNotNull(events.viewportW)))
      .groupBy(events.viewportW)
      .orderBy(desc(sql`count(*)`))
      .limit(50),
  ])

  const layoutCounts = new Map()
  for (const row of layoutRows) {
    const cls = layoutClassOf(row.viewportW)
    if (cls) layoutCounts.set(cls, (layoutCounts.get(cls) ?? 0) + 1)
  }
  const layouts = LAYOUT_CLASSES.filter((cls) => layoutCounts.has(cls)).map((cls) => ({
    layoutClass: cls,
    distinctWidths: layoutCounts.get(cls),
  }))
  const dominantLayout = layouts[0]?.layoutClass ?? null

  return {
    page,
    events: rows,
    summary,
    topElements,
    segments: {
      referrerHosts,
      utmSources,
      browsers: browserValues,
    },
    layouts,
    dominantLayout,
    dataQuality: getDataQuality(
      { sessions: summary.sessions, clicks: summary.clicks, truncated },
      readyThreshold(),
    ),
    meta: {
      type,
      device,
      limit,
      truncated,
      layoutClass: layout.meta,
      ...seg.meta,
    },
  }
}

const HEATMAP_GRID = 100

function binRawEventsToCells(rows, mode) {
  const cellMap = new Map()
  for (const e of rows) {
    const layoutClass = layoutClassOf(e.viewportW) ?? 'unknown'
    if (mode === 'scroll') {
      if (e.scrollDepth != null && Number.isFinite(e.scrollDepth)) {
        const y = Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((e.scrollDepth / 100) * HEATMAP_GRID)))
        for (let cx = 10; cx < 90; cx += 20) {
          const key = `${cx}|${y}|${layoutClass}`
          const cell = cellMap.get(key) ?? { x: cx, y, layoutClass, count: 0 }
          cell.count += 1
          cellMap.set(key, cell)
        }
      }
    } else if (
      e.pageX != null &&
      e.pageY != null &&
      e.documentW > 0 &&
      e.documentH > 0 &&
      Number.isFinite(e.pageX) &&
      Number.isFinite(e.pageY)
    ) {
      const x = Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((e.pageX / e.documentW) * HEATMAP_GRID)))
      const y = Math.min(HEATMAP_GRID - 1, Math.max(0, Math.floor((e.pageY / e.documentH) * HEATMAP_GRID)))
      const key = `${x}|${y}|${layoutClass}`
      const cell = cellMap.get(key) ?? { x, y, layoutClass, count: 0 }
      cell.count += 1
      cellMap.set(key, cell)
    }
  }
  return [...cellMap.values()]
}

export async function pageHeatmapAggregate({ params, query, set }) {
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

  const mode = eventTypes.includes(query.mode)
    ? query.mode === 'mousemove'
      ? 'move'
      : query.mode
    : 'click'
  const rawType = mode === 'move' ? 'mousemove' : mode
  const layoutClass = LAYOUT_CLASSES.includes(query.layoutClass) ? query.layoutClass : null
  const seg = segmentFilters(query)
  const platform = seg.meta.platform
  const hasRawOnlySegment = Boolean(
    seg.meta.visitorType ||
      seg.meta.referrerHost ||
      seg.meta.utmSource ||
      seg.meta.utmCampaign ||
      seg.meta.browser,
  )

  if (!hasRawOnlySegment) {
    const filters = [eq(heatmapCells.pageId, id), eq(heatmapCells.mode, mode)]
    if (layoutClass) filters.push(eq(heatmapCells.layoutClass, layoutClass))
    if (platform) filters.push(eq(heatmapCells.platform, platform))

    const bucketFilters = []
    if (query.from) {
      const d = new Date(query.from)
      if (!Number.isNaN(d.getTime())) bucketFilters.push(gte(heatmapCells.bucketStart, d))
    }
    if (query.to) {
      const d = new Date(query.to)
      if (!Number.isNaN(d.getTime())) bucketFilters.push(lte(heatmapCells.bucketStart, d))
    }

    const rows = await db
      .select({
        cellX: heatmapCells.cellX,
        cellY: heatmapCells.cellY,
        layoutClass: heatmapCells.layoutClass,
        events: sql`coalesce(sum(${heatmapCells.eventCount}), 0)`.mapWith(Number),
      })
      .from(heatmapCells)
      .where(and(...filters, ...bucketFilters))
      .groupBy(heatmapCells.cellX, heatmapCells.cellY, heatmapCells.layoutClass)
      .limit(10_000)

    if (rows.length > 0) {
      return {
        page,
        mode,
        layoutClass,
        platform,
        cells: rows.map((r) => ({ x: r.cellX, y: r.cellY, layoutClass: r.layoutClass, count: r.events })),
        source: 'aggregate',
      }
    }
  }

  // Fallback to raw events when segment filters require raw columns or aggregates are empty.
  const layout = layoutFilter(query)
  const rawFilters = [
    eq(events.pageId, id),
    eq(events.type, rawType),
    ...rangeFilters(query.from, query.to),
    ...seg.filters,
    ...layout.filters,
  ]
  const rawRows = await db
    .select({
      pageX: events.pageX,
      pageY: events.pageY,
      documentW: events.documentW,
      documentH: events.documentH,
      scrollDepth: events.scrollDepth,
      viewportW: events.viewportW,
    })
    .from(events)
    .where(and(...rawFilters))
    .orderBy(desc(events.createdAt))
    .limit(5000)

  return {
    page,
    mode,
    layoutClass,
    platform,
    cells: binRawEventsToCells(rawRows, mode),
    source: 'raw',
  }
}

export async function pageSessions({ params, query, set }) {
  if (!db) return noDb(set)

  const { id } = params
  if (!uuidRe.test(id)) {
    set.status = 400
    return { error: 'invalid_page_id' }
  }

  const [page] = await db
    .select({
      id: trackedPages.id,
      projectId: trackedPages.projectId,
      path: trackedPages.path,
    })
    .from(trackedPages)
    .where(eq(trackedPages.id, id))
    .limit(1)

  if (!page) {
    set.status = 404
    return { error: 'page_not_found' }
  }

  const type = eventTypes.includes(query.type) ? query.type : 'click'
  const device = devices.includes(query.device) ? query.device : null
  const selector = typeof query.selector === 'string' && query.selector ? query.selector.slice(0, 500) : null
  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100)

  const seg = segmentFilters(query)
  const layout = layoutFilter(query)
  const baseFilters = [eq(events.pageId, id), ...rangeFilters(query.from, query.to)]
  if (device) baseFilters.push(eq(events.device, device))
  baseFilters.push(...seg.filters, ...layout.filters)

  const matchFilters = [...baseFilters, eq(events.type, type)]
  if (selector) matchFilters.push(eq(events.selector, selector))

  const matched = await db
    .select({
      sessionId: events.sessionId,
      matchCount: sql`count(*)`.mapWith(Number),
      lastMatchedAt: sql`max(${events.createdAt})`,
    })
    .from(events)
    .where(and(...matchFilters))
    .groupBy(events.sessionId)
    .orderBy(desc(sql`max(${events.createdAt})`))
    .limit(limit)

  if (!matched.length) {
    return { page, sessions: [], meta: { type, device, selector, limit, ...seg.meta } }
  }

  const sessionIds = matched.map((m) => m.sessionId)
  const inSessions = inArray(events.sessionId, sessionIds)

  const [summaries, selectorRows, latestRows] = await Promise.all([
    db
      .select({
        sessionId: events.sessionId,
        totalEvents: sql`count(*)`.mapWith(Number),
        clicks: sql`count(*) filter (where ${events.type} = 'click')`.mapWith(Number),
        scrolls: sql`count(*) filter (where ${events.type} = 'scroll')`.mapWith(Number),
        moves: sql`count(*) filter (where ${events.type} = 'mousemove')`.mapWith(Number),
        maxScrollDepth: sql`coalesce(max(${events.scrollDepth}), 0)`.mapWith(Number),
        firstSeenAt: sql`min(${events.createdAt})`,
        lastSeenAt: sql`max(${events.createdAt})`,
      })
      .from(events)
      .where(and(...baseFilters, inSessions))
      .groupBy(events.sessionId),
    db
      .select({
        sessionId: events.sessionId,
        selector: events.selector,
        count: sql`count(*)`.mapWith(Number),
      })
      .from(events)
      .where(and(...baseFilters, inSessions, eq(events.type, 'click'), isNotNull(events.selector)))
      .groupBy(events.sessionId, events.selector)
      .orderBy(asc(events.sessionId), desc(sql`count(*)`)),
    // Latest event per session (for device/viewport) via DISTINCT ON.
    db
      .selectDistinctOn([events.sessionId], {
        sessionId: events.sessionId,
        device: events.device,
        viewportW: events.viewportW,
        viewportH: events.viewportH,
      })
      .from(events)
      .where(and(...baseFilters, inSessions))
      .orderBy(asc(events.sessionId), desc(events.createdAt), desc(events.id)),
  ])

  const replayRows = await db
    .select({
      sessionId: replaySessions.sessionId,
      totalBytes: replaySessions.totalBytes,
      chunkCount: replaySessions.chunkCount,
      truncated: replaySessions.truncated,
    })
    .from(replaySessions)
    .where(
      and(eq(replaySessions.projectId, page.projectId), inArray(replaySessions.sessionId, sessionIds)),
    )
  const replayBySession = new Map(
    replayRows.map((r) => [
      r.sessionId,
      {
        available: true,
        totalBytes: r.totalBytes,
        chunkCount: r.chunkCount,
        truncated: r.truncated,
      },
    ]),
  )

  const latestBySession = new Map(latestRows.map((r) => [r.sessionId, r]))

  const summaryBySession = new Map(summaries.map((s) => [s.sessionId, s]))
  const selectorsBySession = new Map()
  for (const row of selectorRows) {
    const list = selectorsBySession.get(row.sessionId) ?? []
    if (list.length < 5) list.push({ selector: row.selector, count: row.count })
    selectorsBySession.set(row.sessionId, list)
  }

  return {
    page,
    sessions: matched.map((m) => {
      const s = summaryBySession.get(m.sessionId) ?? {}
      const first = s.firstSeenAt ? new Date(s.firstSeenAt).getTime() : null
      const last = s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : null
      return {
        sessionId: m.sessionId,
        matchClicks: m.matchCount,
        lastMatchedAt: m.lastMatchedAt,
        totalEvents: s.totalEvents ?? 0,
        clicks: s.clicks ?? 0,
        scrolls: s.scrolls ?? 0,
        moves: s.moves ?? 0,
        maxScrollDepth: s.maxScrollDepth ?? 0,
        firstSeenAt: s.firstSeenAt ?? null,
        lastSeenAt: s.lastSeenAt ?? null,
        durationSec:
          first != null && last != null ? Math.max(0, Math.round((last - first) / 1000)) : 0,
        device: latestBySession.get(m.sessionId)?.device ?? device ?? 'desktop',
        viewportW: latestBySession.get(m.sessionId)?.viewportW ?? null,
        viewportH: latestBySession.get(m.sessionId)?.viewportH ?? null,
        selectors: selectorsBySession.get(m.sessionId) ?? [],
        replay: replayBySession.get(m.sessionId) ?? null,
      }
    }),
    meta: { type, device, selector, limit, ...seg.meta },
  }
}

export async function sessionEvents({ params, query, set }) {
  if (!db) return noDb(set)

  const { sessionId } = params
  if (!uuidRe.test(sessionId)) {
    set.status = 400
    return { error: 'invalid_session_id' }
  }

  const limit = Math.min(Math.max(Number(query.limit) || 500, 1), 1000)
  const rows = await db
    .select({
      id: events.id,
      pageId: events.pageId,
      path: trackedPages.path,
      type: events.type,
      x: events.x,
      y: events.y,
      pageX: events.pageX,
      pageY: events.pageY,
      documentW: events.documentW,
      documentH: events.documentH,
      scrollDepth: events.scrollDepth,
      viewportW: events.viewportW,
      viewportH: events.viewportH,
      device: events.device,
      selector: events.selector,
      visitorType: events.visitorType,
      referrerHost: events.referrerHost,
      utmSource: events.utmSource,
      utmCampaign: events.utmCampaign,
      browser: events.browser,
      createdAt: events.createdAt,
    })
    .from(events)
    .leftJoin(trackedPages, eq(events.pageId, trackedPages.id))
    .where(eq(events.sessionId, sessionId))
    .orderBy(asc(events.createdAt), asc(events.id))
    .limit(limit)

  return {
    sessionId,
    events: rows,
    meta: {
      limit,
      truncated: rows.length === limit,
      durationSec:
        rows.length > 1
          ? Math.max(
              0,
              Math.round(
                (new Date(rows[rows.length - 1].createdAt).getTime() -
                  new Date(rows[0].createdAt).getTime()) /
                  1000,
              ),
            )
          : 0,
    },
  }
}
