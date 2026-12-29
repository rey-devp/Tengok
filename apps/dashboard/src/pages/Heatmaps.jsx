import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw, Search } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'
import { HEATMAP_STATUS, timeAgo } from '../lib/format'

const tints = [
  'from-[#7553ff]/40 to-[#ff45a8]/30',
  'from-[#5b8def]/40 to-[#b9f2a3]/30',
  'from-[#ffb287]/40 to-[#ff5c6c]/30',
  'from-[#b9f2a3]/40 to-[#7553ff]/30',
]

function PageThumb({ tint }) {
  return (
    <div className="relative h-24 overflow-hidden rounded-md border border-line bg-[#e9e4dc]">
      <div
        className={`absolute inset-0 bg-gradient-to-br ${tint} mix-blend-multiply`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 40%, rgba(255,60,60,.55), transparent 38%), radial-gradient(circle at 62% 30%, rgba(255,180,0,.5), transparent 32%), radial-gradient(circle at 76% 66%, rgba(60,120,255,.45), transparent 36%)',
        }}
      />
      <div className="absolute inset-x-3 top-2.5 space-y-1.5">
        <div className="h-1.5 w-1/3 rounded bg-black/15" />
        <div className="h-1 w-2/3 rounded bg-black/10" />
        <div className="h-1 w-1/2 rounded bg-black/10" />
      </div>
      <div className="absolute inset-x-3 bottom-2.5 grid grid-cols-3 gap-1.5">
        <div className="h-6 rounded-sm bg-white/70" />
        <div className="h-6 rounded-sm bg-white/70" />
        <div className="h-6 rounded-sm bg-white/70" />
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <Card className="animate-pulse p-3">
      <div className="h-24 rounded-md bg-line/60" />
      <div className="mt-3 h-3 w-1/2 rounded bg-line/60" />
      <div className="mt-2 h-2.5 w-2/3 rounded bg-line/40" />
    </Card>
  )
}

export default function Heatmaps() {
  const [query, setQuery] = useState('')
  const [pages, setPages] = useState([])
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .pages()
      .then((data) => {
        if (!alive) return
        setPages(data.pages)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [reloadKey])

  const filtered = pages.filter((p) => p.path.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <PageHeader
        title="Heatmaps"
        description="Halaman yang sudah mengirim event interaksi. Klik kartu untuk membuka viewer."
      />

      <div className="mb-4 flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[12px] text-muted md:w-72">
        <Search size={13} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter URL..."
          className="w-full bg-transparent text-[12px] text-ink placeholder:text-muted/50 focus:outline-none"
        />
      </div>

      {state === 'loading' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <div>
            <p className="text-[13px] font-medium">Tidak bisa menghubungi collector API</p>
            <p className="mt-1 text-[12px] text-muted">
              Pastikan API berjalan di <code className="font-mono">localhost:3001</code> dan
              database sudah dikonfigurasi.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && pages.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-[13px] font-medium">Belum ada halaman ter-track</p>
          <p className="max-w-md text-[12px] text-muted">
            Pasang snippet dari Settings → Installation pada situs target lalu berinteraksi di sana.
          </p>
        </Card>
      )}

      {state === 'ready' && pages.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => (
            <Link key={p.id} to={`/heatmaps/${p.id}`} className="group">
              <Card className="p-3 transition-colors group-hover:border-brand/50">
                <PageThumb tint={tints[i % tints.length]} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="truncate font-mono text-[12px] font-medium">{p.path}</p>
                  {p.dataQuality &&
                    (() => {
                      const meta = HEATMAP_STATUS[p.dataQuality.status] ?? HEATMAP_STATUS.no_data
                      return <Badge tone={meta.tone}>{meta.label}</Badge>
                    })()}
                </div>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted">
                  <span>{p.events} events</span>
                  <span>·</span>
                  <span>{p.sessions} sessions</span>
                  <span className="ml-auto">{timeAgo(p.lastSeen)}</span>
                </div>
                {p.dataQuality && (
                  <div className="mt-2">
                    <div className="h-1 overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${Math.round(p.dataQuality.progress * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-muted">
                      {p.dataQuality.sessions}/{p.dataQuality.readyThreshold} sesi · 30 hari
                      terakhir{p.layoutClass ? ` · layout dominan ${p.layoutClass}` : ''}
                    </p>
                  </div>
                )}
              </Card>
            </Link>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full py-10 text-center text-[13px] text-muted">
              Tidak ada halaman yang cocok dengan "{query}".
            </p>
          )}
        </div>
      )}
    </>
  )
}
