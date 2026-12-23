import { and, desc, eq, gte, ilike, lte } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import {
  lighthouseJobs,
  lighthouseReports,
  syntheticMonitors,
  syntheticRuns,
} from '@tengok/db/schema'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const runStatuses = ['up', 'degraded', 'down']

const analyzeSchema = z.object({
  url: z.url(),
  device: z.enum(['desktop', 'mobile']).default('desktop'),
})

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

function invalidUuid(set, field) {
  set.status = 400
  return { error: `invalid_${field}` }
}

function rangeFilters(column, from, to) {
  const filters = []
  if (from) {
    const d = new Date(from)
    if (!Number.isNaN(d.getTime())) filters.push(gte(column, d))
  }
  if (to) {
    const d = new Date(to)
    if (!Number.isNaN(d.getTime())) filters.push(lte(column, d))
  }
  return filters
}

// Light rate limit: max 5 analyze jobs per minute.
const buckets = new Map()
function analyzeRateLimited(limit = 5, windowMs = 60_000) {
  const now = Date.now()
  const bucket = buckets.get('analyze')
  if (!bucket || now > bucket.resetAt) {
    buckets.set('analyze', { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

export async function createAnalyzeJob({ body, set }) {
  if (!db) return noDb(set)
  const parsed = analyzeSchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_request', details: parsed.error.issues }
  }
  if (analyzeRateLimited()) {
    set.status = 429
    return { error: 'rate_limited' }
  }
  const [job] = await db
    .insert(lighthouseJobs)
    .values({ url: parsed.data.url, device: parsed.data.device, source: 'analyze' })
    .returning()
  set.status = 202
  return { job }
}

export async function listAnalyzeJobs({ set }) {
  if (!db) return noDb(set)
  const jobs = await db
    .select({
      id: lighthouseJobs.id,
      url: lighthouseJobs.url,
      device: lighthouseJobs.device,
      status: lighthouseJobs.status,
      errorMessage: lighthouseJobs.errorMessage,
      createdAt: lighthouseJobs.createdAt,
      startedAt: lighthouseJobs.startedAt,
      finishedAt: lighthouseJobs.finishedAt,
      reportId: lighthouseReports.id,
    })
    .from(lighthouseJobs)
    .leftJoin(lighthouseReports, eq(lighthouseReports.jobId, lighthouseJobs.id))
    .orderBy(desc(lighthouseJobs.createdAt))
    .limit(20)
  return { jobs }
}

export async function getAnalyzeJob({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) return invalidUuid(set, 'job_id')

  const [job] = await db
    .select()
    .from(lighthouseJobs)
    .where(eq(lighthouseJobs.id, params.id))
    .limit(1)
  if (!job) {
    set.status = 404
    return { error: 'job_not_found' }
  }
  const [report] = await db
    .select({ id: lighthouseReports.id })
    .from(lighthouseReports)
    .where(eq(lighthouseReports.jobId, job.id))
    .limit(1)
  return { job, report: report ?? null }
}

export async function listReports({ query, set }) {
  if (!db) return noDb(set)
  const filters = [...rangeFilters(lighthouseReports.createdAt, query.from, query.to)]
  if (query.url) filters.push(ilike(lighthouseReports.url, `%${query.url}%`))
  if (query.device) filters.push(eq(lighthouseReports.device, query.device))

  const reports = await db
    .select({
      id: lighthouseReports.id,
      url: lighthouseReports.url,
      device: lighthouseReports.device,
      scores: lighthouseReports.scores,
      jobId: lighthouseReports.jobId,
      runId: lighthouseReports.runId,
      createdAt: lighthouseReports.createdAt,
    })
    .from(lighthouseReports)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(lighthouseReports.createdAt))
    .limit(50)

  return { reports }
}

export async function getReport({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) return invalidUuid(set, 'report_id')
  const [report] = await db
    .select()
    .from(lighthouseReports)
    .where(eq(lighthouseReports.id, params.id))
    .limit(1)
  if (!report) {
    set.status = 404
    return { error: 'report_not_found' }
  }
  return { report }
}

export async function requestRunReport({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.runId)) return invalidUuid(set, 'run_id')

  const [row] = await db
    .select({
      runId: syntheticRuns.id,
      url: syntheticMonitors.url,
      device: syntheticMonitors.device,
    })
    .from(syntheticRuns)
    .innerJoin(syntheticMonitors, eq(syntheticRuns.monitorId, syntheticMonitors.id))
    .where(eq(syntheticRuns.id, params.runId))
    .limit(1)

  if (!row) {
    set.status = 404
    return { error: 'run_not_found' }
  }

  const [job] = await db
    .insert(lighthouseJobs)
    .values({ url: row.url, device: row.device, source: 'run', runId: row.runId })
    .returning()
  set.status = 202
  return { job }
}

export async function listRuns({ query, set }) {
  if (!db) return noDb(set)
  const filters = [...rangeFilters(syntheticRuns.startedAt, query.from, query.to)]
  if (query.monitorId) {
    if (!uuidRe.test(query.monitorId)) return invalidUuid(set, 'monitor_id')
    filters.push(eq(syntheticRuns.monitorId, query.monitorId))
  }
  if (runStatuses.includes(query.status)) filters.push(eq(syntheticRuns.status, query.status))

  const runs = await db
    .select({
      id: syntheticRuns.id,
      monitorId: syntheticRuns.monitorId,
      monitorName: syntheticMonitors.name,
      status: syntheticRuns.status,
      httpStatus: syntheticRuns.httpStatus,
      latencyMs: syntheticRuns.latencyMs,
      lcpMs: syntheticRuns.lcpMs,
      screenshotId: syntheticRuns.screenshotId,
      startedAt: syntheticRuns.startedAt,
    })
    .from(syntheticRuns)
    .innerJoin(syntheticMonitors, eq(syntheticRuns.monitorId, syntheticMonitors.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(syntheticRuns.startedAt))
    .limit(100)

  return { runs }
}
