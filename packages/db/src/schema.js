import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

// NOTE: these must stay exported - drizzle-kit only discovers exported
// schema objects, otherwise it generates DROP TYPE statements for them.
export const eventType = pgEnum('event_type', ['click', 'scroll', 'mousemove'])
export const runStatus = pgEnum('run_status', ['up', 'degraded', 'down'])

export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  apiKey: text('api_key').notNull().unique(),
  screenshotRetentionDays: integer('screenshot_retention_days').notNull().default(30),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const trackedPages = pgTable(
  'tracked_pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    origin: text('origin'),
    firstSeen: timestamp('first_seen', { withTimezone: true }).defaultNow().notNull(),
    lastSeen: timestamp('last_seen', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('tracked_pages_project_path_uq').on(t.projectId, t.path)],
)

export const screenshots = pgTable(
  'screenshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id').references(() => trackedPages.id, { onDelete: 'cascade' }),
    monitorId: uuid('monitor_id'),
    storagePath: text('storage_path').notNull(),
    viewportW: integer('viewport_w').notNull(),
    viewportH: integer('viewport_h').notNull(),
    documentW: integer('document_w'),
    documentH: integer('document_h'),
    captureComplete: boolean('capture_complete').notNull().default(false),
    captureWarnings: jsonb('capture_warnings').notNull().default([]),
    device: text('device').notNull().default('desktop'),
    source: text('source').notNull().default('synthetic'),
    capturedAt: timestamp('captured_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('screenshots_page_captured_idx').on(t.pageId, t.source, t.capturedAt)],
)

export const events = pgTable(
  'events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => trackedPages.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').notNull(),
    visitorId: uuid('visitor_id'),
    visitorType: text('visitor_type').notNull().default('unknown'),
    platform: text('platform').notNull().default('web'),
    appVersion: text('app_version'),
    screenName: text('screen_name'),
    screenW: integer('screen_w'),
    screenH: integer('screen_h'),
    locale: text('locale'),
    elementKey: text('element_key'),
    referrerHost: text('referrer_host'),
    utmSource: text('utm_source'),
    utmMedium: text('utm_medium'),
    utmCampaign: text('utm_campaign'),
    browser: text('browser'),
    type: eventType('type').notNull(),
    x: integer('x'),
    y: integer('y'),
    pageX: integer('page_x'),
    pageY: integer('page_y'),
    documentW: integer('document_w'),
    documentH: integer('document_h'),
    scrollDepth: integer('scroll_depth'),
    viewportW: integer('viewport_w'),
    viewportH: integer('viewport_h'),
    device: text('device').notNull().default('desktop'),
    selector: text('selector'),
    menuKey: text('menu_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('events_page_type_created_idx').on(t.pageId, t.type, t.createdAt),
    index('events_session_idx').on(t.sessionId),
    index('events_page_visitor_created_idx').on(t.pageId, t.visitorType, t.createdAt),
    index('events_page_utm_created_idx').on(t.pageId, t.utmSource, t.createdAt),
    index('events_visitor_idx').on(t.visitorId),
    index('events_project_menu_created_idx').on(t.projectId, t.menuKey, t.createdAt),
  ],
)

export const syntheticMonitors = pgTable('synthetic_monitors', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  url: text('url').notNull(),
  intervalSec: integer('interval_sec').notNull().default(300),
  device: text('device').notNull().default('desktop'),
  enabled: boolean('enabled').notNull().default(true),
  runRequested: boolean('run_requested').notNull().default(false),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const syntheticRuns = pgTable(
  'synthetic_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    monitorId: uuid('monitor_id')
      .notNull()
      .references(() => syntheticMonitors.id, { onDelete: 'cascade' }),
    status: runStatus('status').notNull(),
    httpStatus: integer('http_status'),
    latencyMs: integer('latency_ms'),
    lcpMs: integer('lcp_ms'),
    cls: numeric('cls'),
    inpMs: integer('inp_ms'),
    errorMessage: text('error_message'),
    screenshotId: uuid('screenshot_id').references(() => screenshots.id, {
      onDelete: 'set null',
    }),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('runs_monitor_started_idx').on(t.monitorId, t.startedAt)],
)

export const screenshotJobs = pgTable(
  'screenshot_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => trackedPages.id, { onDelete: 'cascade' }),
    device: text('device').notNull().default('desktop'),
    viewportW: integer('viewport_w'),
    viewportH: integer('viewport_h'),
    reason: text('reason').notNull().default('manual'),
    status: text('status').notNull().default('pending'),
    screenshotId: uuid('screenshot_id').references(() => screenshots.id, {
      onDelete: 'set null',
    }),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    index('screenshot_jobs_status_created_idx').on(t.status, t.createdAt),
    index('screenshot_jobs_page_device_created_idx').on(t.pageId, t.device, t.createdAt),
  ],
)

export const savedInsights = pgTable('saved_insights', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  pageId: uuid('page_id').references(() => trackedPages.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  filters: jsonb('filters').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const insightShares = pgTable('insight_shares', {
  id: uuid('id').defaultRandom().primaryKey(),
  insightId: uuid('insight_id')
    .notNull()
    .references(() => savedInsights.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  label: text('label'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const surveys = pgTable('surveys', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  questions: jsonb('questions').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const surveyResponses = pgTable(
  'survey_responses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    surveyId: uuid('survey_id')
      .notNull()
      .references(() => surveys.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id'),
    visitorId: uuid('visitor_id'),
    path: text('path').notNull(),
    answers: jsonb('answers').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('responses_survey_created_idx').on(t.surveyId, t.createdAt),
    index('responses_project_created_idx').on(t.projectId, t.createdAt),
  ],
)

export const replaySessions = pgTable(
  'replay_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').notNull(),
    visitorId: uuid('visitor_id'),
    startPath: text('start_path'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    lastChunkAt: timestamp('last_chunk_at', { withTimezone: true }).notNull(),
    totalBytes: integer('total_bytes').notNull().default(0),
    chunkCount: integer('chunk_count').notNull().default(0),
    truncated: boolean('truncated').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('replay_sessions_project_session_uq').on(t.projectId, t.sessionId)],
)

export const replayChunks = pgTable(
  'replay_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    replaySessionId: uuid('replay_session_id')
      .notNull()
      .references(() => replaySessions.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    storagePath: text('storage_path').notNull(),
    byteSize: integer('byte_size').notNull(),
    eventCount: integer('event_count').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('replay_chunks_session_seq_uq').on(t.replaySessionId, t.seq)],
)

export const heatmapCells = pgTable(
  'heatmap_cells',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => trackedPages.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull(),
    layoutClass: text('layout_class').notNull(),
    platform: text('platform').notNull().default('web'),
    cellX: integer('cell_x').notNull(),
    cellY: integer('cell_y').notNull(),
    bucketStart: timestamp('bucket_start', { withTimezone: true }).notNull(),
    eventCount: integer('event_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique('heatmap_cells_key_uq').on(
      t.projectId,
      t.pageId,
      t.mode,
      t.layoutClass,
      t.platform,
      t.cellX,
      t.cellY,
      t.bucketStart,
    ),
    index('heatmap_cells_page_mode_idx').on(t.pageId, t.mode, t.layoutClass, t.bucketStart),
  ],
)

export const sessionSummaries = pgTable(
  'session_summaries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').notNull(),
    visitorId: uuid('visitor_id'),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
    pagesCount: integer('pages_count').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    scrolls: integer('scrolls').notNull().default(0),
    moves: integer('moves').notNull().default(0),
    maxScrollDepth: integer('max_scroll_depth').notNull().default(0),
    platform: text('platform').notNull().default('web'),
    device: text('device').notNull().default('desktop'),
    browser: text('browser'),
    primaryLayoutClass: text('primary_layout_class'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('session_summaries_project_session_uq').on(t.projectId, t.sessionId)],
)

export const pageDailySummaries = pgTable(
  'page_daily_summaries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => trackedPages.id, { onDelete: 'cascade' }),
    day: timestamp('day', { withTimezone: true }).notNull(),
    sessions: integer('sessions').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    scrollDepthAvg: integer('scroll_depth_avg').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('page_daily_summaries_page_day_uq').on(t.pageId, t.day)],
)

export const lighthouseJobs = pgTable('lighthouse_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  url: text('url').notNull(),
  device: text('device').notNull().default('desktop'),
  source: text('source').notNull().default('analyze'), // 'analyze' | 'run'
  runId: uuid('run_id').references(() => syntheticRuns.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('pending'), // pending | running | done | failed
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
})

export const lighthouseReports = pgTable(
  'lighthouse_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id').references(() => lighthouseJobs.id, { onDelete: 'cascade' }),
    monitorId: uuid('monitor_id').references(() => syntheticMonitors.id, {
      onDelete: 'set null',
    }),
    runId: uuid('run_id').references(() => syntheticRuns.id, { onDelete: 'set null' }),
    url: text('url').notNull(),
    device: text('device').notNull(),
    scores: jsonb('scores').notNull(),
    metrics: jsonb('metrics').notNull(),
    pageWeight: jsonb('page_weight').notNull(),
    audits: jsonb('audits').notNull(),
    rawPath: text('raw_path').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('reports_url_idx').on(t.url),
    index('reports_created_idx').on(t.createdAt),
  ],
)

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('member'), // 'admin' | 'member'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
)
