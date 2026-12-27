import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const inputCls =
  'w-full rounded-md border border-line bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted/50 focus:border-brand focus:outline-none'
const selectCls =
  'rounded-md border border-line bg-base px-2 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none'

function filterSummary(filters = {}) {
  const parts = [
    filters.mode,
    filters.device !== 'all' ? filters.device : null,
    filters.range,
    filters.visitorType !== 'all' ? filters.visitorType : null,
    filters.trafficSource?.value ?? null,
    filters.browser !== 'all' ? filters.browser : null,
    filters.compareOn ? 'compare' : null,
    filters.selectedSelector || null,
  ]
  return parts.filter(Boolean).join(' · ')
}

export default function Insights() {
  const navigate = useNavigate()
  const [insights, setInsights] = useState([])
  const [state, setState] = useState('loading')
  const [reloadKey, setReloadKey] = useState(0)

  const [shareFor, setShareFor] = useState(null)
  const [shares, setShares] = useState([])
  const [shareLabel, setShareLabel] = useState('')
  const [shareExpiry, setShareExpiry] = useState('none')
  const [createdUrl, setCreatedUrl] = useState(null)
  const [creatingShare, setCreatingShare] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    setState('loading')
    api
      .insights()
      .then((data) => {
        if (!alive) return
        setInsights(data.insights)
        setState('ready')
      })
      .catch(() => {
        if (alive) setState('error')
      })
    return () => {
      alive = false
    }
  }, [reloadKey])

  async function openShare(insight) {
    setShareFor(insight)
    setCreatedUrl(null)
    setCopied(false)
    setShareLabel('')
    setShareExpiry('none')
    try {
      const data = await api.insightShares(insight.id)
      setShares(data.shares)
    } catch {
      setShares([])
    }
  }

  async function createShare() {
    if (!shareFor) return
    setCreatingShare(true)
    try {
      const data = await api.createInsightShare(shareFor.id, {
        label: shareLabel || null,
        expiresInDays: shareExpiry === 'none' ? null : Number(shareExpiry),
      })
      setCreatedUrl(`${window.location.origin}/shared/insights/${data.token}`)
      const refreshed = await api.insightShares(shareFor.id)
      setShares(refreshed.shares)
    } finally {
      setCreatingShare(false)
    }
  }

  async function revokeShare(shareId) {
    if (!shareFor) return
    try {
      await api.revokeInsightShare(shareFor.id, shareId)
      const refreshed = await api.insightShares(shareFor.id)
      setShares(refreshed.shares)
    } catch {
      /* keep list */
    }
  }

  async function copyCreatedUrl() {
    if (!createdUrl) return
    try {
      await navigator.clipboard.writeText(createdUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable */
    }
  }

  async function removeInsight(insight) {
    if (!window.confirm(`Hapus insight "${insight.title}"?`)) return
    try {
      await api.deleteInsight(insight.id)
      setReloadKey((k) => k + 1)
    } catch {
      /* keep list */
    }
  }

  return (
    <>
      <PageHeader
        title="Insights"
        description="Heatmap yang disimpan beserta filter dan tautan baginya."
        actions={
          <Button variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Refresh
          </Button>
        }
      />

      {state === 'loading' && (
        <div className="space-y-2">
          <Card className="h-20 animate-pulse" />
          <Card className="h-20 animate-pulse" />
        </div>
      )}

      {state === 'error' && (
        <Card className="flex flex-col items-center gap-3 border-danger/30 p-10 text-center">
          <AlertTriangle size={20} className="text-danger" />
          <p className="text-[13px] font-medium">Tidak bisa memuat insights</p>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={13} /> Retry
          </Button>
        </Card>
      )}

      {state === 'ready' && insights.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <Bookmark size={18} className="text-muted" />
          <p className="text-[13px] font-medium">Belum ada insight tersimpan</p>
          <p className="max-w-md text-[12px] text-muted">
            Buka heatmap, atur filter, lalu klik “Save insight” pada toolbar.
          </p>
        </Card>
      )}

      {state === 'ready' && insights.length > 0 && (
        <div className="space-y-2">
          {insights.map((insight) => (
            <Card key={insight.id} className="flex flex-wrap items-center gap-3 p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand/15 text-brand">
                <Bookmark size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{insight.title}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  <span className="font-mono">{insight.pagePath ?? '—'}</span> ·{' '}
                  {filterSummary(insight.filters)} · diperbarui {timeAgo(insight.updatedAt)}
                </p>
                {insight.description && (
                  <p className="mt-0.5 truncate text-[11px] text-muted">{insight.description}</p>
                )}
              </div>
              <Badge tone="brand">{insight.filters?.mode ?? 'click'}</Badge>
              <Button
                variant="outline"
                size="sm"
                disabled={!insight.pageId}
                onClick={() =>
                  navigate(`/heatmaps/${insight.pageId}`, { state: { filters: insight.filters } })
                }
              >
                <ExternalLink size={12} /> Open
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openShare(insight)}>
                <Share2 size={13} /> Share
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Hapus insight"
                onClick={() => removeInsight(insight)}
              >
                <Trash2 size={13} />
              </Button>
            </Card>
          ))}
        </div>
      )}

      {shareFor && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
          onClick={() => setShareFor(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg border border-line bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold">
                <Link2 size={15} className="text-brand" /> Bagikan insight
              </h2>
              <button
                type="button"
                onClick={() => setShareFor(null)}
                className="text-muted hover:text-ink"
                aria-label="Tutup"
              >
                <X size={15} />
              </button>
            </div>
            <p className="truncate text-[11px] text-muted">{shareFor.title}</p>

            {createdUrl && (
              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={createdUrl}
                  className="min-w-0 flex-1 rounded-md border border-brand/40 bg-base px-3 py-2 font-mono text-[11px]"
                />
                <Button size="sm" onClick={copyCreatedUrl}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            )}

            <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-2">
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium">Label (opsional)</span>
                <input
                  value={shareLabel}
                  onChange={(e) => setShareLabel(e.target.value)}
                  placeholder="Untuk tim produk"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium">Kedaluarsa</span>
                <select
                  value={shareExpiry}
                  onChange={(e) => setShareExpiry(e.target.value)}
                  className={selectCls}
                >
                  <option value="none">Tidak pernah</option>
                  <option value="7">7 hari</option>
                  <option value="30">30 hari</option>
                </select>
              </label>
            </div>
            <Button size="sm" className="mt-3" onClick={createShare} disabled={creatingShare}>
              {creatingShare ? 'Membuat…' : 'Buat tautan share'}
            </Button>

            <h3 className="mt-5 text-[12px] font-semibold">Tautan aktif</h3>
            {shares.length === 0 ? (
              <p className="mt-2 text-[11px] text-muted">Belum ada tautan share.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {shares.map((share) => (
                  <li
                    key={share.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-line bg-base/50 px-3 py-2 text-[11px]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {share.label || 'Tanpa label'}
                      </span>
                      <span className="text-muted">
                        {share.revokedAt
                          ? 'Dicabut'
                          : share.expiresAt
                            ? `Berakhir ${timeAgo(share.expiresAt)}`
                            : 'Tanpa kedaluarsa'}
                      </span>
                    </span>
                    {!share.revokedAt && (
                      <Button variant="danger" size="sm" onClick={() => revokeShare(share.id)}>
                        Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  )
}
