import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { eq, sql } from 'drizzle-orm'
import path from 'node:path'
import { db } from '@tengok/db'
import { screenshots } from '@tengok/db/schema'
import { guard, login, logout, me, register } from './auth.js'
import { collectHandler } from './routes/collect.js'
import {
  createScreenshotJob,
  findPageScreenshot,
  listPages,
  listScreenshotJobs,
  pageEvents,
  pageHeatmapAggregate,
  pageSessions,
  sessionEvents,
} from './routes/pages.js'
import {
  createMonitor,
  deleteMonitor,
  getMonitor,
  listMonitors,
  runMonitorNow,
  updateMonitor,
} from './routes/monitors.js'
import { overview } from './routes/overview.js'
import {
  deleteAllEvents,
  getProject,
  rotateKey,
  updateProject,
  updateScreenshotRetention,
} from './routes/project.js'
import {
  createAnalyzeJob,
  getAnalyzeJob,
  getReport,
  listAnalyzeJobs,
  listReports,
  listRuns,
  requestRunReport,
} from './routes/reports.js'
import {
  createInsight,
  createInsightShare,
  deleteInsight,
  getInsight,
  getPublicInsight,
  listInsightShares,
  listInsights,
  publicInsightData,
  revokeInsightShare,
  updateInsight,
} from './routes/insights.js'
import {
  createSurvey,
  deleteSurvey,
  feedbackConfig,
  listResponses,
  listSurveys,
  submitFeedback,
  updateSurvey,
} from './routes/feedback.js'
import { getSessionReplay, ingestReplayChunk } from './routes/replay.js'
import { menuUsageReport } from './routes/menuReport.js'

const SDK_PATH = path.join(import.meta.dir, '../../../packages/sdk/src/tengok.js')
const FEEDBACK_SDK_PATH = path.join(import.meta.dir, '../../../packages/sdk/src/tengok-feedback.js')
const REPLAY_SDK_PATH = path.join(import.meta.dir, '../../../packages/sdk/src/tengok-replay.js')
const SCREENSHOTS_DIR = path.join(import.meta.dir, '../../../data/screenshots')
const DIST_DIR = path.resolve(import.meta.dir, '../../dashboard/dist')

// Dashboard API - requires a valid user session cookie.
const dashboardApi = new Elysia({ prefix: '/api/v1' })
  .onBeforeHandle(guard)
  .get('/overview', overview)
  .get('/pages', listPages)
  .get('/pages/:id/events', pageEvents)
  .get('/pages/:id/heatmap-aggregate', pageHeatmapAggregate)
  .get('/pages/:id/sessions', pageSessions)
  .get('/reports/menu-usage', menuUsageReport)
  .get('/sessions/:sessionId/events', sessionEvents)
  .get('/sessions/:sessionId/replay', getSessionReplay)
  .post('/pages/:id/screenshot-jobs', createScreenshotJob)
  .get('/pages/:id/screenshot-jobs', listScreenshotJobs)
  .get('/pages/:id/screenshot', async ({ params, query, set }) => {
    if (!db) {
      set.status = 503
      return { error: 'database_not_configured' }
    }
    const shot = await findPageScreenshot(params.id, {
      device: query.device ?? 'all',
      viewportW: query.viewportW,
      layoutClass: query.layoutClass,
      asOf: query.asOf,
    })
    if (!shot) {
      set.status = 404
      return { error: 'screenshot_not_found' }
    }
    const file = Bun.file(path.join(SCREENSHOTS_DIR, path.basename(shot.storagePath)))
    if (!(await file.exists())) {
      set.status = 404
      return { error: 'file_missing' }
    }
    return new Response(file, {
      headers: {
        'content-type': file.type || 'image/jpeg',
        'cache-control': 'public, max-age=3600',
      },
    })
  })
  .get('/synthetic/monitors', listMonitors)
  .post('/synthetic/monitors', createMonitor)
  .get('/synthetic/monitors/:id', getMonitor)
  .patch('/synthetic/monitors/:id', updateMonitor)
  .delete('/synthetic/monitors/:id', deleteMonitor)
  .post('/synthetic/monitors/:id/run', runMonitorNow)
  .get('/synthetic/runs', listRuns)
  .post('/synthetic/runs/:runId/report', requestRunReport)
  .post('/synthetic/analyze', createAnalyzeJob)
  .get('/synthetic/analyze', listAnalyzeJobs)
  .get('/synthetic/analyze/:id', getAnalyzeJob)
  .get('/synthetic/reports', listReports)
  .get('/synthetic/reports/:id', getReport)
  .post('/insights', createInsight)
  .get('/insights', listInsights)
  .get('/insights/:id', getInsight)
  .patch('/insights/:id', updateInsight)
  .delete('/insights/:id', deleteInsight)
  .post('/insights/:id/shares', createInsightShare)
  .get('/insights/:id/shares', listInsightShares)
  .delete('/insights/:id/shares/:shareId', revokeInsightShare)
  .post('/feedback/surveys', createSurvey)
  .get('/feedback/surveys', listSurveys)
  .patch('/feedback/surveys/:id', updateSurvey)
  .delete('/feedback/surveys/:id', deleteSurvey)
  .get('/feedback/responses', listResponses)
  .get('/project', getProject)
  .patch('/project', updateProject)
  .patch('/project/screenshot-retention', updateScreenshotRetention)
  .post('/project/rotate-key', rotateKey)
  .delete('/events', deleteAllEvents)
  .get('/screenshots/:id', async ({ params, set }) => {
    if (!db) {
      set.status = 503
      return { error: 'database_not_configured' }
    }
    const [shot] = await db
      .select()
      .from(screenshots)
      .where(eq(screenshots.id, params.id))
      .limit(1)
    if (!shot) {
      set.status = 404
      return { error: 'screenshot_not_found' }
    }
    const file = Bun.file(path.join(SCREENSHOTS_DIR, path.basename(shot.storagePath)))
    if (!(await file.exists())) {
      set.status = 404
      return { error: 'file_missing' }
    }
    return new Response(file, { headers: { 'cache-control': 'public, max-age=3600' } })
  })

export const app = new Elysia()
  .use(cors({ origin: process.env.DASHBOARD_ORIGIN ?? true }))
  .get('/api/health', async () => {
    let database = 'not_configured'
    if (db) {
      try {
        await db.execute(sql`select 1`)
        database = 'ok'
      } catch {
        database = 'error'
      }
    }
    return {
      status: 'ok',
      service: 'tengok-api',
      database,
      timestamp: new Date().toISOString(),
    }
  })
  .post('/api/auth/register', register)
  .post('/api/auth/login', login)
  .get('/api/auth/me', me)
  .post('/api/auth/logout', logout)
  .post('/api/v1/collect', collectHandler)
  .get('/api/v1/feedback/config', feedbackConfig)
  .post('/api/v1/feedback/responses', submitFeedback)
  .post('/api/v1/replay/chunks', ingestReplayChunk)
  .get('/api/v1/public/insights/:token/data', publicInsightData)
  .get('/api/v1/public/insights/:token/screenshot', async ({ params, set }) => {
    if (!db) {
      set.status = 503
      return { error: 'database_not_configured' }
    }
    const resolved = await getPublicInsight(params.token)
    if (!resolved?.page) {
      set.status = 404
      return { error: 'invalid_or_expired_share' }
    }
    const device = resolved.insight.filters.device
    const shot = await findPageScreenshot(resolved.page.id, {
      device: device === 'all' || device === 'tablet' ? 'desktop' : device,
    })
    if (!shot) {
      set.status = 404
      return { error: 'screenshot_not_found' }
    }
    const file = Bun.file(path.join(SCREENSHOTS_DIR, path.basename(shot.storagePath)))
    if (!(await file.exists())) {
      set.status = 404
      return { error: 'file_missing' }
    }
    return new Response(file, {
      headers: {
        'content-type': file.type || 'image/jpeg',
        'cache-control': 'public, max-age=3600',
      },
    })
  })
  .use(dashboardApi)
  .get('/tengok-replay.js', () => {
    const file = Bun.file(REPLAY_SDK_PATH)
    return new Response(file, {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  })
  .get('/tengok-feedback.js', () => {
    const file = Bun.file(FEEDBACK_SDK_PATH)
    return new Response(file, {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  })
  .get('/tengok.js', () => {
    const file = Bun.file(SDK_PATH)
    return new Response(file, {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  })
  // Serve the built dashboard (SPA) from the same origin when available.
  // On a deployed instance this makes FE + BE a single origin: no CORS,
  // cookies just work.
  .get('/*', async ({ request, set }) => {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) {
      set.status = 404
      return { error: 'not_found' }
    }

    const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1))
    const candidate = path.resolve(DIST_DIR, rel)
    if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
      set.status = 403
      return { error: 'forbidden' }
    }

    const file = Bun.file(candidate)
    if (await file.exists()) {
      return new Response(file, {
        headers: file.type ? { 'content-type': file.type } : undefined,
      })
    }

    // SPA fallback: unknown routes render the dashboard shell.
    const index = Bun.file(path.join(DIST_DIR, 'index.html'))
    if (!(await index.exists())) {
      set.status = 404
      return { error: 'dashboard_not_built', hint: 'Run "bun run build".' }
    }
    return new Response(index, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  })
