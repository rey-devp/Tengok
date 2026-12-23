import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Timer,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { api } from '../lib/api'

const input =
  'w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none'

const statusTone = { pending: 'default', running: 'brand', done: 'lime', failed: 'danger' }

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Analyze() {
  const [url, setUrl] = useState('https://')
  const [device, setDevice] = useState('desktop')
  const [jobs, setJobs] = useState([])
  const [state, setState] = useState('loading')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const data = await api.analyzeJobs()
      setJobs(data.jobs)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const hasActive = jobs.some((j) => j.status === 'pending' || j.status === 'running')

  // Poll every 5s while a job is queued or running.
  useEffect(() => {
    if (!hasActive) return
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [hasActive, load])

  async function onSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await api.analyze({ url, device })
      await load()
    } catch (err) {
      setError(
        err.message === 'rate_limited'
          ? 'Terlalu banyak permintaan - tunggu sebentar lalu coba lagi.'
          : `Gagal memulai analisa: ${err.message}`,
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Card className="mb-4 p-5">
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
          <label className="min-w-[280px] flex-1">
            <span className="mb-1.5 block text-[12px] font-medium">URL halaman</span>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/"
              className={`${input} font-mono`}
            />
          </label>
          <div>
            <span className="mb-1.5 block text-[12px] font-medium">Device</span>
            <div className="flex rounded-md border border-line bg-base p-0.5">
              {[
                { v: 'desktop', label: 'Desktop', icon: Monitor },
                { v: 'mobile', label: 'Mobile', icon: Smartphone },
              ].map(({ v, label, icon: Icon }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setDevice(v)}
                  className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    device === v ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>
          </div>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Memulai...' : 'Analyze now'}
          </Button>
        </form>
        {error && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-danger">
            <AlertTriangle size={12} /> {error}
          </p>
        )}
        <p className="mt-3 text-[11px] text-muted">
          Lighthouse berjalan di worker synthetic - hasil muncul beberapa puluh detik kemudian
          (halaman ini polling tiap 5 detik). Pastikan worker aktif.
        </p>
      </Card>

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Tidak bisa memuat daftar analisa</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && jobs.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-[13px] font-medium">Belum ada analisa</p>
          <p className="max-w-md text-[12px] text-muted">
            Masukkan URL di atas untuk menjalankan Lighthouse dan menghasilkan report performa.
          </p>
        </Card>
      )}

      {jobs.length > 0 && (
        <div className="space-y-2">
          {jobs.map((job) => (
            <Card key={job.id} className="flex flex-wrap items-center gap-3 p-3.5">
              <Badge tone={statusTone[job.status] ?? 'default'}>{job.status}</Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[12px]">{job.url}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  {fmtDateTime(job.createdAt)} · {job.device}
                  {job.errorMessage ? ` · ${job.errorMessage.slice(0, 90)}` : ''}
                </p>
              </div>
              {job.status === 'done' && job.reportId && (
                <Button as={Link} to={`/synthetic/reports/${job.reportId}`} variant="outline" size="sm">
                  <ExternalLink size={12} /> View report
                </Button>
              )}
              {(job.status === 'pending' || job.status === 'running') && (
                <span className="flex items-center gap-1 text-[11px] text-muted">
                  <Timer size={12} />
                  {job.status === 'pending' ? 'menunggu worker' : 'berjalan...'}
                </span>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
