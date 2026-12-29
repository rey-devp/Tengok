<div align="center">

<img src="apps/dashboard/public/favicon.svg" alt="Tengok Logo" width="72" height="72" />

# Tengok

**Open-source, self-hosted user behavior analytics & synthetic monitoring in one lightweight dashboard.**

> _Tengok_ (Indonesian) means _to look / observe_.

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Bun](https://img.shields.io/badge/runtime-Bun%20%E2%89%A5%201.3-black.svg)](https://bun.sh)
[![React](https://img.shields.io/badge/dashboard-React%2019%20%2B%20Vite-61DAFB.svg)](https://react.dev)
[![Playwright](https://img.shields.io/badge/synthetic-Playwright-2EAD33.svg)](https://playwright.dev)
[![PostgreSQL](https://img.shields.io/badge/database-PostgreSQL%20%2F%20Neon-4169E1.svg)](https://neon.tech)

[Features](#-features) · [Architecture](#-architecture) · [Quickstart](#-quickstart) · [Configuration](#-environment-variables) · [API](#-api) · [License](#-license)

</div>

---

Tengok helps small teams answer two critical questions about every web page at once:

- **What are users doing here?** — click, scroll, and mouse-move heatmaps, session replay, and lightweight feedback surveys.
- **Is the page healthy?** — scheduled synthetic checks for uptime, latency, Core Web Vitals, Lighthouse audits, and real page screenshots.

Built with a **privacy-first** mindset: everything runs on your own infrastructure, heatmaps only record coordinates and element selectors (never input values or DOM text), and session replays mask sensitive inputs by default.

## ✨ Features

| Module | Highlights |
| :--- | :--- |
| **Heatmaps** | Click, scroll, and move modes rendered over real synthetic screenshots; device & date filters; visitor / referrer / UTM / browser segmentation; data-quality status (`no_data` → `ready`); clickable top elements with per-session event timeline; period-over-period comparison; opacity controls & scroll-depth summary |
| **Session Replay** | Optional `rrweb` recorder (`tengok-replay.js`) with input masking, chunked storage, sampling rate support, and a lazy-loaded replay player |
| **Insights & Sharing** | Save filtered heatmap views as reusable insights and share them externally via revocable share links (`/shared/insights/:token`) |
| **Feedback Surveys** | Optional survey widget (`tengok-feedback.js`) supporting rating, choice, and text questions with responses linked to sessions |
| **Synthetic Monitoring** | **Scenarios / Monitoring / Reports / Analyze** tabs: scenario CRUD, scheduled Playwright checks (desktop/mobile), run history, Lighthouse reports (scores, Web Vitals, page weight, audits), on-demand analysis, `up`/`degraded`/`down` status thresholds, and automatic page screenshots |
| **Overview Dashboard** | Uptime, average LCP, tracked sessions, latency chart, monitor status, top pages, and recent synthetic runs |
| **Lightweight SDK** | ~4 KB vanilla tracker (`tengok.js`) with batched `sendBeacon` delivery, session/visitor IDs, and automatic CSS selector generation |
| **Settings & Governance** | Project configuration, API key rotation, install snippets, configurable event retention (`EVENT_RETENTION_DAYS`), and bulk event/replay deletion |
| **Optional Auth** | Single-admin password login with HTTP-only session cookie (automatically disabled when `ADMIN_PASSWORD` is unset) |

## 🏗 Architecture

```text
Browser (tengok.js / tengok-feedback.js / tengok-replay.js)
   │  batched events & replay chunks (sendBeacon / fetch)
   ▼
Elysia API (Bun) ─────────► PostgreSQL (Neon + Drizzle ORM)
   ▲                              ▲
   │  REST / JSON                 │
Dashboard (React + Vite) ─────────┘
   ▲
   │  scheduled checks, Lighthouse & screenshots
Synthetic Worker (Playwright, Node.js)
```

| Workspace | Stack | Responsibility |
| :--- | :--- | :--- |
| `apps/api` | Bun + Elysia | REST API, auth guard, serves tracker SDKs & screenshots |
| `apps/dashboard` | React 19 + Vite + Tailwind CSS v4 | Dark-themed analytics & monitoring dashboard |
| `apps/synthetic` | Node.js + Playwright + Lighthouse | Scheduled checks, screenshots, retention cleanup |
| `packages/db` | Drizzle ORM + PostgreSQL | Shared database schema and client |
| `packages/sdk` | Vanilla JS + `rrweb` | Browser trackers (`tengok.js`, `tengok-feedback.js`, `tengok-replay.js`) |

## 📁 Repository Structure

```text
tengok/
├── apps/
│   ├── api/            # Elysia API (Bun), Drizzle migrations & seed script
│   ├── dashboard/      # React 19 + Vite + Tailwind CSS v4 dashboard
│   └── synthetic/      # Playwright & Lighthouse worker (Node.js)
├── packages/
│   ├── db/             # Shared Drizzle schema & database client
│   └── sdk/            # Browser SDKs & replay build script
├── docs/               # API reference & technical plans
├── render.yaml         # Render deployment blueprint
└── package.json        # Bun workspaces root
```

## 📋 Prerequisites

- **[Bun](https://bun.sh)** `>= 1.3` (runtime, test runner & package manager)
- **[Node.js](https://nodejs.org)** `>= 20` (for the Playwright synthetic worker)
- **PostgreSQL** ([Neon](https://neon.tech) free tier works great)

## 🚀 Quickstart

```bash
# 1. Install dependencies
bun install

# 2. Configure environment variables
cp .env.example .env
# Edit .env and fill in DATABASE_URL and DATABASE_URL_DIRECT

# 3. Run database migrations & seed the demo project
bun run --filter tengok-api db:migrate
bun run --filter tengok-api seed

# 4. Install Chromium for the synthetic worker
cd apps/synthetic
bunx playwright install chromium
cd ../..

# 5. Start services (all-in-one or separate terminals for dev)
bun run start:all      # API + dashboard build + synthetic worker in one process

# Or for local development with hot reload:
bun run dev:api        # http://localhost:3001/api/health
bun run dev:synthetic  # polls scheduled checks, aggregations & retention every 15s
bun run dev:dashboard  # http://localhost:5173
```

Open the dashboard, navigate to **Demo site**, enable tracking, and interact with the page — events will appear under **Heatmaps** within a few seconds.

## 📲 Installation (Web & Mobile)

All installation paths send the same event contract to `POST /api/v1/collect`.

### 1. Standard website (Script tag)

```html
<script async src="https://api.example.com/tengok.js"
        data-key="tk_..."></script>
```

Optional attributes: `data-platform="web"`, `data-app-version="1.0.0"`.

### 2. SPA / Bundled app (`@tengok/sdk`)

```ts
import { initTengok } from '@tengok/sdk'

initTengok({
  key: process.env.NEXT_PUBLIC_TENGOK_KEY!,
  endpoint: 'https://api.example.com/api/v1/collect',
  platform: 'web',
})
```

### 3. Mobile WebView / Hybrid

Load `tengok.js` inside the WebView and initialize via `window.TengokBridge.init(...)` or postMessage `{ type: 'tengok:init', payload: { key, endpoint, platform: 'webview', appVersion } }`. Dispatch `tengok:screen` when switching routes to reset scroll depth per screen. See `examples/webview-demo.html` for a runnable example.

### 4. Mobile Native (Skeleton SDKs)

- **Android (Kotlin):** [`packages/sdk-android`](packages/sdk-android/README.md)
- **iOS (Swift):** [`packages/sdk-ios`](packages/sdk-ios/README.md)

## 🚢 Single-Service Deployment (Render)

`render.yaml` deploys the dashboard static build, Elysia API, SDK endpoints, and Node.js Playwright worker as **one Web Service**:

- **Build command:** `bun install && bun run build && cd apps/synthetic && bunx playwright install --with-deps chromium`
- **Start command:** `bun run start:all` (runs `scripts/start-all.mjs`, forwarding `SIGINT`/`SIGTERM` and restarting the worker if it exits unexpectedly)
- **Health check:** `/api/health`
- **Storage note:** Screenshots and session replays require a persistent disk or object storage in production.

## ⚙ Environment Variables

| Variable | Required | Used by | Description |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Yes | API, worker | Pooled PostgreSQL connection string |
| `DATABASE_URL_DIRECT` | Recommended | `drizzle-kit` | Direct PostgreSQL connection string for migrations |
| `PORT` / `API_PORT` | No | API | Server port (`PORT` takes precedence, default: `3001`) |
| `DASHBOARD_ORIGIN` | No | API | Allowed CORS origin (default: reflects request origin) |
| `ADMIN_PASSWORD` | No | API | Enables dashboard login & session guard when set |
| `EVENT_RETENTION_DAYS` | No | worker | Event retention window in days (default: `30`) |
| `REPLAY_RETENTION_DAYS` | No | worker | Replay retention window in days (default: `30`) |
| `SCREENSHOT_RETENTION_DAYS` | No | worker | Default screenshot retention (per-project DB setting `7`/`30` takes precedence) |
| `SCREENSHOT_ALLOW_PRIVATE_ORIGINS` | No | worker | Set `true` in local dev to capture `localhost`/private URLs |
| `TENGOK_API_URL` | No | dashboard (dev) | Vite proxy target (default: `http://localhost:3001`) |

## 🛠 Scripts

| Command | Description |
| :--- | :--- |
| `bun run start:all` | Start API (with built dashboard) + synthetic worker under one supervisor |
| `bun run dev:api` | Start the Elysia API in watch mode |
| `bun run dev:dashboard` | Start the Vite dashboard dev server |
| `bun run dev:synthetic` | Start the Playwright synthetic worker loop |
| `bun run --filter tengok-api db:migrate` | Apply Drizzle database migrations |
| `bun run --filter tengok-api seed` | Seed the initial demo project |
| `bun run --filter tengok-sdk build:replay` | Rebuild the `rrweb` session replay bundle |
| `bun run build` | Production build of the dashboard |
| `bun test` | Run unit tests across workspaces |

## 📡 API

Full endpoint documentation is available in **[docs/API.md](docs/API.md)**.

- **Public endpoints**: `GET /api/health`, `POST /api/v1/collect`, `POST /api/v1/replay/chunks`, `GET /api/v1/feedback/config`, `POST /api/v1/feedback/responses`, `GET /api/v1/public/insights/:token/data`, `GET /api/v1/public/insights/:token/screenshot`, `GET /tengok.js`, `GET /tengok-feedback.js`, `GET /tengok-replay.js`, and `/api/auth/*`.
- **Guarded endpoints** (when `ADMIN_PASSWORD` is set): all dashboard endpoints under `/api/v1/*`.

## ⚠ Known Limitations

- Heatmap screenshots are captured by synthetic runs matched by path and device. Very tall pages (`> 12,000px`) fall back to a viewport screenshot.
- `INP` is not measured during automated synthetic checks because no real user interaction occurs; `LCP` and `CLS` are recorded.
- Single project per instance (multi-tenancy is out of scope).
- Auth sessions are stored in memory and reset when the API restarts.

## 📄 License

Licensed under the [Apache License 2.0](LICENSE) — Copyright 2026 `rey-devp`.
