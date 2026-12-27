# Tengok

Open-source, self-hosted user behavior analytics: **heatmaps + synthetic monitoring** in one lightweight dashboard.

> _Tengok_ (Indonesian) means to look / observe.

Tengok helps small teams answer two questions about a web page at once:

- **What are users doing here?** - click / scroll / mouse-move heatmaps over a page snapshot.
- **Is the page healthy?** - scheduled synthetic checks (uptime, latency, Web Vitals, screenshots).

Built with a privacy-first mindset: everything runs on your own infrastructure, the tracker only records coordinates and element selectors (never input values or DOM text).

## Features

| Area                     | Detail                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Heatmaps**             | Click / scroll / move modes over real synthetic screenshots, device + date filters, visitor/referrer/UTM/browser segmentation, data-quality status (no data → ready), clickable top elements with a per-session event timeline, period-over-period comparison, opacity, top elements, scroll-depth summary                                                                                                                   |
| **Synthetic monitoring** | Tab **Scenarios / Monitoring / Reports / Analyze**: CRUD scenario, scheduled Playwright checks (desktop/mobile), run history, Lighthouse reports (audit scores, metrics, page weight, insights) + on-demand analyze, up/degraded/down thresholds, screenshots |
| **Overview**             | Uptime, average LCP, tracked sessions, latency chart, monitor status, top pages, recent runs                                                                                                                                                                  |
| **SDK**                  | ~4 KB vanilla tracker: batched `sendBeacon` delivery, session id, selector generation                                                                                                                                                                         |
| **Feedback**             | Optional survey widget (rating/choice/text) with responses linked to sessions |
| **Session replay**       | Optional rrweb recorder snippet; masked inputs, chunked gzip storage, lazy-loaded player |
| **Settings**             | Project name, API key rotate, install snippet, data retention + delete events                                                                                                                                                                                 |
| **Auth (optional)**      | Single-admin password login with HTTP-only session cookie; disabled unless `ADMIN_PASSWORD` is set                                                                                                                                                            |
| **Retention**            | Events older than `EVENT_RETENTION_DAYS` (default 30) are purged hourly by the worker                                                                                                                                                                         |

## Architecture

```
SDK (browser)
   |  batched events (sendBeacon, text/plain)
   v
Elysia API (Bun) <-------- PostgreSQL (Neon)
   ^                          ^
   |  REST / JSON             | Drizzle ORM
   |                          |
Dashboard (React + Vite) ---+
   ^
   |  runs + screenshots
Synthetic worker (Playwright, Node)
```

- `apps/api` - Bun + Elysia REST API, serves `tengok.js`, stores screenshots.
- `apps/dashboard` - React 19 + Vite + Tailwind CSS v4, Sentry-inspired dark theme.
- `apps/synthetic` - Playwright worker, runs under **Node** (Playwright is not stable on Bun yet).
- `packages/db` - Drizzle schema + client shared by API and worker.
- `packages/sdk` - browser tracker.

## Repo structure

```
tengok/
├── apps/
│   ├── api/          # Elysia API (Bun)
│   ├── dashboard/    # React + Vite + Tailwind
│   └── synthetic/    # Playwright worker (Node)
├── packages/
│   ├── db/           # Drizzle schema + client
│   └── sdk/          # tengok.js tracker
├── docs/             # PRD, API reference, demo guide, TA notes
└── package.json      # Bun workspace
```

## Prerequisites

- [Bun](https://bun.sh) >= 1.3 (runtime + package manager)
- Node.js >= 20 (only for the synthetic worker / Playwright)
- PostgreSQL - [Neon](https://neon.tech) free tier works well

## Quickstart

```bash
bun install

# 1. configure environment
cp .env.example .env    # fill DATABASE_URL / DATABASE_URL_DIRECT from Neon

# 2. create tables + demo project
cd apps/api
bun run db:migrate
bun run seed
cd ../..

# 3. install the Chromium browser for the worker
cd apps/synthetic
bunx playwright install chromium
cd ../..

# 4. run the three services (separate terminals)
bun run dev:api        # http://localhost:3001/api/health
bun run dev:synthetic  # scheduled checks (polls every 15s)
bun run dev:dashboard  # http://localhost:5173
```

Open the dashboard, go to **Demo site**, enable tracking and interact with the page - events appear under **Heatmaps** within a few seconds.

## Environment variables

| Variable               | Required    | Used by         | Description                                        |
| ---------------------- | ----------- | --------------- | -------------------------------------------------- |
| `DATABASE_URL`         | yes         | API, worker     | Pooled Postgres connection string                  |
| `DATABASE_URL_DIRECT`  | recommended | drizzle-kit     | Direct connection string for migrations            |
| `API_PORT`             | no          | API             | Default `3001`                                     |
| `DASHBOARD_ORIGIN`     | no          | API             | CORS origin, default reflects request              |
| `ADMIN_PASSWORD`       | no          | API             | Enables login + session guard when set             |
| `EVENT_RETENTION_DAYS` | no          | worker          | Event retention window, default `30`               |
| `TENGOK_API_URL`       | no          | dashboard (dev) | Vite proxy target, default `http://localhost:3001` |

## Scripts

| Command                 | Description                                    |
| ----------------------- | ---------------------------------------------- |
| `bun run dev:dashboard` | Vite dev server                                |
| `bun run dev:api`       | API with watch mode                            |
| `bun run dev:synthetic` | Synthetic worker loop                          |
| `bun run build`         | Production build of the dashboard              |
| `bun test`              | Unit tests (auth, payload parsing, formatting) |

## API

Full reference: [docs/API.md](docs/API.md). Quick summary:

- Public: `GET /api/health`, `POST /api/v1/collect`, `GET /tengok.js`, `POST/GET /api/auth/login|me|logout`
- Guarded when auth is enabled: everything under `/api/v1` (overview, pages, events, monitors, project, screenshots)

## Testing

- Unit tests: `bun test` (auth flow, beacon payload parsing, dashboard formatting helpers).
- Manual E2E during development: SDK events verified in the browser, synthetic runs verified for `up` / `degraded` / `down`, login flow verified through the Vite proxy.
- The Playwright worker can be run once with `SYNTHETIC_ONCE=1 bun run dev:synthetic`.

## Known limitations

- Heatmap screenshots come from synthetic runs matched by path/device; pages without a captured screenshot show an empty state instead of a mock backdrop. Very long pages (>12,000px) fall back to a viewport screenshot.
- INP is not measured by the synthetic check (no interaction happens); only LCP and CLS are recorded.
- Single project per instance (multi-tenancy is out of scope).
- Auth sessions live in memory and reset when the API restarts.
- No session replay.

## License

[Apache 2.0](LICENSE)
