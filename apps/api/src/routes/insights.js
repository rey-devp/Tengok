import { createHash, randomBytes } from 'node:crypto'
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { insightShares, projects, savedInsights, trackedPages } from '@tengok/db/schema'
import { buildPageEvents } from './pages.js'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const insightFiltersSchema = z.object({
  mode: z.enum(['click', 'scroll', 'move']).default('click'),
  device: z.enum(['all', 'desktop', 'tablet', 'mobile']).default('all'),
  range: z.enum(['24h', '7d', '30d']).default('30d'),
  visitorType: z.enum(['all', 'new', 'returning', 'unknown']).default('all'),
  trafficSource: z
    .object({
      kind: z.enum(['ref', 'utm']),
      value: z.string().min(1).max(253),
    })
    .nullable()
    .default(null),
  browser: z.enum(['all', 'chrome', 'edge', 'firefox', 'safari', 'opera', 'other']).default('all'),
  compareOn: z.boolean().default(false),
  compareView: z.enum(['current', 'previous']).default('current'),
  selectedSelector: z.string().max(500).nullable().default(null),
  opacity: z.number().min(0.2).max(1).default(0.85),
})

export function parseInsightFilters(value) {
  const parsed = insightFiltersSchema.safeParse(value ?? {})
  return parsed.success ? parsed.data : insightFiltersSchema.parse({})
}

export function hashShareToken(token) {
  return createHash('sha256').update(String(token)).digest('hex')
}

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

function cleanText(value, max) {
  if (value == null) return null
  if (typeof value !== 'string') return undefined
  const cleaned = value.trim().slice(0, max)
  return cleaned || null
}

async function firstProject() {
  const [project] = await db.select({ id: projects.id }).from(projects).limit(1)
  return project ?? null
}

async function findInsight(id) {
  const [insight] = await db
    .select({
      id: savedInsights.id,
      projectId: savedInsights.projectId,
      pageId: savedInsights.pageId,
      title: savedInsights.title,
      description: savedInsights.description,
      filters: savedInsights.filters,
      createdAt: savedInsights.createdAt,
      updatedAt: savedInsights.updatedAt,
      pagePath: trackedPages.path,
    })
    .from(savedInsights)
    .leftJoin(trackedPages, eq(savedInsights.pageId, trackedPages.id))
    .where(eq(savedInsights.id, id))
    .limit(1)
  return insight ?? null
}

export async function createInsight({ body, set }) {
  if (!db) return noDb(set)

  const title = cleanText(body?.title, 120)
  if (!title) {
    set.status = 422
    return { error: 'invalid_title' }
  }
  if (!body?.pageId || !uuidRe.test(body.pageId)) {
    set.status = 422
    return { error: 'invalid_page_id' }
  }
  const parsedFilters = insightFiltersSchema.safeParse(body.filters ?? {})
  if (!parsedFilters.success) {
    set.status = 422
    return { error: 'invalid_filters', details: parsedFilters.error.issues }
  }

  const project = await firstProject()
  if (!project) {
    set.status = 409
    return { error: 'no_project', hint: 'Run "bun run seed" first.' }
  }

  const [page] = await db
    .select({ id: trackedPages.id, projectId: trackedPages.projectId })
    .from(trackedPages)
    .where(eq(trackedPages.id, body.pageId))
    .limit(1)
  if (!page || page.projectId !== project.id) {
    set.status = 404
    return { error: 'page_not_found' }
  }

  const description = cleanText(body.description, 500)
  if (description === undefined) {
    set.status = 422
    return { error: 'invalid_description' }
  }

  const [insight] = await db
    .insert(savedInsights)
    .values({
      projectId: project.id,
      pageId: page.id,
      title,
      description,
      filters: parsedFilters.data,
    })
    .returning()
  set.status = 201
  return { insight }
}

export async function listInsights({ query, set }) {
  if (!db) return noDb(set)
  const filters = []
  if (typeof query.pageId === 'string' && query.pageId) {
    if (!uuidRe.test(query.pageId)) {
      set.status = 400
      return { error: 'invalid_page_id' }
    }
    filters.push(eq(savedInsights.pageId, query.pageId))
  }
  const insights = await db
    .select({
      id: savedInsights.id,
      pageId: savedInsights.pageId,
      title: savedInsights.title,
      description: savedInsights.description,
      filters: savedInsights.filters,
      createdAt: savedInsights.createdAt,
      updatedAt: savedInsights.updatedAt,
      pagePath: trackedPages.path,
    })
    .from(savedInsights)
    .leftJoin(trackedPages, eq(savedInsights.pageId, trackedPages.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(savedInsights.updatedAt))
    .limit(100)
  return { insights }
}

export async function getInsight({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_insight_id' }
  }
  const insight = await findInsight(params.id)
  if (!insight) {
    set.status = 404
    return { error: 'insight_not_found' }
  }
  return { insight }
}

export async function updateInsight({ params, body, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_insight_id' }
  }
  const existing = await findInsight(params.id)
  if (!existing) {
    set.status = 404
    return { error: 'insight_not_found' }
  }

  const patch = { updatedAt: new Date() }
  if ('title' in (body ?? {})) {
    const title = cleanText(body.title, 120)
    if (!title) {
      set.status = 422
      return { error: 'invalid_title' }
    }
    patch.title = title
  }
  if ('description' in (body ?? {})) {
    const description = cleanText(body.description, 500)
    if (description === undefined) {
      set.status = 422
      return { error: 'invalid_description' }
    }
    patch.description = description
  }
  if ('filters' in (body ?? {})) {
    const parsed = insightFiltersSchema.safeParse(body.filters ?? {})
    if (!parsed.success) {
      set.status = 422
      return { error: 'invalid_filters', details: parsed.error.issues }
    }
    patch.filters = parsed.data
  }

  const [insight] = await db
    .update(savedInsights)
    .set(patch)
    .where(eq(savedInsights.id, params.id))
    .returning()
  return { insight }
}

export async function deleteInsight({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_insight_id' }
  }
  const [deleted] = await db
    .delete(savedInsights)
    .where(eq(savedInsights.id, params.id))
    .returning({ id: savedInsights.id })
  if (!deleted) {
    set.status = 404
    return { error: 'insight_not_found' }
  }
  return { deleted: true }
}

const shareColumns = {
  id: insightShares.id,
  insightId: insightShares.insightId,
  label: insightShares.label,
  expiresAt: insightShares.expiresAt,
  revokedAt: insightShares.revokedAt,
  createdAt: insightShares.createdAt,
}

export async function createInsightShare({ params, body, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_insight_id' }
  }
  const insight = await findInsight(params.id)
  if (!insight) {
    set.status = 404
    return { error: 'insight_not_found' }
  }

  const label = cleanText(body?.label, 120)
  if (label === undefined) {
    set.status = 422
    return { error: 'invalid_label' }
  }
  let expiresAt = null
  if (body?.expiresInDays != null) {
    const days = Number(body.expiresInDays)
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      set.status = 422
      return { error: 'invalid_expires_in_days' }
    }
    expiresAt = new Date(Date.now() + days * 86_400_000)
  }

  const token = randomBytes(32).toString('base64url')
  const [share] = await db
    .insert(insightShares)
    .values({
      insightId: insight.id,
      tokenHash: hashShareToken(token),
      label,
      expiresAt,
    })
    .returning(shareColumns)
  set.status = 201
  return { share, token }
}

export async function listInsightShares({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_insight_id' }
  }
  const shares = await db
    .select(shareColumns)
    .from(insightShares)
    .where(eq(insightShares.insightId, params.id))
    .orderBy(desc(insightShares.createdAt))
  return { shares }
}

export async function revokeInsightShare({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id) || !uuidRe.test(params.shareId)) {
    set.status = 400
    return { error: 'invalid_id' }
  }
  const [share] = await db
    .update(insightShares)
    .set({ revokedAt: new Date() })
    .where(and(eq(insightShares.id, params.shareId), eq(insightShares.insightId, params.id)))
    .returning(shareColumns)
  if (!share) {
    set.status = 404
    return { error: 'share_not_found' }
  }
  return { share }
}

export async function getPublicInsight(token) {
  if (!db || !token) return null
  const [row] = await db
    .select({
      shareId: insightShares.id,
      insightId: savedInsights.id,
      pageId: savedInsights.pageId,
      title: savedInsights.title,
      description: savedInsights.description,
      filters: savedInsights.filters,
      updatedAt: savedInsights.updatedAt,
    })
    .from(insightShares)
    .innerJoin(savedInsights, eq(insightShares.insightId, savedInsights.id))
    .where(
      and(
        eq(insightShares.tokenHash, hashShareToken(token)),
        isNull(insightShares.revokedAt),
        or(isNull(insightShares.expiresAt), gt(insightShares.expiresAt, new Date())),
      ),
    )
    .limit(1)
  if (!row) return null

  let page = null
  if (row.pageId) {
    const [found] = await db
      .select({ id: trackedPages.id, path: trackedPages.path })
      .from(trackedPages)
      .where(eq(trackedPages.id, row.pageId))
      .limit(1)
    page = found ?? null
  }

  return {
    shareId: row.shareId,
    insight: {
      id: row.insightId,
      pageId: row.pageId,
      title: row.title,
      description: row.description,
      filters: parseInsightFilters(row.filters),
      updatedAt: row.updatedAt,
    },
    page,
  }
}

const MODE_TO_TYPE = { click: 'click', scroll: 'scroll', move: 'mousemove' }
const RANGE_MS = { '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 }

export async function publicInsightData({ params, set }) {
  if (!db) return noDb(set)
  const resolved = await getPublicInsight(params.token)
  if (!resolved) {
    set.status = 404
    return { error: 'invalid_or_expired_share' }
  }
  const { insight, page } = resolved
  if (!page) {
    set.status = 404
    return { error: 'page_not_found' }
  }

  const filters = insight.filters
  const segmentQuery = {
    visitorType: filters.visitorType === 'all' ? undefined : filters.visitorType,
    referrerHost:
      filters.trafficSource?.kind === 'ref' ? filters.trafficSource.value : undefined,
    utmSource:
      filters.trafficSource?.kind === 'utm' ? filters.trafficSource.value : undefined,
    browser: filters.browser === 'all' ? undefined : filters.browser,
  }
  const baseQuery = {
    type: MODE_TO_TYPE[filters.mode] ?? 'click',
    device: filters.device === 'all' ? undefined : filters.device,
    limit: 2000,
    ...segmentQuery,
  }

  const duration = RANGE_MS[filters.range] ?? RANGE_MS['30d']
  const now = Date.now()
  const currentFrom = new Date(now - duration).toISOString()
  const current = await buildPageEvents(page, { ...baseQuery, from: currentFrom })

  let previous = null
  if (filters.compareOn) {
    previous = await buildPageEvents(page, {
      ...baseQuery,
      from: new Date(now - duration * 2).toISOString(),
      to: currentFrom,
    })
  }

  return {
    insight,
    page,
    current: {
      events: current.events,
      summary: current.summary,
      topElements: current.topElements,
      dataQuality: current.dataQuality,
    },
    previous: previous
      ? {
          events: previous.events,
          summary: previous.summary,
          topElements: previous.topElements,
          dataQuality: previous.dataQuality,
        }
      : null,
  }
}
