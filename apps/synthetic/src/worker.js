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
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { chromium } from 'playwright'
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  events,
  lighthouseJobs,
  lighthouseReports,
  projects,
  replaySessions,
  screenshotJobs,
  screenshots,
  syntheticMonitors,
  syntheticRuns,
  trackedPages,
} from '@tengok/db/schema'
import { rebuildAggregates } from './aggregate.js'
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
const REPLAY_RETENTION_DAYS = Number(process.env.REPLAY_RETENTION_DAYS ?? 30)
const REPLAYS_DIR = path.join(import.meta.dirname, '../../../data/replays')

function pathnameOf(url) {
  try {
    return new URL(url).pathname || '/'
  } catch {
    return '/'
  }
}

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

let lastScreenshotCleanup = 0
async function cleanupOldScreenshots() {
  if (Date.now() - lastScreenshotCleanup < 3_600_000) return
  lastScreenshotCleanup = Date.now()

  const projectRows = await db
    .select({ id: projects.id, retentionDays: projects.screenshotRetentionDays })
    .from(projects)
  const retentionByProject = new Map(
    projectRows.map((p) => [p.id, [7, 30].includes(p.retentionDays) ? p.retentionDays : 30]),
  )
  if (!retentionByProject.size) return

  const shots = await db
    .select({
      id: screenshots.id,
      pageId: screenshots.pageId,
      projectId: trackedPages.projectId,
      storagePath: screenshots.storagePath,
      capturedAt: screenshots.capturedAt,
      device: screenshots.device,
      documentW: screenshots.documentW,
    })
    .from(screenshots)
    .leftJoin(trackedPages, eq(screenshots.pageId, trackedPages.id))
    .orderBy(screenshots.capturedAt)

  // Keep the newest screenshot per (page, device) as the active backdrop.
  const activeKeys = new Set()
  for (const shot of [...shots].reverse()) {
    if (!shot.pageId) continue
    const key = `${shot.pageId}|${shot.device}`
    if (!activeKeys.has(key)) activeKeys.add(key)
  }

  const expiredIds = []
  for (const shot of shots) {
    const retentionDays = retentionByProject.get(shot.projectId) ?? 30
    const ageMs = Date.now() - new Date(shot.capturedAt).getTime()
    if (ageMs <= retentionDays * 86_400_000) continue
    const key = shot.pageId ? `${shot.pageId}|${shot.device}` : null
    const isOnlyActive = key && activeKeys.has(key) && shots.filter((s) => s.pageId === shot.pageId && s.device === shot.device).length === 1
    if (isOnlyActive) continue
    expiredIds.push(shot)
  }
  if (!expiredIds.length) return

  for (const shot of expiredIds) {
    try {
      const file = path.join(SCREENSHOTS_DIR, path.basename(shot.storagePath))
      if (existsSync(file)) rmSync(file, { force: true })
    } catch {
      /* already gone */
    }
  }
  await db.delete(screenshots).where(
    inArray(
      screenshots.id,
      expiredIds.map((s) => s.id),
    ),
  )
  console.log(`[synthetic] screenshot retention removed ${expiredIds.length} screenshot(s)`)
}

let lastAggregateRun = 0
async function runAggregations() {
  if (Date.now() - lastAggregateRun < 15 * 60_000) return
  lastAggregateRun = Date.now()
  const projectRows = await db.select({ id: projects.id }).from(projects)
  if (!projectRows.length) return
  const result = await rebuildAggregates(
    db,
    projectRows.map((p) => p.id),
  )
  console.log(`[synthetic] aggregates rebuilt: ${result.events} events -> ${result.cells} cells`)
}

let lastReplayCleanup = 0
async function cleanupOldReplays() {
  if (Date.now() - lastReplayCleanup < 3_600_000) return
  lastReplayCleanup = Date.now()
  const expired = await db
    .select({ id: replaySessions.id, sessionId: replaySessions.sessionId })
    .from(replaySessions)
    .where(
      sql`${replaySessions.lastChunkAt} < now() - make_interval(days => ${REPLAY_RETENTION_DAYS})`,
    )
  if (!expired.length) return
  for (const row of expired) {
    try {
      rmSync(path.join(REPLAYS_DIR, row.sessionId), { recursive: true, force: true })
    } catch {
      /* already gone */
    }
  }
  await db.delete(replaySessions).where(
    inArray(
      replaySessions.id,
      expired.map((r) => r.id),
    ),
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

function isPrivateHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.local') || host === '::1') return true
  if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true
  const parts = host.split('.')
  if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
    const [a, b] = parts.map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  return false
}

function buildCaptureUrl(origin, pagePath) {
  const base = String(origin || '').replace(/\/+$/, '')
  const url = new URL(pagePath.startsWith('/') ? pagePath : `/${pagePath}`, base)
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol')
  if (url.username || url.password) throw new Error('embedded credentials are not allowed')
  const allowPrivate = process.env.SCREENSHOT_ALLOW_PRIVATE_ORIGINS === 'true'
  if (!allowPrivate && isPrivateHostname(url.hostname)) {
    throw new Error('private origins are blocked (set SCREENSHOT_ALLOW_PRIVATE_ORIGINS=true for local dev)')
  }
  return url.toString()
}

async function readPageDimensions(page) {
  return page.evaluate(() => ({
    width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
    height: Math.max(document.documentElement.scrollHeight, window.innerHeight),
  }))
}

/**
 * Warm up lazy/reveal-on-scroll content before a full-page capture.
 * Scrolls stepwise to the bottom (with pauses so IntersectionObserver
 * driven content can render), waits for images/fonts and a stable
 * document height, then returns to the top. Returns warnings instead
 * of failing the capture when warmup cannot fully complete.
 */
async function warmupPageForCapture(page, viewport) {
  const warnings = []
  const deadline = Date.now() + 20_000

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
  } catch {
    /* older pages may reject media emulation */
  }

  try {
    await page.evaluate(() => document.fonts?.ready)
  } catch {
    warnings.push('fonts_not_ready')
  }

  try {
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {
      warnings.push('network_not_idle')
    })

    let lastHeight = 0
    let stableRounds = 0
    for (let step = 0; step < 60; step++) {
      const atBottom = await page.evaluate(() => {
        const vh = window.innerHeight
        window.scrollBy(0, Math.floor(vh * 0.8))
        return window.scrollY + vh >= document.documentElement.scrollHeight - 2
      })
      await page.waitForTimeout(250)
      await page.evaluate(() =>
        Promise.all(
          [...document.images]
            .filter((img) => !img.complete)
            .map((img) => img.decode().catch(() => {})),
        ).catch(() => {}),
      )
      const dims = await readPageDimensions(page)
      if (dims.height === lastHeight) {
        stableRounds += 1
        if (stableRounds >= 2 && atBottom) break
      } else {
        stableRounds = 0
      }
      lastHeight = dims.height
      if (Date.now() > deadline) {
        warnings.push('scroll_warmup_timeout')
        break
      }
      if (atBottom && stableRounds >= 2) break
    }
  } catch (err) {
    warnings.push(`warmup_failed:${String(err?.message ?? err).slice(0, 80)}`)
  }

  try {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(150)
  } catch {
    /* landing position does not affect the capture */
  }
  void viewport
  return warnings
}

async function captureScreenshot(page, { viewport, pageId = null, monitorId = null, device, source }) {
  const warnings = await warmupPageForCapture(page, viewport)
  const dimensions = await readPageDimensions(page)
  const tooTall = dimensions.height > 12_000
  const fileName = `${randomUUID()}.jpg`
  const screenshotPath = path.join(SCREENSHOTS_DIR, fileName)
  if (tooTall) {
    // Avoid an extremely tall image for very long pages.
    warnings.push('truncated_height')
    await page.screenshot({ path: screenshotPath, type: 'jpeg', quality: 75 })
  } else {
    await page.screenshot({ path: screenshotPath, type: 'jpeg', quality: 75, fullPage: true })
  }

  const imageSize = await page.evaluate(() => ({
    w: Math.max(document.documentElement.scrollWidth, window.innerWidth),
    h: Math.max(document.documentElement.scrollHeight, window.innerHeight),
  }))

  const [shot] = await db
    .insert(screenshots)
    .values({
      pageId,
      monitorId,
      storagePath: fileName,
      viewportW: viewport.width,
      viewportH: viewport.height,
      documentW: imageSize.w,
      documentH: imageSize.h,
      device: device === 'mobile' ? 'mobile' : 'desktop',
      source,
      captureComplete: warnings.length === 0,
      captureWarnings: warnings,
    })
    .returning({ id: screenshots.id })
  return shot
}

async function processScreenshotJobs(browser) {
  const [job] = await db
    .select({
      id: screenshotJobs.id,
      pageId: screenshotJobs.pageId,
      device: screenshotJobs.device,
      origin: trackedPages.origin,
      path: trackedPages.path,
    })
    .from(screenshotJobs)
    .leftJoin(trackedPages, eq(screenshotJobs.pageId, trackedPages.id))
    .where(eq(screenshotJobs.status, 'pending'))
    .orderBy(asc(screenshotJobs.createdAt))
    .limit(1)
  if (!job) return

  await db
    .update(screenshotJobs)
    .set({ status: 'running', startedAt: new Date() })
    .where(eq(screenshotJobs.id, job.id))

  const viewport = VIEWPORTS[job.device] ?? VIEWPORTS.desktop
  const context = await browser.newContext({ viewport })
  try {
    if (!job.origin) throw new Error('tracked page has no recorded origin')
    const url = buildCaptureUrl(job.origin, job.path || '/')
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'load', timeout: 30_000 })
    await page.waitForTimeout(700)
    const shot = await captureScreenshot(page, {
      viewport,
      pageId: job.pageId,
      device: job.device,
      source: 'page_capture',
    })
    await db
      .update(screenshotJobs)
      .set({ status: 'done', screenshotId: shot.id, finishedAt: new Date() })
      .where(eq(screenshotJobs.id, job.id))
    console.log(`[synthetic] screenshot captured for ${job.path} (${job.device})`)
  } catch (err) {
    await db
      .update(screenshotJobs)
      .set({
        status: 'failed',
        errorMessage: String(err?.message ?? err).slice(0, 500),
        finishedAt: new Date(),
      })
      .where(eq(screenshotJobs.id, job.id))
    console.log(`[synthetic] screenshot job failed: ${err?.message ?? err}`)
  } finally {
    await context.close()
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

    const [tracked] = await db
      .select({ id: trackedPages.id })
      .from(trackedPages)
      .where(
        and(
          eq(trackedPages.projectId, monitor.projectId),
          eq(trackedPages.path, pathnameOf(monitor.url)),
        ),
      )
      .limit(1)

    const shot = await captureScreenshot(page, {
      viewport,
      pageId: tracked?.id ?? null,
      monitorId: monitor.id,
      device: monitor.device,
      source: 'synthetic',
    })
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
const handleStop = () => {
  stopping = true
}
process.on('SIGINT', handleStop)
process.on('SIGTERM', handleStop)

while (!stopping) {
  await cleanupOldEvents()
  await cleanupOldReplays()
  await cleanupOldScreenshots()
  await runAggregations()
  const due = await dueMonitors()
  for (const monitor of due) {
    const run = await runCheck(browser, monitor)
    console.log(
      `[synthetic] ${monitor.name} -> ${run.status} (${run.latencyMs ?? '-'} ms, LCP ${run.lcpMs ?? '-'} ms)`,
    )
  }
  await processScreenshotJobs(browser)
  await processLighthouseJobs()
  if (ONCE) break
  await new Promise((resolve) => setTimeout(resolve, POLL_MS))
}

await browser.close()
await client.end()
console.log('[synthetic] worker stopped')
