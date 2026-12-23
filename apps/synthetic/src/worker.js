/**
 * Tengok synthetic worker.
 *
 * Polls due monitors in Postgres, opens each URL with Playwright (Chromium),
 * measures latency + Web Vitals (LCP/CLS), captures a screenshot and stores
 * the result in synthetic_runs.
 *
 *   bun run start            # loop, poll every 15s
 *   SYNTHETIC_ONCE=1 bun run start   # single pass (useful for testing)
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { chromium } from 'playwright'
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  events,
  lighthouseJobs,
  lighthouseReports,
  screenshots,
  syntheticMonitors,
  syntheticRuns,
} from '@tengok/db/schema'
import { runLighthouse } from './lighthouse.js'

// --- .env loader (Bun only auto-loads from cwd; walk up to the repo root) ---
function loadEnv() {
  let dir = process.cwd()
  for (let depth = 0; depth < 5; depth++) {
    const file = path.join(dir, '.env')
    if (existsSync(file)) {
      for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
        if (!match) continue
        const [, key, rawValue] = match
        if (process.env[key] !== undefined) continue
        process.env[key] = rawValue.trim().replace(/^(["'])(.*)\1$/, '$2')
      }
      return
    }
    const parent = path.dirname(dir)
    if (parent === dir) return
    dir = parent
  }
}
loadEnv()

const SCREENSHOTS_DIR = path.join(import.meta.dirname, '../../../data/screenshots')
const POLL_MS = Number(process.env.SYNTHETIC_POLL_MS ?? 15_000)
const ONCE = process.env.SYNTHETIC_ONCE === '1'
const RETENTION_DAYS = Number(process.env.EVENT_RETENTION_DAYS ?? 30)

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
}

const url = process.env.DATABASE_URL
if (!url) {
  console.error('[synthetic] DATABASE_URL is not set')
  process.exit(1)
}
// Runs under Node (Playwright is not stable on Bun), so use postgres.js
// instead of Bun's native SQL client.
const client = postgres(url, { max: 4 })
const db = drizzle(client)
mkdirSync(SCREENSHOTS_DIR, { recursive: true })

function dueMonitors() {
  return db
    .select()
    .from(syntheticMonitors)
    .where(
      and(
        eq(syntheticMonitors.enabled, true),
        or(
          eq(syntheticMonitors.runRequested, true),
          isNull(syntheticMonitors.lastRunAt),
          sql`${syntheticMonitors.lastRunAt} + make_interval(secs => ${syntheticMonitors.intervalSec}) <= now()`,
        ),
      ),
    )
}

// Data retention (PRD NFR3): purge interaction events older than the
// configured window. Runs at most once per hour.
let lastCleanup = 0
async function cleanupOldEvents() {
  if (Date.now() - lastCleanup < 3_600_000) return
  lastCleanup = Date.now()
  await db.delete(events).where(
    sql`${events.createdAt} < now() - make_interval(days => ${RETENTION_DAYS})`,
  )
}

// Lighthouse jobs (S2): pick one pending job per loop and produce a report.
async function processLighthouseJobs() {
  const [job] = await db
    .select()
    .from(lighthouseJobs)
    .where(eq(lighthouseJobs.status, 'pending'))
    .orderBy(asc(lighthouseJobs.createdAt))
    .limit(1)
  if (!job) return

  await db
    .update(lighthouseJobs)
    .set({ status: 'running', startedAt: new Date() })
    .where(eq(lighthouseJobs.id, job.id))

  try {
    const { file, summary } = await runLighthouse(job.url, { device: job.device })

    let monitorId = null
    if (job.runId) {
      const [run] = await db
        .select({ monitorId: syntheticRuns.monitorId })
        .from(syntheticRuns)
        .where(eq(syntheticRuns.id, job.runId))
        .limit(1)
      monitorId = run?.monitorId ?? null
    }

    const repoRoot = path.join(import.meta.dirname, '../../..')
    await db.insert(lighthouseReports).values({
      jobId: job.id,
      monitorId,
      runId: job.runId,
      url: summary.url,
      device: job.device,
      scores: summary.scores,
      metrics: summary.metrics,
      pageWeight: summary.pageWeight,
      audits: summary.audits,
      rawPath: path.relative(repoRoot, file).replaceAll('\\', '/'),
    })
    await db
      .update(lighthouseJobs)
      .set({ status: 'done', finishedAt: new Date() })
      .where(eq(lighthouseJobs.id, job.id))
    console.log(`[synthetic] lighthouse report ready for ${summary.url}`)
  } catch (err) {
    await db
      .update(lighthouseJobs)
      .set({
        status: 'failed',
        errorMessage: String(err?.message ?? err).slice(0, 500),
        finishedAt: new Date(),
      })
      .where(eq(lighthouseJobs.id, job.id))
    console.log(`[synthetic] lighthouse job failed: ${err?.message ?? err}`)
  }
}

async function runCheck(browser, monitor) {
  const viewport = VIEWPORTS[monitor.device] ?? VIEWPORTS.desktop
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()

  let status = 'down'
  let httpStatus = null
  let latencyMs = null
  let lcpMs = null
  let cls = null
  let errorMessage = null
  let screenshotId = null

  try {
    await page.addInitScript(() => {
      window.__vitals = { lcp: 0, cls: 0 }
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__vitals.lcp = Math.round(entry.startTime)
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.__vitals.cls += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      } catch {
        /* observer unsupported */
      }
    })

    const t0 = Date.now()
    const response = await page.goto(monitor.url, { waitUntil: 'load', timeout: 30_000 })
    latencyMs = Date.now() - t0
    httpStatus = response ? response.status() : null
    await page.waitForTimeout(700)

    const vitals = await page.evaluate(() => window.__vitals ?? {})
    lcpMs = vitals.lcp || null
    cls = typeof vitals.cls === 'number' ? Math.round(vitals.cls * 1000) / 1000 : null

    if (!response || httpStatus >= 400) status = 'down'
    else if (latencyMs > 3000 || (lcpMs ?? 0) > 2500) status = 'degraded'
    else status = 'up'

    const fileName = `${randomUUID()}.png`
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, fileName) })
    const [shot] = await db
      .insert(screenshots)
      .values({
        monitorId: monitor.id,
        storagePath: fileName,
        viewportW: viewport.width,
        viewportH: viewport.height,
        source: 'synthetic',
      })
      .returning({ id: screenshots.id })
    screenshotId = shot.id
  } catch (err) {
    status = 'down'
    errorMessage = String(err?.message ?? err).slice(0, 500)
  } finally {
    await context.close()
  }

  const [run] = await db
    .insert(syntheticRuns)
    .values({
      monitorId: monitor.id,
      status,
      httpStatus,
      latencyMs,
      lcpMs,
      cls: cls === null ? null : String(cls),
      errorMessage,
      screenshotId,
    })
    .returning()

  await db
    .update(syntheticMonitors)
    .set({ lastRunAt: new Date(), runRequested: false })
    .where(eq(syntheticMonitors.id, monitor.id))

  return run
}

console.log('[synthetic] worker started')
const browser = await chromium.launch()
let stopping = false
process.on('SIGINT', () => {
  stopping = true
})

while (!stopping) {
  await cleanupOldEvents()
  const due = await dueMonitors()
  for (const monitor of due) {
    const run = await runCheck(browser, monitor)
    console.log(
      `[synthetic] ${monitor.name} -> ${run.status} (${run.latencyMs ?? '-'} ms, LCP ${run.lcpMs ?? '-'} ms)`,
    )
  }
  await processLighthouseJobs()
  if (ONCE) break
  await new Promise((resolve) => setTimeout(resolve, POLL_MS))
}

await browser.close()
await client.end()
console.log('[synthetic] worker stopped')
