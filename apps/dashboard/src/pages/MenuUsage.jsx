import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { api } from '../lib/api'
import { rangeFrom, timeAgo } from '../lib/format'

const TIER_META = {
  high: { label: 'Sering', tone: 'lime' },
  medium: { label: 'Sedang', tone: 'brand' },
  low: { label: 'Jarang', tone: 'amber' },
}

const RANGES = [
  { id: '24h', label: '24 jam' },
  { id: '7d', label: '7 hari' },
  { id: '30d', label: '30 hari' },
]

const DEVICES = [
  { id: 'all', label: 'Semua device' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'mobile', label: 'Mobile' },
]

function exportCsv(items) {
  const header = ['menuKey', 'totalClicks', 'uniqueSessions', 'sessionSharePct', 'pagesCount', 'lastClickedAt', 'usageTier']
  const rows = items.map((item) =>
    header
      .map((key) => {
        const value = item[key] ?? ''
        return `"${String(value).replace(/"/g, '""')}"`
      })
      .join(','),
  )
  const blob = new Blob([[header.join(','), ...rows].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `tengok-menu-usage-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export default function MenuUsage() {
  const [range, setRange] = useState('30d')
  const [device, setDevice] = useState('all')
  const [search, setSearch] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    api
      .menuUsage({
        from: rangeFrom(range),
        device,
      })
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range, device])

  const filtered = useMemo(() => {
    const items = data?.items ?? []
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.menuKey.toLowerCase().includes(q))
  }, [data, search])

  const topMenu = data?.items?.[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Usage"
        description="Laporan frekuensi penggunaan menu (read-only) untuk membantu evaluasi menu mana yang paling sering dan jarang dikunjungi."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportCsv(filtered)}
            disabled={!filtered.length}
          >
            <Download size={14} /> Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-md border border-line bg-surface p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                range === r.id ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <select
          value={device}
          onChange={(e) => setDevice(e.target.value)}
          className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-brand focus:outline-none"
        >
          {DEVICES.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>

        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari menu key..."
            className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-[12px] text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] text-muted">Total Sesi</p>
          <p className="mt-1 font-mono text-2xl font-semibold">{data?.totalSessions ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-muted">Menu Terdeteksi</p>
          <p className="mt-1 font-mono text-2xl font-semibold">{data?.totalMenus ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-muted">Menu Terpopuler</p>
          <p className="mt-1 truncate font-mono text-base font-semibold">
            {topMenu ? topMenu.menuKey : '—'}
          </p>
          {topMenu && (
            <p className="mt-0.5 text-[11px] text-muted">{topMenu.sessionSharePct}% sesi</p>
          )}
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-muted">Jarang Dipakai (&lt; 5%)</p>
          <p className="mt-1 font-mono text-2xl font-semibold">{data?.lowUsageCount ?? '—'}</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {error && (
          <div className="p-6 text-[13px] text-danger">Gagal memuat laporan: {error}</div>
        )}
        {!error && loading && (
          <div className="p-6 text-[13px] text-muted">Memuat laporan menu...</div>
        )}
        {!error && !loading && filtered.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-[13px] font-medium">Belum ada data klik menu pada periode ini</p>
            <p className="mt-1 text-[12px] text-muted">
              Tambahkan atribut{' '}
              <code className="rounded bg-base px-1.5 py-0.5 font-mono text-[11px]">
                data-tengok-menu=&quot;nama-menu&quot;
              </code>{' '}
              pada tombol atau link navigasi di aplikasi target.
            </p>
          </div>
        )}
        {!error && !loading && filtered.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-line bg-surface/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Menu Key</th>
                  <th className="px-4 py-2.5 text-right">Klik</th>
                  <th className="px-4 py-2.5 text-right">Sesi Unik</th>
                  <th className="px-4 py-2.5 text-right">% Sesi</th>
                  <th className="px-4 py-2.5 text-right">Halaman</th>
                  <th className="px-4 py-2.5">Terakhir Diklik</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((item) => {
                  const meta = TIER_META[item.usageTier] ?? TIER_META.low
                  return (
                    <tr key={item.menuKey} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-mono font-medium">{item.menuKey}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{item.totalClicks}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{item.uniqueSessions}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{item.sessionSharePct}%</td>
                      <td className="px-4 py-2.5 text-right font-mono">{item.pagesCount}</td>
                      <td className="px-4 py-2.5 text-muted">{timeAgo(item.lastClickedAt)}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
