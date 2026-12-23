# PRD — Tengok

**Version:** 1.0 (Draft)
**Date:** 23 Desember 2026
**Author:** Internship project
**Status:** Approved for planning

---

## 1. Ringkasan Produk

**Tengok** adalah tools analytics perilaku pengguna berbasis web yang ringan, self-hosted, dan privacy-first. Tengok menggabungkan dua kemampuan yang biasanya terpisah di produk lain:

1. **Heatmaps** — visualisasi interaksi user (klik, scroll, gerakan mouse) di atas tampilan halaman.
2. **Synthetic Monitoring** — pengecekan otomatis terjadwal yang mensimulasikan pengunjung untuk mengukur ketersediaan, latensi, dan Web Vitals sebuah halaman.

Nama "Tengok" berasal dari bahasa Indonesia yang berarti *melihat* / *memantau*.

**Referensi pembanding:** PostHog, Matomo (open source), Hotjar, Contentsquare (komersial), Checkly/Datadog Synthetics (monitoring).

---

## 2. Latar Belakang & Masalah

- Tools heatmap populer seperti Hotjar/Contentsquare mahal, tertutup, dan menyimpan data di vendor.
- Alternatif open source (PostHog, Matomo) tidak menawarkan synthetic monitoring, dan heatmap di Matomo adalah plugin berbayar.
- Synthetic monitoring tools (Checkly, Datadog) tidak tahu apa yang dilakukan user di halaman.
- Pengguna (developer / tim produk kecil) butuh satu dashboard ringan yang menjawab dua pertanyaan sekaligus: *"Apakah halaman sehat?"* dan *"Apa yang user lakukan di halaman itu?"*

---

## 3. Tujuan & Non-Tujuan

### Tujuan (Magang 1)
- G1: Mengumpulkan event interaksi user via snippet JS ringan.
- G2: Menampilkan heatmap klik/scroll/mouse di atas screenshot halaman.
- G3: Menjalankan synthetic check terjadwal (uptime, latency, Web Vitals) dengan histori.
- G4: Menyediakan dashboard gelap bergaya Sentry yang konsisten.

### Non-Tujuan (Magang 1)
- Session replay.
- Analytics RUM penuh (Core Web Vitals dari user asli) → masuk **TA**.
- Survey/feedback widget, A/B testing, funnel.
- Multi-tenant / billing / SaaS.
- SDK mobile.
- AI insight.

---

## 4. Pengguna

| Persona | Kebutuhan |
|---|---|
| Developer kecil / pemilik situs | Tahu halaman mana yang lambat/down dan di mana user klik |
| Tim produk/UX | Melihat pola scroll & klik tanpa kirim data ke pihak ketiga |
| Mahasiswa/dosen (konteks magang) | Studi kasus implementasi yang bisa dilanjutkan ke TA |

---

## 5. Lingkup Rilis Magang 1

| ID | Fitur | Prioritas |
|---|---|---|
| F1 | SDK Tracker (snippet) | Must |
| F2 | Collector API + penyimpanan event | Must |
| F3 | Heatmap Viewer | Must |
| F4 | Synthetic Monitoring (CRUD + runner + histori) | Must |
| F5 | Overview Dashboard | Should |
| F6 | Settings & Installation | Should |
| F7 | Auth sederhana (single admin) | Could |
| F8 | Demo site lokal | Should |

---

## 6. Kebutuhan Fungsional

### F1. SDK Tracker (`packages/sdk`)
- FR1.1 Dipasang dengan satu tag: `<script src="tengok.js" data-key="tk_xxx"></script>`.
- FR1.2 Mengumpulkan event: `click` (x, y, selector), `scroll` (kedalaman %), `mousemove` (throttle ≥ 250 ms).
- FR1.3 Mengirim metadata per event: URL/path, viewport width/height, device type (desktop/mobile/tablet), session ID (sessionStorage), timestamp.
- FR1.4 Event dibatch dan dikirim via `navigator.sendBeacon` setiap 5 detik atau saat `pagehide`.
- FR1.5 Ukuran bundle ≤ 10 KB (gzip).
- FR1.6 Tidak menangkap nilai input; hanya selector elemen.

### F2. Collector API
- FR2.1 `POST /api/v1/collect` menerima batch event (JSON) dengan header `X-Tengok-Key`.
- FR2.2 Validasi payload dengan Zod; event tidak valid ditolak per item, batch tetap diproses.
- FR2.3 Normalisasi URL menjadi `path` dan upsert `tracked_pages`.
- FR2.4 Rate limit sederhana per API key (mis. 60 req/menit).

### F3. Heatmap Viewer
- FR3.1 Daftar halaman ter-track: thumbnail screenshot, URL, jumlah event, jumlah sesi, last seen.
- FR3.2 Viewer menampilkan screenshot halaman sebagai latar dan overlay gradient (biru→merah) di canvas.
- FR3.3 Mode toggle: **Click / Scroll / Mouse Move**.
- FR3.4 Filter: device, rentang tanggal.
- FR3.5 Koordinat dinormalisasi terhadap viewport screenshot agar akurat saat ukuran layar berbeda-beda.
- FR3.6 Panel statistik: total klik, sesi, rata-rata scroll depth, top 5 elemen paling diklik.
- FR3.7 Indikator kepercayaan data: jika sesi < 10 tampilkan badge "data terbatas".

### F4. Synthetic Monitoring
- FR4.1 CRUD monitor: nama, URL, interval (5 m / 15 m / 1 jam), device viewport (Desktop/Mobile), enabled.
- FR4.2 Worker Playwright berjalan terjadwal dan mencatat per run: status HTTP, latency, LCP, CLS, INP, screenshot, status (`up` / `degraded` / `down`).
- FR4.3 Threshold: `down` jika HTTP ≥ 400 atau timeout > 30 detik; `degraded` jika latency > 3 detik atau LCP > 2.5 detik.
- FR4.4 Halaman detail monitor: uptime %, rata-rata & p95 latency, grafik latency, timeline uptime, grafik Web Vitals, tabel histori run.
- FR4.5 Tombol "Run now" untuk trigger manual.
- FR4.6 Screenshot run dapat dilihat di modal.

### F5. Overview Dashboard
- FR5.1 Kartu statistik: monitor aktif, uptime 24 jam, rata-rata LCP, sesi ter-track 7 hari.
- FR5.2 Grafik latency 24 jam gabungan.
- FR5.3 Daftar monitor dengan status pill.
- FR5.4 Top halaman berdasarkan klik (7 hari) dan 5 run synthetic terakhir.

### F6. Settings & Installation
- FR6.1 Project name dan API key (tampil, copy, regenerate).
- FR6.2 Blok snippet instalasi yang bisa dicopy.
- FR6.3 Info retensi data dan tombol hapus event.

### F7. Auth (opsional MVP)
- FR7.1 Login single admin dengan cookie session.

### F8. Demo Site
- FR8.1 Halaman lokal berisi tombol, link, form, dan konten panjang untuk menguji SDK dan heatmap.

---

## 7. Desain Halaman (Information Architecture)

### Layout global
- **Sidebar kiri** gelap (ala Sentry): logo "Tengok", nav: Overview, Synthetic, Heatmaps, Settings. Bawah: badge versi + status.
- **Topbar**: project selector, date range picker, device filter, avatar.
- **Konten**: kartu `--surface` di atas `--bg`, heading tebal, status pill berwarna.

### P1. `/login`
Kartu tengah, logo Tengok, email + password, tombol ungu.

### P2. `/` Overview
```
[ Stat: Monitors ] [ Stat: Uptime 24h ] [ Stat: Avg LCP ] [ Stat: Sessions 7d ]
[ Latency chart 24h ........................ ] [ Monitor list + status pill ]
[ Top pages by clicks (mini bar)            ] [ Recent synthetic runs (tabel)]
```

### P3. `/synthetic` List
Header "Synthetic Monitoring" + CTA "New monitor". Kartu/baris per monitor: nama, URL, interval, device, status pill, latency terakhir, sparkline, aksi (pause/delete). Empty state dengan ilustrasi.

### P4. `/synthetic/new`
Form: nama, URL (validasi), interval, device, enabled toggle, tombol "Create monitor".

### P5. `/synthetic/:id` Detail
```
[ Nama + URL + status pill        [Run now] [Pause] [Edit] ]
[ Uptime % ] [ Avg latency ] [ p95 ] [ LCP ] [ CLS ] [ INP ]
[ Latency line chart ...................... ] [ Uptime timeline bar ]
[ Web Vitals chart ........................ ] [ Screenshot terakhir  ]
[ Run history table: time | status | HTTP | latency | LCP | screenshot ]
```

### P6. `/heatmaps` List
Grid kartu per halaman: thumbnail screenshot, URL, total event, sesi, last seen, chip device. Search bar URL.

### P7. `/heatmaps/:pageId` Viewer
```
[ Toolbar: (Click|Scroll|Move)  Device  Date range  Opacity  Refresh ]
[ Canvas heatmap (screenshot + overlay)          ] [ Stats panel      ]
[ Legend gradient                                 ] [ Top elements     ]
                                                   [ Insight card     ]
```

### P8. `/settings`
Tabs: Project (name, API key), Installation (snippet), Data (retensi, hapus), Profile.

### P9. `/demo`
Halaman uji dengan area tombol, link, form, dan konten panjang.

---

## 8. Arsitektur Sistem

```
SDK (browser)
   │  batch events (sendBeacon)
   ▼
Elysia API (Bun) ─────────► PostgreSQL (Neon)
   ▲                             ▲
   │  REST                       │ Drizzle ORM
Dashboard React (Vite) ──────────┘
   ▲
   │  hasil run + screenshot
Synthetic Worker (Playwright, Node)
```

- Monorepo Bun workspace.
- Screenshot disimpan di filesystem lokal (`data/screenshots`) dan di-serve statis; untuk deployment gunakan object storage (S3/R2).
- Scheduler synthetic: `setInterval` worker atau cron.

---

## 9. Tech Stack

| Layer | Teknologi |
|---|---|
| Runtime & package manager | **Bun** |
| Frontend | **React + Vite (JavaScript)** + Tailwind CSS |
| Chart | Recharts + Canvas API (heatmap) |
| Backend | **Elysia** |
| ORM | Drizzle ORM |
| Database | **PostgreSQL (Neon)** |
| Synthetic runner | Playwright (Chromium) dijalankan dengan Node |
| Validasi | Zod |
| Lint/format | Biome |

### Catatan Neon
- Gunakan connection string **pooled** (PgBouncer) untuk Elysia; connection string *direct* hanya untuk migrasi.
- Free tier cukup untuk magang; aktifkan `sslmode=require`.
- Screenshot **tidak** disimpan di DB (blob terlalu besar) — pakai filesystem/object storage.
- Local dev tetap bisa memakai Postgres lokal (Docker) dengan `DATABASE_URL` yang sama.

---

## 10. Model Data (ringkas)

```sql
projects (id uuid pk, name text, api_key text unique, created_at timestamptz)

tracked_pages (id uuid pk, project_id fk, path text, first_seen, last_seen,
               unique(project_id, path))

screenshots (id uuid pk, page_id fk, storage_path text, viewport_w int,
             viewport_h int, captured_at timestamptz, source text)

events (id bigserial pk, project_id fk, page_id fk, session_id uuid,
        type text check(type in ('click','scroll','mousemove')),
        x int, y int, scroll_depth int, viewport_w int, viewport_h int,
        device text, selector text, created_at timestamptz)
-- index: (page_id, type, created_at), (session_id)

synthetic_monitors (id uuid pk, project_id fk, name text, url text,
                    interval_sec int, device text, enabled boolean, created_at)

synthetic_runs (id uuid pk, monitor_id fk, status text, http_status int,
                latency_ms int, lcp_ms int, cls numeric, inp_ms int,
                error_message text, screenshot_id fk, started_at timestamptz)
-- index: (monitor_id, started_at desc)
```

---

## 11. API Ringkas

```
# SDK / publik
POST   /api/v1/collect                        (X-Tengok-Key)

# Dashboard
GET    /api/v1/overview
GET    /api/v1/pages
GET    /api/v1/pages/:id/events?type=&device=&from=&to=
GET    /api/v1/pages/:id/screenshot

# Synthetic
GET    /api/v1/synthetic/monitors
POST   /api/v1/synthetic/monitors
GET    /api/v1/synthetic/monitors/:id
PATCH  /api/v1/synthetic/monitors/:id
DELETE /api/v1/synthetic/monitors/:id
POST   /api/v1/synthetic/monitors/:id/run     (manual trigger)
GET    /api/v1/synthetic/monitors/:id/runs?range=24h|7d|30d
```

---

## 12. Kebutuhan Non-Fungsional

| ID | Requirement |
|---|---|
| NFR1 | SDK ≤ 10 KB gzip; `collect` p95 < 100 ms |
| NFR2 | Dashboard first load < 2 detik (dev lokal) |
| NFR3 | Retensi event default 30 hari (configurable) |
| NFR4 | Privacy: tanpa PII, tanpa konten DOM, hanya selector |
| NFR5 | CORS terbuka untuk endpoint `collect` |
| NFR6 | Responsif minimal: desktop 1280 px, tetap bisa dibuka di tablet |
| NFR7 | Kontras warna WCAG AA untuk teks utama |

---

## 13. Metrik Keberhasilan

- ≥ 100 event terekam dari demo site dan heatmap tampil akurat.
- ≥ 3 synthetic monitor berjalan ≥ 24 jam dengan histori lengkap.
- Dashboard dapat di-demo end-to-end dalam < 10 menit tanpa error.
- Laporan magang menampilkan 2 studi banding (PostHog, Matomo) dan evaluasi.

---

## 14. Milestone (asumsi 12 minggu)

| Minggu | Milestone | Deliverable |
|---|---|---|
| 0 | Planning | PRD ini, wireframe, ERD |
| 1–2 | M1 Foundation | Scaffold Bun workspace, tema Sentry, layout + halaman statis, skema DB + migrasi Neon |
| 3–4 | M2 SDK + Collector | SDK tracker, endpoint collect, demo site, halaman Settings instalasi |
| 5–6 | M3 Heatmap | Heatmap viewer canvas, filter, stats panel, daftar halaman |
| 7–8 | M4 Synthetic | Worker Playwright, CRUD monitor, halaman list/detail, grafik |
| 9–10 | M5 Integrasi | Overview, auth opsional, polish UI, empty/loading/error states |
| 11–12 | M6 Finalisasi | Testing, dokumentasi, demo, laporan magang, handover ke TA |

---

## 15. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Playwright tidak stabil di Bun | Runner gagal | Jalankan worker dengan Node terpisah |
| Cold start / latency Neon | API lambat | Pooled connection, query ringkas, index |
| Data event cepat membesar | DB penuh | Retensi 30 hari, agregasi, index, batch insert |
| Heatmap tidak akurat (SPA/dynamic) | Visualisasi menyesatkan | Normalisasi koordinat, badge data terbatas, dokumentasi batasan |
| Screenshot besar | Storage berat | Kompres WebP, simpan di filesystem/object storage |
| Waktu magang terbatas | Scope melar | Prioritas Must dulu (F1–F4) |

---

## 16. Acceptance Criteria (Magang 1)

- [ ] Snippet dari halaman Settings berhasil merekam klik/scroll/move di demo site.
- [ ] Halaman heatmap menampilkan overlay yang sesuai posisi klik, bisa difilter device & tanggal.
- [ ] Synthetic monitor berjalan terjadwal, histori tersimpan, latency chart tampil.
- [ ] Status up/degraded/down terlihat akurat saat situs dimatikan/dislowkan.
- [ ] Overview menampilkan ringkasan semua fitur.
- [ ] UI konsisten bertema Sentry (warna, tipografi, komponen).
- [ ] Dokumentasi instalasi dan batasan tersedia di README.

---

## 17. Ekstensi TA (RUM)

- Metrik Core Web Vitals dari user asli (LCP, CLS, INP) via SDK.
- Perbandingan synthetic vs RUM untuk halaman yang sama.
- Funnel sederhana (page → event → goal).
- Alert (email/webhook) saat down atau regresi performa.
- Aggregasi & insight otomatis.
