import {
  bigserial,
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

export const eventType = pgEnum('event_type', ['click', 'scroll', 'mousemove'])
export const runStatus = pgEnum('run_status', ['up', 'degraded', 'down'])

export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  apiKey: text('api_key').notNull().unique(),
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
    firstSeen: timestamp('first_seen', { withTimezone: true }).defaultNow().notNull(),
    lastSeen: timestamp('last_seen', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique('tracked_pages_project_path_uq').on(t.projectId, t.path)],
)

export const screenshots = pgTable('screenshots', {
  id: uuid('id').defaultRandom().primaryKey(),
  pageId: uuid('page_id').references(() => trackedPages.id, { onDelete: 'cascade' }),
  monitorId: uuid('monitor_id'),
  storagePath: text('storage_path').notNull(),
  viewportW: integer('viewport_w').notNull(),
  viewportH: integer('viewport_h').notNull(),
  source: text('source').notNull().default('synthetic'),
  capturedAt: timestamp('captured_at', { withTimezone: true }).defaultNow().notNull(),
})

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
    type: eventType('type').notNull(),
    x: integer('x'),
    y: integer('y'),
    scrollDepth: integer('scroll_depth'),
    viewportW: integer('viewport_w'),
    viewportH: integer('viewport_h'),
    device: text('device').notNull().default('desktop'),
    selector: text('selector'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('events_page_type_created_idx').on(t.pageId, t.type, t.createdAt),
    index('events_session_idx').on(t.sessionId),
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
