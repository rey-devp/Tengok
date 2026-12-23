import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Info, Lightbulb, RefreshCw } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import HeatmapCanvas from '../components/heatmap/HeatmapCanvas'
import MockPage from '../components/heatmap/MockPage'
import { api } from '../lib/api'
import { rangeFrom } from '../lib/format'

const modes = [
  { id: 'click', label: 'Click' },
  { id: 'scroll', label: 'Scroll' },
  { id: 'move', label: 'Move' },
]

const modeToType = { click: 'click', scroll: 'scroll', move: 'mousemove' }

const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function toPoints(events, mode) {
  if (mode === 'scroll') {
    const points = []
    for (const e of events.slice(0, 300)) {
      const y = Math.min(1, Math.max(0, (e.scrollDepth ?? 0) / 100))
      for (let i = 0; i < 5; i++) points.push({ x: 0.1 + i * 0.2, y, weight: 0.5 })
    }
    return points
  }
  return events.map((e) => ({
    x: Math.min(1, Math.max(0, e.x / Math.max(e.viewportW, 1))),
    y: Math.min(1, Math.max(0, e.y / Math.max(e.viewportH, 1))),
    weight: mode === 'click' ? 0.7 : 0.35,
  }))
}

export default function HeatmapDetail() {
  const { pageId } = useParams()
  const [mode, setMode] = useState('click')
  const [device, setDevice] = useState('all')
  const [range, setRange] = useState('30d')
  const [opacity, setOpacity] = useState(0.85)
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)

  const from = useMemo(() => rangeFrom(range), [range])

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .pageEvents(pageId, { type: modeToType[mode], device, from, limit: 2000 })
      .then((res) => {
        if (!alive) return
        setData(res)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [pageId, mode, device, range, from, reloadKey])

  const points = useMemo(() => (data ? toPoints(data.events, mode) : []), [data, mode])
  const summary = data?.summary ?? { total: 0, sessions: 0, clicks: 0, avgScrollDepth: 0 }
  const limited = summary.sessions < 10 || data?.meta?.truncated
  const maxCount = Math.max(1, ...(data?.topElements ?? []).map((e) => e.count))

  return (
    <>
      <Link
        to="/heatmaps"
        className="mb-3 inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
      >
        <ArrowLeft size={13} /> Heatmaps
      </Link>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="font-mono text-[18px] font-bold">{data?.page?.path ?? '...'}</h1>
          {state === 'ready' && (
            <Badge tone={limited ? 'amber' : 'lime'}>
              {limited ? 'Data terbatas' : 'Data cukup'}
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-muted">
          {summary.sessions} sessions · {summary.total} events
        </p>
      </div>

      {/* Toolbar */}
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-2">
        <div className="flex rounded-md border border-line bg-base p-0.5">
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`rounded px-3 py-1 text-[12px] font-medium transition-colors ${
                mode === m.id ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <select
          className={selectCls}
          value={device}
          onChange={(e) => setDevice(e.target.value)}
          aria-label="Device"
        >
          <option value="all">All devices</option>
          <option value="desktop">Desktop</option>
          <option value="tablet">Tablet</option>
          <option value="mobile">Mobile</option>
        </select>

        <select
          className={selectCls}
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label="Date range"
        >
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </select>

        <label className="ml-auto flex items-center gap-2 text-[11px] text-muted">
          Opacity
          <input
            type="range"
            min="0.2"
            max="1"
            step="0.05"
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="w-24 accent-[#7553FF]"
          />
        </label>

        <Button variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
          <RefreshCw size={13} /> Refresh
        </Button>
      </Card>

      {state === 'error' ? (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <div>
            <p className="text-[13px] font-medium">Gagal memuat data heatmap</p>
            <p className="mt-1 text-[12px] text-muted">
              Pastikan collector API berjalan dan halaman ini masih ada.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Heatmap viewer */}
          <Card className="overflow-hidden lg:col-span-2">
            <div className="relative aspect-[16/10] overflow-hidden bg-[#efece6]">
              <div className="absolute inset-0">
                <MockPage />
              </div>
              <HeatmapCanvas points={points} opacity={opacity} />
              {state === 'loading' && (
                <div className="absolute inset-0 grid place-items-center bg-base/40 backdrop-blur-[1px]">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Memuat event...
                  </span>
                </div>
              )}
              {state === 'ready' && points.length === 0 && (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Belum ada event untuk filter ini
                  </span>
                </div>
              )}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-base/85 px-3 py-1 text-[10px] text-muted backdrop-blur">
                Rendah
                <span className="h-1.5 w-20 rounded-full bg-gradient-to-r from-blue-500 via-yellow-400 to-red-500" />
                Tinggi
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <Info size={12} /> Koordinat dinormalisasi terhadap viewport tiap event.
              </span>
              <span className="font-mono">{points.length} data points</span>
            </div>
          </Card>

          {/* Right panel */}
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="text-[13px] font-semibold">Ringkasan</h2>
              <dl className="mt-3 space-y-2.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Total klik</dt>
                  <dd className="font-mono font-semibold">{summary.clicks}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Sessions</dt>
                  <dd className="font-mono font-semibold">{summary.sessions}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Avg scroll depth</dt>
                  <dd className="font-mono font-semibold">{summary.avgScrollDepth}%</dd>
                </div>
              </dl>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[10px] text-muted">
                  <span>Scroll depth</span>
                  <span>{summary.avgScrollDepth}% avg</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full bg-gradient-to-r from-lime to-amber"
                    style={{ width: `${Math.min(100, summary.avgScrollDepth)}%` }}
                  />
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <h2 className="text-[13px] font-semibold">Top elements</h2>
              {data?.topElements?.length ? (
                <ul className="mt-3 space-y-2.5">
                  {data.topElements.map((el) => (
                    <li key={el.selector}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                        <code className="truncate text-muted">{el.selector}</code>
                        <span className="font-mono text-ink">{el.count}</span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${(el.count / maxCount) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-muted">Belum ada klik yang terekam.</p>
              )}
            </Card>

            <Card className="border-pink/30 bg-pink/5 p-4">
              <div className="flex items-start gap-2">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-pink" />
                <div>
                  <h2 className="text-[13px] font-semibold text-pink">Insight</h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {summary.avgScrollDepth > 0 && summary.avgScrollDepth < 50
                      ? `Rata-rata user hanya scroll ${summary.avgScrollDepth}% halaman - konten di bawah lipatan jarang terlihat.`
                      : data?.topElements?.[0]
                        ? `Elemen paling sering diklik: ${data.topElements[0].selector} (${data.topElements[0].count} klik).`
                        : 'Kumpulkan lebih banyak event untuk mendapatkan insight otomatis.'}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
