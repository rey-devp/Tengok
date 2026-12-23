import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, AlertTriangle, Gauge, RefreshCw, Users } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import StatCard from '../components/ui/StatCard'
import StatusPill from '../components/ui/StatusPill'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const tooltipStyle = {
  background: '#241C33',
  border: '1px solid #3A3050',
  borderRadius: 8,
  fontSize: 12,
}

export default function Overview() {
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .overview()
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
  }, [reloadKey])

  const stats = data?.stats ?? {}
  const latency = data?.latency ?? []
  const monitors = data?.monitors ?? []
  const topPages = data?.topPages ?? []
  const recentRuns = data?.recentRuns ?? []
  const maxClicks = Math.max(1, ...topPages.map((p) => p.clicks))

  const down = monitors.filter((m) => m.status === 'down').length
  const degraded = monitors.filter((m) => m.status === 'degraded').length
  const monitorHint =
    down || degraded
      ? [down && `${down} down`, degraded && `${degraded} degraded`].filter(Boolean).join(' · ')
      : 'Semua monitor sehat'

  return (
    <>
      <PageHeader
        title="Overview"
        description="Ringkasan perilaku pengguna dan kesehatan situs yang dipantau."
        actions={
          <Button variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Refresh
          </Button>
        }
      />

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <div>
            <p className="text-[13px] font-medium">Tidak bisa memuat overview</p>
            <p className="mt-1 text-[12px] text-muted">
              Pastikan API berjalan dan database sudah dikonfigurasi.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state !== 'error' && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Active monitors"
              value={
                state === 'loading'
                  ? '...'
                  : `${stats.activeMonitors} / ${stats.totalMonitors}`
              }
              hint={state === 'ready' ? monitorHint : undefined}
              hintTone={down || degraded ? 'warn' : 'up'}
              icon={Activity}
            />
            <StatCard
              label="Uptime (24h)"
              value={stats.uptime24h != null ? `${stats.uptime24h}%` : '—'}
              hint="Dari run synthetic 24 jam"
              icon={Gauge}
              iconClass="bg-lime/15 text-lime"
            />
            <StatCard
              label="Avg LCP"
              value={stats.avgLcpMs != null ? `${(stats.avgLcpMs / 1000).toFixed(1)} s` : '—'}
              hint="Target < 2.5 s"
              hintTone={stats.avgLcpMs > 2500 ? 'warn' : 'up'}
              icon={Gauge}
              iconClass="bg-amber/15 text-amber"
            />
            <StatCard
              label="Sessions (7d)"
              value={stats.sessions7d ?? '—'}
              hint="Sesi unik 7 hari terakhir"
              icon={Users}
              iconClass="bg-pink/15 text-pink"
            />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold">Latency (24h)</h2>
                  <p className="text-[11px] text-muted">p50 dan p95 per jam dari semua monitor</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-brand" /> p50
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-pink" /> p95
                  </span>
                </div>
              </div>
              {latency.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={latency} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                    <defs>
                      <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7553FF" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#7553FF" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#3A3050" vertical={false} />
                    <XAxis
                      dataKey="t"
                      tick={{ fill: '#B3A8C4', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#B3A8C4', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      unit="ms"
                      width={48}
                    />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#F6F3EE' }} />
                    <Area
                      type="monotone"
                      dataKey="p95"
                      stroke="#FF45A8"
                      strokeWidth={1.5}
                      fill="url(#latencyFill)"
                      dot={latency.length < 12}
                      name="p95"
                    />
                    <Line
                      type="monotone"
                      dataKey="p50"
                      stroke="#7553FF"
                      strokeWidth={2}
                      dot={latency.length < 12}
                      name="p50"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-16 text-center text-[12px] text-muted">
                  Belum ada run synthetic dalam 24 jam terakhir.
                </p>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold">Monitors</h2>
                <Link to="/synthetic" className="text-[11px] font-medium text-brand hover:underline">
                  View all
                </Link>
              </div>
              {monitors.length === 0 ? (
                <p className="py-8 text-center text-[12px] text-muted">Belum ada monitor.</p>
              ) : (
                <ul className="space-y-2.5">
                  {monitors.slice(0, 4).map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-line bg-base/40 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium">{m.name}</p>
                        <p className="truncate font-mono text-[10px] text-muted">
                          {m.url.replace('https://', '').replace('http://', '')}
                        </p>
                      </div>
                      <StatusPill
                        status={m.status ?? 'paused'}
                        label={m.status ? undefined : 'No runs'}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold">Top pages by clicks (7d)</h2>
                <Link to="/heatmaps" className="text-[11px] font-medium text-brand hover:underline">
                  Heatmaps
                </Link>
              </div>
              {topPages.length === 0 ? (
                <p className="py-8 text-center text-[12px] text-muted">
                  Belum ada halaman ter-track.
                </p>
              ) : (
                <ul className="space-y-3">
                  {topPages.map((p) => (
                    <li key={p.id}>
                      <div className="mb-1 flex items-center justify-between text-[12px]">
                        <span className="font-mono text-[11px] text-ink">{p.path}</span>
                        <span className="text-muted">{p.clicks} clicks</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand to-pink"
                          style={{ width: `${(p.clicks / maxClicks) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold">Recent synthetic runs</h2>
                <Link
                  to="/synthetic"
                  className="text-[11px] font-medium text-brand hover:underline"
                >
                  Details
                </Link>
              </div>
              {recentRuns.length === 0 ? (
                <p className="py-8 text-center text-[12px] text-muted">Belum ada run.</p>
              ) : (
                <table className="w-full text-left text-[12px]">
                  <thead className="text-[10px] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="pb-2 font-medium">Monitor</th>
                      <th className="pb-2 font-medium">Status</th>
                      <th className="pb-2 text-right font-medium">Latency</th>
                      <th className="pb-2 text-right font-medium">LCP</th>
                      <th className="pb-2 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {recentRuns.map((r) => (
                      <tr key={r.id}>
                        <td className="max-w-[130px] truncate py-2 text-muted">{r.monitorName}</td>
                        <td className="py-2">
                          <StatusPill status={r.status} />
                        </td>
                        <td className="py-2 text-right font-mono text-[11px]">
                          {r.latencyMs != null ? `${r.latencyMs} ms` : 'timeout'}
                        </td>
                        <td className="py-2 text-right font-mono text-[11px]">
                          {r.lcpMs ? `${(r.lcpMs / 1000).toFixed(1)}s` : '—'}
                        </td>
                        <td className="py-2 text-right text-[11px] text-muted">
                          {timeAgo(r.startedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  )
}
