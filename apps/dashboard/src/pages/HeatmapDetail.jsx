import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Info,
  Lightbulb,
  Play,
  RefreshCw,
  X,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import HeatmapCanvas from '../components/heatmap/HeatmapCanvas'
import { api } from '../lib/api'
import { HEATMAP_STATUS, rangeFrom } from '../lib/format'
import { toPoints } from '../lib/heatmapPoints'

const modes = [
  { id: 'click', label: 'Click' },
  { id: 'scroll', label: 'Scroll' },
  { id: 'move', label: 'Move' },
]

const SessionReplay = lazy(() => import('../components/replay/SessionReplay'))

const modeToType = { click: 'click', scroll: 'scroll', move: 'mousemove' }

const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function pickAllowed(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

function fmtDuration(sec) {
  if (!sec || sec < 60) return `${sec ?? 0}d`
  if (sec < 3600) return `${Math.round(sec / 60)}m`
  return `${(sec / 3600).toFixed(1)}j`
}

function fmtClock(iso) {
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function eventLabel(e) {
  if (e.type === 'click') return e.selector || `Klik (${e.pageX ?? e.x ?? '—'}, ${e.pageY ?? e.y ?? '—'})`
  if (e.type === 'scroll') return `Scroll ${e.scrollDepth ?? 0}%`
  return `Gerak (${e.pageX ?? e.x ?? '—'}, ${e.pageY ?? e.y ?? '—'})`
}

export default function HeatmapDetail() {
  const { pageId } = useParams()
  const location = useLocation()
  const saved = location.state?.filters ?? {}
  const [mode, setMode] = useState(() => pickAllowed(saved.mode, ['click', 'scroll', 'move'], 'click'))
  const [device, setDevice] = useState(() =>
    pickAllowed(saved.device, ['all', 'desktop', 'tablet', 'mobile'], 'all'),
  )
  const [visitorType, setVisitorType] = useState(() =>
    pickAllowed(saved.visitorType, ['all', 'new', 'returning', 'unknown'], 'all'),
  )
  const [trafficSource, setTrafficSource] = useState(() =>
    saved.trafficSource?.value
      ? `${saved.trafficSource.kind === 'utm' ? 'utm' : 'ref'}:${saved.trafficSource.value}`
      : 'all',
  )
  const [browser, setBrowser] = useState(() =>
    pickAllowed(saved.browser, ['all', 'chrome', 'edge', 'firefox', 'safari', 'opera', 'other'], 'all'),
  )
  const [platform, setPlatform] = useState(() =>
    pickAllowed(saved.platform, ['all', 'web', 'webview', 'ios', 'android'], 'all'),
  )
  const [layoutClass, setLayoutClass] = useState(() =>
    pickAllowed(
      saved.layoutClass,
      ['all', 'mobile', 'tablet', 'desktop-small', 'desktop', 'desktop-large'],
      'all',
    ),
  )
  const [layoutLocked, setLayoutLocked] = useState(Boolean(saved.layoutClass))
  const [range, setRange] = useState(() => pickAllowed(saved.range, ['24h', '7d', '30d'], '30d'))
  const [opacity, setOpacity] = useState(() =>
    Math.min(1, Math.max(0.2, Number(saved.opacity) || 0.85)),
  )
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [shotState, setShotState] = useState('loading')
  const [shotAspect, setShotAspect] = useState(null)
  const [selectedSelector, setSelectedSelector] = useState(
    typeof saved.selectedSelector === 'string' ? saved.selectedSelector : null,
  )
  const [sessions, setSessions] = useState([])
  const [sessionsState, setSessionsState] = useState('idle')
  const [expandedSessionId, setExpandedSessionId] = useState(null)
  const [timeline, setTimeline] = useState(null)
  const [timelineState, setTimelineState] = useState('idle')
  const [replaySessionId, setReplaySessionId] = useState(null)
  const [compareOn, setCompareOn] = useState(Boolean(saved.compareOn))
  const [compareView, setCompareView] = useState(() =>
    pickAllowed(saved.compareView, ['current', 'previous'], 'current'),
  )
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [insightTitle, setInsightTitle] = useState('')
  const [insightDescription, setInsightDescription] = useState('')
  const [savingInsight, setSavingInsight] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [saveFlash, setSaveFlash] = useState(false)
  const [compareData, setCompareData] = useState(null)
  const [compareState, setCompareState] = useState('idle')
  const [focusSessionId, setFocusSessionId] = useState(
    typeof location.state?.focusSessionId === 'string' ? location.state.focusSessionId : null,
  )
  const [focusTimeline, setFocusTimeline] = useState(null)
  const [focusState, setFocusState] = useState('idle')
  const [waitingScreenshot, setWaitingScreenshot] = useState(false)
  const [screenshotJobError, setScreenshotJobError] = useState(null)

  const from = useMemo(() => rangeFrom(range), [range])
  const previousRange = useMemo(() => {
    const durationMs =
      range === '24h' ? 86_400_000 : range === '7d' ? 7 * 86_400_000 : 30 * 86_400_000
    const to = new Date(from)
    const fromDate = new Date(to.getTime() - durationMs)
    return { from: fromDate.toISOString(), to: to.toISOString() }
  }, [from, range])
  const referrerHost = trafficSource.startsWith('ref:') ? trafficSource.slice(4) : undefined
  const utmSource = trafficSource.startsWith('utm:') ? trafficSource.slice(4) : undefined
  const effectiveLayoutClass = layoutClass !== 'all' ? layoutClass : (data?.dominantLayout ?? null)
  const screenshotUrl = useMemo(
    () =>
      `${api.pageScreenshot(pageId, {
        device: device === 'all' ? 'desktop' : device,
        layoutClass: effectiveLayoutClass ?? undefined,
        asOf: compareOn && compareView === 'previous' ? previousRange.to : undefined,
      })}&v=${reloadKey}`,
    [pageId, device, effectiveLayoutClass, reloadKey, compareOn, compareView, previousRange],
  )

  useEffect(() => {
    setShotState('loading')
    setShotAspect(null)
  }, [screenshotUrl])

  // Poll screenshot jobs while a capture is in flight.
  useEffect(() => {
    if (!waitingScreenshot) return
    const timer = setInterval(async () => {
      try {
        const data = await api.screenshotJobs(pageId)
        const latest = data.jobs?.[0]
        if (latest?.status === 'done') {
          setWaitingScreenshot(false)
          setReloadKey((k) => k + 1)
        } else if (latest?.status === 'failed') {
          setWaitingScreenshot(false)
          setScreenshotJobError(latest.errorMessage || 'Capture gagal.')
        }
      } catch {
        /* keep polling */
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [waitingScreenshot, pageId])

  async function requestScreenshot(reason = 'manual') {
    setScreenshotJobError(null)
    setWaitingScreenshot(true)
    try {
      const requestedDevice = device === 'mobile' ? 'mobile' : 'desktop'
      await api.requestScreenshot(pageId, requestedDevice, reason)
    } catch (err) {
      setWaitingScreenshot(false)
      setScreenshotJobError(
        err.message === 'origin_unknown'
          ? 'Origin situs belum tercatat. Muat halaman sekali dengan SDK terbaru, lalu coba lagi.'
          : err.message,
      )
    }
  }

  function openSaveDialog() {
    setInsightTitle(`${data?.page?.path ?? 'Heatmap'} — ${mode} (${device}, ${range})`)
    setInsightDescription('')
    setSaveError(null)
    setShowSaveDialog(true)
  }

  async function saveInsight() {
    setSavingInsight(true)
    setSaveError(null)
    try {
      const traffic =
        trafficSource === 'all'
          ? null
          : trafficSource.startsWith('utm:')
            ? { kind: 'utm', value: trafficSource.slice(4) }
            : { kind: 'ref', value: trafficSource.slice(4) }
      await api.createInsight({
        title: insightTitle,
        description: insightDescription || null,
        pageId,
        filters: {
          mode,
          device,
          range,
          visitorType,
          trafficSource: traffic,
          browser,
          platform,
          layoutClass: effectiveLayoutClass,
          compareOn,
          compareView,
          selectedSelector,
          opacity,
        },
      })
      setShowSaveDialog(false)
      setSaveFlash(true)
      setTimeout(() => setSaveFlash(false), 2000)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSavingInsight(false)
    }
  }

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .pageEvents(pageId, {
        type: modeToType[mode],
        device,
        layoutClass: layoutClass === 'all' ? undefined : layoutClass,
        from,
        limit: 2000,
        visitorType,
        referrerHost,
        utmSource,
        browser,
        platform,
      })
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
  }, [
    pageId,
    mode,
    device,
    layoutClass,
    range,
    from,
    reloadKey,
    visitorType,
    trafficSource,
    browser,
    platform,
  ])

  useEffect(() => {
    if (!compareOn) {
      setCompareData(null)
      setCompareState('idle')
      return
    }
    let alive = true
    setCompareState('loading')
    api
      .pageEvents(pageId, {
        type: modeToType[mode],
        device,
        layoutClass: layoutClass === 'all' ? undefined : layoutClass,
        from: previousRange.from,
        to: previousRange.to,
        limit: 2000,
        visitorType,
        referrerHost,
        utmSource,
        browser,
        platform,
      })
      .then((res) => {
        if (!alive) return
        setCompareData(res)
        setCompareState('ready')
      })
      .catch(() => {
        if (alive) setCompareState('error')
      })
    return () => {
      alive = false
    }
  }, [
    compareOn,
    pageId,
    mode,
    device,
    previousRange,
    reloadKey,
    visitorType,
    trafficSource,
    browser,
    layoutClass,
    platform,
  ])

  const activeData =
    compareOn && compareView === 'previous' && compareState === 'ready' ? compareData : data

  // Clear a traffic-source selection that no longer exists in this population.
  useEffect(() => {
    if (state !== 'ready' || trafficSource === 'all') return
    const [kind, value] = trafficSource.split(/:(.*)/s).filter(Boolean)
    const list =
      kind === 'ref'
        ? (data?.segments?.referrerHosts ?? [])
        : kind === 'utm'
          ? (data?.segments?.utmSources ?? [])
          : []
    if (!list.includes(value)) setTrafficSource('all')
  }, [state, data, trafficSource])

  // Clear the drill-down selection when filters no longer contain it.
  useEffect(() => {
    if (
      state === 'ready' &&
      selectedSelector &&
      !(activeData?.topElements ?? []).some((el) => el.selector === selectedSelector)
    ) {
      setSelectedSelector(null)
      setExpandedSessionId(null)
      setTimeline(null)
    }
  }, [state, activeData, selectedSelector])

  useEffect(() => {
    if (!selectedSelector) {
      setSessions([])
      setSessionsState('idle')
      return
    }
    let alive = true
    setSessionsState('loading')
    api
      .pageSessions(pageId, {
        selector: selectedSelector,
        type: 'click',
        device,
        layoutClass: layoutClass === 'all' ? undefined : layoutClass,
        from: compareOn && compareView === 'previous' ? previousRange.from : from,
        to: compareOn && compareView === 'previous' ? previousRange.to : undefined,
        limit: 25,
        visitorType,
        referrerHost,
        utmSource,
        browser,
        platform,
      })
      .then((res) => {
        if (!alive) return
        setSessions(res.sessions)
        setSessionsState('ready')
      })
      .catch(() => {
        if (alive) setSessionsState('error')
      })
    return () => {
      alive = false
    }
  }, [
    pageId,
    selectedSelector,
    device,
    layoutClass,
    from,
    previousRange,
    compareOn,
    compareView,
    reloadKey,
    visitorType,
    trafficSource,
    browser,
    platform,
  ])

  useEffect(() => {
    if (!focusSessionId) {
      setFocusTimeline(null)
      setFocusState('idle')
      return
    }
    let alive = true
    setFocusState('loading')
    api
      .sessionEvents(focusSessionId)
      .then((res) => {
        if (!alive) return
        setFocusTimeline(res)
        setFocusState('ready')
      })
      .catch(() => {
        if (alive) setFocusState('error')
      })
    return () => {
      alive = false
    }
  }, [focusSessionId])

  async function toggleSession(sessionId) {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null)
      return
    }
    setExpandedSessionId(sessionId)
    setTimeline(null)
    setTimelineState('loading')
    try {
      const res = await api.sessionEvents(sessionId)
      setTimeline(res)
      setTimelineState('ready')
    } catch {
      setTimelineState('error')
    }
  }

  const [aggregateCells, setAggregateCells] = useState(null)

  useEffect(() => {
    let alive = true
    const params = {
      mode,
      layoutClass: effectiveLayoutClass ?? undefined,
      from: compareOn && compareView === 'previous' ? previousRange.from : from,
      to: compareOn && compareView === 'previous' ? previousRange.to : undefined,
    }
    api
      .heatmapAggregate(pageId, params)
      .then((res) => {
        if (!alive) return
        if (res?.cells?.length) {
          const max = Math.max(1, ...res.cells.map((c) => c.count))
          setAggregateCells(
            res.cells.map((c) => ({
              x: (c.x + 0.5) / 100,
              y: (c.y + 0.5) / 100,
              weight: Math.min(1, 0.25 + (c.count / max) * 0.75),
            })),
          )
        } else {
          setAggregateCells(null)
        }
      })
      .catch(() => {
        if (alive) setAggregateCells(null)
      })
    return () => {
      alive = false
    }
  }, [pageId, mode, effectiveLayoutClass, from, previousRange, compareOn, compareView, reloadKey])

  const rawPoints = useMemo(
    () => (activeData ? toPoints(activeData.events, mode) : []),
    [activeData, mode],
  )
  const points = aggregateCells?.length ? aggregateCells : rawPoints
  const summary = activeData?.summary ?? { total: 0, sessions: 0, clicks: 0, avgScrollDepth: 0 }
  const quality = activeData?.dataQuality ?? {
    status: summary.sessions === 0 ? 'no_data' : summary.sessions < 10 ? 'limited' : 'collecting',
    sessions: summary.sessions,
    clicks: summary.clicks,
    readyThreshold: 100,
    progress: Math.min(1, summary.sessions / 100),
    truncated: Boolean(activeData?.meta?.truncated),
  }
  const statusMeta = HEATMAP_STATUS[quality.status] ?? HEATMAP_STATUS.no_data
  const deviceLabel =
    device === 'all' ? 'Semua device' : `${device[0].toUpperCase()}${device.slice(1)}`
  const rangeLabel =
    range === '24h' ? '24 jam terakhir' : range === '7d' ? '7 hari terakhir' : '30 hari terakhir'
  const segmentLabel = [
    visitorType === 'new'
      ? 'New visitors'
      : visitorType === 'returning'
        ? 'Returning visitors'
        : visitorType === 'unknown'
          ? 'Unknown visitors'
          : null,
    trafficSource !== 'all' ? trafficSource.slice(trafficSource.indexOf(':') + 1) : null,
    browser !== 'all' ? `${browser[0].toUpperCase()}${browser.slice(1)}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const maxCount = Math.max(1, ...(activeData?.topElements ?? []).map((e) => e.count))

  const fmtDelta = (current, previous) => {
    const diff = current - previous
    const pct = previous ? Math.round((diff / previous) * 100) : null
    return {
      diff,
      text: `${diff > 0 ? '+' : ''}${diff}${pct != null ? ` (${diff > 0 ? '+' : ''}${pct}%)` : ''}`,
      className: diff > 0 ? 'text-lime' : diff < 0 ? 'text-danger' : 'text-muted',
    }
  }
  const compareRows =
    compareOn && compareState === 'ready' && compareData && data
      ? [
          { label: 'Klik', current: data.summary.clicks, previous: compareData.summary.clicks },
          { label: 'Sesi', current: data.summary.sessions, previous: compareData.summary.sessions },
          {
            label: 'Avg scroll depth',
            current: `${data.summary.avgScrollDepth}%`,
            previous: `${compareData.summary.avgScrollDepth}%`,
            delta: fmtDelta(data.summary.avgScrollDepth, compareData.summary.avgScrollDepth),
          },
        ].map((row) => ({
          ...row,
          delta: row.delta ?? fmtDelta(Number(row.current), Number(row.previous)),
        }))
      : []
  const fmtDate = (iso) =>
    new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })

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
            <Badge tone={statusMeta.tone}>
              {statusMeta.label}
              {quality.status === 'collecting' || quality.status === 'limited'
                ? ` · ${quality.sessions}/${quality.readyThreshold} sesi`
                : ''}
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-muted">
          {deviceLabel}
          {effectiveLayoutClass ? ` · layout ${effectiveLayoutClass}` : ''} · {rangeLabel}
          {compareOn && compareView === 'previous' ? ' · periode sebelumnya' : ''}
          {segmentLabel ? ` · ${segmentLabel}` : ''} · {summary.sessions}/
          {quality.readyThreshold} sesi · {summary.total} events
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

        {(data?.layouts?.length > 1 || layoutClass !== 'all') && (
          <select
            className={selectCls}
            value={layoutClass}
            onChange={(e) => {
              setLayoutClass(e.target.value)
              setLayoutLocked(e.target.value !== 'all')
            }}
            aria-label="Layout"
          >
            <option value="all">
              {data?.dominantLayout ? `Layout dominan (${data.dominantLayout})` : 'Semua layout'}
            </option>
            {(data?.layouts ?? []).map((l) => (
              <option key={l.layoutClass} value={l.layoutClass}>
                {l.layoutClass}
              </option>
            ))}
          </select>
        )}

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

        <select
          className={selectCls}
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          aria-label="Platform"
        >
          <option value="all">All platforms</option>
          <option value="web">Web</option>
          <option value="webview">WebView</option>
          <option value="ios">iOS</option>
          <option value="android">Android</option>
        </select>

        <select
          className={selectCls}
          value={visitorType}
          onChange={(e) => setVisitorType(e.target.value)}
          aria-label="Visitor"
        >
          <option value="all">All visitors</option>
          <option value="new">New visitors</option>
          <option value="returning">Returning visitors</option>
          <option value="unknown">Unknown visitors</option>
        </select>

        <select
          className={selectCls}
          value={trafficSource}
          onChange={(e) => setTrafficSource(e.target.value)}
          aria-label="Traffic source"
        >
          <option value="all">All traffic sources</option>
          {(data?.segments?.referrerHosts ?? []).length > 0 && (
            <optgroup label="Referrer">
              {data.segments.referrerHosts.map((host) => (
                <option key={`ref:${host}`} value={`ref:${host}`}>
                  {host}
                </option>
              ))}
            </optgroup>
          )}
          {(data?.segments?.utmSources ?? []).length > 0 && (
            <optgroup label="UTM source">
              {data.segments.utmSources.map((source) => (
                <option key={`utm:${source}`} value={`utm:${source}`}>
                  {source}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        <select
          className={selectCls}
          value={browser}
          onChange={(e) => setBrowser(e.target.value)}
          aria-label="Browser"
        >
          <option value="all">All browsers</option>
          {(data?.segments?.browsers ?? []).map((b) => (
            <option key={b} value={b}>
              {`${b[0].toUpperCase()}${b.slice(1)}`}
            </option>
          ))}
        </select>

        <Button
          variant={compareOn ? 'primary' : 'outline'}
          size="sm"
          onClick={() => {
            setCompareOn((on) => !on)
            if (compareOn) setCompareView('current')
          }}
          aria-pressed={compareOn}
        >
          Compare
        </Button>
        {compareOn && (
          <div className="flex rounded-md border border-line bg-base p-0.5">
            {[
              { v: 'current', label: 'Periode ini' },
              { v: 'previous', label: 'Sebelumnya' },
            ].map((v) => (
              <button
                key={v.v}
                type="button"
                onClick={() => setCompareView(v.v)}
                aria-pressed={compareView === v.v}
                title={
                  v.v === 'current'
                    ? `${fmtDate(from)} – sekarang`
                    : `${fmtDate(previousRange.from)} – ${fmtDate(previousRange.to)}`
                }
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  compareView === v.v ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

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
        <Button variant="outline" size="sm" onClick={openSaveDialog}>
          <Bookmark size={13} /> {saveFlash ? 'Tersimpan' : 'Save insight'}
        </Button>
      </Card>

      {focusSessionId && (
        <Card className="mb-4 border-pink/30 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">
              Sesi fokus{' '}
              <span className="font-mono text-[11px] font-normal text-muted">
                {focusSessionId.slice(0, 8)}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setFocusSessionId(null)}
              className="text-muted hover:text-ink"
              aria-label="Tutup sesi fokus"
            >
              <X size={14} />
            </button>
          </div>
          {focusState === 'loading' && <p className="text-[11px] text-muted">Memuat timeline…</p>}
          {focusState === 'error' && (
            <p className="text-[11px] text-danger">Gagal memuat timeline sesi.</p>
          )}
          {focusState === 'ready' && focusTimeline && (
            <ol className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {focusTimeline.events.map((e) => (
                <li key={e.id} className="flex items-center gap-2 text-[11px]">
                  <span className="w-10 shrink-0 font-mono text-muted">{fmtClock(e.createdAt)}</span>
                  <Badge
                    tone={e.type === 'click' ? 'brand' : e.type === 'scroll' ? 'lime' : 'default'}
                    className="shrink-0"
                  >
                    {e.type === 'mousemove' ? 'move' : e.type}
                  </Badge>
                  <span className="min-w-0 truncate text-muted">
                    {e.path && e.path !== data?.page?.path ? `${e.path} · ` : ''}
                    {eventLabel(e)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}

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
            <div
              className="relative aspect-[16/10] overflow-hidden bg-[#efece6]"
              style={shotAspect ? { aspectRatio: `${shotAspect}` } : undefined}
            >
              {shotState !== 'error' && (
                <img
                  key={screenshotUrl}
                  src={screenshotUrl}
                  alt={`Screenshot halaman ${data?.page?.path ?? ''}`}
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
                <HeatmapCanvas points={points} mode={mode} opacity={opacity} />
              )}

              {shotState === 'loading' && (
                <div className="absolute inset-0 grid place-items-center bg-base/40 backdrop-blur-[1px]">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Memuat screenshot...
                  </span>
                </div>
              )}

              {shotState === 'error' && (
                <div className="absolute inset-0 grid place-items-center bg-surface p-6 text-center">
                  <div>
                    <p className="text-[13px] font-medium">Screenshot belum tersedia</p>
                    <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-muted">
                      {waitingScreenshot
                        ? 'Screenshot sedang diambil oleh worker…'
                        : 'Ambil screenshot halaman ini agar heatmap tampil pada latar yang asli.'}
                    </p>
                    {screenshotJobError && (
                      <p className="mx-auto mt-2 max-w-sm text-[11px] leading-relaxed text-danger">
                        {screenshotJobError}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <Button size="sm" onClick={() => requestScreenshot('manual')} disabled={waitingScreenshot}>
                        {waitingScreenshot ? 'Mengambil…' : 'Ambil screenshot'}
                      </Button>
                      <Button as={Link} to="/synthetic/scenarios/new" variant="outline" size="sm">
                        Buat scenario
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {(state === 'loading' ||
                (compareOn && compareView === 'previous' && compareState === 'loading')) &&
                shotState === 'ready' && (
                <div className="absolute inset-0 grid place-items-center bg-base/30 backdrop-blur-[1px]">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Memuat event...
                  </span>
                </div>
              )}
              {state === 'ready' && shotState === 'ready' && points.length === 0 && (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="rounded-full border border-line bg-base/90 px-3 py-1 text-[11px] text-muted">
                    Belum ada event untuk filter ini
                  </span>
                </div>
              )}
              {shotState === 'ready' && (
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-base/85 px-3 py-1 text-[10px] text-muted backdrop-blur">
                  Rendah
                  <span className="h-1.5 w-20 rounded-full bg-gradient-to-r from-blue-500 via-yellow-400 to-red-500" />
                  Tinggi
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <Info size={12} />
                {shotState === 'ready'
                  ? `Screenshot halaman asli${effectiveLayoutClass ? ` (layout ${effectiveLayoutClass})` : ''} · event hanya dari layout yang kompatibel; event tanpa dimensi valid dikesampingkan.`
                  : 'Menunggu screenshot halaman dari synthetic worker.'}
              </span>
              <span className="flex items-center gap-3">
                <span className="font-mono">{points.length} data points</span>
                {shotState === 'ready' && (
                  <button
                    type="button"
                    onClick={() => requestScreenshot('refresh')}
                    disabled={waitingScreenshot}
                    className="font-medium text-brand hover:underline disabled:opacity-60"
                  >
                    {waitingScreenshot ? 'Mengambil…' : 'Ambil ulang'}
                  </button>
                )}
              </span>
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
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-1 flex justify-between text-[10px] text-muted">
                  <span>Kecukupan data</span>
                  <span>
                    {quality.sessions}/{quality.readyThreshold} sesi
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${Math.round(quality.progress * 100)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                  {quality.status === 'ready'
                    ? 'Jumlah sesi sudah mencapai threshold analisis.'
                    : quality.status === 'no_data'
                      ? 'Belum ada sesi pada filter ini.'
                      : `Perlu ${Math.max(0, quality.readyThreshold - quality.sessions)} sesi lagi untuk mencapai threshold analisis.`}
                </p>
                {quality.truncated && (
                  <p className="mt-1 text-[10px] leading-relaxed text-amber">
                    Sebagian event melewati batas muat (truncated) — persempit filter bila perlu
                    membaca semua titik.
                  </p>
                )}
              </div>
            </Card>

            {compareOn && (
              <Card className="border-brand/30 p-4">
                <h2 className="text-[13px] font-semibold">Perbandingan periode</h2>
                <p className="mt-1 text-[10px] leading-relaxed text-muted">
                  Periode ini: sejak {fmtDate(from)} · Sebelumnya:{' '}
                  {fmtDate(previousRange.from)} – {fmtDate(previousRange.to)}
                </p>
                {compareState === 'loading' && (
                  <p className="mt-3 text-[11px] text-muted">Memuat periode sebelumnya...</p>
                )}
                {compareState === 'error' && (
                  <p className="mt-3 text-[11px] text-danger">Gagal memuat periode sebelumnya.</p>
                )}
                {compareState === 'ready' && (
                  <ul className="mt-3 space-y-2">
                    {compareRows.map((row) => (
                      <li key={row.label} className="flex items-baseline justify-between gap-3 text-[11px]">
                        <span className="text-muted">{row.label}</span>
                        <span className="font-mono">
                          {row.current} <span className="text-muted">vs</span> {row.previous}
                          <span className={`ml-2 font-semibold ${row.delta.className}`}>
                            {row.delta.text}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-[10px] leading-relaxed text-muted">
                  Ini perbandingan observasional antar-periode, bukan A/B testing.
                </p>
              </Card>
            )}

            <Card className="p-4">
              <h2 className="text-[13px] font-semibold">Top elements</h2>
              <p className="mt-0.5 text-[10px] text-muted">Klik elemen untuk melihat sesi terkait.</p>
              {activeData?.topElements?.length ? (
                <ul className="mt-3 space-y-2.5">
                  {activeData.topElements.map((el) => {
                    const selected = selectedSelector === el.selector
                    return (
                      <li key={el.selector}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSelector(selected ? null : el.selector)
                            setExpandedSessionId(null)
                            setTimeline(null)
                          }}
                          className="group w-full text-left"
                          aria-pressed={selected}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                            <code
                              className={`flex min-w-0 items-center gap-1 truncate ${
                                selected ? 'text-brand' : 'text-muted group-hover:text-ink'
                              }`}
                            >
                              <span className="truncate">{el.selector}</span>
                              {selected ? (
                                <ChevronDown size={12} className="shrink-0" />
                              ) : (
                                <ChevronRight size={12} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                              )}
                            </code>
                            <span className="font-mono text-ink">{el.count}</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-line">
                            <div
                              className={`h-full rounded-full ${selected ? 'bg-pink' : 'bg-brand'}`}
                              style={{ width: `${(el.count / maxCount) * 100}%` }}
                            />
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-muted">Belum ada klik yang terekam.</p>
              )}
            </Card>

            {selectedSelector && (
              <Card className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-semibold">Sesi terkait</h2>
                    <code className="mt-0.5 block truncate text-[10px] text-muted">
                      {selectedSelector}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSelector(null)
                      setExpandedSessionId(null)
                      setTimeline(null)
                    }}
                    className="rounded border border-line p-1 text-muted hover:text-ink"
                    aria-label="Tutup daftar sesi"
                  >
                    <X size={12} />
                  </button>
                </div>

                {sessionsState === 'loading' && (
                  <p className="mt-3 text-[11px] text-muted">Memuat sesi...</p>
                )}
                {sessionsState === 'error' && (
                  <p className="mt-3 text-[11px] text-danger">
                    Gagal memuat sesi. Coba refresh halaman.
                  </p>
                )}
                {sessionsState === 'ready' && sessions.length === 0 && (
                  <p className="mt-3 text-[11px] text-muted">
                    Tidak ada sesi yang cocok pada filter ini.
                  </p>
                )}

                {sessions.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {sessions.map((s) => {
                      const expanded = expandedSessionId === s.sessionId
                      return (
                        <li key={s.sessionId} className="rounded-md border border-line bg-base/40">
                          <button
                            type="button"
                            onClick={() => toggleSession(s.sessionId)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
                            aria-expanded={expanded}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-mono text-[11px] font-medium">
                                {s.sessionId.slice(0, 8)} · {fmtClock(s.lastMatchedAt)}
                              </span>
                              <span className="mt-0.5 block truncate text-[10px] text-muted">
                                {s.matchClicks} klik elemen · {s.clicks} total klik · scroll maks{' '}
                                {s.maxScrollDepth}% · {s.device} · {fmtDuration(s.durationSec)}
                              </span>
                            </span>
                            {expanded ? (
                              <ChevronDown size={13} className="shrink-0 text-muted" />
                            ) : (
                              <ChevronRight size={13} className="shrink-0 text-muted" />
                            )}
                          </button>

                          {expanded && (
                            <div className="border-t border-line px-3 py-2">
                              {timelineState === 'loading' && (
                                <p className="text-[11px] text-muted">Memuat timeline...</p>
                              )}
                              {timelineState === 'error' && (
                                <p className="text-[11px] text-danger">Gagal memuat timeline sesi.</p>
                              )}
                              {timelineState === 'ready' && timeline && (
                                <>
                                  <ol className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                                    {timeline.events.map((e) => (
                                      <li key={e.id} className="flex items-center gap-2 text-[10px]">
                                        <span className="w-10 shrink-0 font-mono text-muted">
                                          {fmtClock(e.createdAt)}
                                        </span>
                                        <Badge
                                          tone={
                                            e.type === 'click'
                                              ? 'brand'
                                              : e.type === 'scroll'
                                                ? 'lime'
                                                : 'default'
                                          }
                                          className="shrink-0"
                                        >
                                          {e.type === 'mousemove' ? 'move' : e.type}
                                        </Badge>
                                        <span className="min-w-0 truncate text-muted">
                                          {e.path && e.path !== data?.page?.path ? `${e.path} · ` : ''}
                                          {eventLabel(e)}
                                        </span>
                                      </li>
                                    ))}
                                  </ol>
                                  {timeline.meta?.truncated && (
                                    <p className="mt-2 text-[10px] text-amber">
                                      Timeline terpotong pada 500 event pertama.
                                    </p>
                                  )}
                                  {s.replay && (
                                    <Button
                                      size="sm"
                                      className="mt-3"
                                      onClick={() => setReplaySessionId(s.sessionId)}
                                    >
                                      <Play size={12} /> Watch replay
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            )}

            <Card className="border-pink/30 bg-pink/5 p-4">
              <div className="flex items-start gap-2">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-pink" />
                <div>
                  <h2 className="text-[13px] font-semibold text-pink">Insight</h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {summary.avgScrollDepth > 0 && summary.avgScrollDepth < 50
                      ? `Rata-rata user hanya scroll ${summary.avgScrollDepth}% halaman - konten di bawah lipatan jarang terlihat.`
                      : activeData?.topElements?.[0]
                        ? `Elemen paling sering diklik: ${activeData.topElements[0].selector} (${activeData.topElements[0].count} klik).`
                        : 'Kumpulkan lebih banyak event untuk mendapatkan insight otomatis.'}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {replaySessionId && (
        <Suspense fallback={null}>
          <SessionReplay
            sessionId={replaySessionId}
            onClose={() => setReplaySessionId(null)}
          />
        </Suspense>
      )}

      {showSaveDialog && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
          onClick={() => setShowSaveDialog(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-line bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold">Save insight</h2>
              <button
                type="button"
                onClick={() => setShowSaveDialog(false)}
                className="text-muted hover:text-ink"
                aria-label="Tutup"
              >
                <X size={15} />
              </button>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">Judul</span>
              <input
                value={insightTitle}
                onChange={(e) => setInsightTitle(e.target.value)}
                className="w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] focus:border-brand focus:outline-none"
                autoFocus
              />
            </label>
            <label className="mt-3 block">
              <span className="mb-1.5 block text-[12px] font-medium">Deskripsi (opsional)</span>
              <textarea
                value={insightDescription}
                onChange={(e) => setInsightDescription(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] focus:border-brand focus:outline-none"
              />
            </label>
            {saveError && <p className="mt-2 text-[11px] text-danger">{saveError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowSaveDialog(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={saveInsight} disabled={savingInsight || !insightTitle.trim()}>
                {savingInsight ? 'Saving…' : 'Save insight'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
