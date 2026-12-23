import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Pause,
  Play,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import StatusPill from '../components/ui/StatusPill'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const tooltipStyle = {
  background: '#241C33',
  border: '1px solid #3A3050',
  borderRadius: 8,
  fontSize: 12,
}

const timelineColor = {
  up: 'bg-lime/80',
  degraded: 'bg-amber/80',
  down: 'bg-danger/80',
}

function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function SyntheticDetail() {
  const { id } = useParams()
  const [range, setRange] = useState('7d')
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [queued, setQueued] = useState(false)
  const [selectedShot, setSelectedShot] = useState(null)

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .monitor(id, range)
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
  }, [id, range, reloadKey])

  const monitor = data?.monitor
  const runs = data?.runs ?? []
  const stats = data?.stats ?? {}
  const latest = runs[0]
  const status = monitor && !monitor.enabled ? 'paused' : (latest?.status ?? 'paused')
  const chronological = [...runs].reverse()

  const latencyData = chronological.map((r) => ({
    t: fmtTime(r.startedAt),
    latency: r.latencyMs,
  }))
  const lcpData = chronological
    .filter((r) => r.lcpMs)
    .map((r, i) => ({ run: `#${i + 1}`, lcp: r.lcpMs / 1000 }))

  const statCards = [
    { label: 'Uptime', value: stats.uptime != null ? `${stats.uptime}%` : '—' },
    { label: 'Avg latency', value: stats.avgLatency != null ? `${stats.avgLatency} ms` : '—' },
    { label: 'p95 latency', value: stats.p95 != null ? `${stats.p95} ms` : '—' },
    { label: 'LCP', value: latest?.lcpMs ? `${(latest.lcpMs / 1000).toFixed(1)} s` : '—' },
    { label: 'CLS', value: latest?.cls != null ? latest.cls : '—' },
    { label: 'INP', value: latest?.inpMs != null ? `${latest.inpMs} ms` : '—' },
  ]

  async function runNow() {
    try {
      await api.runMonitor(id)
      setQueued(true)
    } catch {
      /* ignore */
    }
  }

  async function toggleEnabled() {
    if (!monitor) return
    try {
      await api.updateMonitor(id, { enabled: !monitor.enabled })
      setReloadKey((k) => k + 1)
    } catch {
      /* ignore */
    }
  }

  if (state === 'error') {
    return (
      <>
        <Link
          to="/synthetic/monitoring"
          className="mb-3 inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
        >
          <ArrowLeft size={13} /> Monitoring
        </Link>
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Monitor tidak ditemukan atau API tidak berjalan</p>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      </>
    )
  }

  return (
    <>
      <Link
        to="/synthetic/monitoring"
        className="mb-3 inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
      >
        <ArrowLeft size={13} /> Monitoring
      </Link>

      <PageHeader
        title={monitor?.name ?? '...'}
        description={monitor?.url ?? ''}
        actions={
          <>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="rounded-md border border-line bg-base px-2 py-1.5 text-[12px] focus:border-brand focus:outline-none"
              aria-label="Range"
            >
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="all">All time</option>
            </select>
            <Button variant="outline" size="sm" onClick={runNow}>
              <Zap size={13} /> Run now
            </Button>
            <Button variant="outline" size="sm" onClick={toggleEnabled}>
              {monitor?.enabled ? <Pause size={13} /> : <Play size={13} />}
              {monitor?.enabled ? 'Pause' : 'Resume'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw size={13} />
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusPill status={status} label={latest ? undefined : 'No runs'} />
        {monitor && <Badge>{Math.round(monitor.intervalSec / 60)}m interval</Badge>}
        {monitor && <Badge>{monitor.device}</Badge>}
        {latest && <Badge>last run {timeAgo(latest.startedAt)}</Badge>}
        {queued && <Badge tone="brand">run queued - worker akan mengambilnya</Badge>}
      </div>

      <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
        {statCards.map((s) => (
          <Card key={s.label} className="px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
              {s.label}
            </p>
            <p className="mt-1 text-[16px] font-bold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-3 text-[14px] font-semibold">Latency</h2>
          {latencyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={latencyData} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3A3050" vertical={false} />
                <XAxis
                  dataKey="t"
                  tick={{ fill: '#B3A8C4', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fill: '#B3A8C4', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  unit="ms"
                  width={48}
                />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#F6F3EE' }} />
                <Line
                  type="monotone"
                  dataKey="latency"
                  stroke="#7553FF"
                  strokeWidth={2}
                  dot={latencyData.length < 12}
                  name="latency"
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-10 text-center text-[12px] text-muted">Belum cukup data run.</p>
          )}

          <h3 className="mt-4 mb-2 text-[12px] font-medium text-muted">
            Uptime - {Math.min(72, chronological.length)} cek terakhir
          </h3>
          <div className="flex h-7 gap-[2px]">
            {chronological.slice(-72).map((r) => (
              <div
                key={r.id}
                title={`${r.status} · ${fmtDateTime(r.startedAt)}`}
                className={`flex-1 rounded-[1px] ${timelineColor[r.status] ?? 'bg-line'}`}
              />
            ))}
            {chronological.length === 0 && <div className="flex-1 rounded bg-line" />}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[14px] font-semibold">Screenshot terakhir</h2>
            {latest?.screenshotId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedShot(latest.screenshotId)}
              >
                <Camera size={13} /> View
              </Button>
            )}
          </div>
          {latest?.screenshotId ? (
            <img
              src={`/api/v1/screenshots/${latest.screenshotId}`}
              alt="Screenshot run terakhir"
              className="aspect-[16/10] w-full object-cover object-top"
            />
          ) : (
            <div className="grid aspect-[16/10] place-items-center text-[12px] text-muted">
              Belum ada screenshot
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-3 text-[14px] font-semibold">LCP per run</h2>
          {lcpData.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={lcpData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#3A3050" vertical={false} />
                <XAxis
                  dataKey="run"
                  tick={{ fill: '#B3A8C4', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#B3A8C4', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  unit="s"
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: '#F6F3EE' }}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                />
                <ReferenceLine y={2.5} stroke="#FFB287" strokeDasharray="4 4" />
                <Bar dataKey="lcp" fill="#7553FF" radius={[3, 3, 0, 0]} name="LCP" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-10 text-center text-[12px] text-muted">Belum ada data LCP.</p>
          )}
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Run history</h2>
            <Badge>{runs.length} runs</Badge>
          </div>
          {runs.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-muted">
              Belum ada run. Klik "Run now" atau tunggu worker menjalankan cek pertama.
            </p>
          ) : (
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="pb-2 font-medium">Time</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">HTTP</th>
                  <th className="pb-2 text-right font-medium">Latency</th>
                  <th className="pb-2 text-right font-medium">LCP</th>
                  <th className="pb-2 text-right font-medium">Capture</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.slice(0, 20).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 text-muted">{fmtDateTime(r.startedAt)}</td>
                    <td className="py-2">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="py-2 text-right font-mono text-[11px]">{r.httpStatus ?? '—'}</td>
                    <td className="py-2 text-right font-mono text-[11px]">
                      {r.latencyMs != null ? `${r.latencyMs} ms` : 'timeout'}
                    </td>
                    <td className="py-2 text-right font-mono text-[11px]">
                      {r.lcpMs ? `${(r.lcpMs / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td className="py-2 text-right">
                      {r.screenshotId ? (
                        <button
                          className="text-muted hover:text-ink"
                          aria-label="View screenshot"
                          onClick={() => setSelectedShot(r.screenshotId)}
                        >
                          <Camera size={13} />
                        </button>
                      ) : (
                        <span className="text-muted/40">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {selectedShot && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6"
          onClick={() => setSelectedShot(null)}
        >
          <div
            className="max-h-full max-w-4xl overflow-hidden rounded-lg border border-line bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[12px] font-medium">Screenshot</p>
              <button
                onClick={() => setSelectedShot(null)}
                className="text-muted hover:text-ink"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>
            <img
              src={`/api/v1/screenshots/${selectedShot}`}
              alt="Screenshot run"
              className="max-h-[75vh] w-auto"
            />
          </div>
        </div>
      )}
    </>
  )
}
