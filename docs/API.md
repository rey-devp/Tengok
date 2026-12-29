# Tengok API Reference

Base URL: `http://localhost:3001`

Semua response berformat JSON kecuali `/tengok.js` dan screenshot (PNG).

## Publik

### `GET /api/health`

```json
{ "status": "ok", "service": "tengok-api", "database": "ok", "timestamp": "..." }
```

`database`: `ok` | `error` | `not_configured`.

### `GET /tengok.js`

Snippet tracker SDK. Contoh pemasangan:

```html
<script async src="http://localhost:3001/tengok.js" data-key="tk_live_..."></script>
```

Event dikirim ke `POST /api/v1/collect` pada origin yang sama dengan `src` script.

### `POST /api/v1/collect`

Ingest batch event dari SDK.

- Auth: header `X-Tengok-Key: tk_...` **atau** query `?key=tk_...` (sendBeacon tidak bisa set header).
- Body: `{ "events": [ ... ] }` (maks 200 event per batch). Bisa berupa JSON string (dikirim SDK sebagai `text/plain`).

Event valid:

| Field | Tipe | Wajib |
|---|---|---|
| `type` | `click` \| `scroll` \| `mousemove` | ya |
| `path` | string | ya |
| `sessionId` | uuid | ya |
| `viewportW` / `viewportH` | int > 0 | ya |
| `device` | `desktop` \| `tablet` \| `mobile` | tidak (default desktop) |
| `platform` | string, mis. `web`/`webview`/`ios`/`android` | tidak (default `web`) |
| `appVersion`, `screenName`, `locale`, `elementKey` | string | tidak |
| `screenW`, `screenH` | int > 0 | tidak |
| `x` / `y` | int | tidak |
| `scrollDepth` | int 0-100 | tidak |
| `selector` | string | tidak |
| `ts` | epoch ms | tidak |

Response `200`:

```json
{ "accepted": 4, "rejected": 1 }
```

Kode error: `401` key tidak ada/salah, `422` payload invalid, `429` rate limit (60 req/menit per key), `503` database belum dikonfigurasi.

### `POST /api/auth/register`

Body `{ "name": "...", "email": "...", "password": "..." }` (password min. 8 karakter). User pertama otomatis menjadi `admin`.

- `200` + `Set-Cookie: tengok_session=<token>; HttpOnly`
- `409` email sudah terdaftar
- `422` payload tidak valid

### `POST /api/auth/login`

Body `{ "email": "...", "password": "..." }`:

- `200` + `Set-Cookie: tengok_session=<token>; HttpOnly`
- `401` email atau password salah

### `GET /api/auth/me`

```json
{ "authed": true, "user": { "id": "...", "name": "...", "email": "...", "role": "admin" }, "hasUsers": true, "dbConfigured": true }
```

### `POST /api/auth/logout`

Menghapus session dari database dan membersihkan cookie.

## Dilindungi (butuh session cookie `tengok_session`)

### `GET /api/v1/overview`

```json
{
  "stats": { "activeMonitors": 3, "totalMonitors": 4, "uptime24h": 99.2, "avgLcpMs": 1900, "sessions7d": 128 },
  "latency": [{ "t": "14:00", "p50": 380, "p95": 810 }],
  "monitors": [{ "id": "...", "name": "Homepage", "url": "...", "enabled": true, "status": "up" }],
  "topPages": [{ "id": "...", "path": "/", "events": 412, "clicks": 130 }],
  "recentRuns": [{ "id": "...", "monitorName": "Homepage", "status": "up", "latencyMs": 412, "lcpMs": 1800, "startedAt": "..." }]
}
```

### `GET /api/v1/pages`

Daftar halaman ter-track dengan agregat:

```json
{ "pages": [{ "id": "...", "path": "/demo", "events": 75, "sessions": 3, "lastSeen": "..." }] }
```

### `GET /api/v1/pages/:id/screenshot?device=desktop|tablet|mobile`

Mengembalikan screenshot halaman asli untuk viewer heatmap. Screenshot dicocokkan dari tracked page atau monitor dengan pathname yang sama; device spesifik harus cocok persis. Query opsional `viewportW` untuk memilih lebar terdekat dan `asOf` (ISO) untuk memilih capture pada/sebelum momen tersebut (fallback ke capture terbaru). `404` bila belum ada screenshot yang cocok.

### Screenshot jobs

| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/v1/pages/:id/screenshot-jobs` | Body `{ device?, reason? }` → `202 { job }`; job aktif yang sama di-deduplikasi; `409 origin_unknown` bila origin halaman belum tercatat |
| GET | `/api/v1/pages/:id/screenshot-jobs` | 5 job terbaru untuk halaman (`pending`/`running`/`done`/`failed`) |

### `GET /api/v1/pages/:id/events`

Query: `type` (`click`|`scroll`|`mousemove`, default click), `device` (`desktop`|`tablet`|`mobile`), `layoutClass` (`mobile`|`tablet`|`desktop-small`|`desktop`|`desktop-large`), `from`, `to` (ISO date), `limit` (default 2000, max 5000), serta segmentasi opsional `visitorType` (`new`|`returning`|`unknown`), `referrerHost`, `utmSource`, `utmCampaign`, dan `browser` (`chrome`|`edge`|`firefox`|`safari`|`opera`|`other`). Response menyertakan `segments` (nilai referrer/UTM/browser yang tersedia pada populasi device/periode aktif), `layouts` + `dominantLayout`, dan field segmentasi pada tiap event.

```json
{
  "page": { "id": "...", "path": "/demo" },
  "events": [{ "x": 120, "y": 80, "viewportW": 1440, "viewportH": 900, "device": "desktop", "selector": "#hero-cta", "sessionId": "...", "createdAt": "..." }],
  "summary": { "total": 25, "sessions": 3, "clicks": 30, "avgScrollDepth": 50 },
  "topElements": [{ "selector": "#hero-cta", "count": 12 }],
  "dataQuality": {
    "status": "collecting",
    "sessions": 42,
    "clicks": 42,
    "readyThreshold": 100,
    "progress": 0.42,
    "truncated": false
  },
  "meta": { "type": "click", "device": null, "limit": 2000, "truncated": false }
}
```

### `GET /api/v1/pages/:id/sessions?selector=&type=click&device=&from=&to=&limit=50`

Daftar sesi yang cocok dengan filter (mis. selector elemen yang diklik), terurut berdasarkan match terakhir. Tiap sesi berisi `matchClicks`, total klik/scroll/move, `maxScrollDepth`, `durationSec`, device/viewport terakhir, dan `selectors` teratas.

### `GET /api/v1/sessions/:sessionId/events?limit=500`

Timeline kronologis seluruh event dalam satu sesi (lintas halaman bila ada), berisi `path`, tipe, koordinat, `scrollDepth`, dan `selector`. Bukan session replay — hanya daftar event.

### Saved insights & sharing

| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/v1/insights` | Body `{ title, description?, pageId, filters }` → `201` |
| GET | `/api/v1/insights?pageId=` | Daftar insight terbaru |
| GET/PATCH/DELETE | `/api/v1/insights/:id` | Detail / update judul, deskripsi, filters / hapus |
| POST | `/api/v1/insights/:id/shares` | Body `{ label?, expiresInDays? }` → `{ share, token }` (token hanya dikembalikan sekali) |
| GET | `/api/v1/insights/:id/shares` | Daftar share (tanpa token/hash) |
| DELETE | `/api/v1/insights/:id/shares/:shareId` | Cabut tautan |
| GET | `/api/v1/public/insights/:token/data` | Publik: metadata insight + dataset current/previous sesuai filters |
| GET | `/api/v1/public/insights/:token/screenshot` | Publik: screenshot halaman sesuai device insight |

Format `filters`:

```json
{
  "mode": "click",
  "device": "all",
  "range": "30d",
  "visitorType": "all",
  "trafficSource": null,
  "browser": "all",
  "compareOn": false,
  "compareView": "current",
  "selectedSelector": null,
  "opacity": 0.85
}
```

### Feedback

| Method | Path | Keterangan |
|---|---|---|
| POST/GET | `/api/v1/feedback/surveys` | Buat / daftar survei (termasuk `responseCount`) |
| PATCH/DELETE | `/api/v1/feedback/surveys/:id` | Update / hapus survei (respons ikut terhapus) |
| GET | `/api/v1/feedback/responses?surveyId=&from=&to=` | Daftar respons terbaru (+ `pageId` bila path cocok dengan tracked page) |
| GET | `/api/v1/feedback/config?key=&survey=` | Publik: konfigurasi survei aktif untuk widget |
| POST | `/api/v1/feedback/responses?key=` | Publik: kirim `{ surveyId, sessionId?, visitorId?, path, answers }` |

Widget dipasang dengan snippet terpisah:

```html
<script async src="https://api.example.com/tengok-feedback.js"
        data-key="tk_..." data-survey-id="..."></script>
```

### Session replay

| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/v1/replay/chunks?key=` | Publik ber-API key: ingest chunk rrweb `{ sessionId, visitorId?, path, seq, recordedAt?, events[] }` (maks 2 MB/chunk, sesi maks 25 MB/10 menit) |
| GET | `/api/v1/sessions/:sessionId/replay` | Guarded: metadata sesi, daftar chunk, dan seluruh event replay terurut |

Recorder opsional dipasang terpisah:

```html
<script async src="https://api.example.com/tengok-replay.js"
        data-key="tk_..." data-sample-rate="1.0"></script>
```

Daftar sesi pada heatmap menyertakan field `replay` (`available`, `totalBytes`, `chunkCount`, `truncated`) bila sesi memiliki rekaman.

### Synthetic monitors

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/v1/synthetic/monitors` | List + `lastRun` + `spark` (10 latency terakhir) |
| POST | `/api/v1/synthetic/monitors` | Body `{ name, url, intervalSec?, device?, enabled? }` |
| GET | `/api/v1/synthetic/monitors/:id` | Detail + 100 run terakhir + `stats` (uptime, avg, p95). Query `range=24h\|7d` |
| PATCH | `/api/v1/synthetic/monitors/:id` | Partial update |
| DELETE | `/api/v1/synthetic/monitors/:id` | Hapus + cascade runs |
| POST | `/api/v1/synthetic/monitors/:id/run` | Antrikan run manual (worker mengambilnya ≤15 detik) |

Contoh create:

```json
{ "name": "Homepage", "url": "https://example.com/", "intervalSec": 300, "device": "desktop", "enabled": true }
```

### Project

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/v1/project` | `{ project: { id, name, apiKey, createdAt } }` |
| PATCH | `/api/v1/project` | Body `{ name }` |
| POST | `/api/v1/project/rotate-key` | Generate API key baru |
| DELETE | `/api/v1/events` | Hapus semua event interaksi |

### Synthetic runs & reports

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/v1/synthetic/runs?monitorId=&status=&from=&to=` | Tabel run lintas monitor (max 100) |
| POST | `/api/v1/synthetic/runs/:runId/report` | Antrikan report Lighthouse untuk run ini |
| POST | `/api/v1/synthetic/analyze` | Body `{ url, device? }` → `202 { job }` (rate limit 5/menit) |
| GET | `/api/v1/synthetic/analyze/:id` | `{ job, report }` - status `pending`/`running`/`done`/`failed` |
| GET | `/api/v1/synthetic/reports?url=&device=&from=&to=` | List report (max 50, terbaru dulu; `url` dicocokkan parsial) |
| GET | `/api/v1/synthetic/reports/:id` | Detail report: scores, metrics, pageWeight, audits, rawPath |
| GET | `/api/v1/synthetic/analyze` | 20 job analyze terakhir + `reportId` jika selesai |

Contoh report:

```json
{
  "report": {
    "id": "...",
    "url": "https://example.com/",
    "device": "desktop",
    "scores": { "performance": 96, "accessibility": 96, "bestPractices": 100, "seo": 80 },
    "metrics": { "lcp": 1098, "tbt": 62, "cls": 0, "fcp": 1040, "speedIndex": 1200, "ttfb": 39, "startRender": 500, "visuallyComplete": 3000 },
    "pageWeight": { "total": 2145, "items": [{ "type": "script", "size": 1599 }] },
    "audits": [{ "id": "lcp-discovery-insight", "category": "performance", "group": "insights", "savingsMs": 120 }],
    "rawPath": "data/reports/<uuid>.json"
  }
}
```

### `GET /api/v1/screenshots/:id`

Mengembalikan file PNG dari run synthetic (atau `404`).
