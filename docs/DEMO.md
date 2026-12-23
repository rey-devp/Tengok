# Demo Guide (10 menit)

Checklist untuk mendemokan Tengok saat presentasi magang.

## Persiapan

```bash
bun install
# .env sudah berisi DATABASE_URL (Neon)
cd apps/api && bun run db:migrate && bun run seed && cd ../..
bun run dev:api        # terminal 1
bun run dev:synthetic  # terminal 2
bun run dev:dashboard  # terminal 3
```

Pastikan `http://localhost:3001/api/health` mengembalikan `"database": "ok"`.

## Alur demo

### 1. Overview (1 menit)
- Buka `http://localhost:5173`.
- Tunjukkan kartu ringkasan: monitor aktif, uptime, LCP rata-rata, sesi.
- Jelaskan singkat: satu dashboard untuk *perilaku user* dan *kesehatan halaman*.

### 2. SDK + Heatmap (3 menit)
- Buka **Demo site** → klik **Enable tracking**.
- Lakukan interaksi: klik beberapa tombol produk, scroll ke bawah, gerakkan mouse.
- Buka **Heatmaps** → pilih halaman `/demo`.
- Tunjukkan:
  - toggle **Click / Scroll / Move** (perhatikan pola berbeda),
  - filter device dan rentang tanggal,
  - slider opacity,
  - panel ringkasan (klik, sesi, rata-rata scroll depth) dan top elements.
- Highlight: badge **Data terbatas** muncul jika sesi < 10 (transparansi sampling).

### 3. Synthetic monitoring (4 menit)
- Buka **Synthetic** → **New monitor**.
- Isi name `Demo page`, URL `http://localhost:5173/demo`, interval 5 menit, desktop.
- Buka detail monitor → klik **Run now**.
- Tunggu ≤15 detik lalu refresh: run baru muncul dengan status, latency, LCP, dan screenshot.
- Tunjukkan tabel histori dan modal screenshot.
- Opsional: buat monitor ke URL yang mati (`http://localhost:9999`) untuk memperlihatkan status **Down**, atau ke halaman berat untuk **Degraded**.

### 4. Settings + Privasi (1 menit)
- **Settings** → tunjukkan API key, snippet instalasi, retensi data.
- Jelaskan: SDK hanya mengirim koordinat + selector, semua data tersimpan di server sendiri (self-hosted, open source).

### 5. Penutup (1 menit)
- Ringkas pembandingan: PostHog/Matomo tidak punya synthetic, Hotjar/Crazy Egg tidak self-host dan heatmap-nya rapuh di SPA.
- Sebut arah pengembangan TA: RUM (Web Vitals user asli), funnel, alert.

## Antisipasi pertanyaan

| Pertanyaan | Jawaban singkat |
|---|---|
| Kenapa worker pakai Node, bukan Bun? | Playwright belum stabil di Bun (launch hang) - risiko yang sudah didokumentasikan di PRD. |
| Kenapa heatmap pakai screenshot mock? | Pipeline screenshot synthetic sudah ada; menyambungkannya ke viewer heatmap adalah langkah berikutnya. |
| Apa bedanya dengan Hotjar? | Open source, self-hosted, privacy-first, dan synthetic monitoring menyatu di satu tool. |
| Kenapa sampling tidak ada? | Tengok menerima semua event; badge "data terbatas" hanya menandai sesi sedikit. |
