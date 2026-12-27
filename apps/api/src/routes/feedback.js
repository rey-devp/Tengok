import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@tengok/db'
import { projects, surveyResponses, surveys, trackedPages } from '@tengok/db/schema'
import { parsePayload } from './collect.js'

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const questionSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: z.enum(['rating', 'choice', 'text']),
    label: z.string().min(1).max(200),
    options: z.array(z.string().min(1).max(100)).max(10).default([]),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'choice' && q.options.length < 2) {
      ctx.addIssue({ code: 'custom', message: 'choice questions need at least 2 options' })
    }
  })

const surveySchema = z.object({
  title: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
  questions: z.array(questionSchema).min(1).max(10),
})

function noDb(set) {
  set.status = 503
  return { error: 'database_not_configured' }
}

async function firstProject() {
  const [project] = await db.select({ id: projects.id }).from(projects).limit(1)
  return project ?? null
}

async function projectByApiKey(request, query) {
  const apiKey = request.headers.get('x-tengok-key') ?? query.key
  if (!apiKey) return null
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.apiKey, apiKey))
    .limit(1)
  return project ?? null
}

export async function createSurvey({ body, set }) {
  if (!db) return noDb(set)
  const parsed = surveySchema.safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_survey', details: parsed.error.issues }
  }
  const project = await firstProject()
  if (!project) {
    set.status = 409
    return { error: 'no_project', hint: 'Run "bun run seed" first.' }
  }
  const [survey] = await db
    .insert(surveys)
    .values({ projectId: project.id, ...parsed.data })
    .returning()
  set.status = 201
  return { survey }
}

export async function listSurveys({ set }) {
  if (!db) return noDb(set)
  const rows = await db.select().from(surveys).orderBy(desc(surveys.updatedAt)).limit(100)

  const counts = rows.length
    ? await db
        .select({ surveyId: surveyResponses.surveyId })
        .from(surveyResponses)
        .where(inArray(surveyResponses.surveyId, rows.map((r) => r.id)))
    : []
  const countBySurvey = new Map()
  for (const c of counts) countBySurvey.set(c.surveyId, (countBySurvey.get(c.surveyId) ?? 0) + 1)

  return { surveys: rows.map((s) => ({ ...s, responseCount: countBySurvey.get(s.id) ?? 0 })) }
}

export async function updateSurvey({ params, body, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_survey_id' }
  }
  const parsed = surveySchema.partial().safeParse(body)
  if (!parsed.success) {
    set.status = 422
    return { error: 'invalid_survey', details: parsed.error.issues }
  }
  const [survey] = await db
    .update(surveys)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(surveys.id, params.id))
    .returning()
  if (!survey) {
    set.status = 404
    return { error: 'survey_not_found' }
  }
  return { survey }
}

export async function deleteSurvey({ params, set }) {
  if (!db) return noDb(set)
  if (!uuidRe.test(params.id)) {
    set.status = 400
    return { error: 'invalid_survey_id' }
  }
  const [deleted] = await db
    .delete(surveys)
    .where(eq(surveys.id, params.id))
    .returning({ id: surveys.id })
  if (!deleted) {
    set.status = 404
    return { error: 'survey_not_found' }
  }
  return { deleted: true }
}

export async function listResponses({ query, set }) {
  if (!db) return noDb(set)
  const filters = []
  if (typeof query.surveyId === 'string' && query.surveyId) {
    if (!uuidRe.test(query.surveyId)) {
      set.status = 400
      return { error: 'invalid_survey_id' }
    }
    filters.push(eq(surveyResponses.surveyId, query.surveyId))
  }
  if (query.from) {
    const d = new Date(query.from)
    if (!Number.isNaN(d.getTime())) filters.push(gte(surveyResponses.createdAt, d))
  }
  if (query.to) {
    const d = new Date(query.to)
    if (!Number.isNaN(d.getTime())) filters.push(lte(surveyResponses.createdAt, d))
  }

  const rows = await db
    .select({
      id: surveyResponses.id,
      surveyId: surveyResponses.surveyId,
      surveyTitle: surveys.title,
      sessionId: surveyResponses.sessionId,
      visitorId: surveyResponses.visitorId,
      path: surveyResponses.path,
      answers: surveyResponses.answers,
      createdAt: surveyResponses.createdAt,
    })
    .from(surveyResponses)
    .leftJoin(surveys, eq(surveyResponses.surveyId, surveys.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(surveyResponses.createdAt))
    .limit(Math.min(Math.max(Number(query.limit) || 100, 1), 500))

  const paths = [...new Set(rows.map((r) => r.path))]
  const pageRows = paths.length
    ? await db
        .select({ id: trackedPages.id, path: trackedPages.path })
        .from(trackedPages)
        .where(inArray(trackedPages.path, paths))
    : []
  const pageIdByPath = new Map(pageRows.map((p) => [p.path, p.id]))

  return {
    responses: rows.map((r) => ({ ...r, pageId: pageIdByPath.get(r.path) ?? null })),
  }
}

// --- Public (API-key) endpoints used by the feedback widget ---

export async function feedbackConfig({ request, query, set }) {
  if (!db) return noDb(set)
  const project = await projectByApiKey(request, query)
  if (!project) {
    set.status = 401
    return { error: 'invalid_api_key' }
  }

  let survey = null
  if (typeof query.survey === 'string' && query.survey) {
    if (!uuidRe.test(query.survey)) {
      set.status = 400
      return { error: 'invalid_survey_id' }
    }
    const [found] = await db
      .select()
      .from(surveys)
      .where(
        and(
          eq(surveys.id, query.survey),
          eq(surveys.projectId, project.id),
          eq(surveys.enabled, true),
        ),
      )
      .limit(1)
    survey = found ?? null
  } else {
    const [found] = await db
      .select()
      .from(surveys)
      .where(and(eq(surveys.projectId, project.id), eq(surveys.enabled, true)))
      .orderBy(desc(surveys.updatedAt))
      .limit(1)
    survey = found ?? null
  }

  if (!survey) {
    set.status = 404
    return { error: 'survey_not_found' }
  }
  return {
    survey: { id: survey.id, title: survey.title, questions: survey.questions },
  }
}

const buckets = new Map()
function feedbackRateLimited(key, limit = 60, windowMs = 60_000) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

export function validateAnswers(questions, answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return { error: 'answers must be an object' }
  }
  const byId = new Map((questions ?? []).map((q) => [q.id, q]))
  for (const key of Object.keys(answers)) {
    if (!byId.has(key)) return { error: `unknown question: ${key}` }
  }
  const cleaned = {}
  for (const q of questions ?? []) {
    const value = answers[q.id]
    if (q.type === 'rating') {
      const n = Number(value)
      if (!Number.isInteger(n) || n < 1 || n > 5) return { error: `invalid rating for ${q.id}` }
      cleaned[q.id] = n
    } else if (q.type === 'choice') {
      if (typeof value !== 'string' || !(q.options ?? []).includes(value)) {
        return { error: `invalid choice for ${q.id}` }
      }
      cleaned[q.id] = value
    } else {
      if (value == null) {
        cleaned[q.id] = ''
      } else if (typeof value !== 'string') {
        return { error: `invalid text for ${q.id}` }
      } else if (value.trim().length > 500) {
        return { error: `text too long for ${q.id}` }
      } else {
        cleaned[q.id] = value.trim()
      }
    }
  }
  return { answers: cleaned }
}

export async function submitFeedback({ request, query, body, set }) {
  if (!db) return noDb(set)
  const apiKey = request.headers.get('x-tengok-key') ?? query.key
  if (!apiKey) {
    set.status = 401
    return { error: 'missing_api_key' }
  }
  if (feedbackRateLimited(apiKey)) {
    set.status = 429
    return { error: 'rate_limited' }
  }

  const project = await projectByApiKey(request, query)
  if (!project) {
    set.status = 401
    return { error: 'invalid_api_key' }
  }

  const payload = parsePayload(body)
  if (!payload || typeof payload !== 'object') {
    set.status = 422
    return { error: 'invalid_payload' }
  }
  if (!payload.surveyId || !uuidRe.test(String(payload.surveyId))) {
    set.status = 422
    return { error: 'invalid_survey_id' }
  }
  if (typeof payload.path !== 'string' || !payload.path || payload.path.length > 2048) {
    set.status = 422
    return { error: 'invalid_path' }
  }
  const sessionId =
    payload.sessionId && uuidRe.test(String(payload.sessionId)) ? payload.sessionId : null
  const visitorId =
    payload.visitorId && uuidRe.test(String(payload.visitorId)) ? payload.visitorId : null

  const [survey] = await db
    .select()
    .from(surveys)
    .where(
      and(
        eq(surveys.id, payload.surveyId),
        eq(surveys.projectId, project.id),
        eq(surveys.enabled, true),
      ),
    )
    .limit(1)
  if (!survey) {
    set.status = 404
    return { error: 'survey_not_found' }
  }

  const validated = validateAnswers(survey.questions, payload.answers)
  if (validated.error) {
    set.status = 422
    return { error: validated.error }
  }

  const [response] = await db
    .insert(surveyResponses)
    .values({
      surveyId: survey.id,
      projectId: project.id,
      sessionId,
      visitorId,
      path: payload.path,
      answers: validated.answers,
    })
    .returning({ id: surveyResponses.id })
  set.status = 201
  return { responseId: response.id }
}
