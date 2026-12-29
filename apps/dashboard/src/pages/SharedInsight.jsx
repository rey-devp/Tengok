import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Card from '../components/ui/Card'
import HeatmapCanvas from '../components/heatmap/HeatmapCanvas'
import Logo from '../components/ui/Logo'
import { api } from '../lib/api'
import { toPoints } from '../lib/heatmapPoints'

export default function SharedInsight() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [view, setView] = useState('current')
  const [shotState, setShotState] = useState('loading')
  const [shotAspect, setShotAspect] = useState(null)

  useEffect(() => {
    let alive = true
    api
      .publicInsight(token)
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
  }, [token])

  const insight = data?.insight
  const active = view === 'previous' && data?.previous ? data.previous : data?.current
  const points = useMemo(
    () => (active ? toPoints(active.events, insight?.filters?.mode ?? 'click') : []),
    [active, insight],
  )
  const screenshotUrl = api.publicInsightScreenshot(token)

  if (state === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-base text-[13px] text-muted">
        Memuat insight…
      </div>
    )
  }

  if (state === 'error' || !data) {
    return (
      <div className="grid min-h-screen place-items-center bg-base px-4">
        <Card className="flex max-w-md flex-col items-center gap-3 border-danger/30 p-8 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <div>
            <p className="text-[14px] font-semibold">Tautan tidak valid atau sudah berakhir</p>
            <p className="mt-1 text-[12px] text-muted">
              Minta pembuat insight membuat tautan share baru.
            </p>
          </div>
        </Card>
      </div>
    )
  }

  const filters = insight.filters ?? {}
  const maxCount = Math.max(1, ...((active?.topElements ?? []).map((e) => e.count)))

  return (
    <div className="min-h-screen bg-base px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5 flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-bold">Tengok</span>
          <Badge tone="brand" className="ml-2">
            shared insight
          </Badge>
        </header>

        <h1 className="text-[24px] font-bold tracking-tight">{insight.title}</h1>
        {insight.description && (
          <p className="mt-1 max-w-2xl text-[13px] text-muted">{insight.description}</p>
        )}
        <p className="mt-2 font-mono text-[12px] text-muted">
          {data.page?.path} · {filters.mode} · {filters.device} · {filters.range}
          {filters.visitorType && filters.visitorType !== 'all' ? ` · ${filters.visitorType}` : ''}
          {filters.trafficSource?.value ? ` · ${filters.trafficSource.value}` : ''}
          {filters.browser && filters.browser !== 'all' ? ` · ${filters.browser}` : ''}
        </p>

        {data.previous && (
          <div className="mt-4 inline-flex rounded-md border border-line bg-surface p-0.5">
            {[
              { v: 'current', label: 'Periode ini' },
              { v: 'previous', label: 'Sebelumnya' },
            ].map((v) => (
              <button
                key={v.v}
                type="button"
                onClick={() => setView(v.v)}
                aria-pressed={view === v.v}
                className={`rounded px-3 py-1 text-[12px] font-medium ${
                  view === v.v ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card className="overflow-hidden lg:col-span-2">
            <div
              className="relative aspect-[16/10] overflow-hidden bg-[#efece6]"
              style={shotAspect ? { aspectRatio: `${shotAspect}` } : undefined}
            >
              {shotState !== 'error' && (
                <img
                  src={screenshotUrl}
                  alt={`Screenshot halaman ${data.page?.path ?? ''}`}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                  style={{ opacity: shotState === 'ready' ? 1 : 0 }}
                  onLoad={(e) => {
                    setShotAspect(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)
                    setShotState('ready')
                  }}
                  onError={() => setShotState('error')}
                />
              )}
              {shotState === 'ready' && (
                <HeatmapCanvas
                  points={points}
                  mode={filters.mode ?? 'click'}
                  opacity={filters.opacity ?? 0.85}
                />
              )}
              {shotState === 'loading' && (
                <div className="absolute inset-0 grid place-items-center bg-base/40">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Memuat screenshot…
                  </span>
                </div>
              )}
              {shotState === 'error' && (
                <div className="absolute inset-0 grid place-items-center bg-surface p-6 text-center text-[12px] text-muted">
                  Screenshot belum tersedia untuk insight ini.
                </div>
              )}
              {shotState === 'ready' && points.length === 0 && (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Tidak ada data pada periode ini
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted">
              <span>Data mengikuti filter yang disimpan; periode relatif bergerak mengikuti tanggal saat ini.</span>
              <span className="font-mono">{points.length} data points</span>
            </div>
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="text-[13px] font-semibold">Ringkasan</h2>
              <dl className="mt-3 space-y-2.5 text-[12px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Total klik</dt>
                  <dd className="font-mono font-semibold">{active?.summary?.clicks ?? 0}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Sessions</dt>
                  <dd className="font-mono font-semibold">{active?.summary?.sessions ?? 0}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Avg scroll depth</dt>
                  <dd className="font-mono font-semibold">
                    {active?.summary?.avgScrollDepth ?? 0}%
                  </dd>
                </div>
              </dl>
              {active?.dataQuality && (
                <p className="mt-3 border-t border-line pt-3 text-[11px] text-muted">
                  Kecukupan data:{' '}
                  {active.dataQuality.status.replace('_', ' ')} (
                  {active.dataQuality.sessions}/{active.dataQuality.readyThreshold} sesi)
                </p>
              )}
            </Card>

            <Card className="p-4">
              <h2 className="text-[13px] font-semibold">Top elements</h2>
              {active?.topElements?.length ? (
                <ul className="mt-3 space-y-2.5">
                  {active.topElements.map((el) => (
                    <li key={el.selector}>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <code className="truncate text-muted">{el.selector}</code>
                        <span className="font-mono">{el.count}</span>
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
                <p className="mt-2 text-[11px] text-muted">Tidak ada klik pada periode ini.</p>
              )}
            </Card>
          </div>
        </div>

        <footer className="mt-6 text-center text-[10px] text-muted">
          Dibagikan melalui Tengok · tautan read-only
        </footer>
      </div>
    </div>
  )
}
