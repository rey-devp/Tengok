import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronRight, FileText, RefreshCw, Search } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { api } from '../lib/api'
import { rangeFrom } from '../lib/format'

const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function scoreTone(score) {
  if (score == null) return 'text-muted'
  if (score >= 90) return 'text-lime'
  if (score >= 50) return 'text-amber'
  return 'text-danger'
}

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const SCORE_KEYS = [
  ['performance', 'Perf'],
  ['accessibility', 'A11y'],
  ['bestPractices', 'BP'],
  ['seo', 'SEO'],
]

export default function Reports() {
  const [reports, setReports] = useState([])
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [device, setDevice] = useState('all')
  const [range, setRange] = useState('30d')

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .reports({ device, from: rangeFrom(range) })
      .then((data) => {
        if (!alive) return
        setReports(data.reports)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [reloadKey, device, range])

  const filtered = reports.filter((r) => r.url.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-[12px] text-muted md:w-64">
          <Search size={13} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter URL..."
            className="w-full bg-transparent text-[12px] text-ink placeholder:text-muted/50 focus:outline-none"
          />
        </div>
        <select
          className={selectCls}
          value={device}
          onChange={(e) => setDevice(e.target.value)}
          aria-label="Device"
        >
          <option value="all">All devices</option>
          <option value="desktop">Desktop</option>
          <option value="mobile">Mobile</option>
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
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => setReloadKey((k) => k + 1)}
        >
          <RefreshCw size={13} /> Refresh
        </Button>
      </div>

      {state === 'loading' && (
        <div className="space-y-2">
          <Card className="h-16 animate-pulse" />
          <Card className="h-16 animate-pulse" />
        </div>
      )}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <div>
            <p className="text-[13px] font-medium">Tidak bisa memuat reports</p>
            <p className="mt-1 text-[12px] text-muted">
              Pastikan API berjalan dan migrasi terbaru sudah diterapkan.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && reports.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <FileText size={18} className="text-muted" />
          <p className="text-[13px] font-medium">Belum ada report</p>
          <p className="max-w-md text-[12px] text-muted">
            Report dibuat dari run di tab Monitoring (ikon report) atau dari tab Analyze.
            Worker akan memprosesnya dengan Lighthouse.
          </p>
        </Card>
      )}

      {state === 'ready' && reports.length > 0 && filtered.length === 0 && (
        <Card className="p-8 text-center text-[12px] text-muted">
          Tidak ada report yang cocok dengan "{query}".
        </Card>
      )}

      {state === 'ready' && filtered.length > 0 && (
        <div className="space-y-2">
          {filtered.map((r) => (
            <Link key={r.id} to={`/synthetic/reports/${r.id}`} className="block group">
              <Card className="flex items-center gap-4 p-4 transition-colors group-hover:border-brand/50">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand/15 text-brand">
                  <FileText size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[12px] font-medium">{r.url}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {fmtDateTime(r.createdAt)} · {r.device}
                  </p>
                </div>
                <div className="hidden items-center gap-4 sm:flex">
                  {SCORE_KEYS.map(([key, label]) => (
                    <div key={key} className="text-right">
                      <p className={`font-mono text-[14px] font-bold ${scoreTone(r.scores?.[key])}`}>
                        {r.scores?.[key] ?? '–'}
                      </p>
                      <p className="text-[9px] uppercase tracking-wider text-muted">{label}</p>
                    </div>
                  ))}
                </div>
                <ChevronRight size={15} className="shrink-0 text-muted" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
