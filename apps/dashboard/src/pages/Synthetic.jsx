import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer } from 'recharts'
import {
  AlertTriangle,
  Monitor,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import StatusPill from '../components/ui/StatusPill'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const sparkColor = {
  up: '#B9F2A3',
  degraded: '#FFB287',
  down: '#FF5C6C',
  paused: '#B3A8C4',
}

function intervalLabel(sec) {
  if (sec % 3600 === 0) return `${sec / 3600}j`
  return `${Math.round(sec / 60)}m`
}

export default function Synthetic() {
  const [monitors, setMonitors] = useState([])
  const [state, setState] = useState('loading')

  const load = useCallback(async () => {
    setState('loading')
    try {
      const data = await api.monitors()
      setMonitors(data.monitors)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function toggle(monitor) {
    try {
      await api.updateMonitor(monitor.id, { enabled: !monitor.enabled })
      load()
    } catch {
      /* keep list as-is */
    }
  }

  async function remove(monitor) {
    if (!window.confirm(`Hapus monitor "${monitor.name}"?`)) return
    try {
      await api.deleteMonitor(monitor.id)
      load()
    } catch {
      /* keep list as-is */
    }
  }

  return (
    <>
      <PageHeader
        title="Synthetic Monitoring"
        description="Pengecekan terjadwal yang mensimulasikan pengunjung untuk mengukur uptime, latency, dan Web Vitals."
        actions={
          <Button as={Link} to="/synthetic/new">
            <Plus size={14} /> New monitor
          </Button>
        }
      />

      {state === 'loading' && (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i} className="h-44 animate-pulse p-5" />
          ))}
        </div>
      )}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Tidak bisa memuat daftar monitor</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && monitors.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-[13px] font-medium">Belum ada monitor</p>
          <p className="max-w-md text-[12px] text-muted">
            Buat monitor pertama untuk mulai mengecek uptime, latency, dan Web Vitals sebuah URL.
          </p>
          <Button as={Link} to="/synthetic/new" size="sm" className="mt-2">
            <Plus size={13} /> New monitor
          </Button>
        </Card>
      )}

      {state === 'ready' && monitors.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {monitors.map((m) => {
            const status = !m.enabled ? 'paused' : (m.lastRun?.status ?? 'paused')
            const spark =
              m.spark.length === 1 ? [m.spark[0], m.spark[0]] : m.spark
            return (
              <Card key={m.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/synthetic/${m.id}`}
                      className="text-[14px] font-semibold hover:text-brand"
                    >
                      {m.name}
                    </Link>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{m.url}</p>
                  </div>
                  <StatusPill
                    status={status}
                    label={!m.enabled ? 'Paused' : m.lastRun ? undefined : 'No runs'}
                  />
                </div>

                <div className="mt-3 h-10">
                  {spark.length > 1 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={spark.map((v, i) => ({ i, v }))}>
                        <Line
                          dataKey="v"
                          stroke={sparkColor[status]}
                          strokeWidth={1.5}
                          dot={false}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge>{intervalLabel(m.intervalSec)} interval</Badge>
                  <Badge>
                    {m.device === 'mobile' ? <Smartphone size={10} /> : <Monitor size={10} />}
                    {m.device}
                  </Badge>
                  <Badge>
                    last run {m.lastRun ? timeAgo(m.lastRun.startedAt) : 'never'}
                  </Badge>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <div className="text-[12px]">
                    <span className="font-mono font-semibold">
                      {m.lastRun?.latencyMs != null ? `${m.lastRun.latencyMs} ms` : '—'}
                    </span>
                    <span className="ml-2 text-muted">latency</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={m.enabled ? 'Pause monitor' : 'Resume monitor'}
                      onClick={() => toggle(m)}
                    >
                      {m.enabled ? <Pause size={13} /> : <Play size={13} />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Delete monitor"
                      onClick={() => remove(m)}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
