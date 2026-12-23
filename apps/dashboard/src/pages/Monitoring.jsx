import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Camera, FilePlus2, RefreshCw } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import StatusPill from '../components/ui/StatusPill'
import { api } from '../lib/api'
import { rangeFrom } from '../lib/format'

const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Monitoring() {
  const [runs, setRuns] = useState([])
  const [monitors, setMonitors] = useState([])
  const [monitorId, setMonitorId] = useState('')
  const [status, setStatus] = useState('')
  const [range, setRange] = useState('7d')
  const [state, setState] = useState('loading')
  const [queuedRun, setQueuedRun] = useState(null)

  const load = useCallback(async () => {
    setState('loading')
    try {
      const data = await api.runs({
        monitorId: monitorId || undefined,
        status: status || undefined,
        from: rangeFrom(range),
      })
      setRuns(data.runs)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [monitorId, status, range])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    let alive = true
    api
      .monitors()
      .then((data) => {
        if (alive) setMonitors(data.monitors)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  async function requestReport(run) {
    try {
      await api.requestReport(run.id)
      setQueuedRun(run.id)
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          className={selectCls}
          value={monitorId}
          onChange={(e) => setMonitorId(e.target.value)}
          aria-label="Scenario"
        >
          <option value="">All scenarios</option>
          {monitors.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Status"
        >
          <option value="">All statuses</option>
          <option value="up">Up</option>
          <option value="degraded">Degraded</option>
          <option value="down">Down</option>
        </select>
        <select
          className={selectCls}
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label="Range"
        >
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
        </select>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={load}>
          <RefreshCw size={13} /> Refresh
        </Button>
      </div>

      {state === 'loading' && <Card className="h-56 animate-pulse" />}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Tidak bisa memuat daftar run</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && runs.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-[13px] font-medium">Belum ada run pada rentang ini</p>
          <p className="max-w-md text-[12px] text-muted">
            Jalankan worker synthetic atau klik "Run now" di detail scenario untuk menghasilkan run.
          </p>
        </Card>
      )}

      {state === 'ready' && runs.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Scenario</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">HTTP</th>
                <th className="px-4 py-2.5 text-right font-medium">Latency</th>
                <th className="px-4 py-2.5 text-right font-medium">LCP</th>
                <th className="px-4 py-2.5 text-right font-medium">Shot</th>
                <th className="px-4 py-2.5 text-right font-medium">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {runs.map((run) => (
                <tr key={run.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2 text-muted">{fmtDateTime(run.startedAt)}</td>
                  <td className="px-4 py-2">
                    <Link
                      to={`/synthetic/monitoring/${run.monitorId}`}
                      className="font-medium hover:text-brand"
                    >
                      {run.monitorName}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <StatusPill status={run.status} />
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-[11px]">
                    {run.httpStatus ?? '—'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-[11px]">
                    {run.latencyMs != null ? `${run.latencyMs} ms` : 'timeout'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-[11px]">
                    {run.lcpMs ? `${(run.lcpMs / 1000).toFixed(1)}s` : '—'}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {run.screenshotId ? (
                      <a
                        href={`/api/v1/screenshots/${run.screenshotId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted hover:text-ink"
                        aria-label="View screenshot"
                      >
                        <Camera size={13} />
                      </a>
                    ) : (
                      <span className="text-muted/40">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {queuedRun === run.id ? (
                      <Badge tone="brand">queued</Badge>
                    ) : (
                      <button
                        className="text-muted hover:text-ink"
                        aria-label="Request report"
                        title="Generate Lighthouse report for this run"
                        onClick={() => requestReport(run)}
                      >
                        <FilePlus2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
